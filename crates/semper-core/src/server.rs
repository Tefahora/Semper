//! Development servers of a project, described in `.claude/launch.json`: a
//! file that projects already have, and that is only a list of commands.

use std::{
    collections::{BTreeMap, HashMap, VecDeque},
    path::{Path, PathBuf},
    process::Stdio,
    sync::{Arc, Mutex, MutexGuard},
    time::Duration,
};

use anyhow::{Context, Result, anyhow, bail};
use process_wrap::tokio::{ChildWrapper, CommandWrap};
use serde::{Deserialize, Serialize};
use tokio::{
    io::{AsyncBufReadExt, AsyncRead, BufReader},
    net::{TcpListener, TcpStream},
    time::{Instant, sleep, timeout},
};

use crate::store::folder_key;

pub const LAUNCH_FILE: &str = ".claude/launch.json";
const START_TIMEOUT: Duration = Duration::from_secs(90);
const KILL_TIMEOUT: Duration = Duration::from_secs(5);
const MAX_LINES: usize = 1000;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerConfig {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    runtime_executable: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    runtime_args: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    program: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    args: Vec<String>,
    #[serde(default = "default_port")]
    port: u16,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    cwd: Option<String>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    env: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    auto_port: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
}

fn default_port() -> u16 {
    3000
}

impl ServerConfig {
    /// The program and its arguments. `None` for a server someone else runs.
    fn words(&self) -> Option<Vec<&str>> {
        let words: Vec<&str> = self
            .runtime_executable
            .iter()
            .chain(&self.runtime_args)
            .chain(&self.program)
            .chain(&self.args)
            .map(String::as_str)
            .collect();
        let starts = self.runtime_executable.is_some() || self.program.is_some();
        match (
            starts,
            self.program.is_some() && self.runtime_executable.is_none(),
        ) {
            (false, _) => None,
            // A program alone is a Node script.
            (true, true) => Some([vec!["node"], words].concat()),
            (true, false) => Some(words),
        }
    }

    /// What will run, for the user.
    pub fn command_line(&self) -> Option<String> {
        self.words().map(|words| words.join(" "))
    }

    /// All that starting it does, for the user: also the variables, the folder and the page.
    pub fn shown(&self) -> Option<String> {
        let variables = self
            .env
            .iter()
            .map(|(name, value)| format!("{name}={value}"));
        let words = self.words().unwrap_or_default();
        let mut line = variables
            .chain(words.into_iter().map(str::to_string))
            .collect::<Vec<_>>()
            .join(" ");
        if let Some(cwd) = &self.cwd {
            line = format!("cd {cwd} && {line}");
        }
        if let Some(url) = &self.url {
            line = format!("{line} {url}");
        }
        let line = line.trim();
        (!line.is_empty()).then(|| line.to_string())
    }

    fn address(&self, port: u16) -> String {
        match &self.url {
            Some(url) => url.clone(),
            None => format!("http://localhost:{port}"),
        }
    }
}

/// The servers a project describes. Empty without a file.
pub fn server_configs(folder: &Path) -> Result<Vec<ServerConfig>> {
    #[derive(Deserialize)]
    struct Launch {
        #[serde(default)]
        configurations: Vec<ServerConfig>,
    }
    let path = folder.join(LAUNCH_FILE);
    let text = match std::fs::read_to_string(&path) {
        Ok(text) => text,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(error).context(format!("cannot read {LAUNCH_FILE}")),
    };
    let launch: Launch = serde_json::from_str(text.trim_start_matches('\u{feff}'))
        .with_context(|| format!("invalid {LAUNCH_FILE}"))?;
    Ok(launch.configurations)
}

struct Running {
    conversation: i64,
    url: String,
    port: u16,
    child: tokio::sync::Mutex<Box<dyn ChildWrapper>>,
    lines: Arc<Mutex<VecDeque<String>>>,
}

type Key = (String, String);

/// Running servers. Dropping it ends them all.
pub struct Servers {
    running: Arc<Mutex<HashMap<Key, Arc<Running>>>>,
    changed: Arc<dyn Fn(i64) + Send + Sync>,
}

impl Servers {
    /// `changed` receives the conversation whose server has ended.
    pub fn new(changed: impl Fn(i64) + Send + Sync + 'static) -> Self {
        Self {
            running: Default::default(),
            changed: Arc::new(changed),
        }
    }

