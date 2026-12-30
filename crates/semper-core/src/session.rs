//! One agent at work: its process, and what is said with it over ACP.

use std::{
    any::Any,
    collections::{BTreeMap, HashMap, HashSet, VecDeque},
    path::{Path, PathBuf},
    process::Stdio,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering::Relaxed},
    },
    time::{Duration, Instant},
};

use agent_client_protocol::{
    Agent, ByteStreams, Client, UntypedMessage,
    schema::{MaybeUndefined, ProtocolVersion},
    v1::{
        ConnectionTo,
        schema::{
            Annotations, AudioContent, AuthAccount, AuthCapabilities, AuthState,
            AuthStatusUpdateNotification, BlobResourceContents, BooleanConfigOptionCapabilities,
            CancelNotification, ClientCapabilities, ClientSessionCapabilities, CloseSessionRequest,
            CompactionCapabilities, CompleteElicitationNotification, ContentBlock,
            CreateElicitationRequest, CreateElicitationResponse, CursorAnchor,
            CursorAnchorPosition, CursorId, ElicitationAcceptAction, ElicitationAction,
            ElicitationCapabilities, ElicitationFormCapabilities, ElicitationMode,
            ElicitationUrlCapabilities, EmbeddedResource, EmbeddedResourceResource, EnvVariable,
            ErrorCode, ForkSessionRequest, ImageContent, Implementation,
            InitialSessionConfigOption, InitializeRequest, InitializeResponse, LoadSessionRequest,
            McpServer, McpServerStdio, NewSessionRequest, NoticeCapabilities, PermissionOptionKind,
            PlanCapabilities, PlanUpdateContent, PromptRequest, PromptSuggestionsCapabilities,
            QuotaStatusRequest, QuotaStatusUpdateNotification, RequestPermissionOutcome,
            RequestPermissionRequest, RequestPermissionResponse, ResourceLink,
            ResumeSessionRequest, Role, SelectedPermissionOutcome, SessionConfigOptionValue,
            SessionConfigOptionsCapabilities, SessionCursorsCapabilities, SessionNotification,
            SessionUpdate, SetSessionConfigOptionRequest, SetSessionModeRequest,
            SetSessionTitleRequest, StateUpdate, SubagentCapabilities, SubagentUpdate,
            SystemPrompt, TextContent, ToolCallContent, ToolCallId, ToolCallLocation,
            ToolCallStatus, ToolKind,
        },
    },
};
use anyhow::{Context, Result, anyhow, bail};
use process_wrap::tokio::{ChildWrapper, CommandWrap, JobObjectChild, JobObjectHandle};
use serde::{Deserialize, Serialize};
use tokio::{
    io::{AsyncBufReadExt, BufReader},
    process::{ChildStdin, ChildStdout},
    sync::{mpsc, oneshot, watch},
    task::JoinSet,
    time::timeout,
};
use tokio_util::compat::{Compat, TokioAsyncReadCompatExt, TokioAsyncWriteCompatExt};

use crate::{
    AgentConfig, BackgroundHints,
    background::{Trace, WorkState},
    children::{ChildDraft, Letter},
    connectors::program,
    login::with_agent,
    memory::Proposal,
    progress::{self, Cost, Plan, Reply, Usage},
    question::{self, Answers, Field},
    quota::{self, Limit},
    said::{self, Said},
    setup::{self, OFF, ON, PLAIN_MODE, Setting, SlashCommand},
    store::{Deed, Place},
    tools::ToolServer,
};

const START_TIMEOUT: Duration = Duration::from_secs(60);
/// An agent may read a long history again.
const RESUME_TIMEOUT: Duration = Duration::from_secs(120);

/// The agent said nothing in time, which does not tell that it cannot.
pub(crate) fn was_late(error: &anyhow::Error) -> bool {
    error.is::<tokio::time::error::Elapsed>()
}

/// How long an agent may take to end its turn cleanly before it is killed.
const CANCEL_GRACE: Duration = Duration::from_secs(3);
/// How long it may take to put a session away.
const CLOSE_GRACE: Duration = Duration::from_secs(2);
const KILL_TIMEOUT: Duration = Duration::from_secs(5);
const STEER_TIMEOUT: Duration = Duration::from_secs(5);
/// How long a command that is said to be over stays quiet before it is: when nothing began, after
/// words, which come last, and after a thought or an action, which something always follows.
const QUIET: [Duration; 3] = [
    Duration::from_secs(8),
    Duration::from_secs(4),
    Duration::from_secs(60),
];
/// How an error begins when the agent knows no account.
pub(crate) const SIGNED_OUT: &str = "signed_out";
/// ACP extension that hands a message to the turn already running.
const STEER: &str = "_session/steering";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ChoiceKind {
    AllowOnce,
    AllowAlways,
    RejectOnce,
    RejectAlways,
    Other,
}

