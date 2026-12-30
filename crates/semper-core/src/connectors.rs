//! MCP servers that every agent gets: programs or addresses that offer tools.
//! They are kept without their secrets, which stay in the vault of Windows.

use std::{
    collections::BTreeMap,
    path::{Path, PathBuf},
    process::Stdio,
    sync::Arc,
    time::Duration,
};

use agent_client_protocol::v1::schema::{
    EnvVariable, HttpHeader, McpServer, McpServerHttp, McpServerStdio,
};
use anyhow::{Context, Result, anyhow, bail};
use process_wrap::tokio::CommandWrap;
use rmcp::transport::{
    Transport,
    auth::AuthError,
    streamable_http_client::{StreamableHttpClient, StreamableHttpError},
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader},
    task::JoinSet,
    time::timeout,
};

use crate::{
    accounts::{self, Accounts, Link, SignInPages},
    brain::Brain,
    session::mcp_server,
    skills::slug,
    tools::{self, Host},
    vault,
};

const FILE: &str = "servers.json";
const PROTOCOL: &str = "2025-06-18";
/// Some programs download themselves the first time.
const TRY_PROGRAM: Duration = Duration::from_secs(90);
/// To open a conversation without those that keep it waiting.
const ANSWER: Duration = Duration::from_secs(15);
const TRY_ADDRESS: Duration = Duration::from_secs(40);
/// Agents make the names of the tools from it, and those have a limit.
pub(crate) const LONGEST_NAME: usize = 30;
const MOST_PAGES: usize = 20;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Reach {
    Program { command: String, args: Vec<String> },
    Address { url: String },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Connector {
    pub name: String,
    pub on: bool,
    pub reach: Reach,
    /// Names of the variables of the program, or of the headers of the address.
    pub secrets: Vec<String>,
    /// The user signed in to it, see `accounts`.
    #[serde(default)]
    pub account: bool,
}

impl Connector {
    fn kept(self) -> ConnectorDraft {
        ConnectorDraft {
            name: self.name,
            reach: self.reach,
            secrets: self.secrets.into_iter().map(|it| (it, None)).collect(),
            account: self.account,
        }
    }
}

/// As the user writes it. A secret without a value is the one already kept.
#[derive(Debug, Clone, Deserialize)]
pub struct ConnectorDraft {
    pub name: String,
    pub reach: Reach,
    pub secrets: BTreeMap<String, Option<String>>,
    /// Uses the account the user signed in to.
    #[serde(default)]
    pub account: bool,
}

/// What an agent gets for one session.
#[derive(Default)]
pub(crate) struct Given {
    pub servers: Vec<McpServer>,
    /// Names of those that cannot be used: a program, a secret or an account is no
    /// longer there. The agent starts without them.
    pub missing: Vec<String>,
    /// What links it to the servers with an account.
    pub hosts: Vec<Host>,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct OfferedTool {
    pub name: String,
    pub description: String,
}

/// Never one of the folder an agent works in: a name is looked for among the
/// installed programs only.
pub(crate) fn program(command: &str) -> Result<PathBuf> {
    let path = Path::new(command);
    if path.is_absolute() && path.is_file() {
        return Ok(path.into());
    }
    if command.is_empty() || command.contains(['/', '\\', ':']) {
        bail!("program_missing");
    }
    which::which(command).ok().context("program_missing")
}

fn check(draft: &ConnectorDraft) -> Result<()> {
    let name = &draft.name;
    if name.is_empty() || slug(name) != *name || name.len() > LONGEST_NAME {
        bail!("bad_name");
    }
    // What the tools of SEMPER may do without asking must stay theirs.
    if name.starts_with("semper") {
        bail!("name_taken");
    }
    match &draft.reach {
        Reach::Program { command, args } => {
            program(command)?;
            if args.iter().any(|arg| arg.contains('\0')) {
                bail!("bad_command");
            }
        }
        Reach::Address { url } => {
            let web = url.starts_with("https://") || url.starts_with("http://");
            if !web
                || !crate::accounts::is_page(url)
                || url.contains(|c: char| c.is_whitespace() || c.is_control())
            {
                bail!("bad_address");
            }
        }
    }
    for (name, value) in &draft.secrets {
        let good = |c: char| c.is_ascii_alphanumeric() || c == '_' || c == '-';
        if name.is_empty() || !name.chars().all(good) {
            bail!("bad_secret");
        }
        let value = value.as_deref().unwrap_or_default();
        if value.contains(char::is_control) {
            bail!("bad_secret");
        }
    }
    Ok(())
}

impl Brain {
    pub fn connectors(&self) -> Result<Vec<Connector>> {
        let text = self.read(FILE)?;
        if text.trim().is_empty() {
            return Ok(Vec::new());
        }
        serde_json::from_str(&text).with_context(|| format!("invalid {FILE}"))
    }

    fn write_connectors(&self, connectors: &[Connector]) -> Result<()> {
        self.write(FILE, &serde_json::to_string_pretty(connectors)?)
    }

    /// Another copy of SEMPER has its own.
    fn secret(&self, connector: &str, name: &str) -> Result<String> {
        let folder = self.folder()?.display();
        Ok(format!("Semper {folder} {connector} {name}"))
    }

    fn values(&self, draft: &ConnectorDraft) -> Result<Vec<(String, String)>> {
        let secrets = draft.secrets.iter().map(|(name, value)| {
            let value = match value {
                Some(value) => value.clone(),
                None => vault::read(&self.secret(&draft.name, name)?)?,
            };
            Ok((name.clone(), value))
        });
        secrets.collect()
    }

    /// `replaces`: the name of the one being changed, which stays the same.
    pub fn save_connector(&self, draft: &ConnectorDraft, replaces: bool) -> Result<()> {
        check(draft)?;
        let mut connectors = self.connectors()?;
        let old = connectors.iter().position(|item| item.name == draft.name);
        if old.is_some() != replaces {
            bail!(if replaces {
                "no_connector"
            } else {
                "name_taken"
            });
        }
        // Fails before anything changes if one is missing.
        for (name, value) in self.values(draft)? {
            vault::keep(&self.secret(&draft.name, &name)?, &value)?;
        }
        // The access was given for that address.
        let same = old.is_some_and(|at| connectors[at].reach == draft.reach);
        let account = same && old.is_some_and(|at| connectors[at].account);
        if !account {
            self.accounts.forget(&self.account_of(&draft.name)?);
        }
        let connector = Connector {
            account,
            name: draft.name.clone(),
            on: old.is_none_or(|at| connectors[at].on),
            reach: draft.reach.clone(),
            secrets: draft.secrets.keys().cloned().collect(),
        };
        let gone = old.map(|at| connectors.remove(at));
        connectors.push(connector);
        connectors.sort_by(|a, b| a.name.cmp(&b.name));
        self.write_connectors(&connectors)?;
        for name in gone.into_iter().flat_map(|gone| gone.secrets) {
            if !draft.secrets.contains_key(&name) {
                vault::forget(&self.secret(&draft.name, &name)?);
            }
        }
        Ok(())
    }

    pub fn set_connector(&self, name: &str, on: bool) -> Result<()> {
        let mut connectors = self.connectors()?;
        let connector = connectors.iter_mut().find(|item| item.name == name);
        connector.context("no_connector")?.on = on;
        self.write_connectors(&connectors)
    }

    pub fn delete_connector(&self, name: &str) -> Result<()> {
        let mut connectors = self.connectors()?;
        let at = connectors.iter().position(|item| item.name == name);
        let gone = connectors.remove(at.context("no_connector")?);
        self.write_connectors(&connectors)?;
        for secret in &gone.secrets {
            vault::forget(&self.secret(name, secret)?);
        }
        self.accounts.forget(&self.account_of(name)?);
        Ok(())
    }

    /// No header has a space in its name.
    fn account_of(&self, name: &str) -> Result<String> {
        self.secret(name, "its account")
    }

    /// Lets the user sign in to the service of a server, in their browser. `app` is
    /// the name shown there.
    pub async fn sign_in(
        &self,
        name: &str,
        app: &str,
        pages: &SignInPages,
        open: impl FnOnce(&str) -> Result<()>,
    ) -> Result<()> {
        let connectors = self.connectors()?;
        let found = connectors.into_iter().find(|item| item.name == name);
        let Reach::Address { url } = found.context("no_connector")?.reach else {
            bail!("sign_in_none");
        };
        let account = self.account_of(name)?;
        let signed = self.accounts.sign_in(&account, &url, app, pages, open);
        signed.await?;
        let kept = self.set_account(name, Some(&url));
        if kept.is_err() {
            self.accounts.forget(&account);
        }
        kept
    }

    pub fn stop_sign_in(&self) {
        self.accounts.stop();
    }

    pub fn sign_out(&self, name: &str) -> Result<()> {
        self.accounts.forget(&self.account_of(name)?);
        self.set_account(name, None)
    }

    /// `at`: the address it is for. It may have changed meanwhile.
    fn set_account(&self, name: &str, at: Option<&str>) -> Result<()> {
        let mut connectors = self.connectors()?;
        let connector = connectors.iter_mut().find(|item| item.name == name);
        let connector = connector.context("no_connector")?;
        let same = |at: &str| matches!(&connector.reach, Reach::Address { url } if url == at);
        if !at.is_none_or(same) {
            bail!("account_missing");
        }
        connector.account = at.is_some();
        self.write_connectors(&connectors)
    }

    /// To a server with an account.
    pub(crate) async fn link(&self, draft: &ConnectorDraft) -> Result<Link<accounts::Client>> {
        let Reach::Address { url } = &draft.reach else {
            bail!("account_missing");
        };
        let account = self.account_of(&draft.name)?;
        let client = self.accounts.client(&account, url).await?;
        accounts::link(url, &self.values(draft)?, client)
    }

    /// Connects to it and asks for its tools. Its program runs meanwhile.
    pub async fn try_connector(&self, draft: &ConnectorDraft) -> Result<Vec<OfferedTool>> {
        check(draft)?;
        let secrets = self.values(draft)?;
        match &draft.reach {
            Reach::Program { command, args } => try_program(command, args, secrets).await,
            Reach::Address { url } => {
                let trial = async {
                    match draft.account {
                        true => try_address(self.link(draft).await?).await,
                        false => try_address(accounts::plain_link(url, &secrets)?).await,
                    }
                };
                timeout(TRY_ADDRESS, trial)
                    .await
                    .ok()
                    .context("server_silent")?
            }
        }
    }

    /// Those in use. `bridge` is the program that links an agent to SEMPER.
    pub(crate) fn given_connectors(self: &Arc<Self>, bridge: Option<&Path>) -> Given {
        let mut given = Given::default();
        let Ok(connectors) = self.connectors() else {
            given.missing.push(FILE.into());
            return given;
        };
        for connector in connectors.into_iter().filter(|item| item.on) {
            let draft = connector.kept();
            // The file may have been changed by hand.
            let server = check(&draft).and_then(|()| match draft.account {
                true => {
                    let (host, server) = self.relayed(&draft, bridge)?;
                    given.hosts.push(host);
                    Ok(server)
                }
                false => self.given(&draft),
            });
            match server {
                Ok(server) => given.servers.push(server),
                Err(_) => given.missing.push(draft.name),
            }
        }
        given
    }

    /// The agent never sees the key of an account, and does not have to renew it.
    fn relayed(
        self: &Arc<Self>,
        draft: &ConnectorDraft,
        bridge: Option<&Path>,
    ) -> Result<(Host, McpServer)> {
        let Reach::Address { url } = &draft.reach else {
            bail!("account_missing");
        };
        if !Accounts::has(&self.account_of(&draft.name)?, url) {
            bail!("account_missing");
        }
        let bridge = bridge.context("no bridge")?;
        let (host, server) = tools::relay(self.clone(), draft.clone(), bridge.into())?;
        Ok((host, mcp_server(&server)))
    }

    fn given(&self, draft: &ConnectorDraft) -> Result<McpServer> {
        let secrets = self.values(draft)?.into_iter();
        Ok(match &draft.reach {
            Reach::Program { command, args } => McpServer::Stdio(
                McpServerStdio::new(&draft.name, program(command)?)
                    .args(args.clone())
                    .env(secrets.map(|(n, v)| EnvVariable::new(n, v)).collect()),
            ),
            Reach::Address { url } => McpServer::Http(
                McpServerHttp::new(&draft.name, url)
                    .headers(secrets.map(|(n, v)| HttpHeader::new(n, v)).collect()),
            ),
        })
    }
}

pub(crate) fn name(server: &McpServer) -> &str {
    match server {
        McpServer::Stdio(server) => &server.name,
        McpServer::Http(server) => &server.name,
        _ => "",
    }
}

/// Those that do not answer, asked all at once.
pub(crate) async fn silent(brain: &Arc<Brain>, given: &[McpServer]) -> Vec<String> {
    let mut trials = JoinSet::new();
    for connector in brain.connectors().unwrap_or_default() {
        if given.iter().any(|server| name(server) == connector.name) {
            let brain = brain.clone();
            trials.spawn(async move {
                let draft = connector.kept();
                let trial = timeout(ANSWER, brain.try_connector(&draft)).await;
                (!matches!(trial, Ok(Ok(_)))).then_some(draft.name)
            });
        }
    }
    let mut silent: Vec<String> = trials.join_all().await.into_iter().flatten().collect();
    silent.sort();
    silent
}

fn request(id: u64, method: &str, params: Value) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "method": method, "params": params })
}

