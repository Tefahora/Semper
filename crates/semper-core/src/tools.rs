//! Tools that SEMPER offers to agents, as a local MCP server.
//!
//! The agent starts a small bridge (this same program, see `bridge`), which
//! connects to a named pipe made for one session. Every agent can do that:
//! ACP requires support for such servers.

use std::{
    collections::HashMap,
    path::PathBuf,
    pin::Pin,
    sync::{Arc, Mutex},
    task::Poll,
    time::Duration,
};

use anyhow::{Context, Result, bail};
use rmcp::transport::Transport;
use serde_json::{Value, json};
use tokio::{
    io::{
        AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader, ReadHalf, WriteHalf, copy, split,
    },
    net::windows::named_pipe::{ClientOptions, NamedPipeServer, ServerOptions},
    sync::mpsc,
    task::{JoinHandle, JoinSet},
    time::timeout,
};

use crate::{
    brain::Brain,
    connectors::{self, ConnectorDraft},
};

/// First argument of the program when it must act as the bridge.
pub const BRIDGE: &str = "--semper-tools";
const TOKEN: &str = "SEMPER_TOOLS_TOKEN";
const PROTOCOL: &str = "2025-06-18";
/// To say the key, for who starts with it.
const KEY: Duration = Duration::from_secs(5);

pub enum Content {
    Text(String),
    Image {
        mime: String,
        /// Base64.
        data: String,
    },
}

pub type Answer = Pin<Box<dyn Future<Output = Result<Vec<Content>>> + Send>>;

/// The tools themselves. They decide alone what needs the user's approval.
pub trait Toolbox: Send + Sync {
    /// Short: agents use it to tell servers apart.
    fn name(&self) -> &str;
    /// What the agent should know before using them.
    fn instructions(&self) -> &str;
    /// MCP descriptions of the tools.
    fn list(&self) -> Value;
    fn call(&self, conversation: i64, tool: String, arguments: Value) -> Answer;
}

/// Nothing but a name, for what comes on top.
pub struct NoTools(pub String);

impl Toolbox for NoTools {
    fn name(&self) -> &str {
        &self.0
    }

    fn instructions(&self) -> &str {
        ""
    }

    fn list(&self) -> Value {
        Value::Array(Vec::new())
    }

    fn call(&self, _: i64, tool: String, _: Value) -> Answer {
        Box::pin(async move { bail!("unknown tool {tool}") })
    }
}

/// How an agent starts the bridge.
#[derive(Debug, Clone)]
pub(crate) struct ToolServer {
    pub name: String,
    pub command: PathBuf,
    pub args: Vec<String>,
    pub env: Vec<(String, String)>,
    /// What to tell the agent before the instructions of the tools. Read when it
    /// connects, which it does only once its session opens.
    pub briefing: Arc<Mutex<Option<String>>>,
}

/// Dropping it closes the door.
pub(crate) struct Host(JoinHandle<()>);

impl Drop for Host {
    fn drop(&mut self) {
        self.0.abort();
    }
}

fn random() -> Result<String> {
    let mut bytes = [0; 16];
    getrandom::fill(&mut bytes).map_err(|error| anyhow::anyhow!("no randomness: {error}"))?;
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}

/// Offers `tools` to the agent of one conversation. `program` is what the
/// agent starts as the bridge.
pub(crate) fn host(
    tools: Arc<dyn Toolbox>,
    conversation: i64,
    program: PathBuf,
) -> Result<(Host, ToolServer)> {
    let briefing = Arc::new(Mutex::new(None));
    let (name, told) = (tools.name().to_string(), briefing.clone());
    let (host, mut server) = door(&name, program, move |lines, writer| {
        serve(lines, writer, tools.clone(), told.clone(), conversation)
    })?;
    server.briefing = briefing;
    Ok((host, server))
}

type Lines = tokio::io::Lines<BufReader<ReadHalf<NamedPipeServer>>>;
type Writer = WriteHalf<NamedPipeServer>;