#[derive(Debug, Clone, Serialize)]
pub struct Choice {
    pub id: String,
    pub label: String,
    pub kind: ChoiceKind,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct FileDiff {
    pub path: PathBuf,
    /// `None` for a new file.
    pub old: Option<String>,
    pub new: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Image {
    /// Can also be a PDF.
    pub mime: String,
    /// Base64.
    pub data: String,
    /// The file it comes from.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
}

const PDF: &str = "application/pdf";

#[derive(Debug, Clone, Default)]
pub struct Message {
    pub text: String,
    pub images: Vec<Image>,
    /// Absolute paths of the files the text refers to.
    pub files: Vec<PathBuf>,
    /// For the agent only.
    pub note: Option<String>,
}

impl From<&str> for Message {
    fn from(text: &str) -> Self {
        Self {
            text: text.into(),
            ..Self::default()
        }
    }
}

impl Message {
    /// `hears`: the agent takes sounds.
    fn blocks(&self, hears: bool) -> Vec<ContentBlock> {
        let mut blocks = Vec::new();
        if !self.text.is_empty() {
            blocks.push(ContentBlock::Text(TextContent::new(self.text.clone())));
        }
        for image in &self.images {
            if image.mime == PDF {
                let name = image.name.as_deref().unwrap_or("document.pdf");
                let content = BlobResourceContents::new(&*image.data, file_uri(Path::new(name)))
                    .mime_type(image.mime.clone());
                blocks.push(ContentBlock::Resource(EmbeddedResource::new(
                    EmbeddedResourceResource::BlobResourceContents(content),
                )));
                continue;
            }
            blocks.push(ContentBlock::Image(ImageContent::new(
                image.data.clone(),
                image.mime.clone(),
            )));
        }
        for path in &self.files {
            let name = path.file_name().unwrap_or_default().to_string_lossy();
            blocks.push(ContentBlock::ResourceLink(ResourceLink::new(
                name.into_owned(),
                file_uri(path),
            )));
            if hears && let Some((mime, sound)) = said::sound(path) {
                blocks.push(ContentBlock::Audio(AudioContent::new(sound, mime)));
            }
        }
        // Last: the text of the user is what the agent knows the message by.
        if let Some(note) = &self.note {
            let audience = Annotations::new().audience(vec![Role::Assistant]);
            blocks.push(ContentBlock::Text(
                TextContent::new(note.clone()).annotations(audience),
            ));
        }
        blocks
    }
}

fn file_uri(path: &Path) -> String {
    let path = path
        .to_string_lossy()
        .replace('\\', "/")
        .replace('%', "%25")
        .replace(' ', "%20")
        .replace('#', "%23")
        .replace('?', "%3F");
    format!("file:///{}", path.trim_start_matches('/'))
}

/// What an agent may do on a web site.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Access {
    /// Open its pages and see them, with the accounts the user signed in to.
    Read,
    /// Also click and type.
    Act,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SiteRequest {
    pub site: String,
    pub access: Access,
}

/// Why a turn did not go to its end.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Failure {
    pub text: String,
    /// The account has nothing left: another agent could go on.
    pub quota: bool,
    /// The agent knows no account.
    pub signed_out: bool,
}

impl From<&str> for Failure {
    fn from(text: &str) -> Self {
        Self {
            text: text.into(),
            quota: false,
            signed_out: false,
        }
    }
}

#[derive(Debug)]
pub enum Event {
    TurnStarted,
    /// The next text begins another message.
    NextMessage,
    Text(String),
    Thought(String),
    /// What is not words, in its answer.
    Picture(Image),
    Tool {
        id: String,
        title: Option<String>,
        status: Option<String>,
        /// Empty when unchanged.
        diffs: Vec<FileDiff>,
        /// Empty when unchanged.
        output: String,
        /// Empty when unchanged.
        images: Vec<Image>,
        /// `None` where unchanged.
        deed: Deed,
        /// Set once its command goes on in the background.
        background: Option<Trace>,
    },
    /// Another agent, that this one started. `None` when unchanged.
    Agent {
        id: String,
        title: Option<String>,
        /// What it was asked, or what it is for.
        about: Option<String>,
        /// Why it failed.
        problem: Option<String>,
        state: Option<WorkState>,
        stoppable: Option<bool>,
    },
    /// What another agent does.
    From {
        agent: String,
        event: Box<Event>,
    },
    /// What another agent answered to this one.
    Report {
        agent: String,
        text: String,
        /// It goes on with what was told before.
        more: bool,
    },
    /// Send the chosen id to `reply`. Dropping it cancels the action.
    Permission {
        title: String,
        deed: Deed,
        /// Raw tool input, so the user sees exactly what will run.
        input: Option<serde_json::Value>,
        diffs: Vec<FileDiff>,
        /// The plan to approve, in Markdown, when the agent wants to leave planning.
        plan: Option<String>,
        /// The web site to open to the agent, when this is what is asked.
        site: Option<SiteRequest>,
        /// The note to keep, when this is what is asked.
        note: Option<Box<Proposal>>,
        /// The conversation to open, when this is what is asked.
        child: Option<Box<ChildDraft>>,
        /// The message to another conversation, when this is what is asked.
        letter: Option<Box<Letter>>,
        /// The other agent that asks.
        agent: Option<String>,
        choices: Vec<Choice>,
        reply: oneshot::Sender<String>,
    },
    /// Send the answers to `reply`, or `None` to skip. Dropping it cancels.
    Question {
        message: String,
        fields: Vec<Field>,
        /// The page where the user answers, in place of `fields`, and what the agent calls it.
        page: Option<(String, String)>,
        reply: oneshot::Sender<Option<Answers>>,
    },
    ModeChanged(String),
    Settings(Vec<Setting>),
    /// The answer to `Session::set`. `settings` is empty when unknown.
    SettingChanged {
        id: String,
        value: String,
        settings: Vec<Setting>,
    },
    SettingFailed(String),
    Commands(Vec<SlashCommand>),
    /// What the page of a question was for is done.
    PageDone(String),
    /// A whole plan, each time it changes. None at all takes it back.
    Plan {
        id: String,
        plan: Option<Plan>,
    },
    /// Something to know, that is no part of the conversation.
    Notice {
        /// `info`, `warning` or `error`.
        severity: String,
        title: String,
        description: Option<String>,
    },
    /// The agent sums up the conversation, to make room.
    Compaction {
        id: String,
        /// `in_progress`, `completed`, `failed` or `cancelled`. `None` when unchanged.
        status: Option<String>,
        /// `None` when unchanged.
        summary: Option<String>,
        /// It follows the summary.
        more: String,
        error: Option<String>,
    },
    /// The account of the agent changed.
    Login(AuthState, Vec<AuthAccount>),
    /// What the user will probably ask next. `None` takes it back.
    Next(Vec<Reply>),
    Usage(Usage),
    /// What the account has left. It covers every session of the agent.
    Limits(Vec<Limit>),
    /// The name the agent gives the conversation.
    Title(String),
    TurnEnded(Result<String, Failure>),
    Log(String),
    /// The connection is over.
    Closed(Option<String>),
}

enum Command {
    Prompt(Message),
    Set {
        id: String,
        value: String,
        switch: bool,
    },
    /// The user named the conversation.
    Title(String),
    /// The agent may forget what it keeps in mind for the session.
    Close(oneshot::Sender<()>),
    Cancel,
    /// Stops another agent, by its id.
    CancelAgent(String),
}

/// One running agent and its conversation. Dropping it kills the agent and
/// every process it started.
pub struct Session {
    commands: mpsc::UnboundedSender<Command>,
    idle: watch::Receiver<bool>,
    child: Box<dyn ChildWrapper>,
    pub id: String,
    /// As they were when the session opened.
    pub settings: Vec<Setting>,
    /// Whether the agent may use the other folders of the project.
    pub all_folders: bool,
    /// Whether the agent can go on with it once stopped.
    pub resumable: bool,
}

impl Session {
    /// Opens a new conversation, or continues the agent session `resume`.
    /// `choices` are setting values the user picked earlier, by setting id.
    pub async fn start(
        config: &AgentConfig,
        folder: &Path,
        resume: Option<&str>,
        choices: BTreeMap<String, String>,
        events: mpsc::UnboundedSender<Event>,
    ) -> Result<Self> {
        Self::start_with(
            config,
            &Offer::default(),
            None,
            (folder, &[]),
            resume,
            choices,
            events,
        )
        .await
    }

    pub(crate) async fn start_with(
        config: &AgentConfig,
        offer: &Offer,
        briefing: Option<String>,
        (folder, others): (&Path, &[PathBuf]),
        resume: Option<&str>,
        choices: BTreeMap<String, String>,
        events: mpsc::UnboundedSender<Event>,
    ) -> Result<Self> {
        let (mut child, transport) = spawn(config, folder).await?;
        let stderr = child.stderr().take().context("agent has no stderr")?;

        let log = events.clone();
        tokio::spawn(async move {
            let mut stderr = BufReader::new(stderr);
            let mut line = Vec::new();
            // In any encoding: an agent whose errors nobody reads could stop.
            while let Ok(1..) = stderr.read_until(b'\n', &mut line).await {
                let text = String::from_utf8_lossy(&line);
                let _ = log.send(Event::Log(text.trim_end().into()));
                line.clear();
            }
        });

        let (commands, command_rx) = mpsc::unbounded_channel();
        let (idle_tx, idle) = watch::channel(true);
        let (ready_tx, ready_rx) = oneshot::channel();
        tokio::spawn(run(
            transport,
            Opening {
                folder: folder.to_path_buf(),
                others: others.to_vec(),
                resume: resume.map(Into::into),
                choices,
                meta: (!config.meta.is_empty()).then(|| config.meta.clone()),
                servers: offer
                    .tools
                    .iter()
                    .map(mcp_server)
                    .chain(offer.servers.clone())
                    .collect(),
                past: Arc::default(),
                briefing,
                spare: offer.tools.as_ref().map(|tools| tools.briefing.clone()),
            },
            command_rx,
            idle_tx,
            ready_tx,
            events,
            config.clone(),
        ));

        // On any early return `child` drops, which kills the job.
        let limit = resume.map_or(START_TIMEOUT, |_| RESUME_TIMEOUT);
        let ready = timeout(limit, ready_rx)
            .await
            .context("the agent did not answer in time")?
            .context("the agent stopped during startup")??;
        Ok(Self {
            commands,
            idle,
            child,
            id: ready.id,
            settings: ready.settings,
            all_folders: ready.all_folders,
            resumable: ready.resumable,
        })
    }

    /// Also works while a turn runs: the agent then gets the message as soon
    /// as it can.
    pub fn prompt(&self, message: impl Into<Message>) -> Result<()> {
        self.command(Command::Prompt(message.into()))
    }

    /// `switch`: it is on or off, see `Setting`.
    pub fn set(&self, id: String, value: String, switch: bool) -> Result<()> {
        self.command(Command::Set { id, value, switch })
    }

    /// The list of the agent then has the same name, outside SEMPER too.
    pub(crate) fn rename(&self, title: &str) -> Result<()> {
        self.command(Command::Title(title.into()))
    }

    pub(crate) fn stop_agent(&self, id: &str) -> Result<()> {
        self.command(Command::CancelAgent(id.into()))
    }

    /// Everything the agent started. Holding this keeps it alive: do not store it.
    pub(crate) fn job(&self) -> Option<JobObjectHandle> {
        let mut child: &dyn ChildWrapper = &*self.child;
        loop {
            if let Some(job) = (child as &dyn Any).downcast_ref::<JobObjectChild>() {
                return Some(job.job_handle().clone());
            }
            let inner = child.inner();
            if std::ptr::addr_eq(inner, child) {
                return None;
            }
            child = inner;
        }
    }