fn hello() -> Value {
    json!({
        "protocolVersion": PROTOCOL,
        "capabilities": {},
        "clientInfo": { "name": "semper", "version": env!("CARGO_PKG_VERSION") },
    })
}

/// Said after the greetings, without any answer.
fn ready() -> Value {
    json!({ "jsonrpc": "2.0", "method": "notifications/initialized" })
}

/// The answer to a request, among the lines of a server.
fn answer(line: &str, id: u64) -> Option<Result<Value>> {
    let mut message: Value = serde_json::from_str(line).ok()?;
    if message["id"] != id || message.get("method").is_some() {
        return None;
    }
    Some(match message.get("error") {
        Some(error) => Err(anyhow!("{}", error["message"].as_str().unwrap_or("error"))),
        None => Ok(message["result"].take()),
    })
}

/// Adds a page of tools, and returns where the next one starts.
fn collect(tools: &mut Vec<OfferedTool>, page: &Value) -> Option<String> {
    let list = page["tools"].as_array().into_iter().flatten();
    tools.extend(list.filter_map(|tool| {
        Some(OfferedTool {
            name: tool["name"].as_str()?.into(),
            description: tool["description"].as_str().unwrap_or_default().into(),
        })
    }));
    page["nextCursor"].as_str().map(Into::into)
}

