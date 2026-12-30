//! Terminals of the user, next to a conversation. The agent neither sees nor
//! drives them.

use std::{
    collections::HashMap,
    io::{Read, Write},
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{Arc, Condvar, Mutex, MutexGuard, mpsc},
    thread,
    time::Duration,
};

use anyhow::{Context, Result, bail};
use portable_pty::{Child, CommandBuilder, MasterPty, PtySize, SlavePty, native_pty_system};
use serde::Serialize;
use win32job::{ExtendedLimitInfo, Job};

use crate::{InSight, process::CREATE_NO_WINDOW};

/// Output the interface may be behind by, before the programs have to wait.
const MAX_AHEAD: usize = 1 << 20;
/// Short enough not to be felt while typing.
const GATHER: Duration = Duration::from_millis(6);

#[derive(Default)]
pub struct Terminals {
    live: Arc<Mutex<Live>>,
}

#[derive(Default)]
struct Live {
    last: u64,
    terminals: HashMap<u64, Terminal>,
}

struct Terminal {
    conversation: i64,
    input: mpsc::Sender<Vec<u8>>,
    flow: Arc<Flow>,
    // Dropped in this order: every process first, then their console.
    _job: Job,
    console: Box<dyn MasterPty + Send>,
}

impl Drop for Terminal {
    fn drop(&mut self) {
        // The console only closes once its output has been read.
        self.flow.close();
    }
}

/// Output on its way to the interface. A program prints in many small pieces:
/// they travel together.
#[derive(Default)]
struct Flow {
    state: Mutex<State>,
    changed: Condvar,
}

#[derive(Default)]
struct State {
    waiting: Vec<u8>,
    /// Sent, but not shown yet.
    ahead: usize,
    /// The shell has nothing more to print.
    ended: bool,
    /// Nobody listens any more.
    closed: bool,
}

impl Flow {
    /// Waits for the interface when it is too far behind.
    fn add(&self, bytes: &[u8]) {
        let full =
            |state: &mut State| !state.closed && state.ahead + state.waiting.len() > MAX_AHEAD;
        let mut state = self
            .changed
            .wait_while(lock(&self.state), full)
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        if !state.closed {
            state.waiting.extend_from_slice(bytes);
            self.changed.notify_all();
        }
    }

    /// Everything printed since the last time, or `None` at the end.
    fn next(&self) -> Option<Vec<u8>> {
        let empty = |state: &mut State| state.waiting.is_empty() && !state.ended;
        let state = self
            .changed
            .wait_while(lock(&self.state), empty)
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        if state.waiting.is_empty() {
            return None;
        }
        drop(state);
        thread::sleep(GATHER);
        let mut state = lock(&self.state);
        state.ahead += state.waiting.len();
        Some(std::mem::take(&mut state.waiting))
    }

    fn shown(&self, count: usize) {
        let mut state = lock(&self.state);
        state.ahead = state.ahead.saturating_sub(count);
        self.changed.notify_all();
    }

    fn end(&self) {
        lock(&self.state).ended = true;
        self.changed.notify_all();
    }