    fn command(&self, command: Command) -> Result<()> {
        self.commands
            .send(command)
            .map_err(|_| anyhow!("the agent is no longer running"))
    }

    /// It has no message to work on, nor one that waits.
    pub fn is_idle(&self) -> bool {
        *self.idle.borrow()
    }

    /// Ends the turn, then kills the agent and everything it started.
    /// Cancelling is not enough: agents may leave background commands running.
    /// Succeeds only once no process is left.
    pub async fn stop(mut self) -> Result<()> {
        let _ = self.commands.send(Command::Cancel);
        let _ = timeout(CANCEL_GRACE, self.idle.wait_for(|idle| *idle)).await;
        let (closed, closing) = oneshot::channel();
        if *self.idle.borrow() && self.commands.send(Command::Close(closed)).is_ok() {
            let _ = timeout(CLOSE_GRACE, closing).await;
        }
        self.child.start_kill().context("cannot kill the agent")?;
        timeout(KILL_TIMEOUT, self.child.wait())
            .await
            .context("some agent processes are still running")??;
        Ok(())
    }
}

pub(crate) type Transport = ByteStreams<Compat<ChildStdin>, Compat<ChildStdout>>;

/// Dropping the process kills it with everything it started.
pub(crate) async fn spawn(
    config: &AgentConfig,
    folder: &Path,
) -> Result<(Box<dyn ChildWrapper>, Transport)> {
    // Windows only finds the programs in `.exe` by itself, and an agent that starts
    // another program would tell its absence in its own way.
    let find = |name: &str| program(name).map_err(|_| anyhow!("{name}: agent_absent"));
    find(&config.usual_program())?;
    let program = find(&config.command)?;
    if let Some(packages) = &config.packages {
        packages.bring().await?;
    }
    let mut command = CommandWrap::with_new(program, |command| {
        command
            .args(&config.args)
            .current_dir(folder)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        for (name, _) in std::env::vars_os() {
            if config.hides(&name.to_string_lossy()) {
                command.env_remove(name);
            }
        }
        command.envs(&config.env);
    });
    crate::process::hold(&mut command);
    let mut child = command
        .spawn()
        .with_context(|| format!("cannot start {}", config.command))?;
    let stdin = child.stdin().take().context("agent has no stdin")?;
    let stdout = child.stdout().take().context("agent has no stdout")?;
    let transport = ByteStreams::new(stdin.compat_write(), stdout.compat());
    Ok((child, transport))
}

/// A message of the user, among those the agent got in a session.
pub(crate) struct Point {
    /// Every message of the user in that session, as SEMPER knows them.
    pub messages: Vec<String>,
    pub index: usize,
}

/// A message of the user, as the agent tells its history.
struct Told {
    id: String,
    text: String,
    /// What the agent calls the place just before it.
    cursor: Option<String>,
}

/// Copies a session of the agent, whole or as it was before a message. The
/// original does not change. `None` when nothing came before the message. Fails
/// with `no_point` if the agent does not know the message for sure.
pub(crate) async fn branch(
    config: &AgentConfig,
    folder: &Path,
    session: &str,
    point: Option<Point>,
) -> Result<Option<String>> {
    // A process of its own: reading the history again would disturb the
    // conversation of a running one.
    let told = Arc::new(Mutex::new(Vec::<Told>::new()));
    let heard = told.clone();
    let meta = (!config.meta.is_empty()).then(|| config.meta.clone());
    with_agent(
        config,
        folder,
        (START_TIMEOUT, "the agent did not answer in time"),
        move |notification| hear(&mut heard.lock().unwrap(), notification.update),
        async |connection, hello| {
            fork(&connection, &hello, folder, session, point, meta, &told).await
        },
    )
    .await
}

fn hear(told: &mut Vec<Told>, update: SessionUpdate) {
    match update {
        SessionUpdate::UserMessageChunk(chunk) => {
            let Some(id) = chunk.message_id.map(|id| id.to_string()) else {
                return;
            };
            // What follows the first part are files and images.
            if told.last().is_none_or(|message| message.id != id) {
                told.push(Told {
                    id,
                    text: said::text(chunk.content).unwrap_or_default(),
                    cursor: None,
                });
            }
        }
        SessionUpdate::CursorUpdate(cursor) => {
            let forks = cursor
                .capabilities
                .value()
                .is_some_and(|capabilities| capabilities.fork.is_some());
            if let Some(CursorAnchor::UserMessage(anchor)) = cursor.anchor
                && forks
                && anchor.position == CursorAnchorPosition::Before
                && let Some(message) = told
                    .iter_mut()
                    .find(|message| message.id == anchor.message_id.to_string())
            {
                message.cursor = Some(cursor.cursor_id.to_string());
            }
        }
        _ => {}
    }
}

/// The same message in the history of the agent. Some messages may never have
/// reached it: a text it does not have as many times could be the wrong one.
fn find<'a>(told: &'a [Told], point: &Point) -> Option<(usize, &'a Told)> {
    let text = point.messages.get(point.index)?.trim();
    let same = |other: &String| other.trim() == text;
    let mut found = told.iter().enumerate().filter(|(_, m)| same(&m.text));
    if found.clone().count() != point.messages.iter().filter(|m| same(m)).count() {
        return None;
    }
    let before = &point.messages[..point.index];
    found.nth(before.iter().filter(|m| same(m)).count())
}

async fn fork(
    connection: &ConnectionTo<Agent>,
    hello: &InitializeResponse,
    folder: &Path,
    session: &str,
    point: Option<Point>,
    meta: Option<serde_json::Map<String, serde_json::Value>>,
    told: &Mutex<Vec<Told>>,
) -> Result<Option<String>> {
    let offered = &hello.agent_capabilities;
    if offered.session_capabilities.fork.is_none() || (point.is_some() && !offered.load_session) {
        bail!("no_branch");
    }
    let mut request = ForkSessionRequest::new(session.to_string(), folder).meta(meta.clone());
    if let Some(point) = point {
        connection
            .send_request(LoadSessionRequest::new(session.to_string(), folder).meta(meta))
            .block_task()
            .await
            .map_err(|error| anyhow!("cannot read the session: {error}"))?;
        let told = told.lock().unwrap();
        let cursor = match find(&told, &point) {
            Some((0, _)) => return Ok(None),
            Some((_, message)) => message.cursor.clone(),
            None => None,
        };
        // There may be none before the first message.
        if told.len() > 1 && told.iter().all(|message| message.cursor.is_none()) {
            bail!("no_rewind");
        }
        request = request.cursor_id(CursorId::from(cursor.context("no_point")?));
    }
    let copy = connection
        .send_request(request)
        .block_task()
        .await
        .map_err(|error| anyhow!("cannot copy the session: {error}"))?;
    Ok(Some(copy.session_id.to_string()))
}

/// The tools an agent gets.
#[derive(Default)]
pub(crate) struct Offer {
    /// Those of SEMPER.
    pub tools: Option<ToolServer>,
    /// Those the user added.
    pub servers: Vec<McpServer>,
    /// Names of those that do not work.
    pub missing: Vec<String>,
}

struct Opening {
    folder: PathBuf,
    /// The other folders of the project.
    others: Vec<PathBuf>,
    resume: Option<String>,
    choices: BTreeMap<String, String>,
    meta: Option<serde_json::Map<String, serde_json::Value>>,
    servers: Vec<McpServer>,
    /// What the user wants every agent to know.
    briefing: Option<String>,
    /// Where it goes if the agent takes nothing from its client directly.
    spare: Option<Arc<Mutex<Option<String>>>>,
    /// The agent tells what is already known.
    past: Arc<AtomicBool>,
}

pub(crate) fn mcp_server(tools: &ToolServer) -> McpServer {
    let env = tools
        .env
        .iter()
        .map(|(name, value)| EnvVariable::new(name, value))
        .collect();
    McpServer::Stdio(
        McpServerStdio::new(&tools.name, &tools.command)
            .args(tools.args.clone())
            .env(env),
    )
}

