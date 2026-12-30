//! Work that goes on beside the conversation: other agents, and commands left
//! running. A command is followed by its process if the agent tells it, or by
//! the file its output goes to: it runs as long as a process has this file open.

use std::{
    collections::HashSet,
    io::{Read, Seek, SeekFrom, Write},
    os::windows::{ffi::OsStrExt, io::AsHandle, io::AsRawHandle},
    path::{Path, PathBuf},
    time::SystemTime,
};

use anyhow::{Result, bail};
use process_wrap::tokio::JobObjectHandle;
use serde::Serialize;
use windows::{
    Win32::{
        Foundation::{CloseHandle, ERROR_MORE_DATA, ERROR_SUCCESS, FILETIME, HANDLE, STILL_ACTIVE},
        Globalization::{CP_OEMCP, MULTI_BYTE_TO_WIDE_CHAR_FLAGS, MultiByteToWideChar},
        System::{
            Diagnostics::ToolHelp::{
                CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW,
                TH32CS_SNAPPROCESS,
            },
            JobObjects::IsProcessInJob,
            RestartManager::{
                CCH_RM_SESSION_KEY, RM_PROCESS_INFO, RmEndSession, RmGetList, RmRegisterResources,
                RmStartSession,
            },
            Threading::{
                GetExitCodeProcess, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION,
                PROCESS_TERMINATE, TerminateProcess,
            },
        },
    },
    core::{BOOL, PCWSTR, PWSTR},
};