    /// Starts a server, or finds the one that already runs. Returns its address
    /// once it answers.
    pub async fn start(
        &self,
        conversation: i64,
        folder: &Path,
        config: &ServerConfig,
    ) -> Result<String> {
        let Some(words) = config.words() else {
            return Ok(config.address(config.port));
        };
        let key = key(folder, &config.name);
        let known = lock(&self.running).get(&key).cloned();
        let server = match known {
            Some(server) => server,
            None => self.launch(conversation, folder, config, &words).await?,
        };
        let end = Instant::now() + START_TIMEOUT;
        loop {
            if answers(server.port).await {
                return Ok(server.url.clone());
            }
            let ended = server.child.lock().await.try_wait()?.is_some();
            if ended {
                // Its last words may still be on their way.
                sleep(Duration::from_millis(200)).await;
                lock(&self.running).remove(&key);
                bail!("the server stopped:\n{}", last(&server.lines, 40));
            }
            if Instant::now() > end {
                let said = last(&server.lines, 40);
                self.stop(folder, &config.name).await?;
                bail!("nothing answers on port {}:\n{said}", server.port);
            }
            sleep(Duration::from_millis(150)).await;
        }
    }

    async fn launch(
        &self,
        conversation: i64,
        folder: &Path,
        config: &ServerConfig,
        words: &[&str],
    ) -> Result<Arc<Running>> {
        let mut port = config.port;
        if answers(port).await {
            if config.auto_port != Some(true) {
                bail!(
                    "port {port} is already used by a program that Semper did not start. \
                     Open its address, or set \"autoPort\": true in {LAUNCH_FILE} if this \
                     server reads the PORT variable"
                );
            }
            port = TcpListener::bind("127.0.0.1:0").await?.local_addr()?.port();
        }
        let place = match &config.cwd {
            Some(cwd) => folder.join(cwd),
            None => folder.to_path_buf(),
        };
        // `npm` is a script here, which Windows does not find by itself.
        let program: PathBuf = which::which_in(words[0], std::env::var_os("PATH"), &place)
            .with_context(|| format!("{} was not found", words[0]))?;
        let mut command = CommandWrap::with_new(&program, |command| {
            command
                .args(&words[1..])
                .current_dir(&place)
                .env("PORT", port.to_string())
                .envs(&config.env)
                .stdin(Stdio::null())
                .stdout(Stdio::piped())
                .stderr(Stdio::piped());
        });
        crate::process::hold(&mut command);
        let mut child = command
            .spawn()
            .with_context(|| format!("cannot start {}", program.display()))?;
        let lines = Arc::new(Mutex::new(VecDeque::new()));
        if let Some(output) = child.stdout().take() {
            follow(output, lines.clone());
        }
        if let Some(output) = child.stderr().take() {
            follow(output, lines.clone());
        }
        let server = Arc::new(Running {
            conversation,
            url: config.address(port),
            port,
            child: tokio::sync::Mutex::new(child),
            lines,
        });
        let key = key(folder, &config.name);
        lock(&self.running).insert(key.clone(), server.clone());

        let (running, changed) = (Arc::downgrade(&self.running), self.changed.clone());
        let watched = Arc::downgrade(&server);
        tokio::spawn(async move {
            loop {
                sleep(Duration::from_millis(500)).await;
                let Some(server) = watched.upgrade() else {
                    return;
                };
                if matches!(server.child.lock().await.try_wait(), Ok(None)) {
                    continue;
                }
                if let Some(running) = running.upgrade() {
                    let mut running = lock(&running);
                    if running
                        .get(&key)
                        .is_some_and(|now| Arc::ptr_eq(now, &server))
                    {
                        running.remove(&key);
                    }
                }
                changed(server.conversation);
                return;
            }
        });
        Ok(server)
    }

    /// Names of the servers that run in a folder.
    pub fn running(&self, folder: &Path) -> Vec<String> {
        let folder = folder_key(&folder.to_string_lossy());
        let running = lock(&self.running);
        let mut names: Vec<String> = running
            .keys()
            .filter(|(place, _)| *place == folder)
            .map(|(_, name)| name.clone())
            .collect();
        names.sort();
        names
    }

    /// The latest output of a running server.
    pub fn logs(&self, folder: &Path, name: &str, count: usize) -> Result<String> {
        let running = lock(&self.running);
        let server = running
            .get(&key(folder, name))
            .ok_or_else(|| anyhow!("{name} is not running"))?;
        Ok(last(&server.lines, count))
    }

    /// Returns once nothing it started is left.
    pub async fn stop(&self, folder: &Path, name: &str) -> Result<()> {
        let server = lock(&self.running).remove(&key(folder, name));
        match server {
            Some(server) => end(&server).await,
            None => Ok(()),
        }
    }

    pub async fn stop_conversation(&self, id: i64) -> Result<()> {
        let servers: Vec<_> = lock(&self.running)
            .extract_if(|_, server| server.conversation == id)
            .collect();
        for (_, server) in servers {
            end(&server).await?;
        }
        Ok(())
    }
}