struct Ready {
    id: String,
    settings: Vec<Setting>,
    all_folders: bool,
    resumable: bool,
    images: bool,
    documents: bool,
    sounds: bool,
    steering: bool,
    quota: bool,
    /// It takes a title.
    title: bool,
    /// It can put a session away.
    close: bool,
}

/// The signs of life of an agent, for one that does not tell when it is done.
#[derive(Default)]
struct Pulse {
    last: Option<Instant>,
    /// The last sign was words for the user.
    words: bool,
    /// Actions that are not over, among them those that wait for the user.
    open: HashSet<ToolCallId>,
}

impl Pulse {
    fn feel(&mut self, update: &SessionUpdate) {
        self.words = matches!(update, SessionUpdate::AgentMessageChunk(_));
        match update {
            SessionUpdate::AgentMessageChunk(_) | SessionUpdate::AgentThoughtChunk(_) => {}
            SessionUpdate::ToolCall(call) => self.follow(&call.tool_call_id, Some(call.status)),
            SessionUpdate::ToolCallUpdate(call) => {
                self.follow(&call.tool_call_id, call.fields.status);
            }
            // The others also come while it rests.
            _ => return,
        }
        self.last = Some(Instant::now());
    }

    fn follow(&mut self, id: &ToolCallId, status: Option<ToolCallStatus>) {
        match status {
            Some(ToolCallStatus::Completed | ToolCallStatus::Failed) => {
                self.open.remove(id);
            }
            Some(_) => {
                self.open.insert(id.clone());
            }
            None => {}
        }
    }

    fn is_quiet(&self, since: Instant) -> bool {
        let wait = match (self.last, self.words) {
            (None, _) => QUIET[0],
            (_, true) => QUIET[1],
            (_, false) => QUIET[2],
        };
        self.open.is_empty() && self.last.unwrap_or(since).elapsed() >= wait
    }
}

/// Part of a conversation, and not what the agent offers for the rest of it.
fn is_said(update: &SessionUpdate) -> bool {
    !matches!(
        update,
        SessionUpdate::AvailableCommandsUpdate(_)
            | SessionUpdate::CurrentModeUpdate(_)
            | SessionUpdate::ConfigOptionUpdate(_)
            | SessionUpdate::SessionInfoUpdate(_)
            | SessionUpdate::UsageUpdate(_)
    )
}

/// Until the agent has nothing more to say. Its updates are heard elsewhere.
async fn fall_quiet(pulse: &Mutex<Pulse>) {
    let since = Instant::now();
    while !pulse.lock().unwrap().is_quiet(since) {
        tokio::time::sleep(Duration::from_millis(200)).await;
    }
}

async fn run(
    transport: Transport,
    opening: Opening,
    mut commands: mpsc::UnboundedReceiver<Command>,
    idle: watch::Sender<bool>,
    ready: oneshot::Sender<Result<Ready>>,
    events: mpsc::UnboundedSender<Event>,
    config: AgentConfig,
) {
    // The sessions of the other agents.
    let agents = Arc::new(Mutex::new(HashSet::<String>::new()));
    let askers = agents.clone();
    let mut speaking = None;
    let mut heard = Heard::default();
    let (cancelled, cancelled_rx) = watch::channel(false);
    let updates = events.clone();
    let early = config.early_commands;
    let pulse = Arc::new(Mutex::new(Pulse::default()));
    let felt = pulse.clone();
    let requests = events.clone();
    let questions = events.clone();
    let question_cancelled = cancelled_rx.clone();
    let turns = events.clone();
    let quotas = events.clone();
    let logins = events.clone();
    let pages = events.clone();
    let past = opening.past.clone();

    let result = Client
        .v1()
        .on_receive_notification(
            async move |notification: SessionNotification, _cx| {
                if past.load(Relaxed) && is_said(&notification.update) {
                    return Ok(());
                }
                felt.lock().unwrap().feel(&notification.update);
                let session = notification.session_id.to_string();
                let mut agents = agents.lock().unwrap();
                if let SessionUpdate::SubagentUpdate(update) = &notification.update {
                    agents.insert(update.session_id.to_string());
                }
                let from = agents.contains(&session).then_some(session);
                if let SessionUpdate::AgentMessageChunk(chunk) = &notification.update
                    && from.is_none()
                    && chunk.message_id.is_some()
                    && speaking != chunk.message_id
                {
                    speaking.clone_from(&chunk.message_id);
                    let _ = updates.send(Event::NextMessage);
                }
                let Some(event) = translate(notification.update, &config, &mut heard) else {
                    return Ok(());
                };
                let _ = updates.send(match from {
                    Some(agent) if !matches!(event, Event::Agent { .. }) => Event::From {
                        agent,
                        event: Box::new(event),
                    },
                    _ => event,
                });
                Ok(())
            },
            agent_client_protocol::on_receive_notification!(),
        )
        .on_receive_notification(
            async move |notification: QuotaStatusUpdateNotification, _cx| {
                let _ = quotas.send(Event::Limits(quota::limits(notification.pools)));
                Ok(())
            },
            agent_client_protocol::on_receive_notification!(),
        )
        .on_receive_notification(
            async move |notification: AuthStatusUpdateNotification, _cx| {
                let _ = logins.send(Event::Login(notification.state, notification.accounts));
                Ok(())
            },
            agent_client_protocol::on_receive_notification!(),
        )
        .on_receive_notification(
            async move |notification: CompleteElicitationNotification, _cx| {
                let _ = pages.send(Event::PageDone(notification.elicitation_id.to_string()));
                Ok(())
            },
            agent_client_protocol::on_receive_notification!(),
        )
        .on_receive_request(
            async move |request: RequestPermissionRequest, responder, _cx| {
                let (reply, answer) = oneshot::channel();
                let offered: Vec<String> = request
                    .options
                    .iter()
                    .map(|option| option.option_id.to_string())
                    .collect();
                let session = request.session_id.to_string();
                let agent = askers.lock().unwrap().contains(&session).then_some(session);
                let _ = requests.send(permission_event(request, agent, reply));
                let mut cancelled = cancelled_rx.clone();
                // Handlers must not block the connection while the user thinks.
                tokio::spawn(async move {
                    let choice = tokio::select! {
                        biased;
                        _ = cancelled.wait_for(|cancelled| *cancelled) => None,
                        choice = answer => choice.ok().filter(|id| offered.contains(id)),
                    };
                    let outcome = match choice {
                        Some(id) => {
                            RequestPermissionOutcome::Selected(SelectedPermissionOutcome::new(id))
                        }
                        None => RequestPermissionOutcome::Cancelled,
                    };
                    let _ = responder.respond(RequestPermissionResponse::new(outcome));
                });
                Ok(())
            },
            agent_client_protocol::on_receive_request!(),
        )
        .on_receive_request(
            async move |request: CreateElicitationRequest, responder, _cx| {
                let mut message = request.message;
                let (fields, page) = match request.mode {
                    ElicitationMode::Form(form) => {
                        if let Some(title) = question::title(&form.requested_schema) {
                            message = format!("{message}\n{title}");
                        }
                        (question::fields(&form.requested_schema), None)
                    }
                    // Only what a browser opens: the agent must not start a program so.
                    ElicitationMode::Url(page) if question::is_page(&page.url) => {
                        let page = (page.url, page.elicitation_id.to_string());
                        (Vec::new(), Some(page))
                    }
                    _ => {
                        return responder
                            .respond(CreateElicitationResponse::new(ElicitationAction::Cancel));
                    }
                };
                let form = page.is_none();
                let (reply, answer) = oneshot::channel();
                let _ = questions.send(Event::Question {
                    message,
                    fields,
                    page,
                    reply,
                });
                let mut cancelled = question_cancelled.clone();
                tokio::spawn(async move {
                    let answer = tokio::select! {
                        biased;
                        _ = cancelled.wait_for(|cancelled| *cancelled) => None,
                        answer = answer => answer.ok(),
                    };
                    let action = match answer {
                        Some(Some(_)) if !form => {
                            ElicitationAction::Accept(ElicitationAcceptAction::new())
                        }
                        Some(Some(answers)) => ElicitationAction::Accept(
                            ElicitationAcceptAction::new().content(question::content(answers)),
                        ),
                        Some(None) => ElicitationAction::Decline,
                        None => ElicitationAction::Cancel,
                    };
                    let _ = responder.respond(CreateElicitationResponse::new(action));
                });
                Ok(())
            },
            agent_client_protocol::on_receive_request!(),
        )
        .connect_with(transport, async move |connection: ConnectionTo<Agent>| {
            let (session, images, documents, hears, steering, named, closes) =
                match open(&connection, opening).await {
                    Ok(opened) => {
                        let known = (
                            opened.id.clone(),
                            opened.images,
                            opened.documents,
                            opened.sounds,
                            opened.steering,
                            opened.title,
                            opened.close,
                        );
                        if opened.quota {
                            read_limits(&connection, &turns);
                        }
                        let _ = ready.send(Ok(opened));
                        known
                    }
                    Err(error) => {
                        let _ = ready.send(Err(error));
                        return Ok(());
                    }
                };
            let mut waiting = VecDeque::new();
            loop {
                let message = match waiting.pop_front() {
                    Some(message) => message,
                    None => match tokio::select! {
                        command = commands.recv() => command,
                        // The agent is gone: nothing else says so while it rests.
                        _ = connection.incoming_closed() => return Ok(()),
                    } {
                        Some(Command::Prompt(message)) => message,
                        Some(Command::Set { id, value, switch }) => {
                            set(&connection, &session, id, value, switch, &turns);
                            continue;
                        }
                        Some(Command::Title(title)) => {
                            if named {
                                name_session(&connection, &session, title);
                            }
                            continue;
                        }
                        Some(Command::Close(done)) => {
                            if closes {
                                let request = CloseSessionRequest::new(session.clone());
                                let _ = connection.send_request(request).block_task().await;
                            }
                            let _ = done.send(());
                            continue;
                        }
                        Some(Command::CancelAgent(agent)) => {
                            connection.send_notification(CancelNotification::new(agent))?;
                            continue;
                        }
                        Some(Command::Cancel) => continue,
                        None => return Ok(()),
                    },
                };
                cancelled.send_replace(false);
                idle.send_replace(false);
                let _ = turns.send(Event::TurnStarted);
                let refused = message.images.iter().find_map(|image| match &*image.mime {
                    PDF => (!documents).then_some("this agent does not accept PDF files"),
                    _ => (!images).then_some("this agent does not accept images"),
                });
                let outcome = if refused.is_none() {
                    let command = early && message.text.starts_with('/');
                    *pulse.lock().unwrap() = Pulse::default();
                    let turn = async {
                        let request = PromptRequest::new(session.clone(), message.blocks(hears));
                        let outcome = connection.send_request(request).block_task().await;
                        let begun = pulse.lock().unwrap().last.is_some();
                        if command && !begun && outcome.is_ok() {
                            let mut stopped = cancelled.subscribe();
                            tokio::select! {
                                () = fall_quiet(&pulse) => {}
                                _ = stopped.wait_for(|stopped| *stopped) => {}
                                _ = connection.incoming_closed() => {}
                            }
                        }
                        outcome
                    };
                    tokio::pin!(turn);
                    let mut steers = JoinSet::new();
                    let outcome = loop {
                        tokio::select! {
                            outcome = &mut turn => break outcome,
                            command = commands.recv() => match command {
                                Some(Command::Cancel) => {
                                    waiting.clear();
                                    cancelled.send_replace(true);
                                    connection.send_notification(CancelNotification::new(
                                        session.clone(),
                                    ))?;
                                }
                                Some(Command::CancelAgent(agent)) => {
                                    connection.send_notification(CancelNotification::new(agent))?;
                                }
                                Some(Command::Prompt(message)) if steering => {
                                    steers.spawn(steer(
                                        connection.clone(),
                                        session.clone(),
                                        message,
                                        hears,
                                    ));
                                }
                                Some(Command::Prompt(message)) => waiting.push_back(message),
                                Some(Command::Set { id, value, switch }) => {
                                    set(&connection, &session, id, value, switch, &turns);
                                }
                                Some(Command::Title(title)) => {
                                    if named {
                                        name_session(&connection, &session, title);
                                    }
                                }
                                // Only one that rests is put away.
                                Some(Command::Close(done)) => drop(done),
                                None => return Ok(()),
                            },
                        }
                    };
                    // Not the end of a turn: the end of the agent.
                    if outcome
                        .as_ref()
                        .is_err_and(agent_client_protocol::is_incoming_transport_closed)
                    {
                        return Ok(());
                    }
                    // The turn may have ended just before a message reached it.
                    while let Some(missed) = steers.join_next().await {
                        waiting.extend(missed.ok().flatten());
                    }
                    outcome
                        .map(|response| wire_name(&response.stop_reason))
                        .map_err(|error| match error.code.into() {
                            // The rest is for programs.
                            ErrorCode::QuotaExceeded => Failure {
                                text: error.message,
                                quota: true,
                                signed_out: false,
                            },
                            ErrorCode::AuthRequired => Failure {
                                text: error.message,
                                quota: false,
                                signed_out: true,
                            },
                            _ => error.to_string().as_str().into(),
                        })
                } else {
                    Err(refused.unwrap_or_default().into())
                };
                // First: who hears of the end asks whether something follows.
                idle.send_replace(waiting.is_empty());
                let _ = turns.send(Event::TurnEnded(outcome));
            }
        })
        .await;
    let _ = events.send(Event::Closed(result.err().map(|error| error.to_string())));
}