/// The end of an output that is shown.
const SHOWN: u64 = 64 * 1024;
/// What is kept of what another agent does.
const KEPT: usize = 20_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum WorkKind {
    Agent,
    Command,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum WorkState {
    Running,
    /// Over. Whether a command succeeded is not known.
    Ended,
    Failed,
    /// By the user.
    Stopped,
}

/// How to follow a command.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Trace {
    pub output: PathBuf,
    pub process: Option<u32>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Work {
    pub id: String,
    pub kind: WorkKind,
    pub title: String,
    pub state: WorkState,
    /// Milliseconds since 1970.
    pub started: u64,
    pub ended: Option<u64>,
    pub stoppable: bool,
    /// The latest action of an agent.
    pub step: String,
    /// What an agent did and said.
    #[serde(skip)]
    pub(crate) log: String,
    /// What an agent said since its latest action.
    #[serde(skip)]
    pub(crate) answer: String,
    /// Only for a command.
    #[serde(skip)]
    pub(crate) trace: Option<Trace>,
    /// The processes of a command are not older than this. It had to be
    /// approved before it started.
    #[serde(skip)]
    pub(crate) since: u64,
}

impl Work {
    pub(crate) fn new(id: &str, kind: WorkKind, title: &str, since: SystemTime) -> Self {
        Self {
            id: id.into(),
            kind,
            title: title.into(),
            state: WorkState::Running,
            started: millis(SystemTime::now()),
            ended: None,
            stoppable: false,
            step: String::new(),
            log: String::new(),
            answer: String::new(),
            trace: None,
            since: millis(since),
        }
    }

    pub(crate) fn is_running(&self) -> bool {
        self.state == WorkState::Running
    }

    pub(crate) fn enter(&mut self, state: WorkState) {
        if self.state != state {
            self.state = state;
            self.ended = (state != WorkState::Running).then(|| millis(SystemTime::now()));
        }
    }

    pub(crate) fn act(&mut self, title: &str) {
        self.step = title.into();
        self.answer.clear();
        self.write(&format!("\n\n> {title}\n\n"));
    }

    pub(crate) fn say(&mut self, text: &str) {
        self.answer.push_str(text);
        self.write(text);
    }

    fn write(&mut self, text: &str) {
        self.log.push_str(text);
        if self.log.len() > KEPT * 2 {
            let mut cut = self.log.len() - KEPT;
            while !self.log.is_char_boundary(cut) {
                cut += 1;
            }
            self.log.drain(..cut);
        }
    }
}

fn millis(time: SystemTime) -> u64 {
    time.duration_since(SystemTime::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

/// The end of the output of a command. Empty when there is none yet.
pub(crate) fn read_end(path: &Path) -> String {
    let read = || -> std::io::Result<Vec<u8>> {
        let mut file = std::fs::File::open(path)?;
        let size = file.metadata()?.len();
        file.seek(SeekFrom::Start(size.saturating_sub(SHOWN)))?;
        let mut bytes = Vec::new();
        file.take(SHOWN).read_to_end(&mut bytes)?;
        Ok(bytes)
    };
    decode(&read().unwrap_or_default())
}

/// Windows commands often write in the code page of the console.
fn decode(bytes: &[u8]) -> String {
    // The start may be in the middle of a character.
    let cut = bytes.iter().take(3).take_while(|b| **b & 0xC0 == 0x80);
    if let Ok(text) = std::str::from_utf8(&bytes[cut.count()..]) {
        return text.into();
    }
    // SAFETY: the buffers are live, and their lengths are given.
    unsafe {
        let flags = MULTI_BYTE_TO_WIDE_CHAR_FLAGS(0);
        let size = MultiByteToWideChar(CP_OEMCP, flags, bytes, None);
        let mut wide = vec![0; size.max(0) as usize];
        MultiByteToWideChar(CP_OEMCP, flags, bytes, Some(&mut wide));
        String::from_utf16_lossy(&wide)
    }
}

/// Whether a process of the command is still there.
pub(crate) fn runs(trace: &Trace, since: u64, job: &JobObjectHandle) -> Result<bool> {
    Ok(!roots(trace, since, job)?.is_empty())
}

/// Kills the processes of a command, and those they started.
pub(crate) fn kill(trace: &Trace, since: u64, job: &JobObjectHandle) -> Result<()> {
    let roots = roots(trace, since, job)?;
    // The agent only learns that the command failed, and may look here for why.
    if let Ok(mut file) = std::fs::OpenOptions::new().append(true).open(&trace.output) {
        let _ = file.write_all(b"\n[stopped by the user]\n");
    }
    let mut doomed: HashSet<u32> = roots.into_iter().collect();
    let processes = processes()?;
    loop {
        let before = doomed.len();
        for (id, parent) in &processes {
            if doomed.contains(parent) && belongs(*id, job) {
                doomed.insert(*id);
            }
        }
        if doomed.len() == before {
            break;
        }
    }
    for id in doomed {
        // SAFETY: the handle is closed once, after its last use.
        unsafe {
            if let Ok(process) = OpenProcess(PROCESS_TERMINATE, false, id) {
                let _ = TerminateProcess(process, 1);
                let _ = CloseHandle(process);
            }
        }
    }
    Ok(())
}

/// The processes that make a command.
fn roots(trace: &Trace, since: u64, job: &JobObjectHandle) -> Result<Vec<u32>> {
    match trace.process {
        Some(id) => Ok(Vec::from_iter(
            (is_alive(id) && belongs(id, job)).then_some(id),
        )),
        None => writers(&trace.output, since, job),
    }
}

/// A process that is over can still be opened while another one watches it.
fn is_alive(id: u32) -> bool {
    let mut code = 0;
    // SAFETY: the handle is closed once, after its last use.
    unsafe {
        let Ok(process) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, id) else {
            return false;
        };
        let known = GetExitCodeProcess(process, &mut code);
        let _ = CloseHandle(process);
        known.is_ok() && code == STILL_ACTIVE.0 as u32
    }
}

/// The processes of the agent that have the file open. Those older than the
/// command are not part of it: the agent itself may read the file.
fn writers(output: &Path, since: u64, job: &JobObjectHandle) -> Result<Vec<u32>> {
    Ok(users(output)?
        .into_iter()
        .filter(|(id, started)| *started >= since && belongs(*id, job))
        .map(|(id, _)| id)
        .collect())
}

/// The processes that have a file open, and when each started.
fn users(path: &Path) -> Result<Vec<(u32, u64)>> {
    let path: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
    let mut key = [0u16; CCH_RM_SESSION_KEY as usize + 1];
    let mut session = 0;
    // SAFETY: every pointer is to a live buffer of the size that is given, and
    // the session is ended before returning.
    unsafe {
        let status = RmStartSession(&mut session, None, PWSTR(key.as_mut_ptr()));
        if status != ERROR_SUCCESS {
            bail!("cannot ask who uses a file: {}", status.0);
        }
        let mut status = RmRegisterResources(session, Some(&[PCWSTR(path.as_ptr())]), None, None);
        let mut found = Vec::new();
        let mut room = 16;
        // The number can grow between two calls.
        while status == ERROR_SUCCESS {
            let (mut needed, mut count, mut reasons) = (0, room, 0);
            found = vec![RM_PROCESS_INFO::default(); room as usize];
            let list = Some(found.as_mut_ptr());
            status = RmGetList(session, &mut needed, &mut count, list, &mut reasons);
            if status == ERROR_MORE_DATA {
                room = needed + 16;
                status = ERROR_SUCCESS;
                continue;
            }
            found.truncate(count as usize);
            break;
        }
        let _ = RmEndSession(session);
        if status != ERROR_SUCCESS {
            bail!("cannot tell who uses a file: {}", status.0);
        }
        Ok(found
            .iter()
            .map(|info| {
                let process = info.Process;
                (process.dwProcessId, unix_millis(process.ProcessStartTime))
            })
            .collect())
    }
}

fn unix_millis(time: FILETIME) -> u64 {
    let ticks = (u64::from(time.dwHighDateTime) << 32) | u64::from(time.dwLowDateTime);
    (ticks / 10_000).saturating_sub(11_644_473_600_000)
}

fn belongs(id: u32, job: &JobObjectHandle) -> bool {
    let mut inside = BOOL(0);
    // SAFETY: both handles are open during the call.
    unsafe {
        let Ok(process) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, id) else {
            return false;
        };
        let job = HANDLE(job.as_handle().as_raw_handle());
        let known = IsProcessInJob(process, Some(job), &mut inside);
        let _ = CloseHandle(process);
        known.is_ok() && inside.as_bool()
    }
}

/// Every process with its parent.
fn processes() -> Result<Vec<(u32, u32)>> {
    let mut found = Vec::new();
    // SAFETY: the size tells which version of the structure this is, and the
    // handle is closed once.
    unsafe {
        let list = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)?;
        let mut entry = PROCESSENTRY32W {
            dwSize: size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        let mut next = Process32FirstW(list, &mut entry);
        while next.is_ok() {
            found.push((entry.th32ProcessID, entry.th32ParentProcessID));
            next = Process32NextW(list, &mut entry);
        }
        let _ = CloseHandle(list);
    }
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn output_is_read_in_utf8_or_as_the_console_writes() {
        assert_eq!(decode("été".as_bytes()), "été");
        assert_eq!(decode(&"été".as_bytes()[1..]), "té");
        assert!(!decode(b"r\x82ponse").contains('\u{FFFD}'));
    }
}