async fn end(server: &Running) -> Result<()> {
    let mut child = server.child.lock().await;
    child.start_kill().context("cannot stop the server")?;
    timeout(KILL_TIMEOUT, child.wait())
        .await
        .context("the server is still running")??;
    Ok(())
}

fn key(folder: &Path, name: &str) -> Key {
    (folder_key(&folder.to_string_lossy()), name.into())
}

/// Node listens on one of the two, depending on its version.
async fn answers(port: u16) -> bool {
    for host in ["127.0.0.1", "::1"] {
        let attempt = timeout(Duration::from_millis(300), TcpStream::connect((host, port)));
        if matches!(attempt.await, Ok(Ok(_))) {
            return true;
        }
    }
    false
}

fn follow(output: impl AsyncRead + Send + Unpin + 'static, lines: Arc<Mutex<VecDeque<String>>>) {
    tokio::spawn(async move {
        let mut output = BufReader::new(output);
        let mut line = Vec::new();
        while let Ok(1..) = output.read_until(b'\n', &mut line).await {
            let text = plain(String::from_utf8_lossy(&line).trim_end());
            line.clear();
            let mut lines = lock(&lines);
            if lines.len() == MAX_LINES {
                lines.pop_front();
            }
            lines.push_back(text);
        }
    });
}

/// Without terminal colours.
fn plain(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut chars = text.chars();
    while let Some(char) = chars.next() {
        if char != '\u{1b}' {
            out.push(char);
        } else if chars.next() == Some('[') {
            for char in chars.by_ref() {
                if ('@'..='~').contains(&char) {
                    break;
                }
            }
        }
    }
    out
}

fn last(lines: &Mutex<VecDeque<String>>, count: usize) -> String {
    let lines = lock(lines);
    let skipped = lines.len().saturating_sub(count);
    let kept: Vec<&str> = lines.iter().skip(skipped).map(String::as_str).collect();
    kept.join("\n")
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn starts_reuses_and_stops_servers() {
        let folder = std::env::temp_dir().join(format!("semper-server-{}", std::process::id()));
        std::fs::create_dir_all(folder.join(".claude")).unwrap();
        assert!(server_configs(&folder).unwrap().is_empty());
        let free = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let taken = free.local_addr().unwrap().port();
        std::fs::write(
            folder.join("server.js"),
            "console.log('\\x1b[32mhello\\x1b[0m'); require('http')
             .createServer((q, r) => r.end('ok')).listen(process.env.PORT, '127.0.0.1')",
        )
        .unwrap();
        std::fs::write(
            folder.join(LAUNCH_FILE),
            serde_json::json!({ "version": "0.0.1", "configurations": [
                { "name": "web", "runtimeExecutable": "node", "runtimeArgs": ["server.js"],
                  "port": taken, "autoPort": true },
                { "name": "strict", "program": "server.js", "port": taken },
                { "name": "broken", "runtimeExecutable": "node", "runtimeArgs": ["-e", "throw 7"],
                  "port": 1 },
                { "name": "other", "url": "http://localhost:5000" },
            ]})
            .to_string(),
        )
        .unwrap();
        let configs = server_configs(&folder).unwrap();
        assert_eq!(configs[0].command_line().unwrap(), "node server.js");
        assert_eq!(configs[1].command_line().unwrap(), "node server.js");
        assert_eq!(configs[3].command_line(), None);
        let whole = r#"{"name":"a","runtimeExecutable":"npm","runtimeArgs":["run","dev"],"cwd":"web","env":{"A":"1"},"url":"http://a.test"}"#;
        let whole: ServerConfig = serde_json::from_str(whole).unwrap();
        assert_eq!(
            whole.shown().unwrap(),
            "cd web && A=1 npm run dev http://a.test"
        );

        let servers = Servers::new(|_| {});
        let error = servers.start(1, &folder, &configs[1]).await.unwrap_err();
        assert!(error.to_string().contains("already used"), "{error}");
        let error = servers.start(1, &folder, &configs[2]).await.unwrap_err();
        assert!(error.to_string().contains("throw 7"), "{error}");
        let url = servers.start(1, &folder, &configs[0]).await.unwrap();
        let port: u16 = url.rsplit(':').next().unwrap().parse().unwrap();
        assert_ne!(port, taken);
        assert_eq!(servers.start(2, &folder, &configs[0]).await.unwrap(), url);
        assert_eq!(servers.logs(&folder, "web", 9).unwrap(), "hello");
        assert_eq!(servers.running(&folder), ["web"]);
        servers.stop_conversation(2).await.unwrap();
        assert!(answers(port).await);
        servers.stop_conversation(1).await.unwrap();
        assert!(!answers(port).await);
        assert!(servers.running(&folder).is_empty());
        let _ = std::fs::remove_dir_all(&folder);
    }
}