/// Gives the message back when the agent did not take it into the running turn.
async fn steer(
    connection: ConnectionTo<Agent>,
    session: String,
    message: Message,
    hears: bool,
) -> Option<Message> {
    let request = UntypedMessage::new(
        STEER,
        serde_json::json!({
            "sessionId": session,
            "prompt": message.blocks(hears),
            "_meta": { "steering": { "idleBehavior": "promptRequired" } },
        }),
    )
    .ok()?;
    let answer = timeout(STEER_TIMEOUT, connection.send_request(request).block_task()).await;
    match answer {
        Ok(Ok(answer)) if answer["outcome"] == "promptRequired" => Some(message),
        Ok(Err(_)) => Some(message),
        // On a timeout the agent may have it: sending it twice would be worse.
        _ => None,
    }
}

/// Asks what the account has left. The agent then reports each change itself.
fn read_limits(connection: &ConnectionTo<Agent>, events: &mpsc::UnboundedSender<Event>) {
    let (connection, events) = (connection.clone(), events.clone());
    tokio::spawn(async move {
        let request = connection.send_request(QuotaStatusRequest::new());
        // Nice to have: not knowing is no failure.
        if let Ok(status) = request.block_task().await {
            let _ = events.send(Event::Limits(quota::limits(status.pools)));
        }
    });
}

/// Nice to have: an agent that refuses keeps its own title.
fn name_session(connection: &ConnectionTo<Agent>, session: &str, title: String) {
    let request = SetSessionTitleRequest::new(session.to_string(), title);
    let request = connection.send_request(request);
    tokio::spawn(async move { request.block_task().await });
}

/// Changes a setting without blocking the conversation.
fn set(
    connection: &ConnectionTo<Agent>,
    session: &str,
    id: String,
    value: String,
    switch: bool,
    events: &mpsc::UnboundedSender<Event>,
) {
    let (connection, session, events) = (connection.clone(), session.to_string(), events.clone());
    tokio::spawn(async move {
        let _ = events.send(
            match apply(&connection, &session, &id, &value, switch).await {
                Ok(settings) => Event::SettingChanged {
                    id,
                    value,
                    settings,
                },
                Err(error) => Event::SettingFailed(error.to_string()),
            },
        );
    });
}

/// Like `ask_for`, and an agent whose level of thinking has no name gets the usual one.
async fn apply(
    connection: &ConnectionTo<Agent>,
    session: &str,
    id: &str,
    value: &str,
    switch: bool,
) -> Result<Vec<Setting>> {
    let mut settings = ask_for(connection, session, id, value, switch).await?;
    name_level(connection, session, &mut settings).await;
    Ok(settings)
}