fn from(cursor: Option<String>) -> Value {
    cursor.map_or(json!({}), |cursor| json!({ "cursor": cursor }))
}

async fn try_program(
    command: &str,
    args: &[String],
    secrets: Vec<(String, String)>,
) -> Result<Vec<OfferedTool>> {
    let path = program(command)?;
    let mut command = CommandWrap::with_new(&path, |command| {
        command
            .args(args)
            .current_dir(std::env::temp_dir())
            .envs(secrets)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
    });
    // Nothing of it is left once this returns, or is dropped.
    crate::process::hold(&mut command);
    let mut child = command.spawn().context("cannot start the program")?;
    let mut input = child.stdin().take().context("no stdin")?;
    let mut lines = BufReader::new(child.stdout().take().context("no stdout")?).lines();
    let mut errors = child.stderr().take().context("no stderr")?;
    let complaints = tokio::spawn(async move {
        let mut last = Vec::new();
        let mut some = [0; 4096];
        while let Ok(count @ 1..) = errors.read(&mut some).await {
            last.extend_from_slice(&some[..count]);
            last.drain(..last.len().saturating_sub(2000));
        }
        String::from_utf8_lossy(&last).trim().to_string()
    });
    let talk = async {
        let mut ask = async |id: u64, method: &str, params: Value| -> Result<Value> {
            let mut text = format!("{}\n", request(id, method, params));
            if id == 2 {
                text = format!("{}\n{text}", ready());
            }
            input.write_all(text.as_bytes()).await?;
            input.flush().await?;
            loop {
                let line = lines.next_line().await?.context("server_ended")?;
                if let Some(answer) = answer(&line, id) {
                    return answer;
                }
            }
        };
        ask(1, "initialize", hello()).await?;
        let mut tools = Vec::new();
        let mut cursor = None;
        for page in 0..MOST_PAGES as u64 {
            cursor = collect(
                &mut tools,
                &ask(page + 2, "tools/list", from(cursor)).await?,
            );
            if cursor.is_none() {
                break;
            }
        }
        anyhow::Ok(tools)
    };
    let result = timeout(TRY_PROGRAM, talk).await;
    let _ = child.start_kill();
    let _ = timeout(Duration::from_secs(5), child.wait()).await;
    match result {
        Ok(Ok(tools)) => Ok(tools),
        Ok(Err(error)) => {
            // Its own words say why, most of the time.
            let said = timeout(Duration::from_secs(2), complaints).await;
            let said = said.ok().and_then(Result::ok).unwrap_or_default();
            bail!("{error:#}\n{said}")
        }
        Err(_) => bail!("server_silent"),
    }
}