/// Opens a door for the agent of one session, and calls `serve` for each who
/// comes with the key.
fn door<F>(
    name: &str,
    program: PathBuf,
    serve: impl Fn(Lines, Writer) -> F + Send + Sync + 'static,
) -> Result<(Host, ToolServer)>
where
    F: Future<Output = Result<()>> + Send + 'static,
{
    let pipe = format!(r"\\.\pipe\semper-{}", random()?);
    let token = random()?;
    // Fails if someone already made it. Other computers are refused by default.
    let mut next = ServerOptions::new()
        .first_pipe_instance(true)
        .create(&pipe)?;
    let server = ToolServer {
        name: name.into(),
        command: program,
        args: vec![BRIDGE.into(), pipe.clone()],
        env: vec![(TOKEN.into(), token.clone())],
        briefing: Arc::default(),
    };
    let serve = Arc::new(serve);
    let task = tokio::spawn(async move {
        // Dropped with the host: a call never outlives its session.
        let mut clients = JoinSet::new();
        while next.connect().await.is_ok() {
            let client = next;
            next = match ServerOptions::new().create(&pipe) {
                Ok(next) => next,
                Err(_) => return,
            };
            let (token, serve) = (token.clone(), serve.clone());
            clients.spawn(async move {
                let (reader, writer) = split(client);
                if let Ok(Ok(lines)) = timeout(KEY, known(reader, &token)).await {
                    let _ = serve(lines, writer).await;
                }
            });
        }
    });
    Ok((Host(task), server))
}

/// Fails for who does not have the key.
async fn known(reader: ReadHalf<NamedPipeServer>, token: &str) -> Result<Lines> {
    let mut reader = BufReader::new(reader);
    let mut given = vec![0; token.len() + 1];
    reader.read_exact(&mut given).await?;
    if given != format!("{token}\n").as_bytes() {
        bail!("wrong token");
    }
    Ok(reader.lines())
}

/// Links the agent of one session to a server where the user has an account.
/// The key of the account stays here.
pub(crate) fn relay(
    brain: Arc<Brain>,
    server: ConnectorDraft,
    program: PathBuf,
) -> Result<(Host, ToolServer)> {
    let name = server.name.clone();
    door(&name, program, move |lines, writer| {
        pass(brain.clone(), server.clone(), lines, writer)
    })
}

/// What to tell the agent when a message did not go through.
fn unanswered(name: &str, id: &Value, error: &str) -> Value {
    let message = match error.starts_with("account_missing") {
        true => format!(
            "The user has to sign in to {name} again, in the settings of SEMPER, page Tools."
        ),
        false => format!("{name} did not answer: {error}"),
    };
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32000, "message": message } })
}

async fn pass(
    brain: Arc<Brain>,
    server: ConnectorDraft,
    mut lines: Lines,
    mut writer: Writer,
) -> Result<()> {
    let name = &server.name;
    let mut link = brain
        .link(&server)
        .await
        .map_err(|error| format!("{error:#}"));
    let mut sent = JoinSet::<Option<Value>>::new();
    // The requests without an answer yet, by their id as JSON.
    let mut waiting = HashMap::new();
    loop {
        // Once closed, it still tells why to each request.
        let message = async {
            match &mut link {
                Ok(link) => link.receive().await,
                Err(_) => std::future::pending().await,
            }
        };
        let line = tokio::select! {
            line = lines.next_line() => match line? {
                Some(line) => line,
                None => return Ok(()),
            },
            Some(result) = sent.join_next() => {
                if let Ok(Some(answer)) = result
                    && waiting.remove(&answer["id"].to_string()).is_some()
                {
                    writer.write_all(format!("{answer}\n").as_bytes()).await?;
                }
                continue;
            }
            message = message => {
                match message {
                    Some(message) => {
                        let message = serde_json::to_value(&message)?;
                        if message.get("method").is_none() {
                            waiting.remove(&message["id"].to_string());
                        }
                        writer.write_all(format!("{message}\n").as_bytes()).await?;
                    }
                    None => {
                        // Those that failed tell why themselves.
                        while let Some(result) = sent.join_next().await {
                            if let Ok(Some(answer)) = result {
                                waiting.insert(answer["id"].to_string(), answer);
                            }
                        }
                        let error = "the connection is closed";
                        for (_, asked) in waiting.drain() {
                            let answer = match asked.get("error") {
                                Some(_) => asked,
                                None => unanswered(name, &asked["id"], error),
                            };
                            writer.write_all(format!("{answer}\n").as_bytes()).await?;
                        }
                        link = Err(error.into());
                    }
                }
                continue;
            }
        };
        let Ok(message) = serde_json::from_str::<Value>(&line) else {
            continue;
        };
        // An answer to the server has no method: nobody waits for what it gives.
        let id = message.get("method").and(message.get("id")).cloned();
        // Some ask first in a newer way, that old servers do not know.
        if link.is_err() && message["method"] == "initialize" {
            link = brain
                .link(&server)
                .await
                .map_err(|error| format!("{error:#}"));
        }
        let sending = match &mut link {
            Ok(link) => match serde_json::from_value(message) {
                Ok(message) => Ok(link.send(message)),
                Err(error) => Err(error.to_string()),
            },
            Err(error) => Err(error.clone()),
        };
        let mut sending = match sending {
            Ok(sending) => Box::pin(sending),
            Err(error) => {
                if let Some(id) = &id {
                    let answer = unanswered(name, id, &error);
                    writer.write_all(format!("{answer}\n").as_bytes()).await?;
                }
                continue;
            }
        };
        if let Some(id) = &id {
            waiting.insert(id.to_string(), json!({ "id": id }));
        }
        // Takes its place in the queue now: the order of the messages counts.
        let first = std::future::poll_fn(|context| Poll::Ready(sending.as_mut().poll(context)));
        let first = first.await;
        let name = name.clone();
        sent.spawn(async move {
            let result = match first {
                Poll::Ready(result) => result,
                Poll::Pending => sending.await,
            };
            let error = connectors::trouble(&result.err()?);
            Some(unanswered(&name, &id?, &format!("{error:#}")))
        });
    }
}