async fn name_level(connection: &ConnectionTo<Agent>, session: &str, settings: &mut Vec<Setting>) {
    let mut all = settings.iter();
    let missing = all.find_map(|setting| Some((setting.id.clone(), setting.missing_level()?)));
    // Refused, it is shown as the agent has it.
    if let Some((id, level)) = missing
        && let Ok(changed) = ask_for(connection, session, &id, level, false).await
        && !changed.is_empty()
    {
        setup::replace(settings, changed);
    }
}

/// Returns the settings that result, or none if the agent does not tell.
async fn ask_for(
    connection: &ConnectionTo<Agent>,
    session: &str,
    id: &str,
    value: &str,
    switch: bool,
) -> Result<Vec<Setting>> {
    let failed = |error| anyhow!("cannot set {id} to {value}: {error}");
    if id == PLAIN_MODE {
        connection
            .send_request(SetSessionModeRequest::new(
                session.to_string(),
                value.to_string(),
            ))
            .block_task()
            .await
            .map_err(failed)?;
        return Ok(Vec::new());
    }
    let response = connection
        .send_request(SetSessionConfigOptionRequest::new(
            session.to_string(),
            id.to_string(),
            chosen(value, switch),
        ))
        .block_task()
        .await
        .map_err(failed)?;
    Ok(setup::settings(response.config_options, None))
}

fn chosen(value: &str, switch: bool) -> SessionConfigOptionValue {
    match switch {
        true => (value == ON).into(),
        false => value.into(),
    }
}

/// What SEMPER understands of ACP. `tests/acp.txt` has the whole list.
pub(crate) fn capabilities() -> ClientCapabilities {
    let switches =
        SessionConfigOptionsCapabilities::new().boolean(BooleanConfigOptionCapabilities::new());
    ClientCapabilities::new()
        .session(
            ClientSessionCapabilities::new()
                .compaction(CompactionCapabilities::new())
                .config_options(switches)
                .notices(NoticeCapabilities::new())
                .prompt_suggestions(PromptSuggestionsCapabilities::new()),
        )
        .subagents(SubagentCapabilities::new())
        .plan(PlanCapabilities::new())
        .auth(AuthCapabilities::new().terminal(true))
        .elicitation(
            ElicitationCapabilities::new()
                .form(ElicitationFormCapabilities::new())
                .url(ElicitationUrlCapabilities::new()),
        )
}

/// For a process of its own: no conversation is open, where the user could answer a question.
pub(crate) fn capabilities_alone() -> ClientCapabilities {
    let mut all = capabilities().elicitation(None);
    if let Some(session) = &mut all.session {
        session.cursors = Some(SessionCursorsCapabilities::new());
    }
    all
}

fn hello(capabilities: ClientCapabilities) -> InitializeRequest {
    let us = Implementation::new("semper", env!("CARGO_PKG_VERSION")).title("SEMPER".to_string());
    InitializeRequest::new(ProtocolVersion::V1)
        .client_info(us)
        .client_capabilities(capabilities)
}

pub(crate) async fn greet(
    connection: &ConnectionTo<Agent>,
    capabilities: ClientCapabilities,
) -> Result<InitializeResponse> {
    let hello = connection
        .send_request(hello(capabilities))
        .block_task()
        .await
        .map_err(|error| anyhow!("initialize failed: {error}"))?;
    if hello.protocol_version != ProtocolVersion::V1 {
        bail!("the agent does not speak ACP v1");
    }
    Ok(hello)
}

/// Why a session did not open, with a word of its own when the user has to sign in.
fn refused(what: &str, error: &agent_client_protocol::Error) -> anyhow::Error {
    match error.code.into() {
        ErrorCode::AuthRequired => anyhow!("{SIGNED_OUT}: {}", error.message),
        _ => anyhow!("{what}: {error}"),
    }
}

async fn open(connection: &ConnectionTo<Agent>, opening: Opening) -> Result<Ready> {
    let Opening {
        folder,
        mut others,
        resume,
        choices,
        meta,
        servers,
        briefing,
        spare,
        past,
    } = opening;
    let hello = greet(connection, capabilities()).await?;
    let offered = &hello.agent_capabilities.session_capabilities;
    // It then begins with them. What it leaves out is set below, one by one.
    let begin: Vec<InitialSessionConfigOption> = match offered.options {
        Some(_) => choices
            .iter()
            .filter(|(id, _)| *id != PLAIN_MODE)
            .map(|(id, value)| {
                let switch = value == ON || value == OFF;
                InitialSessionConfigOption::new(id.clone(), chosen(value, switch))
            })
            .collect(),
        None => Vec::new(),
    };
    // An agent may refuse to open with one it cannot reach.
    let http = hello.agent_capabilities.mcp_capabilities.http;
    let mut servers = servers;
    servers.retain(|server| http || !matches!(server, McpServer::Http(_)));
    let all_folders = others.is_empty()
        || hello
            .agent_capabilities
            .session_capabilities
            .additional_directories
            .is_some();
    if !all_folders {
        others.clear();
    }
    let direct = hello
        .agent_capabilities
        .session_capabilities
        .system_prompt
        .is_some();
    let (prompt, rest) = if direct {
        (briefing, None)
    } else {
        (None, briefing)
    };
    let prompt = prompt.map(|text| SystemPrompt::new(vec![text.into()]));
    if let Some(spare) = spare {
        *spare.lock().unwrap() = rest;
    }
    let loads = hello.agent_capabilities.load_session;
    let resumes = hello
        .agent_capabilities
        .session_capabilities
        .resume
        .is_some();
    let (id, modes, options) = match resume {
        Some(id) if resumes => {
            let session = connection
                .send_request(
                    ResumeSessionRequest::new(id.clone(), folder)
                        .additional_directories(others)
                        .system_prompt(prompt)
                        .mcp_servers(servers)
                        .config_options(begin)
                        .meta(meta),
                )
                .block_task()
                .await
                .map_err(|error| refused("cannot resume the session", &error))?;
            (id, session.modes, session.config_options)
        }
        Some(id) if loads => {
            // It tells all that was said again: the user has it already.
            past.store(true, Relaxed);
            let session = connection
                .send_request(
                    LoadSessionRequest::new(id.clone(), folder)
                        .additional_directories(others)
                        .system_prompt(prompt)
                        .mcp_servers(servers)
                        .config_options(begin)
                        .meta(meta),
                )
                .block_task()
                .await;
            past.store(false, Relaxed);
            let session = session.map_err(|error| refused("cannot load the session", &error))?;
            (id, session.modes, session.config_options)
        }
        Some(_) => bail!("the agent cannot resume a session"),
        None => {
            let session = connection
                .send_request(
                    NewSessionRequest::new(folder)
                        .additional_directories(others)
                        .system_prompt(prompt)
                        .mcp_servers(servers)
                        .config_options(begin)
                        .meta(meta),
                )
                .block_task()
                .await
                .map_err(|error| refused("cannot open a session", &error))?;
            (
                session.session_id.to_string(),
                session.modes,
                session.config_options,
            )
        }
    };
    let mut settings = setup::settings(options.unwrap_or_default(), modes.as_ref());

    // In the agent's order: its first settings decide what the next ones offer.
    let ids: Vec<String> = settings.iter().map(|setting| setting.id.clone()).collect();
    for setting_id in ids {
        let Some(setting) = settings.iter().find(|setting| setting.id == setting_id) else {
            continue;
        };
        let Some(value) = choices.get(&setting_id) else {
            continue;
        };
        if setting.is_mode() || setting.value == *value || !setting.offers(value) {
            continue;
        }
        // A choice that no longer works must not lock the conversation.
        if let Ok(changed) = apply(connection, &id, &setting_id, value, setting.switch).await
            && !changed.is_empty()
        {
            setup::replace(&mut settings, changed);
        }
    }

    name_level(connection, &id, &mut settings).await;

    // The mode comes last: nothing changes it afterwards.
    let wanted = settings.iter_mut().find_map(|setting| {
        let mode = choices.get(&setting.id).filter(|_| setting.is_mode())?;
        setting.offers(mode).then_some((setting, mode))
    });
    if let Some((setting, mode)) = wanted {
        let setting_id = setting.id.clone();
        let changed = apply(connection, &id, &setting_id, mode, setting.switch).await?;
        if changed.is_empty() {
            setting.value.clone_from(mode);
        } else {
            setup::replace(&mut settings, changed);
            let actual = settings.iter().find(|setting| setting.is_mode());
            if actual.is_none_or(|setting| setting.value != *mode) {
                bail!("the agent did not switch to the mode {mode:?}");
            }
        }
    }
    let steering = hello
        .meta
        .as_ref()
        .and_then(|meta| meta.get("steering"))
        .is_some_and(|steering| steering["supported"] == true);
    Ok(Ready {
        id,
        settings,
        all_folders,
        resumable: resumes || loads,
        images: hello.agent_capabilities.prompt_capabilities.image,
        sounds: hello.agent_capabilities.prompt_capabilities.audio,
        documents: hello
            .agent_capabilities
            .prompt_capabilities
            .embedded_context,
        steering,
        quota: hello.agent_capabilities.quota.is_some(),
        title: hello
            .agent_capabilities
            .session_capabilities
            .title
            .is_some(),
        close: hello
            .agent_capabilities
            .session_capabilities
            .close
            .is_some(),
    })
}