/// Why a message did not reach a server, in one of our words when there is one.
pub(crate) fn trouble<E: std::error::Error + Send + Sync + 'static>(
    error: &StreamableHttpError<E>,
) -> anyhow::Error {
    let status = match error {
        StreamableHttpError::AuthRequired(_) | StreamableHttpError::InsufficientScope(_) => {
            return anyhow!("server_refuses");
        }
        StreamableHttpError::Auth(AuthError::AuthorizationRequired) => {
            return anyhow!("account_missing");
        }
        StreamableHttpError::HttpStatus(error) => Some(error.status),
        StreamableHttpError::UnexpectedServerResponse(text) => {
            // `HTTP 401 Unauthorized: …`
            let mut words = text.split([' ', ':']);
            words.find_map(|word| word.parse().ok())
        }
        _ => None,
    };
    match status {
        Some(401 | 403) => anyhow!("server_refuses"),
        Some(status @ 300..) => anyhow!("server_status {status}"),
        _ => {
            let mut why = error.to_string();
            let mut source = std::error::Error::source(error);
            while let Some(next) = source {
                why = next.to_string();
                source = next.source();
            }
            anyhow!("server_unreachable\n{why}")
        }
    }
}

async fn try_address<C: StreamableHttpClient>(mut link: Link<C>) -> Result<Vec<OfferedTool>> {
    let mut ask = async |id: u64, method: &str, params: Value| -> Result<Value> {
        let message = serde_json::from_value(request(id, method, params))?;
        let sent = link.send(message);
        sent.await.map_err(|error| trouble(&error))?;
        while let Some(message) = link.receive().await {
            if let Some(answer) = answer(&serde_json::to_string(&message)?, id) {
                if id == 1 {
                    // Nobody answers to it.
                    let sent = link.send(serde_json::from_value(ready())?);
                    sent.await.map_err(|error| trouble(&error))?;
                }
                return answer;
            }
        }
        bail!("server_silent")
    };
    ask(1, "initialize", hello()).await?;
    let mut tools = Vec::new();
    let mut cursor = None;
    for page in 0..MOST_PAGES as u64 {
        let answer = ask(page + 2, "tools/list", from(cursor)).await?;
        cursor = collect(&mut tools, &answer);
        if cursor.is_none() {
            break;
        }
    }
    // Ends the session there too.
    let _ = timeout(Duration::from_secs(2), link.close()).await;
    Ok(tools)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn draft(name: &str, url: &str) -> ConnectorDraft {
        ConnectorDraft {
            name: name.into(),
            reach: Reach::Address { url: url.into() },
            secrets: BTreeMap::new(),
            account: false,
        }
    }

    #[test]
    fn only_safe_servers_are_accepted() {
        for url in [
            "https://a.b/mcp",
            "http://localhost:8/mcp",
            "http://[::1]:8",
            "http://127.0.0.1",
        ] {
            check(&draft("a", url)).unwrap();
        }
        for url in [
            "http://a.b",
            "http://localhost.evil.com/",
            "http://localhost@evil.com",
            "http://localhost:80@evil.com/mcp",
            "ftp://a",
            "https://a b",
        ] {
            assert!(check(&draft("a", url)).is_err(), "{url}");
        }
        for name in ["", "A", "a b", "semper", "semper-2", &"a".repeat(31)] {
            assert!(check(&draft(name, "https://a.b")).is_err(), "{name}");
        }
        for command in ["./a.exe", "a/b", r"..\a", "no-such-program-at-all", ""] {
            assert!(program(command).is_err(), "{command}");
        }
        let mut wrong = draft("a", "https://a.b");
        wrong.secrets.insert("X".into(), Some("a\nurl = b".into()));
        assert!(check(&wrong).is_err());
    }

    #[test]
    fn secrets_stay_out_of_the_files() {
        let folder = std::env::temp_dir().join(format!("semper-connect-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        let brain = Arc::new(Brain::new(folder.clone()));
        let mut wanted = draft("notes", "https://a.b/mcp");
        wanted.secrets.insert("Key".into(), Some("hidden".into()));
        assert!(brain.save_connector(&wanted, true).is_err());
        brain.save_connector(&wanted, false).unwrap();
        assert!(brain.save_connector(&wanted, false).is_err());
        let file = std::fs::read_to_string(folder.join(FILE)).unwrap();
        assert!(file.contains("Key") && !file.contains("hidden"));

        // Changed without writing the secret again.
        wanted.secrets.insert("Key".into(), None);
        brain.save_connector(&wanted, true).unwrap();
        let given = brain.given_connectors(None);
        assert!(format!("{:?}", given.servers).contains("hidden") && given.missing.is_empty());
        let key = brain.secret("notes", "Key").unwrap();
        wanted.secrets.clear();
        brain.save_connector(&wanted, true).unwrap();
        assert!(vault::read(&key).is_err());

        wanted.secrets.insert("Key".into(), Some("hidden".into()));
        brain.save_connector(&wanted, true).unwrap();
        vault::forget(&key);
        assert_eq!(brain.given_connectors(None).missing, ["notes"]);
        brain.set_connector("notes", false).unwrap();
        let given = brain.given_connectors(None);
        assert!(given.servers.is_empty() && given.missing.is_empty());
        brain.delete_connector("notes").unwrap();
        assert!(brain.connectors().unwrap().is_empty());
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