    fn close(&self) {
        lock(&self.state).closed = true;
        self.changed.notify_all();
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

fn size(cols: u16, rows: u16) -> PtySize {
    PtySize {
        cols: cols.max(2),
        rows: rows.max(1),
        ..PtySize::default()
    }
}

/// A program that can run in a terminal.
#[derive(Serialize)]
pub struct Shell {
    pub id: &'static str,
    pub name: &'static str,
    #[serde(skip)]
    program: PathBuf,
    #[serde(skip)]
    args: &'static [&'static str],
}

/// Those of this computer, the best one first. Every Windows has the second one.
pub fn shells() -> Vec<Shell> {
    let place = |variable: &str, usual: &str, path: &str| {
        PathBuf::from(std::env::var_os(variable).unwrap_or_else(|| usual.into())).join(path)
    };
    let system = |path| place("SystemRoot", r"C:\Windows", path);
    let programs = |path| place("ProgramFiles", r"C:\Program Files", path);
    // An app of the Store is a link that cannot be followed: it is only looked at.
    let is_there = |path: &PathBuf| path.symlink_metadata().is_ok();
    let on_path = || {
        let folders = std::env::var_os("PATH")?;
        std::env::split_paths(&folders)
            .map(|folder| folder.join("pwsh.exe"))
            .find(is_there)
    };
    let shell = |id, name, program, args| Shell {
        id,
        name,
        program,
        args,
    };
    let newest = on_path().unwrap_or_else(|| programs(r"PowerShell\7\pwsh.exe"));
    let mut found = vec![
        shell("pwsh", "PowerShell 7", newest, &["-NoLogo"]),
        shell(
            "powershell",
            "Windows PowerShell",
            system(r"System32\WindowsPowerShell\v1.0\powershell.exe"),
            &["-NoLogo"],
        ),
        shell("cmd", "Command Prompt", system(r"System32\cmd.exe"), &[]),
        shell(
            "git-bash",
            "Git Bash",
            programs(r"Git\bin\bash.exe"),
            &["--login", "-i"],
        ),
    ];
    found.retain(|shell| is_there(&shell.program));
    // Windows has the program even without any Linux to run.
    if has_linux() {
        found.push(shell("wsl", "WSL", system(r"System32\wsl.exe"), &[]));
    }
    found
}

fn has_linux() -> bool {
    Command::new("reg.exe")
        .args([
            "query",
            r"HKCU\Software\Microsoft\Windows\CurrentVersion\Lxss",
        ])
        .stdin(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .is_ok_and(|output| output.status.success() && output.stdout.contains(&b'{'))
}

/// What runs in a terminal.
pub enum Runs<'a> {
    /// One of [`shells`], or else the first one that starts.
    Shell(&'a str),
    /// This program alone: the terminal ends with it.
    Program(&'a InSight),
}

fn start(
    console: &dyn SlavePty,
    folder: &Path,
    runs: &Runs,
) -> Result<Box<dyn Child + Send + Sync>> {
    let asked = match runs {
        Runs::Shell(asked) => asked,
        Runs::Program(run) => {
            let mut command = CommandBuilder::new(&run.program);
            command.args(&run.args);
            command.cwd(folder);
            for name in &run.hidden {
                command.env_remove(name);
            }
            for (name, value) in &run.env {
                command.env(name, value);
            }
            return console.spawn_command(command);
        }
    };
    let mut shells = shells();
    shells.sort_by_key(|shell| shell.id != *asked);
    let mut result = Err(anyhow::anyhow!("no shell"));
    for shell in shells {
        let mut command = CommandBuilder::new(shell.program);
        command.args(shell.args);
        command.cwd(folder);
        result = console.spawn_command(command);
        if result.is_ok() {
            break;
        }
    }
    result
}

impl Terminals {
    /// Starts it in `folder`. `output` receives what it prints, then
    /// `None` once it has ended.
    pub fn open(
        &self,
        conversation: i64,
        folder: &Path,
        runs: Runs,
        (cols, rows): (u16, u16),
        output: impl Fn(Option<&[u8]>) + Send + 'static,
    ) -> Result<u64> {
        if !folder.is_dir() {
            bail!("{} does not exist", folder.display());
        }
        let pair = native_pty_system().openpty(size(cols, rows))?;
        let mut reader = pair.master.try_clone_reader()?;
        let mut writer = pair.master.take_writer()?;
        let mut limits = ExtendedLimitInfo::new();
        limits.limit_kill_on_job_close();
        let job = Job::create_with_limit_info(&limits)?;

        let mut child = start(&*pair.slave, folder, &runs)?;
        let contained = child
            .as_raw_handle()
            .context("no process")
            .and_then(|handle| Ok(job.assign_process(handle as isize)?));
        if let Err(error) = contained {
            // Closing it could leave programs behind.
            let _ = child.kill();
            return Err(error);
        }
        drop(pair.slave);

        let flow = Arc::new(Flow::default());
        let (input, keys) = mpsc::channel::<Vec<u8>>();
        // A program that reads nothing must not block the interface.
        thread::spawn(move || {
            for keys in keys {
                if writer.write_all(&keys).is_err() {
                    break;
                }
            }
        });
        let id = {
            let mut live = lock(&self.live);
            live.last += 1;
            let id = live.last;
            let terminal = Terminal {
                conversation,
                input,
                flow: flow.clone(),
                _job: job,
                console: pair.master,
            };
            live.terminals.insert(id, terminal);
            id
        };
        let printed = flow.clone();
        thread::spawn(move || {
            let mut buffer = vec![0; 32 << 10];
            // Read to the end even when closed: the console waits for it.
            while let Ok(count @ 1..) = reader.read(&mut buffer) {
                printed.add(&buffer[..count]);
            }
            printed.end();
        });
        thread::spawn(move || {
            while let Some(bytes) = flow.next() {
                output(Some(&bytes));
            }
            output(None);
        });
        let live = self.live.clone();
        thread::spawn(move || {
            let _ = child.wait();
            // The console outlives its shell: closing it ends the reader.
            let ended = lock(&live).terminals.remove(&id);
            drop(ended);
        });
        Ok(id)
    }

    pub fn write(&self, id: u64, text: String) {
        if let Some(terminal) = lock(&self.live).terminals.get(&id) {
            let _ = terminal.input.send(text.into_bytes());
        }
    }

    /// The interface has shown that many bytes.
    pub fn shown(&self, id: u64, count: usize) {
        if let Some(terminal) = lock(&self.live).terminals.get(&id) {
            terminal.flow.shown(count);
        }
    }

    pub fn resize(&self, id: u64, cols: u16, rows: u16) -> Result<()> {
        match lock(&self.live).terminals.get(&id) {
            Some(terminal) => terminal.console.resize(size(cols, rows)),
            None => Ok(()),
        }
    }

    /// Ends a terminal and every program started in it.
    pub fn close(&self, id: u64) {
        self.close_where(|terminal, _| terminal == id);
    }

    pub fn close_conversation(&self, id: i64) {
        self.close_where(|_, conversation| conversation == id);
    }

    pub fn close_all(&self) {
        self.close_where(|_, _| true);
    }

    fn close_where(&self, wanted: impl Fn(u64, i64) -> bool) {
        let closed: Vec<Terminal> = lock(&self.live)
            .terminals
            .extract_if(|id, terminal| wanted(*id, terminal.conversation))
            .map(|(_, terminal)| terminal)
            .collect();
        // Takes a moment: not while holding the lock.
        drop(closed);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    fn until(what: &str, done: impl Fn() -> bool) {
        let end = Instant::now() + Duration::from_secs(20);
        while !done() {
            assert!(Instant::now() < end, "timeout: {what}");
            thread::sleep(Duration::from_millis(50));
        }
    }

    #[test]
    fn closing_leaves_no_process() {
        let folder = std::env::temp_dir().join(format!("semper-terminal-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let terminals = Terminals::default();
        let open = |conversation| {
            let screen = Arc::new(Mutex::new((String::new(), false)));
            let printed = screen.clone();
            let id = terminals
                .open(
                    conversation,
                    &folder,
                    Runs::Shell("powershell"),
                    (120, 30),
                    move |output| {
                        let mut screen = lock(&printed);
                        match output {
                            Some(bytes) => screen.0.push_str(&String::from_utf8_lossy(bytes)),
                            None => screen.1 = true,
                        }
                    },
                )
                .unwrap();
            // What a real terminal answers when asked where its cursor is.
            until("question", || lock(&screen).0.contains("\x1b[6n"));
            terminals.write(id, "\x1b[1;1R".into());
            (id, screen)
        };

        let (id, screen) = open(1);
        terminals.write(
            id,
            "$p = Start-Process ping '-n 60 127.0.0.1' -WindowStyle Hidden -PassThru; \
             $p.Id | Out-File -Encoding ascii pid; 'é' + (6 * 7)\r"
                .into(),
        );
        until("answer", || lock(&screen).0.contains("é42"));
        let pid = std::fs::read_to_string(folder.join("pid")).unwrap();
        let running = || {
            let list = std::process::Command::new("tasklist")
                .args(["/NH", "/FI", &format!("PID eq {}", pid.trim())])
                .output()
                .unwrap();
            String::from_utf8_lossy(&list.stdout).contains("PING.EXE")
        };
        assert!(running());
        let (other, second) = open(2);
        terminals.close_conversation(1);
        until("end", || lock(&screen).1);
        until("no process", || !running());

        assert!(!lock(&second).1);
        terminals.write(other, "exit\r".into());
        until("exit", || lock(&second).1);
        assert!(lock(&terminals.live).terminals.is_empty());

        // An interface that no longer follows does not prevent closing.
        let (_, third) = open(3);
        let id = lock(&terminals.live).last;
        terminals.write(id, "while (1) { 'x' * 1000 }\r".into());
        until("flood", || lock(&third).0.len() > MAX_AHEAD);
        thread::sleep(Duration::from_millis(500));
        assert!(lock(&third).0.len() < MAX_AHEAD + (64 << 10));
        terminals.close(id);
        until("flood end", || lock(&third).1);
        let _ = std::fs::remove_dir_all(&folder);
    }

    #[test]
    fn every_windows_has_a_shell() {
        let found: Vec<_> = shells().iter().map(|shell| shell.id).collect();
        assert!(found.contains(&"powershell") && found.contains(&"cmd"));
    }
}