/// What must be remembered to understand what comes next.
#[derive(Default)]
pub(crate) struct Heard {
    /// The actions that update the list of tasks: only the first report of an action must have a title.
    lists: HashSet<ToolCallId>,
    /// Who sent the messages between agents, by message.
    senders: HashMap<String, String>,
}

/// The plan of an agent that has only one, without a name.
const ONLY_PLAN: &str = "";

pub(crate) fn translate(
    update: SessionUpdate,
    config: &AgentConfig,
    heard: &mut Heard,
) -> Option<Event> {
    let Heard { lists, senders } = heard;
    let the_plan = |tasks| Event::Plan {
        id: ONLY_PLAN.into(),
        plan: Some(Plan::Tasks(tasks)),
    };
    let hints = &config.background;
    let mut tasks = |id: &ToolCallId, title: Option<&str>, input: Option<&serde_json::Value>| {
        let tasks = config.tasks.as_ref()?;
        if title == Some(tasks.tool.as_str()) {
            lists.insert(id.clone());
        }
        if !lists.contains(id) {
            return None;
        }
        Some(input.and_then(|input| progress::listed(input.pointer(&tasks.list)?)))
    };
    let background = |meta: Option<serde_json::Map<String, serde_json::Value>>| {
        let meta = serde_json::Value::Object(meta?);
        let output = meta.pointer(hints.output.as_deref()?)?.as_str()?.into();
        Some(Trace {
            output,
            process: None,
        })
    };
    match update {
        SessionUpdate::AgentMessageChunk(chunk) => {
            let mut said = said::block(chunk.content);
            match said.images.pop() {
                Some(image) => Some(Event::Picture(image)),
                None => Some(Event::Text(said.text)),
            }
        }
        SessionUpdate::AgentThoughtChunk(chunk) => said::text(chunk.content).map(Event::Thought),
        SessionUpdate::ToolCall(call) => {
            if let Some(tasks) = tasks(
                &call.tool_call_id,
                Some(&call.title),
                call.raw_input.as_ref(),
            ) {
                return tasks.map(the_plan);
            }
            let Said { text, images } = said::output(&call.content);
            Some(Event::Tool {
                id: call.tool_call_id.to_string(),
                title: Some(name(call.title, &call.kind, &call.locations)),
                status: Some(wire_name(&call.status)),
                diffs: diffs(&call.content),
                output: text,
                images,
                deed: deed(Some(call.kind), &call.locations, call.raw_input.as_ref()),
                background: background(call.meta),
            })
        }
        SessionUpdate::ToolCallUpdate(call) => {
            let fields = &call.fields;
            if let Some(tasks) = tasks(
                &call.tool_call_id,
                fields.title.as_deref(),
                fields.raw_input.as_ref(),
            ) {
                return tasks.map(the_plan);
            }
            let content = call.fields.content.as_deref();
            let Said { text, images } = content.map_or_default(said::output);
            Some(Event::Tool {
                id: call.tool_call_id.to_string(),
                deed: deed(
                    fields.kind,
                    fields.locations.as_deref().unwrap_or_default(),
                    fields.raw_input.as_ref(),
                ),
                title: call.fields.title.map(|title| {
                    let kind = call.fields.kind.unwrap_or_default();
                    let locations = call.fields.locations.as_deref().unwrap_or_default();
                    name(title, &kind, locations)
                }),
                status: call.fields.status.as_ref().map(wire_name),
                diffs: call.fields.content.as_deref().map_or_default(diffs),
                background: background(call.meta)
                    .or_else(|| trace(call.fields.raw_output.as_ref()?, &text, hints)),
                output: text,
                images,
            })
        }
        SessionUpdate::SubagentUpdate(update) => Some(agent_event(update)),
        SessionUpdate::SessionMessage(message) => {
            let agent = message.sender_session_id.value()?.to_string();
            senders.insert(message.message_id.to_string(), agent.clone());
            let text = message.content.value()?.iter().cloned();
            Some(Event::Report {
                agent,
                text: text.filter_map(said::text).collect::<Vec<_>>().join("\n"),
                more: false,
            })
        }
        SessionUpdate::SessionMessageChunk(chunk) => Some(Event::Report {
            agent: senders.get(&chunk.message_id.to_string())?.clone(),
            text: said::text(chunk.content)?,
            more: true,
        }),
        SessionUpdate::Notice(notice) => Some(Event::Notice {
            severity: wire_name(&notice.severity),
            title: notice.title,
            description: notice.description,
        }),
        SessionUpdate::CompactionUpdate(update) => Some(Event::Compaction {
            id: update.compaction_id.to_string(),
            status: Some(wire_name(&update.status)),
            summary: match update.summary {
                MaybeUndefined::Undefined => None,
                MaybeUndefined::Null => Some(String::new()),
                MaybeUndefined::Value(blocks) => {
                    let texts: Vec<_> = blocks.into_iter().filter_map(said::text).collect();
                    Some(texts.join("\n"))
                }
            },
            more: String::new(),
            error: update.error.value().cloned(),
        }),
        SessionUpdate::CompactionSummaryChunk(chunk) => Some(Event::Compaction {
            id: chunk.compaction_id.to_string(),
            status: None,
            summary: None,
            more: said::text(chunk.content)?,
            error: None,
        }),
        SessionUpdate::CurrentModeUpdate(update) => {
            Some(Event::ModeChanged(update.current_mode_id.to_string()))
        }
        SessionUpdate::ConfigOptionUpdate(update) => Some(Event::Settings(setup::settings(
            update.config_options,
            None,
        ))),
        SessionUpdate::AvailableCommandsUpdate(update) => {
            Some(Event::Commands(setup::commands(update.available_commands)))
        }
        SessionUpdate::PromptSuggestionsUpdate(update) => {
            let all = update.suggestions.into_iter().filter_map(|next| {
                let words: Vec<_> = next.prompt.into_iter().filter_map(said::text).collect();
                let text = words.concat().trim().to_string();
                // ACP has no place for these yet: an agent that does not write them loses nothing.
                let more = next.meta.as_ref().and_then(|meta| meta.get("reply"));
                let more = more.unwrap_or(&serde_json::Value::Null);
                (!text.is_empty()).then(|| Reply {
                    text,
                    about: more["about"].as_str().map(Into::into),
                    advised: more["advised"] == true,
                })
            });
            Some(Event::Next(all.collect()))
        }
        SessionUpdate::Plan(plan) => Some(the_plan(progress::tasks(plan.entries))),
        SessionUpdate::PlanUpdate(update) => match update.plan {
            PlanUpdateContent::Items(plan) => Some(Event::Plan {
                id: plan.plan_id.to_string(),
                plan: Some(Plan::Tasks(progress::tasks(plan.entries))),
            }),
            PlanUpdateContent::Markdown(plan) => Some(Event::Plan {
                id: plan.plan_id.to_string(),
                plan: Some(Plan::Text(match plan.path {
                    Some(path) => {
                        let uri = file_uri(&path);
                        format!(
                            "{}\n\n{}",
                            plan.content,
                            said::link(said::file_name(&uri), &uri)
                        )
                    }
                    None => plan.content,
                })),
            }),
            _ => None,
        },
        SessionUpdate::PlanRemoved(removed) => Some(Event::Plan {
            id: removed.plan_id.to_string(),
            plan: None,
        }),
        SessionUpdate::UsageUpdate(usage) => Some(Event::Usage(Usage {
            used: usage.used,
            size: usage.size,
            cost: usage
                .cost
                .filter(|cost| config.tells_cost && cost.amount > 0.0)
                .map(|cost| Cost {
                    amount: cost.amount,
                    currency: cost.currency,
                }),
        })),
        SessionUpdate::SessionInfoUpdate(info) => info.title.take().map(Event::Title),
        _ => None,
    }
}