async fn serve(
    mut lines: Lines,
    mut writer: Writer,
    tools: Arc<dyn Toolbox>,
    briefing: Arc<Mutex<Option<String>>>,
    conversation: i64,
) -> Result<()> {
    let (answers, mut waiting) = mpsc::unbounded_channel::<Value>();
    let mut calls = JoinSet::new();
    calls.spawn(async move {
        while let Some(answer) = waiting.recv().await {
            let line = format!("{answer}\n");
            if writer.write_all(line.as_bytes()).await.is_err() {
                return;
            }
        }
    });
    while let Some(line) = lines.next_line().await? {
        let Ok(request) = serde_json::from_str::<Value>(&line) else {
            continue;
        };
        // Without an id, it is only a notification.
        let Some(id) = request.get("id").cloned() else {
            continue;
        };
        let (tools, answers) = (tools.clone(), answers.clone());
        let briefing = briefing.clone();
        // One of them may be waiting for the user.
        calls.spawn(async move {
            let mut answer = json!({ "jsonrpc": "2.0", "id": id });
            match handle(&*tools, &briefing, conversation, request).await {
                Some(result) => answer["result"] = result,
                None => answer["error"] = json!({ "code": -32601, "message": "unknown method" }),
            }
            let _ = answers.send(answer);
        });
    }
    Ok(())
}

async fn handle(
    tools: &dyn Toolbox,
    briefing: &Mutex<Option<String>>,
    conversation: i64,
    mut request: Value,
) -> Option<Value> {
    let params = request["params"].take();
    match request["method"].as_str()? {
        "initialize" => Some(json!({
            "protocolVersion": params["protocolVersion"].as_str().unwrap_or(PROTOCOL),
            "capabilities": { "tools": {} },
            "serverInfo": { "name": tools.name(), "version": env!("CARGO_PKG_VERSION") },
            "instructions": match &*briefing.lock().unwrap_or_else(std::sync::PoisonError::into_inner) {
                Some(briefing) => format!("{briefing}\n\n{}", tools.instructions()),
                None => tools.instructions().into(),
            },
        })),
        "ping" => Some(json!({})),
        "tools/list" => Some(json!({ "tools": tools.list() })),
        "tools/call" => {
            let name = params["name"].as_str()?.to_string();
            let answer = tools.call(conversation, name, params["arguments"].clone());
            let (content, failed) = match answer.await {
                Ok(content) => (content, false),
                Err(error) => (vec![Content::Text(format!("{error:#}"))], true),
            };
            let content: Vec<Value> = content
                .into_iter()
                .map(|item| match item {
                    Content::Text(text) => json!({ "type": "text", "text": text }),
                    Content::Image { mime, data } => {
                        json!({ "type": "image", "mimeType": mime, "data": data })
                    }
                })
                .collect();
            Some(json!({ "content": content, "isError": failed }))
        }
        _ => None,
    }
}

/// Links the agent, on standard input and output, to the program that hosts
/// the tools. Returns once either side is gone.
pub async fn bridge(pipe: &str) -> Result<()> {
    let token = std::env::var(TOKEN).context("no token")?;
    let (mut reader, mut writer) = tokio::io::split(ClientOptions::new().open(pipe)?);
    writer.write_all(format!("{token}\n").as_bytes()).await?;
    let (mut stdin, mut stdout) = (tokio::io::stdin(), tokio::io::stdout());
    let output = async {
        let mut buffer = vec![0; 64 << 10];
        loop {
            let count = reader.read(&mut buffer).await?;
            if count == 0 {
                return anyhow::Ok(());
            }
            stdout.write_all(&buffer[..count]).await?;
            stdout.flush().await?;
        }
    };
    tokio::select! {
        result = output => result,
        result = copy(&mut stdin, &mut writer) => Ok(result.map(|_| ())?),
    }
}