fn agent_event(update: SubagentUpdate) -> Event {
    Event::Agent {
        id: update.session_id.to_string(),
        title: update.title.value().cloned(),
        about: update.description.value().cloned(),
        problem: update.state.value().and_then(|state| {
            let state = serde_json::to_value(state).ok()?;
            Some(state["error"]["message"].as_str()?.to_string())
        }),
        stoppable: update
            .capabilities
            .value()
            .map(|capabilities| capabilities.cancel.is_some()),
        state: update.state.value().map(|state| match state {
            // The reason is flattened in the update: read it as the protocol writes it.
            StateUpdate::Idle(idle) => {
                let idle = serde_json::to_value(idle).unwrap_or_default();
                match idle["stopReason"].as_str() {
                    None | Some("end_turn") => WorkState::Ended,
                    Some("cancelled") => WorkState::Stopped,
                    Some(_) => WorkState::Failed,
                }
            }
            _ => WorkState::Running,
        }),
    }
}

fn permission_event(
    request: RequestPermissionRequest,
    agent: Option<String>,
    reply: oneshot::Sender<String>,
) -> Event {
    let fields = request.tool_call.fields;
    let plan = match (fields.kind, &fields.content) {
        (Some(ToolKind::SwitchMode), Some(content)) => Some(said::output(content).text),
        _ => None,
    };
    let deed = deed(
        fields.kind,
        fields.locations.as_deref().unwrap_or_default(),
        fields.raw_input.as_ref(),
    );
    Event::Permission {
        deed,
        title: fields.title.unwrap_or_else(|| "(untitled action)".into()),
        input: fields.raw_input,
        diffs: fields.content.as_deref().map_or_default(diffs),
        plan: plan.filter(|plan| !plan.is_empty()),
        site: None,
        note: None,
        child: None,
        letter: None,
        agent,
        choices: request
            .options
            .into_iter()
            .map(|option| Choice {
                id: option.option_id.to_string(),
                label: option.name,
                kind: match option.kind {
                    PermissionOptionKind::AllowOnce => ChoiceKind::AllowOnce,
                    PermissionOptionKind::AllowAlways => ChoiceKind::AllowAlways,
                    PermissionOptionKind::RejectOnce => ChoiceKind::RejectOnce,
                    PermissionOptionKind::RejectAlways => ChoiceKind::RejectAlways,
                    _ => ChoiceKind::Other,
                },
            })
            .collect(),
        reply,
    }
}

fn diffs(content: &[ToolCallContent]) -> Vec<FileDiff> {
    content
        .iter()
        .filter_map(|item| match item {
            ToolCallContent::Diff(diff) => Some(FileDiff {
                path: on_disk(&diff.path),
                old: diff.old_text.clone(),
                new: diff.new_text.clone(),
            }),
            _ => None,
        })
        .collect()
}

/// Some agents write a Windows path as in an address, `/D:/folder/file`: the same file would count twice.
fn on_disk(path: &Path) -> PathBuf {
    let bare = path.to_str().and_then(|text| text.strip_prefix('/'));
    match bare.map(|bare| (bare, bare.as_bytes())) {
        Some((bare, [drive, b':', b'/' | b'\\', ..])) if drive.is_ascii_alphabetic() => bare.into(),
        _ => path.into(),
    }
}

/// Some agents only tell the name of the tool: add the file it is about.
fn name(title: String, kind: &ToolKind, locations: &[ToolCallLocation]) -> String {
    let [location] = locations else {
        return title;
    };
    match location.path.file_name() {
        Some(file) if *kind != ToolKind::Execute && !title.contains(char::is_whitespace) => {
            format!("{title} {}", file.to_string_lossy())
        }
        _ => title,
    }
}

/// The names under which the tools of the agents say why they act or what they look for.
const REASONS: [&str; 4] = ["description", "pattern", "query", "url"];
const LONGEST_REASON: usize = 160;
const LONGEST_COMMAND: usize = 20_000;

/// Some agents write it in one piece, others as a program and its arguments: a shell,
/// its options, then the command itself.
fn command(input: &serde_json::Value) -> Option<String> {
    let written = match input.get("command")? {
        serde_json::Value::String(line) => line.clone(),
        serde_json::Value::Array(parts) => {
            let parts: Option<Vec<_>> = parts.iter().map(serde_json::Value::as_str).collect();
            match parts?.as_slice() {
                [_, option, line] if matches!(*option, "-c" | "-lc" | "-Command" | "/c") => {
                    (*line).into()
                }
                parts => parts.join(" "),
            }
        }
        _ => return None,
    };
    let line = written.trim();
    (!line.is_empty()).then(|| line.chars().take(LONGEST_COMMAND).collect())
}

fn deed(
    kind: Option<ToolKind>,
    locations: &[ToolCallLocation],
    input: Option<&serde_json::Value>,
) -> Deed {
    let file = match locations {
        [only] => only.path.file_name(),
        _ => None,
    };
    let about = REASONS
        .iter()
        .find_map(|name| input?.get(name)?.as_str())
        .and_then(|words| words.lines().find(|line| !line.trim().is_empty()))
        .map(|line| line.trim().chars().take(LONGEST_REASON).collect());
    Deed {
        kind: kind.as_ref().map(wire_name),
        file: file.map(|file| file.to_string_lossy().into_owned()),
        about,
        command: input.and_then(command),
        place: match locations {
            [only] => Some(Place {
                path: on_disk(&only.path),
                line: only.line,
            }),
            _ => None,
        },
    }
}

/// A command that a result says is in the background.
fn trace(raw: &serde_json::Value, result: &str, hints: &BackgroundHints) -> Option<Trace> {
    let process = raw.pointer(hints.process.as_deref()?)?.as_u64()?;
    let words = hints.output_after.as_deref()?;
    let path = result.lines().find_map(|line| line.strip_prefix(words))?;
    Some(Trace {
        output: path.trim().into(),
        process: Some(process.try_into().ok()?),
    })
}

/// The protocol's own spelling of an enum value, e.g. `end_turn`.
pub(crate) fn wire_name(value: &impl serde::Serialize) -> String {
    match serde_json::to_value(value) {
        Ok(serde_json::Value::String(name)) => name,
        other => format!("{other:?}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_command_is_what_the_agent_runs() {
        use serde_json::json;
        let read = |input: serde_json::Value| command(&input);
        assert_eq!(read(json!({ "command": " ls -l\n" })).unwrap(), "ls -l");
        assert_eq!(
            read(json!({ "command": ["bash", "-lc", "ls | wc"] })).unwrap(),
            "ls | wc"
        );
        assert_eq!(
            read(json!({ "command": ["git", "status"] })).unwrap(),
            "git status"
        );
        for nothing in [json!({}), json!({ "command": "" }), json!({ "command": 3 })] {
            assert_eq!(read(nothing), None);
        }
    }

    #[tokio::test]
    async fn slow_is_not_lost() {
        let late = timeout(Duration::ZERO, std::future::pending::<()>()).await;
        assert!(was_late(&late.context("in time").unwrap_err()));
        assert!(!was_late(&anyhow!("unknown session")));
    }

    #[test]
    fn a_windows_path_written_as_in_an_address_is_the_same_file() {
        for (written, meant) in [
            ("/D:/demo/calc.py", "D:/demo/calc.py"),
            ("D:\\demo\\calc.py", "D:\\demo\\calc.py"),
            ("/home/me/calc.py", "/home/me/calc.py"),
            ("calc.py", "calc.py"),
        ] {
            assert_eq!(on_disk(Path::new(written)), Path::new(meant));
        }
    }
}
