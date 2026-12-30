//! The conversations: which agent works in each, what is sent, saved and told to the interface.

use std::{
    collections::{BTreeMap, HashMap, HashSet, VecDeque, hash_map},
    path::{Path, PathBuf},
    sync::{Arc, Mutex, MutexGuard, PoisonError, RwLock, RwLockReadGuard, Weak},
    time::{Duration, Instant, SystemTime},
};

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use tokio::sync::{broadcast, mpsc, oneshot};

use crate::{
    Access, AgentConfig, Answers, Choice, ChoiceKind, Cost, Elsewhere, Event, Field, FileDiff,
    Image, InSight, Limit, Login, LoginState, Message, Progress, Session, Setting, Setup,
    SiteRequest,
    artifacts::{Artifact, Artifacts, Look, Maker, Own, Shown, WithArtifacts},
    background::{self, Trace, Work, WorkKind, WorkState},
    brain::{self, Brain},
    branch,
    children::{self, Child, ChildDraft, Letter, Proposer, Reach, WithChildren},
    connectors,
    diagram::{Diagram, DiagramView, WithDiagram},
    elsewhere, handover,
    layers::{self, Layer},
    login::{self, Ask, Gift, Given, Told},
    memory::{self, Draft, Memory, Proposal, WithMemory},
    merge::{self, MergePlan},
    places::Places,
    progress::{Plan, Reply},
    project::{self, Explanation, Page, Project, WithProject},
    pulse::{self, Pulse},
    replies::{self, WithReplies},
    repository::{self, Address},
    session::{self, Offer, Point, SIGNED_OUT},
    setup,
    snapshot::{Change, ChangeKind, Changes, Lines, Snapshots},
    store::{
        Choices, Conversation, Deed, Entry, EntryKind, Found, Store, Tool, folder_key, is_within,
        now,
    },
    tools::{self, Host, NoTools, Toolbox},
    updates::{self, AgentUpdate},
    worktree::{self, CopiedFolder, SeparateCopy, Unsaved},
};

#[derive(Debug, Clone, Serialize)]
pub struct Permission {
    pub id: u64,
    pub title: String,
    #[serde(flatten)]
    pub deed: Deed,
    pub input: Option<serde_json::Value>,
    pub diffs: Vec<FileDiff>,
    /// The plan to approve, in Markdown.
    pub plan: Option<String>,
    pub site: Option<SiteRequest>,
    /// The note to keep, which the user may change first.
    pub note: Option<Box<Proposal>>,
    /// The conversation to open, which the user may change first.
    pub child: Option<Box<ChildDraft>>,
    /// The message to another conversation, which the user may change first.
    pub letter: Option<Box<Letter>>,
    /// The title of the other agent that asks.
    pub agent: Option<String>,
    pub choices: Vec<Choice>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Question {
    pub id: u64,
    pub message: String,
    pub fields: Vec<Field>,
    /// The page where the user answers, in place of `fields`.
    pub page: Option<String>,
    /// What the agent calls it.
    #[serde(skip)]
    pub page_id: Option<String>,
}

/// A message to send later.
#[derive(Debug, Clone, Serialize)]
pub struct Later {
    pub id: i64,
    pub conversation: i64,
    pub message: Outgoing,
    /// When, in milliseconds. Without it: once the agent has finished.
    pub at: Option<i64>,
}

/// A message written by the user, or by an agent when it says so.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Outgoing {
    pub text: String,
    #[serde(default)]
    pub images: Vec<Image>,
    /// Project files the text mentions, relative to the folder.
    #[serde(default)]
    pub files: Vec<String>,
    /// Written by the agent of another conversation: `from`, or the one that this one was opened from.
    #[serde(default)]
    pub by_agent: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub from: Option<i64>,
}

fn check(message: &Outgoing) -> Result<()> {
    if message.text.trim().is_empty() && message.images.is_empty() {
        bail!("the message is empty");
    }
    Ok(())
}

/// Brings back the copy of a conversation, if it has one that is gone.
async fn copy_back(store: &Mutex<Store>, id: i64) -> Result<()> {
    change_copy(store, id, async |copy| worktree::bring_back(copy).await).await
}

/// Remembers the last commit of its copy.
async fn see_copy(store: &Mutex<Store>, id: i64) -> Result<()> {
    change_copy(store, id, async |copy| Ok(worktree::see(copy).await)).await
}

async fn change_copy(
    store: &Mutex<Store>,
    id: i64,
    change: impl AsyncFnOnce(&mut SeparateCopy) -> Result<bool>,
) -> Result<()> {
    let mut value = lock(store).conversation(id)?;
    // A question asked apart is in the copy of its conversation.
    if let Some(origin) = value.origin.filter(|_| value.aside) {
        value = lock(store).conversation(origin)?;
    }
    let Some(copy) = &mut value.copy else {
        return Ok(());
    };
    // What was done before an error is done.
    let changed = change(copy).await;
    if !matches!(changed, Ok(false)) {
        lock(store).set_copy(value.id, copy, &value.folder)?;
    }
    changed.map(|_| ())
}

impl From<&str> for Outgoing {
    fn from(text: &str) -> Self {
        Self {
            text: text.into(),
            ..Self::default()
        }
    }
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Status {
    /// The agent is working on a message.
    pub running: bool,
    /// The agent process exists, and may have background commands.
    pub live: bool,
    /// The agent sums up the conversation, to make room.
    pub compacting: bool,
    pub permissions: Vec<Permission>,
    pub questions: Vec<Question>,
    /// What goes on beside the conversation, and what ended since the latest
    /// message.
    pub background: Vec<Work>,
}

impl Status {
    /// An agent may be changing files.
    pub(crate) fn is_busy(&self) -> bool {
        let agent = |work: &Work| work.kind == WorkKind::Agent && work.is_running();
        self.running || self.background.iter().any(agent)
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Update {
    Conversation {
        value: Conversation,
    },
    /// A new entry, or the new state of an existing one.
    Entry {
        conversation: i64,
        entry: Entry,
    },
    Append {
        conversation: i64,
        seq: i64,
        /// UTF-16 length of the text before this piece, so that a client that
        /// already has it can tell.
        offset: usize,
        text: String,
    },
    Status {
        conversation: i64,
        status: Status,
    },
    Setup {
        conversation: i64,
        setup: Setup,
    },
    Progress {
        conversation: i64,
        progress: Progress,
    },
    /// The messages to send later, all of them.
    Later {
        conversation: i64,
        messages: Vec<Later>,
    },
    /// The entry `seq` and those after it are gone.
    Rewound {
        conversation: i64,
        seq: i64,
    },
    Deleted {
        conversation: i64,
    },
    /// What the account of an agent has left.
    Limits {
        agent: String,
        limits: Vec<Limit>,
    },
    /// An agent told that something was paid.
    Spent {
        agent: String,
    },
    /// An agent told what it offers, without a conversation.
    Offered {
        agent: String,
    },
    /// Whether the user is signed in to an agent. Kept only while SEMPER runs.
    Login {
        agent: String,
        login: Login,
    },
}

#[derive(Debug, Serialize)]
pub struct Opened {
    pub entries: Vec<Entry>,
    pub status: Status,
    pub setup: Setup,
    pub progress: Progress,
    pub later: Vec<Later>,
}

/// What changed in the project since a message.
#[derive(Debug, Serialize)]
pub struct ChangesSince {
    /// The message, by entry.
    pub seq: i64,
    /// Those whose state was saved, the one where the agent starts first.
    pub folders: Vec<Changes>,
}

/// Files of a folder to put back, from the state the user saw to the state
/// `target`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PutBack {
    pub folder: String,
    pub target: String,
    pub seen: String,
    pub paths: Vec<String>,
    /// Only those lines of the only path.
    #[serde(default)]
    pub lines: Option<Lines>,
}

/// Longest wait for the state of the folder to be saved before a message goes.
const SNAPSHOT_TIMEOUT: Duration = Duration::from_secs(60);
/// The same, once it has failed.
const SNAPSHOT_RETRY: Duration = Duration::from_secs(5);

enum Action {
    /// Starts the agent, so that it is ready when the user is.
    Wake,
    Send(Outgoing),
    /// Sends the next message of those to send later, unless the agent works.
    Next,
    /// Goes on with what came out of a conversation opened from this one, unless
    /// the agent works.
    Hear(i64),
    /// The user opened a conversation from this one.
    Opened(Child),
    Answer {
        permission: u64,
        choice: String,
    },
    Reply {
        question: u64,
        answers: Option<Answers>,
    },
    Set {
        id: String,
        value: String,
    },
    /// The user named the conversation.
    Title(String),
    /// SEMPER itself needs the user's approval, for something the agent wants.
    Ask(Box<Event>),
    /// The agent drew something.
    Draw(Diagram),
    Offer(Vec<Reply>),
    /// And the version that it takes the place of.
    Present(Shown, Option<i64>),
    /// Stops one work of the background.
    StopWork(String),
    /// Stops the agent if it runs this program and does nothing.
    Rest(String),
    Stop(oneshot::Sender<()>),
}

/// The files that changed while the agent answered a message, whoever did it: an
/// agent also changes some with its commands.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TurnChanges {
    /// The `seq` of the message.
    pub message: i64,
    pub files: Vec<TurnFile>,
    /// How many more there are.
    pub more: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TurnFile {
    /// Absolute.
    pub path: String,
    pub kind: ChangeKind,
    pub added: usize,
    pub removed: usize,
}

/// A command can write thousands of files.
const TURN_FILES: usize = 200;

/// In a large folder, the end of an answer does not wait for the list of its files.
const SUMMARY_TIMEOUT: Duration = Duration::from_secs(3);

/// An agent takes hundreds of megabytes. One that does nothing for this long is stopped, and
/// goes on where it was when the user writes again.
const REST: Duration = Duration::from_secs(10 * 60);

/// How often the commands in the background are looked at.
const WATCH: Duration = Duration::from_secs(1);

/// How often an update looks whether the agent is free.
const UPDATE_WATCH: Duration = Duration::from_millis(500);

struct Live {
    actions: mpsc::UnboundedSender<Action>,
    status: Arc<Mutex<Status>>,
}

/// Those of the user, as last set.
type Agents = Arc<RwLock<BTreeMap<String, AgentConfig>>>;
type AgentsGuard<'a> = RwLockReadGuard<'a, BTreeMap<String, AgentConfig>>;

/// By program, as two agents may share one. Open to all the sessions, or shut while it is updated.
type Doors = Arc<Mutex<HashMap<String, Arc<tokio::sync::RwLock<()>>>>>;

fn door(doors: &Doors, config: &AgentConfig) -> Arc<tokio::sync::RwLock<()>> {
    let program = config.usual_program().to_lowercase();
    lock(doors).entry(program).or_default().clone()
}

type Notify = Arc<dyn Fn(Update) + Send + Sync>;

/// Runs conversations: starts and resumes agents, saves everything that
/// happens, and reports it through `notify`.
pub struct Engine {
    agents: Agents,
    store: Arc<Mutex<Store>>,
    snapshots: Arc<Snapshots>,
    /// Where the copies of projects are made.
    copies: PathBuf,
    /// Where the folders of the conversations without a project are made.
    loose: PathBuf,
    live: Arc<Mutex<HashMap<i64, Live>>>,
    notify: Notify,
    /// The latest limits of each agent's account.
    limits: Limits,
    logins: Logins,
    /// Tells who waits for the user to sign in to stop.
    signing: broadcast::Sender<()>,
    tools: Option<Tools>,
    brain: Option<Arc<Brain>>,
    artifacts: Option<Arc<Artifacts>>,
    /// What the user allowed for as long as SEMPER runs, by conversation.
    allowed: Mutex<HashSet<(i64, String)>>,
    /// What the user allowed on web sites, by conversation, and when.
    sites: Mutex<HashMap<(i64, String), (Access, Instant)>>,
    /// Held while asking about a site, with the last refusal. Several tools
    /// may need the same answer.
    refused: Mutex<HashMap<i64, Refusal>>,
    stop_download: broadcast::Sender<()>,
    /// The agents that were asked what they offer, in this run.
    looked: tokio::sync::Mutex<HashSet<String>>,
    doors: Doors,
    /// The agents are asked to erase one time after the other.
    erasing: tokio::sync::Mutex<()>,
    /// The conversations whose separate copy is being made: nobody writes there yet.
    making: Mutex<HashSet<i64>>,
    /// How long an agent may do nothing before it is stopped.
    rest: Duration,
}

type Limits = Arc<Mutex<BTreeMap<String, Vec<Limit>>>>;

/// What the agents told of the accounts of the user, for as long as SEMPER runs.
type Logins = Arc<Mutex<BTreeMap<String, Login>>>;

type Refusal = Arc<tokio::sync::Mutex<Option<(SiteRequest, Instant)>>>;

/// How long a site stays allowed in a conversation.
const SITE_ALLOWED: Duration = Duration::from_secs(24 * 60 * 60);

/// Each agent has a file of its own for the rules of a project, and would write there what the others never read.
const SHARED: &str = "SEMPER, the application that runs you, lets the user work on this project with \
    agents of several makers. They all read the instructions of a project in the AGENTS.md at its \
    root, and so do you. So when you create the instruction file of a project, also for a command \
    such as /init that names another file, write AGENTS.md and no other. A project that already \
    has an instruction file keeps the one it has.";

const ASIDE: &str = "The user asks you questions apart from their main conversation about this \
    project, so as not to disturb it. You are told what was said there. The work itself goes on \
    there, and the user takes your answer to it. Go straight to the answer.";

/// What the agent is told of a project of several folders.
fn several_folders(first: &str, others: &[String]) -> String {
    format!(
        "This project has several folders. You start in {first}. These belong to it as well, and \
         you may use them the same way, with their full paths:\n- {}",
        others.join("\n- ")
    )
}

/// What the agent is told when it compares the project with another one.
fn two_projects(first: &str, other: &[String]) -> String {
    format!(
        "The user asks you to compare two projects. You start in the first one, {first}. The \
         second one is another project, which you may read as well, with its full path:\n- {}\n\
         They expect an answer, and no change in either.",
        other.join("\n- ")
    )
}

/// What the agent is told of the folders of a separate copy.
fn several_copies(copy: &SeparateCopy, others: &[String]) -> String {
    let known = |folder: &&CopiedFolder| folder.branch.is_some() || others.contains(&folder.to);
    let (copied, real): (Vec<_>, Vec<_>) = copy
        .folders
        .iter()
        .filter(known)
        .partition(|folder| folder.branch.is_some());
    let mut text = String::new();
    if copied.len() > 1 {
        text.push_str(
            "\n\nThey are copies made for this conversation, each on its own Git branch. The user \
             brings back what is committed, from all of them together: commit in each one that \
             you change.",
        );
    }
    for folder in real {
        let line = format!(
            "\n\n{} is not a copy: it is the folder of the user itself. Change it only if they \
             ask for it.",
            folder.to
        );
        text.push_str(&line);
    }
    text
}

/// Whether its agent may use this folder or a copy of it, or its project is there.
fn uses(conversation: &Conversation, key: &str) -> bool {
    let copy = conversation.copy.iter().flat_map(|copy| &copy.folders);
    let mut folders = conversation
        .all_folders()
        .chain(copy.map(|folder| &*folder.from));
    folder_key(conversation.project()) == key || folders.any(|folder| folder_key(folder) == key)
}

fn known_folder<'a>(conversation: &'a Conversation, folder: &str) -> Result<&'a str> {
    let key = folder_key(folder);
    conversation
        .all_folders()
        .find(|known| folder_key(known) == key)
        .context("this folder is not one of the project")
}

/// The tools offered to agents, and the program that links them.
type Tools = (Arc<dyn Toolbox>, PathBuf);

impl Engine {
    /// `snapshots` and `copies` are folders of its own, to keep the states of
    /// the projects and their separate copies.
    pub fn new(
        agents: BTreeMap<String, AgentConfig>,
        store: Store,
        snapshots: PathBuf,
        copies: PathBuf,
        notify: impl Fn(Update) + Send + Sync + 'static,
    ) -> Self {
        let leftovers = copies.clone();
        let loose = copies.with_file_name("talks");
        std::thread::spawn(move || worktree::clean(&leftovers));
        // Nice to have: not knowing is no failure.
        let limits = store.limits().unwrap_or_default();
        Self {
            agents: Arc::new(RwLock::new(agents)),
            store: Arc::new(Mutex::new(store)),
            snapshots: Arc::new(Snapshots::new(snapshots)),
            copies,
            loose,
            live: Default::default(),
            notify: Arc::new(notify),
            limits: Arc::new(Mutex::new(limits)),
            logins: Default::default(),
            signing: broadcast::channel(1).0,
            tools: None,
            brain: None,
            artifacts: None,
            allowed: Default::default(),
            sites: Default::default(),
            refused: Default::default(),
            stop_download: broadcast::channel(1).0,
            looked: Default::default(),
            doors: Default::default(),
            erasing: Default::default(),
            making: Default::default(),
            rest: REST,
        }
    }

    /// Stops an agent that does nothing after this long.
    pub fn with_rest(mut self, rest: Duration) -> Self {
        self.rest = rest;
        self
    }

    /// Offers `tools` to every agent. `program` must call `bridge` when its
    /// first argument is `BRIDGE`.
    pub fn with_tools(mut self, tools: Arc<dyn Toolbox>, program: PathBuf) -> Self {
        self.tools = Some((tools, program));
        self
    }

    /// Tells every agent what the user wants them all to know.
    pub fn with_brain(mut self, brain: Brain) -> Self {
        self.brain = Some(Arc::new(brain));
        self
    }

    /// Where the folders of the conversations without a project are made.
    pub fn with_loose(mut self, folder: PathBuf) -> Self {
        self.loose = folder;
        self
    }

    /// Lets agents show what they make, and see it with `look`. `folder` is where it is kept.
    pub fn with_artifacts(mut self, folder: PathBuf, look: Option<Look>) -> Self {
        let artifacts = Artifacts::new(folder, self.store.clone(), look);
        self.artifacts = Some(Arc::new(artifacts));
        self
    }

    pub fn artifacts(&self) -> Result<&Artifacts> {
        self.artifacts.as_deref().context("no artifacts")
    }

    /// Those of the project of a conversation, the latest first.
    pub fn made_artifacts(&self, id: i64) -> Result<Vec<Artifact>> {
        let conversation = self.store().conversation(id)?;
        self.artifacts()?.list(conversation.project())
    }

    pub fn brain(&self) -> Result<&Brain> {
        self.brain.as_deref().context("no brain")
    }

    /// Asks the user to approve `action`, which must say exactly what will
    /// happen. Anything but a clear yes is a no.
    pub async fn ask(&self, id: i64, action: &str, input: serde_json::Value) -> bool {
        let known = (id, format!("{action}\n{input}"));
        if lock(&self.allowed).contains(&known) {
            return true;
        }
        let choice = |id: &str, kind| Choice {
            id: id.into(),
            label: action.into(),
            kind,
        };
        let choices = vec![
            choice("once", ChoiceKind::AllowOnce),
            choice("no", ChoiceKind::RejectOnce),
            choice("always", ChoiceKind::AllowAlways),
        ];
        let answer = self.request(id, action.into(), Some(input), None, choices);
        match answer.await.as_deref() {
            Some("always") => {
                lock(&self.allowed).insert(known);
                true
            }
            Some("once") => true,
            _ => false,
        }
    }

    /// Shows a request of SEMPER itself. `None` when the turn ends first, or
    /// when no agent is there.
    async fn request(
        &self,
        id: i64,
        title: String,
        input: Option<serde_json::Value>,
        site: Option<SiteRequest>,
        choices: Vec<Choice>,
    ) -> Option<String> {
        let (reply, answer) = oneshot::channel();
        // Without a site, it is a server to start.
        let deed = Deed {
            kind: site.is_none().then(|| "execute".into()),
            ..Deed::default()
        };
        let event = Event::Permission {
            title,
            deed,
            input,
            diffs: Vec::new(),
            plan: None,
            site,
            note: None,
            child: None,
            letter: None,
            agent: None,
            choices,
            reply,
        };
        let live = lock(&self.live).get(&id)?.actions.clone();
        live.send(Action::Ask(Box::new(event))).ok()?;
        answer.await.ok()
    }

    /// What the agent of a conversation may do on a web site now.
    pub fn site_access(&self, id: i64, site: &str) -> Result<Option<Access>> {
        let granted = lock(&self.sites)
            .get(&(id, site.to_string()))
            .filter(|(_, since)| since.elapsed() < SITE_ALLOWED)
            .map(|(access, _)| *access);
        if granted.is_some() {
            return Ok(granted);
        }
        Ok(self.store().can_read(site)?.then_some(Access::Read))
    }

    /// Asks the user to open a web site to the agent, unless they already did.
    /// Acting is allowed for this conversation at most, never for good.
    pub async fn ask_site(&self, id: i64, site: &str, access: Access) -> Result<bool> {
        let asked = Instant::now();
        let refused = lock(&self.refused).entry(id).or_default().clone();
        let mut refused = refused.lock().await;
        if self.site_access(id, site)? >= Some(access) {
            return Ok(true);
        }
        let request = SiteRequest {
            site: site.into(),
            access,
        };
        // Refused while this call was waiting.
        if refused
            .as_ref()
            .is_some_and(|(what, when)| *what == request && *when > asked)
        {
            return Ok(false);
        }
        let choice = |id: &str, kind| Choice {
            id: id.into(),
            label: site.into(),
            kind,
        };
        let mut choices = vec![
            choice("once", ChoiceKind::AllowOnce),
            choice("no", ChoiceKind::RejectOnce),
        ];
        if access == Access::Read {
            choices.push(choice("always", ChoiceKind::AllowAlways));
        }
        let answer = self
            .request(id, site.into(), None, Some(request.clone()), choices)
            .await;
        match answer.as_deref() {
            Some("always") if access == Access::Read => self.store().allow_reading(site)?,
            Some("once") => {
                lock(&self.sites).insert((id, site.into()), (access, Instant::now()));
            }
            _ => {
                *refused = Some((request, Instant::now()));
                return Ok(false);
            }
        }
        Ok(true)
    }

    /// Takes back everything allowed on a web site, in every conversation.
    pub fn forget_site(&self, site: &str) -> Result<()> {
        self.store().forget_site(site)?;
        lock(&self.sites).retain(|(_, known), _| known != site);
        Ok(())
    }

    /// What the account of each agent has left, as last reported.
    pub fn limits(&self) -> BTreeMap<String, Vec<Limit>> {
        lock(&self.limits).clone()
    }

    pub fn agents(&self) -> BTreeMap<String, AgentConfig> {
        read(&self.agents).clone()
    }

    /// An agent at work keeps what it started with until the next message.
    pub fn set_agents(&self, agents: BTreeMap<String, AgentConfig>) {
        *self.agents.write().unwrap_or_else(PoisonError::into_inner) = agents;
    }

    /// One that the user wants to use.
    fn agent(&self, id: &str) -> Result<AgentConfig> {
        wanted(&self.agents, id)
    }

    pub fn store(&self) -> MutexGuard<'_, Store> {
        lock(&self.store)
    }

    /// Lets agents work there, or no longer. Those that are running are stopped:
    /// they started with other rights.
    pub async fn trust(&self, folder: &str, trusted: bool) -> Result<()> {
        if self.store().is_trusted(folder)? == trusted {
            return Ok(());
        }
        self.release(folder).await?;
        let key = folder_key(folder);
        let conversations = self.store().conversations()?;
        let used: Vec<i64> = conversations
            .iter()
            .filter(|conversation| uses(conversation, &key))
            .map(|conversation| conversation.id)
            .collect();
        let conversations = {
            let store = self.store();
            match trusted {
                true => store.trust(folder)?,
                false => store.distrust(folder)?,
            }
            store.conversations()?
        };
        let key = folder_key(folder);
        for value in conversations {
            if used.contains(&value.id) || folder_key(value.project()) == key {
                (self.notify)(Update::Conversation { value });
            }
        }
        Ok(())
    }

    /// Adds a folder to a project. Fails with `untrusted` until the user trusts
    /// it, and with `overlap` if it is inside another one, or around it. The
    /// agents learn it with their next message.
    pub fn add_folder(&self, project: &str, folder: &str) -> Result<()> {
        let folder = folder.trim_end_matches(['\\', '/']);
        if !Path::new(folder).is_dir() {
            bail!("{folder} is not a folder");
        }
        {
            let store = self.store();
            let key = folder_key(folder);
            for known in std::iter::once(project.into()).chain(store.folders(project)?) {
                let known = folder_key(&known);
                if is_within(&key, &known) || is_within(&known, &key) {
                    bail!("overlap");
                }
            }
            // Last: the user must not trust one that cannot be added.
            if !store.is_trusted(project)? || !store.is_trusted(folder)? {
                bail!("untrusted");
            }
            store.add_folder(project, folder)?;
        }
        self.tell_project(project)
    }

    /// Its files stay where they are.
    pub fn remove_folder(&self, project: &str, folder: &str) -> Result<()> {
        self.store().remove_folder(project, folder)?;
        self.tell_project(project)
    }

    fn tell_project(&self, project: &str) -> Result<()> {
        let conversations = self.store().conversations()?;
        let key = folder_key(project);
        for value in conversations {
            if folder_key(value.project()) == key {
                (self.notify)(Update::Conversation { value });
            }
        }
        Ok(())
    }

    /// Stops every agent that may use a folder. The next one starts from nothing.
    async fn release(&self, folder: &str) -> Result<()> {
        let conversations = self.store().conversations()?;
        let key = folder_key(folder);
        for conversation in conversations {
            if uses(&conversation, &key) {
                self.stop(conversation.id).await?;
                lock(&self.live).remove(&conversation.id);
            }
        }
        Ok(())
    }

    /// Downloads a repository into a folder of the user, below `parent`, to work
    /// on it. Returns its folder, which they still have to trust. Fails with
    /// `exists` if there is one of that name.
    pub async fn clone_repository(&self, address: &str, parent: &Path) -> Result<String> {
        let address = Address::read(address)?;
        let folder = parent.join(address.name());
        let url = address.url_to_work();
        let mut stopped = self.stop_download.subscribe();
        tokio::select! {
            result = repository::clone(&url, &folder) => result?,
            _ = stopped.recv() => {
                repository::give_up(&repository::unfinished(&folder)?).await;
                bail!("stopped")
            }
        }
        Ok(folder.to_string_lossy().into_owned())
    }

    /// Makes an empty folder for a new project, below `parent`. There is nothing
    /// in it to be wary of: it is trusted. Fails with `exists` or `bad_name`.
    pub fn new_project(&self, parent: &Path, name: &str) -> Result<String> {
        let folder = repository::make(parent, name)?;
        let folder = folder.to_string_lossy().into_owned();
        self.store().trust(&folder)?;
        Ok(folder)
    }

    /// Makes the empty folder of a conversation without a project, named after its
    /// first words.
    pub fn loose_folder(&self, words: &str) -> Result<String> {
        let folder = repository::make_from(&self.loose, &title(words))?;
        let folder = folder.to_string_lossy().into_owned();
        self.store().add_loose(&folder)?;
        Ok(folder)
    }

    /// The folder of the conversation becomes a project, where it is.
    pub fn make_project(&self, id: i64) -> Result<()> {
        let project = {
            let store = self.store();
            let conversation = store.conversation(id)?;
            store.settle(conversation.project())?;
            conversation.project().to_string()
        };
        self.tell_project(&project)
    }

    /// Where the user keeps their projects: next to the latest one.
    pub fn projects_folder(&self) -> Result<Option<PathBuf>> {
        let conversations = self.store().conversations()?;
        let mut projects = conversations
            .iter()
            .filter(|conversation| !conversation.loose)
            .map(|conversation| Path::new(conversation.project()));
        let project = projects.find(|project| project.is_dir());
        Ok(project.and_then(Path::parent).map(Into::into))
    }

    pub fn stop_download(&self) {
        let _ = self.stop_download.send(());
    }

    pub fn create(&self, folder: &str, agent: &str) -> Result<Conversation> {
        let config = self.trusted_with(agent, folder)?;
        let store = self.store();
        let latest = store.latest_setup(agent)?;
        let conversation = store.create(folder, agent)?;
        self.set_up(&store, &conversation, latest, config.start)?;
        Ok(conversation)
    }

    /// What a new conversation with this agent would have, for the user to change it
    /// before the first message. Empty when the agent never started.
    pub fn beginning(&self, agent: &str) -> Result<Setup> {
        let start = self.agent(agent)?.start;
        let latest = self.store().latest_setup(agent)?;
        Ok(self.prepare(&self.store(), agent, latest, start)?.0)
    }

    /// Like `create`, or `create_apart`, with the settings `chosen` for it. A
    /// conversation of the project that nobody wrote in is used first. `from` is the
    /// branch that a copy starts from, if not the one the project is on.
    pub async fn begin(
        &self,
        folder: &str,
        agent: &str,
        apart: bool,
        from: Option<&str>,
        chosen: Choices,
    ) -> Result<Conversation> {
        let latest = self.store().latest_setup(agent)?;
        let blank = {
            let making = lock(&self.making);
            let blank = self.store().blank(folder)?;
            blank.filter(|blank| !apart && !making.contains(&blank.id))
        };
        // Its first message may wait for the agent to start.
        let blank = blank.filter(|blank| self.not_running(blank.id).is_ok());
        let value = match blank {
            Some(blank) => {
                self.agent(agent)?;
                self.stop(blank.id).await?;
                lock(&self.live).remove(&blank.id);
                self.store().hand_over(blank.id, agent)?
            }
            None if apart => self.create_apart(folder, agent, from).await?,
            None => self.create(folder, agent)?,
        };
        let mut start = self.agent(agent)?.start;
        start.extend(chosen);
        self.set_up(&self.store(), &value, latest, start)?;
        Ok(value)
    }

    /// See [`Store::search`]. On its own connection: a long history takes a moment, and
    /// what the agents say does not wait for it.
    pub async fn search(&self, words: String) -> Result<Vec<Found>> {
        let path = self.store().path()?;
        tokio::task::spawn_blocking(move || Store::reader(&path)?.search(&words)).await?
    }

    /// The models each agent offered last, when it is known.
    pub fn models(&self) -> Result<BTreeMap<String, Option<Setting>>> {
        let store = self.store();
        let models = |agent: &String| {
            let settings = store.latest_setup(agent)?.0.settings;
            let model = settings
                .into_iter()
                .find(|setting| setting.category.as_deref() == Some("model"));
            Ok((agent.clone(), model))
        };
        read(&self.agents).keys().map(models).collect()
    }

    /// Same settings as before, but the mode is the one the agent begins in, unless
    /// `start` says so.
    fn set_up(
        &self,
        store: &Store,
        conversation: &Conversation,
        latest: (Setup, Choices),
        start: Choices,
    ) -> Result<()> {
        let (setup, choices) = self.prepare(store, &conversation.agent, latest, start)?;
        store.set_setup(conversation.id, &setup, &choices)
    }

    fn prepare(
        &self,
        store: &Store,
        agent: &str,
        (mut setup, mut choices): (Setup, Choices),
        start: Choices,
    ) -> Result<(Setup, Choices)> {
        if let Some(setting) = setup.settings.iter_mut().find(|setting| setting.is_mode()) {
            choices.remove(&setting.id);
            // Empty until the agent told once the one it begins in.
            setting.value = store.own_mode(agent)?.unwrap_or_default();
        }
        // As it will be once the agent has started.
        for setting in &mut setup.settings {
            setting.name_level();
        }
        for (id, value) in start {
            let setting = setup.settings.iter_mut().find(|setting| setting.id == id);
            if let Some(setting) = setting
                && setting.offers(&value)
            {
                setting.value.clone_from(&value);
                choices.insert(id, value);
            }
        }
        Ok((setup, choices))
    }

    /// The mode that the user chose for this agent. What follows from a conversation keeps
    /// the rest of its settings.
    fn start_mode(&self, agent: &str, setup: &Setup) -> Result<Choices> {
        let mut start = self.agent(agent)?.start;
        start.retain(|id, _| setup.settings.iter().any(|s| s.is_mode() && s.id == *id));
        Ok(start)
    }

    /// The agent made a session for something that then failed: it is to erase it.
    fn or_leave<T>(&self, agent: &str, session: Option<&str>, result: Result<T>) -> Result<T> {
        if let (Err(_), Some(session)) = (&result, session) {
            self.store().leave(agent, session)?;
        }
        result
    }

    /// A second conversation that starts like this one: with all of it, or with
    /// what came before the message `before`. The original does not change.
    pub async fn duplicate(
        &self,
        id: i64,
        before: Option<i64>,
        title: &str,
    ) -> Result<Conversation> {
        let conversation = self.store().conversation(id)?;
        if conversation.copy.is_some() {
            bail!("apart");
        }
        if conversation.aside {
            bail!("aside");
        }
        self.not_running(id)?;
        let session = self.branch(&conversation, before).await?;
        // What it said meanwhile is not in the copy of its session.
        self.or_leave(
            &conversation.agent,
            session.as_deref(),
            self.not_running(id),
        )?;
        let store = self.store();
        let copy = store.duplicate(id, before, title, session.as_deref())?;
        let latest = store.setup(id)?;
        let start = self.start_mode(&copy.agent, &latest.0)?;
        self.set_up(&store, &copy, latest, start)?;
        if session.is_none() {
            self.tell_context_lost(&store, copy.id)?;
        } else if before.is_none() {
            store.set_progress(copy.id, &store.progress(id)?)?;
        }
        Ok(copy)
    }

    /// A conversation to ask questions about this one, which goes on alone. Its
    /// agent knows what was said.
    pub fn create_aside(&self, id: i64) -> Result<Conversation> {
        let store = self.store();
        let origin = store.conversation(id)?;
        if origin.aside {
            bail!("aside");
        }
        let latest = store.setup(id)?;
        let start = self.start_mode(&origin.agent, &latest.0)?;
        let value = store.create_aside(id)?;
        self.set_up(&store, &value, latest, start)?;
        store.conversation(value.id)
    }

    /// A conversation that explains the project of this one, on the page of the project. It gets
    /// nothing of what was said here. `chosen`: another agent, and what the user picked for it.
    pub fn create_explaining(
        &self,
        id: i64,
        chosen: Option<(String, Choices)>,
        title: &str,
    ) -> Result<Conversation> {
        self.create_reader(id, chosen, |store, agent| {
            store.create_explaining(id, agent, title)
        })
    }

    /// A conversation that compares the project of this one with the one of the folder `beside`.
    /// As above for the rest. The user trusted that folder before.
    pub fn create_comparing(
        &self,
        id: i64,
        beside: &str,
        chosen: Option<(String, Choices)>,
        title: &str,
    ) -> Result<Conversation> {
        self.create_reader(id, chosen, |store, agent| {
            if !store.is_trusted(beside)? {
                bail!("untrusted");
            }
            store.create_comparing(id, beside, agent, title)
        })
    }

    /// An aside that is not about what was said in this conversation.
    fn create_reader(
        &self,
        id: i64,
        chosen: Option<(String, Choices)>,
        make: impl FnOnce(&Store, &str) -> Result<Conversation>,
    ) -> Result<Conversation> {
        let store = self.store();
        let origin = store.conversation(id)?;
        if origin.aside {
            bail!("aside");
        }
        let (agent, latest, start) = match chosen {
            Some((agent, picked)) => {
                let mut start = self.agent(&agent)?.start;
                start.extend(picked);
                let latest = store.latest_setup(&agent)?;
                (agent, latest, start)
            }
            None => {
                let latest = store.setup(id)?;
                let start = self.start_mode(&origin.agent, &latest.0)?;
                (origin.agent, latest, start)
            }
        };
        let value = make(&store, &agent)?;
        self.set_up(&store, &value, latest, start)?;
        store.conversation(value.id)
    }

    /// Opens the conversation that an agent proposed, as the user left it, and gives
    /// it its brief. `settings` are those the user picked.
    pub async fn open_child(
        &self,
        id: i64,
        permission: u64,
        draft: ChildDraft,
        settings: Choices,
    ) -> Result<Conversation> {
        let asked = lock(&self.live).get(&id).and_then(|live| {
            let status = lock(&live.status);
            let asked = status.permissions.iter().find(|p| p.id == permission)?;
            asked.child.clone()
        });
        let asked = asked.context("this conversation is no longer proposed")?;
        draft.check()?;
        let origin = self.store().conversation(id)?;
        let (latest, start) = self.start_of_child(&origin, &draft.agent, settings).await?;
        // The work done in a copy is only there.
        let from: HashMap<String, String> = origin
            .copy
            .iter()
            .flat_map(|copy| &copy.folders)
            .filter_map(|folder| Some((folder.from.clone(), folder.branch.clone()?)))
            .collect();
        let project = origin.project();
        let child = match draft.apart || !from.is_empty() {
            true => self.copy_project(project, &draft.agent, from).await?,
            false => self.create(project, &draft.agent)?,
        };
        let title = draft.title.split_whitespace().collect::<Vec<_>>().join(" ");
        let child = {
            let store = self.store();
            self.set_up(&store, &child, latest, start)?;
            store.set_child(child.id, id, &title)?
        };
        (self.notify)(Update::Conversation {
            value: child.clone(),
        });
        if let Err(error) = self.send(child.id, draft.brief.as_str().into()) {
            self.delete(child.id, true).await?;
            return Err(error);
        }
        self.act(
            id,
            Action::Opened(Child {
                conversation: child.id,
                title,
                report: None,
                sent: None,
            }),
        )?;
        let opened = children::Opened {
            conversation: child.id,
            brief: (draft.brief.trim() != asked.brief).then_some(draft.brief),
        };
        self.answer(id, permission, serde_json::to_string(&opened)?)?;
        Ok(child)
    }

    /// Must be called inside a Tokio runtime. Sends what the agent of `id` wrote to the conversation
    /// `to`, as the user left it. Its answer comes back by itself, see `send_reports`.
    pub fn send_letter(&self, id: i64, permission: u64, to: i64, text: &str) -> Result<()> {
        let asked = lock(&self.live).get(&id).and_then(|live| {
            let status = lock(&live.status);
            let asked = status.permissions.iter().find(|p| p.id == permission)?;
            asked.letter.clone()
        });
        let asked = asked.context("this message is no longer proposed")?;
        let text = children::message(text)?;
        let (origin, target) = {
            let store = self.store();
            (store.conversation(id)?, store.conversation(to)?)
        };
        if !children::is_reachable(&target, id) {
            bail!("this conversation cannot get a message");
        }
        self.check_trust(&target)?;
        self.agent(&target.agent)?;
        let agents = children::pair(&origin, &target);
        self.store().begin_exchange(id, to, &agents, 1)?;
        let message = Outgoing {
            text: text.into(),
            by_agent: true,
            from: Some(id),
            ..Outgoing::default()
        };
        // It may be at work on something else.
        self.send_later(to, &message, None)?;
        self.act(
            id,
            Action::Opened(Child {
                conversation: to,
                title: target.title,
                report: None,
                sent: Some(text.into()),
            }),
        )?;
        let sent = children::Sent {
            conversation: to,
            message: (text != asked.message).then(|| text.into()),
        };
        self.answer(id, permission, serde_json::to_string(&sent)?)
    }

    /// The settings that a conversation opened from `origin` begins with.
    async fn start_of_child(
        &self,
        origin: &Conversation,
        agent: &str,
        chosen: Choices,
    ) -> Result<((Setup, Choices), Choices)> {
        let config = self.agent(agent)?;
        let own = self.store().setup(origin.id)?;
        if agent == origin.agent {
            // As it works here, unless the user picked something else.
            let mode = own.0.settings.iter().find(|setting| setting.is_mode());
            let mut start: Choices = mode
                .map(|mode| (mode.id.clone(), mode.value.clone()))
                .into_iter()
                .collect();
            start.extend(chosen);
            return Ok((own, start));
        }
        // What it offers is only known once it started.
        self.look(agent).await?;
        let latest = self.store().latest_setup(agent)?;
        let mut start = config.start;
        start.extend(chosen);
        Ok((latest, start))
    }

    /// Must be called inside a Tokio runtime, now and then: gives what came out of the
    /// conversations that ended or answered to those that wait for it, once their agent is free.
    pub fn send_reports(&self) -> Result<()> {
        let busy = |id: &i64| {
            let live = lock(&self.live);
            live.get(id)
                .is_some_and(|live| lock(&live.status).is_busy())
        };
        let ended = self.store().ended()?;
        let mut told = HashSet::new();
        for (origin, child) in ended {
            // One that answered may already work on something else.
            let answered = self.store().exchange(origin, child)?.is_some();
            if busy(&origin) || (!answered && busy(&child)) || !told.insert(origin) {
                continue;
            }
            let (value, entries) = {
                let store = self.store();
                (store.conversation(origin)?, store.entries(origin)?)
            };
            // The user stopped it, or it cannot go on: they write first.
            let halted = entries.last().is_some_and(|last| {
                let code = last.code.as_deref();
                matches!(code, Some("stopped" | "failed" | "quota" | "ended"))
            });
            if value.archived || halted || self.act(origin, Action::Hear(child)).is_err() {
                self.store().postpone_report(origin, child)?;
            }
        }
        Ok(())
    }

    /// Takes the conversation back to just before the message `seq`, which is
    /// removed with all that follows. With `files`, also puts these files back,
    /// as `restore` does. Fails with `no_point`, changing nothing, if the agent
    /// cannot go back there.
    pub async fn rewind(&self, id: i64, seq: i64, files: Vec<PutBack>) -> Result<()> {
        let conversation = self.store().conversation(id)?;
        self.not_running(id)?;
        let session = self.branch(&conversation, Some(seq)).await?;
        let ready = async {
            self.not_running(id)?;
            self.stop(id).await?;
            // Its worker knows the messages that are about to go.
            lock(&self.live).remove(&id);
            if !files.is_empty() {
                self.restore(id, files, false).await?;
            }
            anyhow::Ok(())
        };
        self.or_leave(&conversation.agent, session.as_deref(), ready.await)?;
        let store = self.store();
        store.rewind(id, seq, session.as_deref())?;
        (self.notify)(Update::Rewound {
            conversation: id,
            seq,
        });
        (self.notify)(Update::Progress {
            conversation: id,
            progress: Progress::default(),
        });
        if session.is_none() {
            self.tell_context_lost(&store, id)?;
        }
        Ok(())
    }

    /// Goes on with another agent, which gets what was said and done as text,
    /// with the next message. `settings` are the ones to begin with.
    pub async fn hand_over(&self, id: i64, agent: &str, settings: Choices) -> Result<()> {
        let config = self.agent(agent)?;
        let conversation = self.store().conversation(id)?;
        if conversation.agent == agent {
            bail!("same_agent");
        }
        self.not_running(id)?;
        self.stop(id).await?;
        // It waited for the account of the agent that leaves.
        self.forget_timed(id)?;
        // Its worker belongs to that agent.
        lock(&self.live).remove(&id);
        let store = self.store();
        let (mut setup, mut choices) = store.latest_setup(agent)?;
        let value = store.hand_over(id, agent)?;
        let mut name = config.name.clone();
        for setting in &mut setup.settings {
            let Some(chosen) = settings.get(&setting.id) else {
                continue;
            };
            if let Some(option) = setting.options.iter().find(|o| o.value == *chosen) {
                setting.value.clone_from(chosen);
                name = format!("{name}, {}", option.label);
            }
        }
        let mut start = config.start;
        start.extend(settings);
        choices.extend(start.clone());
        self.set_up(&store, &value, (setup, choices), start)?;
        let (setup, _) = store.setup(id)?;
        // The plan goes on. The memory of the other agent does not.
        let mut progress = store.progress(id)?;
        progress.usage = None;
        progress.replies.clear();
        store.set_progress(id, &progress)?;
        let code = Some("handover");
        let entry = store.add(id, EntryKind::Notice, &name, code, None, Vec::new())?;
        for update in [
            Update::Conversation { value },
            Update::Setup {
                conversation: id,
                setup,
            },
            Update::Progress {
                conversation: id,
                progress,
            },
            Update::Entry {
                conversation: id,
                entry,
            },
        ] {
            (self.notify)(update);
        }
        Ok(())
    }

    fn not_running(&self, id: i64) -> Result<()> {
        let live = lock(&self.live);
        if live
            .get(&id)
            .is_some_and(|live| lock(&live.status).is_busy())
        {
            bail!("busy");
        }
        Ok(())
    }

    /// Copies the session of the agent, up to a message. `None` when the agent
    /// has nothing to remember.
    async fn branch(
        &self,
        conversation: &Conversation,
        before: Option<i64>,
    ) -> Result<Option<String>> {
        self.check_trust(conversation)?;
        let entries = self.store().entries(conversation.id)?;
        let mut point = None;
        if let Some(seq) = before {
            let is_message = |entry: &&Entry| entry.kind == EntryKind::User;
            let began =
                |entry: &Entry| matches!(entry.code.as_deref(), Some("context_lost" | "handover"));
            let lost = entries.iter().rposition(began).and_then(|at| {
                if entries[at].code.as_deref() == Some("handover") {
                    return Some(at);
                }
                // The message that found the session lost began the current one.
                entries[..at].iter().rposition(|entry| is_message(&entry))
            });
            let messages: Vec<&Entry> = entries[lost.unwrap_or(0)..]
                .iter()
                .filter(is_message)
                .collect();
            let index = messages.iter().position(|entry| entry.seq == seq);
            // Before that session: a new one gets the rest as text.
            let Some(index @ 1..) = index else {
                return Ok(None);
            };
            point = Some(Point {
                messages: messages.iter().map(|entry| entry.text.clone()).collect(),
                index,
            });
        }
        let Some(session) = &conversation.session else {
            return Ok(None);
        };
        let config = self.agent(&conversation.agent)?;
        // Archiving may have removed it.
        copy_back(&self.store, conversation.id).await?;
        session::branch(&config, Path::new(&conversation.folder), session, point).await
    }

    /// The user still sees messages that the agent will not know.
    fn tell_context_lost(&self, store: &Store, id: i64) -> Result<()> {
        if !store
            .entries(id)?
            .iter()
            .any(|entry| entry.kind == EntryKind::User)
        {
            return Ok(());
        }
        let code = Some("context_lost");
        let entry = store.add(id, EntryKind::Notice, "", code, None, Vec::new())?;
        (self.notify)(Update::Entry {
            conversation: id,
            entry,
        });
        Ok(())
    }

    /// What changed in the folder since the message `seq` was sent.
    pub async fn changes_from(&self, id: i64, seq: i64) -> Result<Option<ChangesSince>> {
        let since = self.changes_since(id, seq).await?;
        Ok(since.filter(|since| since.seq == seq))
    }

    async fn changes_since(&self, id: i64, seq: i64) -> Result<Option<ChangesSince>> {
        let (conversation, mut states) = {
            let store = self.store();
            (store.conversation(id)?, store.states(id, seq)?)
        };
        let mut since: Option<ChangesSince> = None;
        for (place, folder) in conversation.all_folders().enumerate() {
            let name = if place == 0 { "" } else { &*folder_key(folder) };
            let Some((seq, tree)) = states.remove(name) else {
                continue;
            };
            // One that was moved or unplugged must not hide the others.
            if place > 0 && !Path::new(folder).is_dir() {
                continue;
            }
            let changes = self.snapshots.compare(Path::new(folder), &tree).await?;
            let since = since.get_or_insert(ChangesSince {
                seq,
                folders: Vec::new(),
            });
            since.seq = since.seq.min(seq);
            since.folders.push(changes);
        }
        Ok(since)
    }

    /// What an agent said of the project of a conversation, and its folders.
    fn explained(&self, id: i64) -> Result<(Option<Explanation>, Places)> {
        let store = self.store();
        let conversation = store.conversation(id)?;
        let explanation = store.explanation(conversation.project())?;
        let moved = conversation.moved();
        let there = moved.iter().map(|(from, to)| (&**from, &**to));
        let explanation = explanation.map(|explanation| explanation.moved(there));
        // One added since the separate copy was made is seen where it is.
        let mut others = store.folders(conversation.project())?;
        for folder in &mut others {
            let copied = conversation.copy.iter().flat_map(|copy| &copy.folders);
            let mut copied = copied.filter(|copied| folder_key(&copied.from) == folder_key(folder));
            if let Some(copied) = copied.next() {
                *folder = copied.to.clone();
            }
        }
        Ok((explanation, Places::new(&conversation.folder, &others)))
    }

    /// How the project of a conversation lives, as its Git tells it.
    pub async fn pulse(&self, id: i64) -> Result<Pulse> {
        let (_, places) = self.explained(id)?;
        // Git can run a program that the project names.
        let conversation = self.store().conversation(id)?;
        if self.check_trust(&conversation).is_err() {
            return Ok(Pulse::default());
        }
        Ok(pulse::pulse(&places).await)
    }

    /// The project of a conversation at a glance. Reads all its files: call it
    /// where blocking is allowed.
    pub fn project(&self, id: i64) -> Result<Project> {
        let (explanation, places) = self.explained(id)?;
        let mut project = project::overview(&places);
        project.explanation = explanation.map(|mut explanation| {
            explanation.review(&places);
            // Each is read when it is entered.
            explanation.details.clear();
            project.outdated = !explanation.covers(&places);
            project.deep = layers::deep(&explanation.diagram, &project.parts, false);
            let view = DiagramView::new(explanation.diagram, &places);
            explanation.diagram = view.diagram;
            project.code = view.code;
            explanation.example = explanation.example.map(|example| {
                let view = DiagramView::new(example, &places);
                project.example_code = view.code;
                view.diagram
            });
            explanation.data = explanation.data.map(|data| {
                let view = DiagramView::new(data, &places);
                project.data_code = view.code;
                view.diagram
            });
            explanation
        });
        Ok(project)
    }

    /// What is inside a block of its page. Reads files: call it where blocking
    /// is allowed.
    pub fn layer(&self, id: i64, path: &[String]) -> Result<Layer> {
        let (explanation, places) = self.explained(id)?;
        let explanation = explanation.context("this project has no page yet")?;
        explanation.layer(path, &places)
    }

    /// A diagram of a conversation, with the code as it is now. Reads files: call
    /// it where blocking is allowed.
    pub fn diagram(&self, id: i64, seq: i64) -> Result<DiagramView> {
        let (conversation, text) = {
            let store = self.store();
            (store.conversation(id)?, store.diagram(id, seq)?)
        };
        let places = Places::new(&conversation.folder, &conversation.folders);
        let diagram = serde_json::from_str(&text)?;
        Ok(DiagramView::new(diagram, &places))
    }

    /// Like `create`, in a separate copy of the project: a Git worktree for each
    /// of its repositories.
    pub async fn create_apart(
        &self,
        folder: &str,
        agent: &str,
        from: Option<&str>,
    ) -> Result<Conversation> {
        let from = from.map(|branch| (folder.to_string(), branch.to_string()));
        self.copy_project(folder, agent, from.into_iter().collect())
            .await
    }

    /// `from`: the branch that the copy of a folder starts from, if not the one it is on.
    async fn copy_project(
        &self,
        folder: &str,
        agent: &str,
        from: HashMap<String, String>,
    ) -> Result<Conversation> {
        if !self.store().is_trusted(folder)? {
            bail!("untrusted");
        }
        let mut folders = vec![folder.to_string()];
        folders.extend(self.store().folders(folder)?);
        // One may be on a disk that is not there.
        folders.retain(|other| other == folder || Path::new(other).is_dir());
        let id = {
            let mut making = lock(&self.making);
            let id = self.create(folder, agent)?.id;
            making.insert(id);
            id
        };
        let made = worktree::create(&self.copies, &folders, id, &from).await;
        let mut making = lock(&self.making);
        making.remove(&id);
        let store = self.store();
        let copy = match made {
            Ok(made) => made,
            Err(error) => {
                store.delete(id)?;
                return Err(error);
            }
        };
        store.set_copy(id, &copy, &copy.folders[0].to)
    }

    /// Puts a project on another branch. Fails with `busy` while an agent works in
    /// this repository, and with `changes` if work that is not committed is in the way.
    pub async fn switch_branch(&self, folder: &str, name: &str, new: bool) -> Result<()> {
        if !self.store().is_trusted(folder)? {
            bail!("untrusted");
        }
        let top = branch::top(Path::new(folder)).await?;
        let top = folder_key(&top.to_string_lossy());
        let conversations = self.store().conversations()?;
        let here = |conversation: &&Conversation| {
            let mut folders = conversation.all_folders();
            folders.any(|folder| is_within(&folder_key(folder), &top))
        };
        for conversation in conversations.iter().filter(here) {
            let live = lock(&self.live);
            let status = live.get(&conversation.id).map(|live| &live.status);
            if status.is_some_and(|status| lock(status).is_busy()) {
                bail!("busy");
            }
        }
        if new {
            return branch::create(Path::new(folder), name).await;
        }
        branch::switch(Path::new(folder), name).await
    }

    /// Asks an agent what it offers and the mode it begins in, by starting it for a
    /// moment without a word, if it never told. Once in a run: it may not be installed.
    pub async fn look(&self, agent: &str) -> Result<()> {
        // One at a time: an agent is heavy to start.
        let mut looked = self.looked.lock().await;
        let config = self.agent(agent)?;
        if !looked.insert(agent.into()) {
            return Ok(());
        }
        let told = self.consult(agent, &config, Ask::Look).await?;
        self.learn(agent, &config, told).await
    }

    /// Keeps what an agent offers, and tells everyone.
    async fn learn(&self, agent: &str, config: &AgentConfig, told: Told) -> Result<()> {
        let known = !self.store().offered(agent)?.settings.is_empty();
        let news = told.settings.is_some();
        if let Some(settings) = told.settings {
            self.store().learn(agent, settings);
        }
        if !known && told.login.state != LoginState::SignedOut {
            // Only a conversation tells its commands.
            let setup = self.offer_of(config).await?;
            self.store().set_offered(agent, &setup)?;
        } else if !news {
            return Ok(());
        }
        (self.notify)(Update::Offered {
            agent: agent.into(),
        });
        Ok(())
    }

    /// Asks an agent something without a conversation, and tells everyone about the account.
    async fn consult(&self, agent: &str, config: &AgentConfig, ask: Ask) -> Result<Told> {
        let _pass = door(&self.doors, config).read_owned().await;
        let told = login::consult(config, &self.empty_folder().await?, ask).await?;
        lock(&self.logins).insert(agent.into(), told.login.clone());
        (self.notify)(Update::Login {
            agent: agent.into(),
            login: told.login.clone(),
        });
        Ok(told)
    }

    async fn empty_folder(&self) -> Result<PathBuf> {
        let folder = self.copies.with_file_name("empty");
        tokio::fs::create_dir_all(&folder).await?;
        Ok(folder)
    }

    /// The conversations of this project that an agent had outside SEMPER. None: it cannot tell.
    pub async fn elsewhere(&self, agent: &str, folder: &str) -> Result<Option<Vec<Elsewhere>>> {
        let config = self.trusted_with(agent, folder)?;
        let _pass = door(&self.doors, &config).read_owned().await;
        let Some(mut all) = elsewhere::list(&config, Path::new(folder)).await? else {
            return Ok(None);
        };
        let known = self.store().sessions()?;
        all.retain(|one| !known.contains(&one.session));
        Ok(Some(all))
    }

    /// Has the agents erase what they keep of the conversations that the user deleted. What fails, as without
    /// Internet, waits for the next time.
    pub async fn erase(&self) -> Result<()> {
        let _alone = self.erasing.lock().await;
        let left = self.store().to_erase()?;
        for (agent, sessions) in left {
            // An agent that is not connected any more is not started.
            let Ok(config) = self.agent(&agent) else {
                continue;
            };
            let _pass = door(&self.doors, &config).read_owned().await;
            let folder = self.empty_folder().await?;
            let done = |session: &str| self.store().erased(&agent, session);
            if let Err(error) = elsewhere::erase(&config, &folder, sessions, done).await {
                eprintln!("{agent} could not erase: {error:#}");
            }
        }
        Ok(())
    }

    /// Goes on here with one of them, with all that was said in it.
    pub async fn take_up(
        &self,
        agent: &str,
        folder: &str,
        from: Elsewhere,
    ) -> Result<Conversation> {
        let config = self.trusted_with(agent, folder)?;
        let new = |store: &Store| match store.sessions()?.contains(&from.session) {
            true => bail!("elsewhere_known"),
            false => Ok(()),
        };
        new(&self.store())?;
        let _pass = door(&self.doors, &config).read_owned().await;
        let history = elsewhere::read(&config, Path::new(folder), &from.session).await?;
        let store = self.store();
        // Two clicks in a row.
        new(&store)?;
        let mut setup = store.latest_setup(agent)?.0;
        let value = store.create_from(folder, agent, &from, history.past)?;
        // It keeps its own: nothing is chosen for it.
        if !history.settings.is_empty() {
            setup.settings = history.settings;
        }
        store.set_setup(value.id, &setup, &Choices::new())?;
        store.conversation(value.id)
    }

    /// An agent only starts where the user trusts what is there.
    fn trusted_with(&self, agent: &str, folder: &str) -> Result<AgentConfig> {
        let config = self.agent(agent)?;
        if !Path::new(folder).is_dir() {
            bail!("{folder} is not a folder");
        }
        if !self.store().is_trusted(folder)? {
            bail!("untrusted");
        }
        Ok(config)
    }

    pub fn logins(&self) -> BTreeMap<String, Login> {
        lock(&self.logins).clone()
    }

    /// Whether the user is signed in to an agent, asked again.
    pub async fn login(&self, agent: &str) -> Result<Login> {
        let config = self.agent(agent)?;
        let told = self.consult(agent, &config, Ask::Look).await?;
        Ok(self.signed(agent, &config, told).await)
    }

    /// One that was signed out when it was first looked at only offers its models now.
    async fn signed(&self, agent: &str, config: &AgentConfig, told: Told) -> Login {
        let login = told.login.clone();
        if let Err(error) = self.learn(agent, config, told).await {
            eprintln!("{agent} does not tell what it offers: {error:#}");
        }
        login
    }

    /// The agent does it alone, most often in the browser.
    pub async fn sign_in(&self, agent: &str, way: &str) -> Result<Login> {
        let config = self.agent(agent)?;
        self.stop_sign_in();
        let mut stopped = self.signing.subscribe();
        let told = tokio::select! {
            told = self.consult(agent, &config, Ask::SignIn(way.into())) => told?,
            _ = stopped.recv() => bail!("sign_in_stopped"),
        };
        Ok(self.signed(agent, &config, told).await)
    }

    pub fn stop_sign_in(&self) {
        let _ = self.signing.send(());
    }

    pub async fn sign_out(&self, agent: &str) -> Result<Login> {
        let config = self.agent(agent)?;
        Ok(self.consult(agent, &config, Ask::SignOut).await?.login)
    }

    /// Gives what the user wrote for a provider of models to the agent, that tries it and keeps it itself.
    pub async fn give_provider(&self, agent: &str, gift: Gift) -> Result<(Given, Login)> {
        let config = self.agent(agent)?;
        let mut told = self.consult(agent, &config, Ask::Give(gift)).await?;
        let given = told.given.take().unwrap_or_default();
        Ok((given, self.signed(agent, &config, told).await))
    }

    pub async fn remove_provider(&self, agent: &str, id: &str) -> Result<Login> {
        let config = self.agent(agent)?;
        let told = self.consult(agent, &config, Ask::Remove(id.into())).await?;
        Ok(self.signed(agent, &config, told).await)
    }

    /// What to run in a terminal to sign in.
    pub async fn sign_in_in_sight(&self, agent: &str, way: &str) -> Result<InSight> {
        let config = self.agent(agent)?;
        login::in_sight(&config, &self.empty_folder().await?, way).await
    }

    /// Whether it starts and opens a session.
    pub(crate) async fn works(&self, config: &AgentConfig) -> bool {
        self.offer_of(config).await.is_ok()
    }

    /// What it offers, asked without a conversation.
    async fn offer_of(&self, config: &AgentConfig) -> Result<Setup> {
        let _pass = door(&self.doors, config).read_owned().await;
        let folder = self.empty_folder().await?;
        let mut offer = Offer::default();
        let choices = Choices::new();
        let place = (folder.as_path(), [].as_slice());
        let (session, mut events, _) =
            start(config, &mut offer, None, None, place, None, &choices).await?;
        let mut setup = Setup {
            settings: session.settings.clone(),
            ..Setup::default()
        };
        session.stop().await?;
        while let Ok(event) = events.try_recv() {
            if let Event::Commands(commands) = event {
                setup.commands = commands;
            }
        }
        Ok(setup)
    }

    /// The agents that have a newer version, once for those that share a program. One that
    /// cannot tell, as without the Internet, is left out.
    pub async fn updates(&self) -> Vec<AgentUpdate> {
        let mut seen = HashSet::new();
        let mut found = Vec::new();
        for (agent, config) in self.agents() {
            if !config.off
                && seen.insert(config.usual_program().to_lowercase())
                && let Ok(Some(version)) = updates::newer(&config).await
            {
                found.push(AgentUpdate { agent, version });
            }
        }
        found
    }

    /// Waits until nobody works with this agent, then updates it. Its conversations go on
    /// where they were when the user writes again.
    pub async fn update(&self, agent: &str, version: &str) -> Result<()> {
        let config = self.agent(agent)?;
        let door = door(&self.doors, &config);
        let shut = loop {
            for live in lock(&self.live).values() {
                // Each one looks whether it is concerned, and may stop.
                let _ = live.actions.send(Action::Rest(config.usual_program()));
            }
            tokio::time::sleep(UPDATE_WATCH).await;
            // Never waited for: that would keep the other conversations from starting.
            if let Ok(shut) = door.clone().try_write_owned() {
                break shut;
            }
        };
        updates::update(&config, version).await?;
        drop(shut);
        for (id, other) in self.agents() {
            if !other.off && other.usual_program() == config.usual_program() {
                // Nice to have: the next message tells it too.
                let _ = self.renew(&id, &other).await;
            }
        }
        Ok(())
    }

    /// The models that an agent has now, in its conversations too.
    async fn renew(&self, agent: &str, config: &AgentConfig) -> Result<()> {
        let setup = self.offer_of(config).await?;
        let changed = {
            let store = self.store();
            store.set_offered(agent, &setup)?;
            store.renew_models(agent, &setup)?
        };
        for (conversation, setup) in changed {
            (self.notify)(Update::Setup {
                conversation,
                setup,
            });
        }
        (self.notify)(Update::Offered {
            agent: agent.into(),
        });
        Ok(())
    }

    /// What deleting the conversation would lose in its separate copy.
    pub async fn unsaved(&self, id: i64) -> Result<Unsaved> {
        let conversation = self.store().conversation(id)?;
        match &conversation.copy {
            Some(copy) => {
                self.check_trust(&conversation)?;
                worktree::unsaved(copy).await
            }
            None => Ok(Unsaved::default()),
        }
    }

    /// What bringing the work of its separate copy into the project would do.
    pub async fn merge_plan(&self, id: i64) -> Result<Vec<MergePlan>> {
        merge::plan(&self.copy_of(id)?).await
    }

    /// Brings it, for the two commits of each plan that the user agreed to.
    /// Fails with `moved` if one is no longer true.
    pub async fn merge(&self, id: i64, agreed: &[(String, String)]) -> Result<()> {
        merge::merge(&self.copy_of(id)?, agreed).await
    }

    fn copy_of(&self, id: i64) -> Result<SeparateCopy> {
        let conversation = self.store().conversation(id)?;
        // Git can run a program that the project names.
        self.check_trust(&conversation)?;
        conversation
            .copy
            .context("this conversation has no separate copy")
    }

    pub fn open(&self, id: i64) -> Result<Opened> {
        // Status first: an entry added in between is then reported twice, never lost.
        let status = lock(&self.live)
            .get(&id)
            .map_or_default(|live| lock(&live.status).clone());
        let store = self.store();
        Ok(Opened {
            entries: store.entries(id)?,
            status,
            setup: store.setup(id)?.0,
            progress: store.progress(id)?,
            later: store.later(id)?,
        })
    }

    /// Must be called inside a Tokio runtime. A message sent while the agent
    /// works reaches it as soon as it can take it.
    pub fn send(&self, id: i64, message: Outgoing) -> Result<()> {
        check(&message)?;
        // SEMPER may close before the agent is ready.
        self.store().keep_unsent(id, &message)?;
        if let Err(error) = self.act(id, Action::Send(message.clone())) {
            // The user has it back: it must not leave by itself later.
            self.store().forget_unsent(id, &message)?;
            return Err(error);
        }
        // The conversation goes on: nothing has to start it again.
        self.forget_timed(id)
    }

    /// Must be called inside a Tokio runtime. Keeps a message for when the agent
    /// has finished, or for a time: `send_due` then sends it.
    pub fn send_later(&self, id: i64, message: &Outgoing, at: Option<i64>) -> Result<()> {
        check(message)?;
        {
            let store = self.store();
            if at.is_some() {
                store.remove_timed(id)?;
            }
            store.add_later(id, message, at)?;
        }
        self.tell_later(id)?;
        match at {
            // The agent may have finished meanwhile: only its worker knows.
            None => self.act(id, Action::Next),
            Some(_) => Ok(()),
        }
    }

    /// False when it was already sent, or removed.
    pub fn remove_later(&self, id: i64, later: i64) -> Result<bool> {
        let removed = self.store().remove_later(id, later)?;
        self.tell_later(id)?;
        Ok(removed)
    }

    /// Must be called inside a Tokio runtime, now and then: sends the messages
    /// whose time has come. A clock and not a timer, which stops while the
    /// computer sleeps.
    pub fn send_due(&self) -> Result<()> {
        let due = self.store().due(now())?;
        for later in due {
            if let Err(error) = self.send(later.conversation, later.message) {
                self.store().forget_time(later.id)?;
                self.tell_later(later.conversation)?;
                return Err(error);
            }
        }
        Ok(())
    }

    fn forget_timed(&self, id: i64) -> Result<()> {
        let forgotten = self.store().remove_timed(id)?;
        if forgotten {
            self.tell_later(id)?;
        }
        Ok(())
    }

    fn tell_later(&self, id: i64) -> Result<()> {
        let messages = self.store().later(id)?;
        (self.notify)(Update::Later {
            conversation: id,
            messages,
        });
        Ok(())
    }

    /// Must be called inside a Tokio runtime.
    pub fn wake(&self, id: i64) -> Result<()> {
        self.act(id, Action::Wake)
    }

    /// Must be called inside a Tokio runtime.
    pub fn set(&self, id: i64, setting: String, value: String) -> Result<()> {
        self.act(id, Action::Set { id: setting, value })
    }

    pub fn answer(&self, id: i64, permission: u64, choice: String) -> Result<()> {
        self.act(id, Action::Answer { permission, choice })
    }

    /// Keeps the note that an agent proposed, as the user left it.
    pub fn keep_note(&self, id: i64, permission: u64, draft: &Draft) -> Result<()> {
        let asked = lock(&self.live).get(&id).and_then(|live| {
            let status = lock(&live.status);
            let asked = status.permissions.iter().find(|p| p.id == permission)?;
            asked.note.clone()
        });
        let asked = asked.context("this note is no longer proposed")?;
        let brain = self.brain()?;
        let (agent, project) = {
            let conversation = self.store().conversation(id)?;
            (
                conversation.agent.clone(),
                conversation.project().to_string(),
            )
        };
        let before = brain.titles(&agent, &project)?;
        let note = brain.save_note(asked.replaces.as_ref().map(|note| &*note.id), draft)?;
        // Its agent learns this from the answer.
        {
            let store = self.store();
            if store.told_titles(id)?.as_ref() == Some(&before) {
                store.set_told_titles(id, &brain.titles(&agent, &project)?)?;
            }
        }
        self.answer(id, permission, note.id)
    }

    /// Without answers, the question is skipped.
    pub fn reply(&self, id: i64, question: u64, answers: Option<Answers>) -> Result<()> {
        self.act(id, Action::Reply { question, answers })
    }

    /// An agent runs what the settings of a folder say as soon as it starts.
    fn check_trust(&self, conversation: &Conversation) -> Result<()> {
        if !self.store().is_trusted(conversation.project())? {
            bail!("untrusted");
        }
        Ok(())
    }

    fn act(&self, id: i64, action: Action) -> Result<()> {
        // The actions that may start the agent.
        if matches!(
            action,
            Action::Send(_) | Action::Next | Action::Hear(_) | Action::Wake | Action::Set { .. }
        ) {
            let conversation = self.store().conversation(id)?;
            self.check_trust(&conversation)?;
            self.agent(&conversation.agent)?;
        }
        let mut live = lock(&self.live);
        let live = match live.entry(id) {
            hash_map::Entry::Occupied(live) => live.into_mut(),
            hash_map::Entry::Vacant(slot) => {
                let store = self.store();
                let conversation = store.conversation(id)?;
                let (setup, choices) = store.setup(id)?;
                let progress = store.progress(id)?;
                drop(store);
                let config = self.agent(&conversation.agent)?;
                let (actions, receiver) = mpsc::unbounded_channel();
                let status = Arc::new(Mutex::new(Status::default()));
                let worker = Worker {
                    id,
                    project: conversation.project().into(),
                    aside: conversation.aside,
                    about: conversation.origin.filter(|_| conversation.aside),
                    explains: conversation.explains,
                    beside: conversation.beside,
                    child: conversation.child,
                    asker: None,
                    me: actions.downgrade(),
                    everyone: Arc::downgrade(&self.live),
                    agent: conversation.agent,
                    agents: self.agents.clone(),
                    config,
                    folder: conversation.folder,
                    store: self.store.clone(),
                    snapshots: self.snapshots.clone(),
                    untracked: false,
                    messages: VecDeque::new(),
                    notify: self.notify.clone(),
                    limits: self.limits.clone(),
                    logins: self.logins.clone(),
                    doors: self.doors.clone(),
                    pass: None,
                    status: status.clone(),
                    offered: self.tools.clone(),
                    brain: self.brain.clone(),
                    artifacts: self.artifacts.clone(),
                    hosts: Vec::new(),
                    session: None,
                    given: Vec::new(),
                    postponed: VecDeque::new(),
                    setup,
                    choices,
                    counted: progress
                        .usage
                        .as_ref()
                        .and_then(|usage| Some(usage.cost.as_ref()?.amount)),
                    progress,
                    plans: Vec::new(),
                    compaction: None,
                    in_turn: false,
                    planned: false,
                    rest: self.rest,
                    answered: false,
                    prompted: false,
                    suggested: false,
                    unaware: false,
                    remade: String::new(),
                    replies: HashMap::new(),
                    answers: HashMap::new(),
                    next_request: 0,
                    open_text: None,
                    own: Own::default(),
                    tools: HashMap::new(),
                    begun: HashMap::new(),
                };
                tokio::spawn(worker.run(receiver));
                slot.insert(Live { actions, status })
            }
        };
        if matches!(action, Action::Send(_)) {
            lock(&live.status).running = true;
        }
        live.actions
            .send(action)
            .context("the conversation stopped unexpectedly")
    }

    /// Stops one work of the background, not the conversation.
    pub fn stop_work(&self, id: i64, work: &str) -> Result<()> {
        self.act(id, Action::StopWork(work.into()))
    }

    /// The latest output of a command in the background, or what an agent did.
    pub fn work_output(&self, id: i64, work: &str) -> Result<String> {
        let status = lock(&self.live).get(&id).map(|live| live.status.clone());
        let work = status.and_then(|status| {
            let status = lock(&status);
            status.background.iter().find(|w| w.id == work).cloned()
        });
        let work = work.context("this work is over")?;
        Ok(match work.trace {
            Some(trace) => background::read_end(&trace.output),
            None => work.log.trim_start().into(),
        })
    }

    /// Must be called inside a Tokio runtime. The user wants none of the answers that are shown.
    pub fn close_replies(&self, id: i64) -> Result<()> {
        self.act(id, Action::Offer(Vec::new()))
    }

    /// Returns once the agent and everything it started are gone.
    pub async fn stop(&self, id: i64) -> Result<()> {
        let (done, stopped) = oneshot::channel();
        {
            let live = lock(&self.live);
            let Some(live) = live.get(&id) else {
                return Ok(());
            };
            live.actions
                .send(Action::Stop(done))
                .context("the conversation stopped unexpectedly")?;
        }
        stopped.await.context("the agent could not be stopped")
    }

    /// What changed in the folder since the first or the latest message, whoever
    /// did it. `None` when the state of the folder was not saved then.
    pub async fn changes(&self, id: i64, latest: bool) -> Result<Option<ChangesSince>> {
        let from = match latest {
            true => self.store().latest_state(id)?.unwrap_or_default(),
            false => 0,
        };
        self.changes_since(id, from).await
    }

    /// `folder` is one of those of the conversation.
    pub async fn diff(&self, id: i64, folder: &str, change: &Change) -> Result<FileDiff> {
        let conversation = self.store().conversation(id)?;
        let folder = known_folder(&conversation, folder)?;
        self.snapshots.diff(Path::new(folder), change).await
    }

    /// Puts files back as they were in the state `target`. Fails with `busy`
    /// while an agent works in one of the folders, and with `changed` if a file
    /// is no longer as in the state `seen`. Returns how to undo this. `redo`
    /// says that this is what is being done.
    pub async fn restore(&self, id: i64, files: Vec<PutBack>, redo: bool) -> Result<Vec<PutBack>> {
        let conversation = self.store().conversation(id)?;
        for part in &files {
            known_folder(&conversation, &part.folder)?;
        }
        let running: Vec<i64> = lock(&self.live)
            .iter()
            .filter(|(_, live)| lock(&live.status).is_busy())
            .map(|(id, _)| *id)
            .collect();
        for other in running {
            let other = self.store().conversation(other)?;
            let mut keys = files.iter().map(|part| folder_key(&part.folder));
            // One project may be inside another.
            let meets = |key: &str, used| {
                let used = folder_key(used);
                is_within(&used, key) || is_within(key, &used)
            };
            if keys.any(|key| other.all_folders().any(|used| meets(&key, used))) {
                bail!("busy");
            }
        }
        // All or nothing, as far as can be known.
        if files.len() > 1 {
            for part in &files {
                let folder = Path::new(&part.folder);
                self.snapshots
                    .check(folder, &part.seen, &part.paths)
                    .await?;
            }
        }
        let some_lines = files.iter().any(|part| part.lines.is_some());
        let mut undo = Vec::new();
        let mut names = Vec::new();
        for part in files {
            let folder = Path::new(&part.folder);
            let restored = self
                .snapshots
                .restore(folder, &part.target, &part.seen, &part.paths, part.lines)
                .await;
            let (target, seen) = match restored {
                Ok(states) => states,
                Err(error) => {
                    // The folders before it go back to what they were.
                    for done in undo.iter().rev() {
                        let done: &PutBack = done;
                        let folder = Path::new(&done.folder);
                        self.snapshots
                            .restore(folder, &done.target, &done.seen, &done.paths, None)
                            .await
                            .with_context(|| format!("{error:#}. Not undone in {}", done.folder))?;
                    }
                    return Err(error);
                }
            };
            let here = folder_key(&part.folder) == folder_key(&conversation.folder);
            names.extend(part.paths.iter().map(|path| match here {
                true => path.clone(),
                false => folder.join(path).to_string_lossy().replace('\\', "/"),
            }));
            undo.push(PutBack {
                target,
                seen,
                lines: None,
                ..part
            });
        }
        let entry = self.store().add(
            id,
            EntryKind::Notice,
            &names.join("\n"),
            Some(match (redo, some_lines) {
                (true, _) => "redone",
                (false, true) => "restored_lines",
                (false, false) => "restored",
            }),
            None,
            Vec::new(),
        )?;
        (self.notify)(Update::Entry {
            conversation: id,
            entry,
        });
        Ok(undo)
    }

    pub fn rename(&self, id: i64, title: &str) -> Result<()> {
        let title = title.trim();
        if title.is_empty() {
            bail!("the title is empty");
        }
        let value = self.store().rename(id, title)?;
        (self.notify)(Update::Conversation { value });
        // One that does not run learns it when it starts.
        if let Some(live) = lock(&self.live).get(&id) {
            let _ = live.actions.send(Action::Title(title.into()));
        }
        Ok(())
    }

    /// Where the conversation is listed: pinned on top, or in a group that the
    /// user named. An empty group is none.
    pub fn arrange(&self, id: i64, pinned: bool, group: &str) -> Result<()> {
        let value = self.store().arrange(id, pinned, group.trim())?;
        (self.notify)(Update::Conversation { value });
        Ok(())
    }

    /// An archived conversation has no agent. Writing in it brings it back.
    pub async fn archive(&self, id: i64, archived: bool) -> Result<()> {
        let asides = self.store().asides(id)?;
        if archived {
            self.stop(id).await?;
            for aside in asides {
                self.stop(aside).await?;
            }
        }
        let copy = self.own_copy(id)?;
        let conversation = self.store().conversation(id)?;
        let trusted = self.check_trust(&conversation);
        if let Some(copy) = &copy {
            match archived {
                // Work that is not committed keeps it there, and so does a
                // program that uses it: it only takes some room.
                true if trusted.is_err() => {}
                true => {
                    see_copy(&self.store, id).await?;
                    let _ = worktree::remove(copy, false, true).await;
                }
                false => {
                    trusted?;
                    copy_back(&self.store, id).await?;
                }
            }
        }
        if archived {
            self.forget_timed(id)?;
        }
        let value = self.store().archive(id, archived)?;
        (self.notify)(Update::Conversation { value });
        Ok(())
    }

    /// The one that lives and goes with this conversation.
    fn own_copy(&self, id: i64) -> Result<Option<SeparateCopy>> {
        let conversation = self.store().conversation(id)?;
        Ok(conversation.copy.filter(|_| !conversation.aside))
    }

    /// Its asides go too. Cannot be undone. `erase` is then for what the agent has of it. Fails
    /// with `unsaved` if work in a separate copy would be lost, unless `discard`.
    pub async fn delete(&self, id: i64, discard: bool) -> Result<()> {
        self.stop(id).await?;
        let asides = self.store().asides(id)?;
        for aside in &asides {
            self.stop(*aside).await?;
        }
        let copy = self.own_copy(id)?;
        // What is there cannot be known without Git.
        let conversation = self.store().conversation(id)?;
        let trusted = self.check_trust(&conversation).is_ok();
        if copy.is_some() && !discard && !trusted {
            bail!("unsaved");
        }
        if let Some(copy) = &copy
            && !worktree::remove(copy, discard, trusted).await?
        {
            bail!("unsaved");
        }
        for aside in asides {
            Box::pin(self.delete(aside, false)).await?;
        }
        lock(&self.live).remove(&id);
        lock(&self.allowed).retain(|(conversation, _)| *conversation != id);
        lock(&self.sites).retain(|(conversation, _), _| *conversation != id);
        lock(&self.refused).remove(&id);
        let (last, unused) = {
            let store = self.store();
            let gone = store.conversation(id)?;
            store.delete(id)?;
            drop(store);
            if let Some(artifacts) = &self.artifacts {
                artifacts.forget_unseen()?;
            }
            let store = self.store();
            let others = store.conversations()?;
            let used: HashSet<String> = others
                .iter()
                .flat_map(Conversation::all_folders)
                .map(folder_key)
                .collect();
            let mut unused = gone.folders;
            unused.push(gone.folder.clone());
            unused.retain(|folder| !used.contains(&folder_key(folder)));
            let last = !used.contains(&folder_key(&gone.folder));
            (last.then_some(gone.folder), unused)
        };
        if let Some(folder) = &last
            && self.store().is_loose(folder)?
        {
            // Only when it is empty: what the agent made there is the user's.
            let _ = std::fs::remove_dir(folder);
            let store = self.store();
            store.settle(folder)?;
            store.distrust(folder)?;
        }
        for folder in unused {
            // Only a cache by then: failing to remove it is no failure.
            let _ = self.snapshots.forget(Path::new(&folder)).await;
        }
        (self.notify)(Update::Deleted { conversation: id });
        Ok(())
    }
}

type Events = mpsc::UnboundedReceiver<Event>;

struct Worker {
    id: i64,
    agent: String,
    config: AgentConfig,
    folder: String,
    /// The project itself, even from a separate copy.
    project: String,
    /// Beside another conversation: what it does there is not kept apart, and its panel is small.
    aside: bool,
    /// The conversation that the questions asked here are about.
    about: Option<i64>,
    /// The project, and nothing of that conversation.
    explains: bool,
    /// The other project that this one is compared with, and nothing of that conversation.
    beside: Option<String>,
    /// It has a task from another conversation, where its last answer goes.
    child: bool,
    /// The conversation whose agent wrote the message that is being answered.
    asker: Option<i64>,
    /// To ask the user something while the agent works.
    me: mpsc::WeakUnboundedSender<Action>,
    /// Weak too: it holds this one, which would never end.
    everyone: Weak<Mutex<HashMap<i64, Live>>>,
    store: Arc<Mutex<Store>>,
    snapshots: Arc<Snapshots>,
    /// The user knows that changes cannot be followed.
    untracked: bool,
    /// The last one, if the state of the folder was saved then.
    messages: VecDeque<i64>,
    notify: Notify,
    agents: Agents,
    limits: Limits,
    logins: Logins,
    doors: Doors,
    /// While the agent runs, its program is not updated.
    pass: Option<tokio::sync::OwnedRwLockReadGuard<()>>,
    status: Arc<Mutex<Status>>,
    offered: Option<Tools>,
    brain: Option<Arc<Brain>>,
    artifacts: Option<Arc<Artifacts>>,
    /// Serves the tools to the running agent.
    /// What links the agent to our tools, and to the accounts of the user.
    hosts: Vec<Host>,
    session: Option<(Session, Events)>,
    /// The other folders of the project that the agent was given last.
    given: Vec<String>,
    /// Actions received while the agent was starting.
    postponed: VecDeque<Action>,
    setup: Setup,
    choices: Choices,
    progress: Progress,
    /// The plans of the agent, by the name it gives them, in the order they came.
    plans: Vec<(String, Plan)>,
    compaction: Option<Compaction>,
    /// The cost of the session that is already counted as spent. Unknown when it began before,
    /// as after going back to a message: the next cost told is then where to count from.
    counted: Option<f64>,
    /// The agent works on a message. `Status::running` says so earlier.
    in_turn: bool,
    /// It will go on by itself later.
    planned: bool,
    /// How long it may do nothing before it is stopped.
    rest: Duration,
    /// The latest message was answered to its end: another one may follow.
    answered: bool,
    /// The agent process got at least one message.
    prompted: bool,
    /// The answers that are shown came as suggestions of ACP, which replace each other.
    suggested: bool,
    /// The agent does not know what was said before.
    unaware: bool,
    /// From where a lost copy was made again, until the agent is told.
    remade: String,
    replies: HashMap<u64, oneshot::Sender<String>>,
    answers: HashMap<u64, oneshot::Sender<Option<Answers>>>,
    next_request: u64,
    /// The entry that receives streamed text.
    open_text: Option<(i64, EntryKind, usize)>,
    /// See `Own`.
    own: Own,
    tools: HashMap<String, (i64, Tool)>,
    /// When each action was announced.
    begun: HashMap<String, SystemTime>,
}

/// The agent sums up the conversation, to make room.
struct Compaction {
    id: String,
    /// The summary so far.
    text: String,
    /// The entry that says that it is done, and with which summary.
    told: Option<(i64, String)>,
}

impl Worker {
    async fn run(mut self, mut actions: mpsc::UnboundedReceiver<Action>) {
        let mut watch = tokio::time::Instant::now();
        let mut rest = watch + self.rest;
        loop {
            let may_rest = self.may_rest();
            if !may_rest {
                rest = tokio::time::Instant::now() + self.rest;
            }
            let result = if let Some(done) = self.stop_first() {
                self.stopped_early(done).await.map(|_| ())
            } else if let Some(action) = self.postponed.pop_front() {
                self.act(action, &mut actions).await
            } else {
                tokio::select! {
                    action = actions.recv() => match action {
                        None => return,
                        Some(action) => {
                            let result = self.act(action, &mut actions).await;
                            rest = tokio::time::Instant::now() + self.rest;
                            result
                        }
                    },
                    event = next_event(&mut self.session) => {
                        rest = tokio::time::Instant::now() + self.rest;
                        // Before the end: it belongs to this message, not to the next one.
                        if let Some(Event::TurnEnded(_)) = &event {
                            self.sum_up(&mut actions).await;
                            // The agent may have changed it. Nice to have.
                            let _ = self.see_branch().await;
                        }
                        self.handle(event)
                    }
                    _ = tokio::time::sleep_until(watch), if self.has_commands() => {
                        watch = tokio::time::Instant::now() + WATCH;
                        self.watch().await
                    }
                    _ = tokio::time::sleep_until(rest), if may_rest => self.rest().await,
                }
            };
            if let Err(error) = result {
                self.fail(&error);
            }
        }
    }

    /// A stop that came after a message which waits: that message is not sent.
    fn stop_first(&mut self) -> Option<Option<oneshot::Sender<()>>> {
        let stop = |action: &Action| matches!(action, Action::Stop(_));
        let at = self.postponed.iter().position(stop).filter(|at| *at > 0)?;
        match self.postponed.remove(at) {
            Some(Action::Stop(done)) => Some(Some(done)),
            _ => None,
        }
    }

    async fn act(
        &mut self,
        action: Action,
        actions: &mut mpsc::UnboundedReceiver<Action>,
    ) -> Result<()> {
        match action {
            Action::Wake if self.aside => self.start(actions).await.map(|_| ()),
            Action::Wake => {
                // The first time is slow in a large folder: begin before the message.
                for (_, folder) in self.folders()? {
                    let snapshots = self.snapshots.clone();
                    tokio::spawn(async move { snapshots.take(Path::new(&folder)).await });
                }
                self.start(actions).await.map(|_| ())
            }
            Action::Send(message) => self.send(message, actions).await,
            Action::Next if lock(&self.status).is_busy() => Ok(()),
            Action::Next => match self.next()? {
                Some(message) => self.send(message, actions).await,
                None => Ok(()),
            },
            Action::Hear(_) if self.in_turn || lock(&self.status).is_busy() => Ok(()),
            Action::Hear(child) => self.hear(child, actions).await,
            Action::Opened(child) => {
                self.open_text = None;
                self.add_child(&child, false)?;
                Ok(())
            }
            Action::Answer { permission, choice } => {
                if let Some(reply) = self.replies.remove(&permission) {
                    let _ = reply.send(choice);
                }
                self.set_status(|status| status.permissions.retain(|p| p.id != permission));
                Ok(())
            }
            Action::Reply { question, answers } => {
                if let Some(reply) = self.answers.remove(&question) {
                    let _ = reply.send(answers);
                }
                self.set_status(|status| status.questions.retain(|q| q.id != question));
                Ok(())
            }
            Action::Set { id, value } => {
                if !self.start(actions).await? {
                    return Ok(());
                }
                let mut settings = self.setup.settings.iter();
                let switch = settings.any(|setting| setting.id == id && setting.switch);
                match &self.session {
                    Some((session, _)) => session.set(id, value, switch),
                    None => Ok(()),
                }
            }
            Action::Title(title) => match &self.session {
                Some((session, _)) => session.rename(&title),
                None => Ok(()),
            },
            // Without an agent, nobody asks any more.
            Action::Ask(event) if self.session.is_some() => self.handle(Some(*event)),
            Action::Ask(_) => Ok(()),
            Action::Offer(replies) => {
                self.progress.replies = replies;
                self.suggested = false;
                self.publish_progress()
            }
            Action::Draw(diagram) => {
                self.open_text = None;
                let text = serde_json::to_string(&diagram)?;
                self.add(EntryKind::Diagram, &text, None, None, Vec::new())?;
                Ok(())
            }
            Action::Present(shown, replaced) => {
                let text = serde_json::to_string(&shown)?;
                let there = match replaced {
                    Some(old) => {
                        lock(&self.store).show_instead(self.id, shown.artifact, old, &text)?
                    }
                    None => None,
                };
                let Some(seq) = there else {
                    self.open_text = None;
                    self.add(EntryKind::Artifact, &text, None, None, Vec::new())?;
                    return Ok(());
                };
                (self.notify)(Update::Entry {
                    conversation: self.id,
                    entry: Entry {
                        seq,
                        at: None,
                        kind: EntryKind::Artifact,
                        text,
                        code: None,
                        tool: None,
                        images: Vec::new(),
                    },
                });
                Ok(())
            }
            Action::StopWork(id) => self.stop_work(&id).await,
            Action::Rest(program) if self.may_rest() && self.config.usual_program() == program => {
                self.rest().await
            }
            Action::Rest(_) => Ok(()),
            Action::Stop(done) => {
                let result = self.stop().await;
                if result.is_ok() {
                    let _ = done.send(());
                }
                result
            }
        }
    }

    /// Takes the next message of those that wait for the agent to finish.
    fn next(&self) -> Result<Option<Outgoing>> {
        let (next, messages) = {
            let store = lock(&self.store);
            let mut messages = store.later(self.id)?;
            let Some(first) = messages.iter().position(|later| later.at.is_none()) else {
                return Ok(None);
            };
            let next = messages.remove(first);
            store.keep_unsent(self.id, &next.message)?;
            store.remove_later(self.id, next.id)?;
            (next, messages)
        };
        (self.notify)(Update::Later {
            conversation: self.id,
            messages,
        });
        Ok(Some(next.message))
    }

    /// The agent has finished, and the other agents too: sends the next message.
    /// False when nothing follows.
    fn go_on(&mut self) -> Result<bool> {
        let agent = |work: &Work| work.kind == WorkKind::Agent && work.is_running();
        let idle = match &self.session {
            Some((session, _)) => session.is_idle(),
            None => false,
        };
        // The user already said something else, such as to stop.
        let told = |action: &Action| matches!(action, Action::Send(_) | Action::Stop(_));
        if !self.answered
            || self.in_turn
            || !idle
            || lock(&self.status).background.iter().any(agent)
            || self.postponed.iter().any(told)
        {
            return Ok(false);
        }
        let Some(message) = self.next()? else {
            return Ok(false);
        };
        self.postponed.push_back(Action::Send(message));
        Ok(true)
    }

    /// `turn`: the agent goes on with it at once, as with a message.
    fn add_child(&self, child: &Child, turn: bool) -> Result<i64> {
        let text = serde_json::to_string(child)?;
        let code = turn.then_some("turn");
        self.add(EntryKind::Child, &text, code, None, Vec::new())
    }

    /// What came out of a conversation opened or written to from this one, and how its agent is told.
    fn report_of(&self, child: i64) -> Result<(Child, String)> {
        let store = lock(&self.store);
        let value = store.conversation(child)?;
        let (report, told) = match store.exchange(self.id, child)? {
            Some(exchange) => {
                let report = children::answer(&exchange);
                let told = children::answered(&value, &report);
                (report, told)
            }
            None => {
                let report = children::report(&store.entries(child)?);
                let told = children::told(&value, &report);
                (report, told)
            }
        };
        let child = Child {
            conversation: child,
            title: value.title,
            report: Some(report),
            sent: None,
        };
        Ok((child, told))
    }

    /// The report of a conversation reached the agent.
    fn reported(&self, child: i64) -> Result<()> {
        lock(&self.store).set_reported(self.id, child)
    }

    /// Tells where this conversation comes from that something is new here. Its agent goes
    /// on with it at once the first time, if the task is done: later, the user leads here.
    fn report(&mut self, done: bool) -> Result<()> {
        self.answer_asker(done)?;
        if self.child {
            let store = lock(&self.store);
            let first = store.told_origin(self.id)?.is_empty();
            store.set_report(self.id, if done && first { 1 } else { 2 })?;
        }
        Ok(())
    }

    /// Keeps what the agent answered to the one of another conversation. When it goes on by itself
    /// later, what it says then comes instead.
    fn answer_asker(&mut self, done: bool) -> Result<()> {
        let Some(asker) = self.asker else {
            return Ok(());
        };
        let store = lock(&self.store);
        let answer = children::report(&store.entries(self.id)?);
        let state = if done { 2 } else { 3 };
        store.answer_exchange(asker, self.id, &serde_json::to_string(&answer)?, state)?;
        drop(store);
        if done || !self.answered {
            self.asker = None;
        }
        Ok(())
    }

    /// Goes on with the report of another conversation, as with a message.
    async fn hear(
        &mut self,
        child: i64,
        actions: &mut mpsc::UnboundedReceiver<Action>,
    ) -> Result<()> {
        // If the agent cannot start, it goes with the next message of the user.
        lock(&self.store).postpone_report(self.id, child)?;
        let (child, told) = self.report_of(child)?;
        self.take_turn(told.as_str().into(), Some(child), actions)
            .await
    }

    async fn send(
        &mut self,
        message: Outgoing,
        actions: &mut mpsc::UnboundedReceiver<Action>,
    ) -> Result<()> {
        self.take_turn(message, None, actions).await
    }

    fn touch(&self, text: &str) -> Result<()> {
        let value = lock(&self.store).touch(self.id, &title(text))?;
        (self.notify)(Update::Conversation { value });
        Ok(())
    }

    fn add_message(&self, message: &Outgoing) -> Result<i64> {
        let images = message.images.clone();
        let code = message.by_agent.then(|| children::code(message.from));
        let seq = self.add(
            EntryKind::User,
            &message.text,
            code.as_deref(),
            None,
            images,
        )?;
        lock(&self.store).forget_unsent(self.id, message)?;
        Ok(seq)
    }

    /// `heard`: what the message is about, when it is not one of the user.
    async fn take_turn(
        &mut self,
        message: Outgoing,
        heard: Option<Child>,
        actions: &mut mpsc::UnboundedReceiver<Action>,
    ) -> Result<()> {
        // An agent takes folders and settings only when it opens. One at work gets
        // them later.
        let agent = |work: &Work| work.kind == WorkKind::Agent && work.is_running();
        let busy = self.in_turn || lock(&self.status).background.iter().any(agent);
        let changed = |now: &Self| {
            let wanted = wanted(&now.agents, &now.agent)?;
            anyhow::Ok(now.other_folders()? != now.given || wanted != now.config)
        };
        self.open_text = None;
        lock(&self.own).clear();
        // First: whatever fails after, what the user wrote stays.
        self.touch(&message.text)?;
        let seq = match &heard {
            Some(child) => self.add_child(child, true)?,
            None => self.add_message(&message)?,
        };
        // It would stay in a folder that is gone.
        let copy = lock(&self.store).conversation(self.id)?.copy;
        let lost = copy.as_ref().is_some_and(worktree::is_lost);
        if self.session.is_some() && !busy && (lost || changed(self)?) {
            self.close().await?;
        }
        self.answered = false;
        // What the user adds meanwhile is a part of the same answer.
        if message.from.is_some() || !self.in_turn {
            self.asker = message.from;
        }
        self.set_status(|status| {
            status.running = true;
            status.background.retain(Work::is_running);
        });
        if self.child {
            // It is not done yet.
            let store = lock(&self.store);
            store.set_report(self.id, 0)?;
            if message.by_agent && message.from.is_none() {
                // Who asked goes on with the answer at once, as the first time.
                store.set_told_origin(self.id, "")?;
            }
        }
        // A finished list says nothing about the new request, and what was expected is over.
        let done = !self.progress.tasks.is_empty() && self.progress.is_done();
        if done {
            self.plans.retain(|(_, plan)| matches!(plan, Plan::Text(_)));
            self.progress.tasks.clear();
        }
        let offered = !std::mem::take(&mut self.progress.replies).is_empty();
        if self.progress.next.take().is_some() || offered || done {
            self.publish_progress()?;
        }
        // Archiving may have removed it.
        copy_back(&self.store, self.id).await?;
        see_copy(&self.store, self.id).await?;
        if self.about.is_none() {
            self.tell_copy_again()?;
        }
        self.see_branch().await?;
        if !self.save_folders(seq, actions).await? || !self.start(actions).await? {
            return Ok(());
        }
        self.messages.push_back(seq);
        let Some((session, _)) = &self.session else {
            bail!("the agent is not running");
        };
        // Only now: an agent does not keep a session that got no message.
        if !self.prompted {
            lock(&self.store).set_session(self.id, &session.id)?;
            self.prompted = true;
        }
        let mut notes = Vec::new();
        if message.by_agent {
            notes.push(match message.from {
                None => children::ASKED.into(),
                Some(from) => children::written_by(lock(&self.store).conversation(from).ok()),
            });
        }
        let remade = &self.remade;
        if !remade.is_empty() {
            notes.push(format!(
                "[SEMPER] The separate copy that you worked in was gone, with its \
                 Git branch. It was made again in the same place, on a new branch of the same name, \
                 from {remade}. What was in no commit is lost. Look at the files before you rely on \
                 what you knew of them."
            ));
        }
        if !message.text.starts_with('/') {
            let unaware = std::mem::take(&mut self.unaware);
            let store = lock(&self.store);
            if let Some(origin) = self.asks_about() {
                let known = match unaware {
                    true => String::new(),
                    false => store.told_origin(self.id)?,
                };
                let tasks = store.progress(origin)?.tasks;
                let (news, mark) = handover::of_origin(&store.entries(origin)?, &tasks, &known);
                store.set_told_origin(self.id, &mark)?;
                notes.extend(news);
            }
            if unaware {
                let mut before = store.entries(self.id)?;
                before.retain(|entry| entry.seq < seq);
                notes.extend(handover::transcript(&before, &self.progress.tasks));
            }
        }
        if let Some(child) = &heard {
            self.reported(child.conversation)?;
        } else if !message.text.starts_with('/') {
            let reporting = lock(&self.store).reporting(self.id)?;
            for id in reporting {
                let (child, told) = self.report_of(id)?;
                self.add_child(&child, false)?;
                notes.push(told);
                self.reported(id)?;
            }
        }
        // A command must stay alone: the rest waits for the next message.
        if let Some(brain) = &self.brain
            && !message.text.starts_with('/')
        {
            let rules = brain.rules()?;
            let store = lock(&self.store);
            if store.told(self.id)?.as_ref() != Some(&rules) {
                notes.push(brain::update(&rules));
                store.set_told(self.id, &rules)?;
            }
            if self.remembers() {
                let titles = brain.titles(&self.agent, &self.project)?;
                if store.told_titles(self.id)?.as_ref() != Some(&titles) {
                    notes.push(memory::update(&titles));
                    store.set_told_titles(self.id, &titles)?;
                }
            }
        }
        self.in_turn = true;
        session.prompt(Message {
            note: (!notes.is_empty()).then(|| notes.join("\n\n")),
            text: message.text,
            images: message.images,
            files: message
                .files
                .iter()
                .map(|file| Path::new(&self.folder).join(file))
                .collect(),
        })?;
        self.remade.clear();
        Ok(())
    }

    /// The conversation that the questions asked here are about, and that its agent is told of.
    fn asks_about(&self) -> Option<i64> {
        self.about
            .filter(|_| !self.explains && self.beside.is_none())
    }

    /// The other folders of the project, without those that are not there now.
    fn other_folders(&self) -> Result<Vec<String>> {
        let mut others = lock(&self.store).conversation(self.id)?.folders;
        others.retain(|folder| Path::new(folder).is_dir());
        Ok(others)
    }

    /// Every folder of the project, with the name of its states.
    fn folders(&self) -> Result<Vec<(String, String)>> {
        let others = self.other_folders()?.into_iter();
        let mut all = vec![(String::new(), self.folder.clone())];
        all.extend(others.map(|folder| (folder.clone(), folder)));
        Ok(all)
    }

    /// Saves the project as it is before the agent acts on a message. Returns
    /// false if the user stopped meanwhile.
    async fn save_folders(
        &mut self,
        seq: i64,
        actions: &mut mpsc::UnboundedReceiver<Action>,
    ) -> Result<bool> {
        if self.aside {
            return Ok(true);
        }
        for (name, folder) in self.folders()? {
            if !self.save_folder(seq, &name, folder, actions).await? {
                return Ok(false);
            }
        }
        Ok(true)
    }

    async fn save_folder(
        &mut self,
        seq: i64,
        name: &str,
        folder: String,
        actions: &mut mpsc::UnboundedReceiver<Action>,
    ) -> Result<bool> {
        let snapshots = self.snapshots.clone();
        let limit = if self.untracked {
            SNAPSHOT_RETRY
        } else {
            SNAPSHOT_TIMEOUT
        };
        let take = tokio::time::timeout(limit, snapshots.take(Path::new(&folder)));
        let taken = match unless_stopped(take, &mut self.postponed, actions).await {
            Ok(taken) => taken,
            Err(done) => return self.stopped_early(done).await,
        };
        let error = match taken {
            Ok(Ok(tree)) => {
                lock(&self.store).add_snapshot(self.id, seq, name, &tree)?;
                return Ok(true);
            }
            Ok(Err(error)) => format!("{error:#}"),
            Err(_) => "this folder holds too many files".into(),
        };
        if !std::mem::replace(&mut self.untracked, true) {
            let error = match name {
                "" => error,
                name => format!("{name}: {error}"),
            };
            self.notice("untracked", &error)?;
        }
        Ok(true)
    }

    /// The user stopped before the message reached the agent, which may still be
    /// at work on the one before: it ends too. Told only once it did.
    async fn stopped_early(&mut self, done: Option<oneshot::Sender<()>>) -> Result<bool> {
        let running = lock(&self.status).running;
        // Those that waited behind: not sent, but never lost.
        for action in std::mem::take(&mut self.postponed) {
            if let Action::Send(message) = action {
                self.touch(&message.text)?;
                self.add_message(&message)?;
            }
        }
        if !self.close().await? {
            self.set_status(|status| {
                *status = Status {
                    background: std::mem::take(&mut status.background),
                    ..Status::default()
                }
            });
        }
        if running {
            self.withdraw_replies()?;
            self.notice("stopped", "")?;
            self.report(false)?;
        }
        if let Some(done) = done {
            let _ = done.send(());
        }
        Ok(false)
    }

    /// Starts the agent if needed. Returns false if the user stopped it meanwhile.
    async fn start(&mut self, actions: &mut mpsc::UnboundedReceiver<Action>) -> Result<bool> {
        if self.session.is_some() {
            return Ok(true);
        }
        self.config = wanted(&self.agents, &self.agent)?;
        let others = self.other_folders()?;
        let previous = lock(&self.store).conversation(self.id)?.session;
        let fresh = previous.is_none();
        // Starting takes seconds, and must be stoppable too. Dropping the
        // future kills the agent.
        let (mut config, folder) = (self.config.clone(), self.folder.clone());
        if let Some(brain) = &self.brain
            && let Some(skills) = brain.given_skills()?
        {
            config = config.with_skills(&skills)?;
        }
        let mut hosts = Vec::new();
        let mut offer = Offer::default();
        if let Some(brain) = &self.brain {
            let bridge = self.offered.as_ref().map(|(_, program)| program.as_path());
            let given = brain.given_connectors(bridge);
            (offer.servers, offer.missing) = (given.servers, given.missing);
            hosts = given.hosts;
        }
        if let Some((tools, program)) = &self.offered {
            let tools = match &self.brain {
                _ if self.aside => Arc::new(NoTools(tools.name().into())) as Arc<dyn Toolbox>,
                Some(brain) => Arc::new(WithMemory {
                    others: tools.clone(),
                    memory: Arc::new(self.memory(brain.clone())),
                }),
                None => tools.clone(),
            };
            let places = Places::new(&self.folder, &others);
            // They are long, and only fill a page: other conversations do without.
            let tools = match self.explains {
                false => tools,
                true => Arc::new(WithProject {
                    others: tools,
                    page: Arc::new(Page {
                        agent: self.agent.clone(),
                        places: places.clone(),
                        project: self.project.clone(),
                        moved: lock(&self.store).conversation(self.id)?.moved(),
                        store: self.store.clone(),
                    }),
                }),
            };
            let me = self.me.clone();
            let draw = move |diagram| {
                let me = me.upgrade();
                me.is_some_and(|me| me.send(Action::Draw(diagram)).is_ok())
            };
            let mut tools: Arc<dyn Toolbox> =
                Arc::new(WithDiagram::new(tools, places, Arc::new(draw)));
            // The panel of a side question has no place for them.
            if self.about.is_none() && !self.config.offers_choices {
                let me = self.me.clone();
                let offer = move |replies| {
                    let me = me.upgrade();
                    me.is_some_and(|me| me.send(Action::Offer(replies)).is_ok())
                };
                tools = Arc::new(WithReplies::new(tools, Arc::new(offer)));
            }
            // Nor for these.
            if let Some(artifacts) = self.artifacts.as_ref().filter(|_| !self.aside) {
                let me = self.me.clone();
                let tell = move |shown, replaced| {
                    let me = me.upgrade();
                    me.is_some_and(|me| me.send(Action::Present(shown, replaced)).is_ok())
                };
                let maker = Maker {
                    artifacts: artifacts.clone(),
                    agent: self.agent.clone(),
                    folders: std::iter::once(&self.folder)
                        .chain(&others)
                        .map(PathBuf::from)
                        .collect(),
                    project: self.project.clone(),
                    tell: Arc::new(tell),
                    own: self.own.clone(),
                };
                tools = Arc::new(WithArtifacts::new(tools, maker));
            }
            if !self.aside {
                let proposer = Arc::new(self.proposer());
                tools = Arc::new(WithChildren {
                    others: tools,
                    proposer,
                });
            }
            let (hosted, bridge) = tools::host(tools, self.id, program.clone())?;
            hosts.push(hosted);
            offer.tools = Some(bridge);
        }
        let choices = self.choices.clone();
        let (mut rules, mut titles) = Default::default();
        let mut briefing: Vec<String> = Vec::new();
        if let Some(brain) = &self.brain {
            rules = brain.rules()?;
            // Of no use without the tools that open the notes.
            let memory = if self.remembers() {
                titles = brain.titles(&self.agent, &self.project)?;
                brain.memory_briefing(&self.agent, &titles)?
            } else {
                None
            };
            briefing.extend([brain::briefing(&rules), memory].into_iter().flatten());
        }
        if !self.aside {
            briefing.push(SHARED.into());
        }
        if self.asks_about().is_some() {
            briefing.push(ASIDE.into());
        }
        // Said by the tools themselves, it was read and not followed: see `NOTES.md`.
        if self.offered.is_some() && self.opens_others() {
            briefing.push(children::HOW.into());
        }
        if self.offered.is_some() && !self.aside {
            briefing.push(children::HOW_TO_WRITE.into());
        }
        if self.child {
            let value = lock(&self.store).conversation(self.id)?;
            briefing.push(children::briefing(&value));
        }
        // What comes from it on is not the project of the user.
        let compared = self.beside.as_ref();
        let compared = compared.and_then(|beside| others.iter().position(|it| it == beside));
        let (own, compared) = others.split_at(compared.unwrap_or(others.len()));
        if !compared.is_empty() {
            briefing.push(two_projects(&self.folder, compared));
        }
        if !own.is_empty() {
            let mut told = several_folders(&self.folder, own);
            let copy = lock(&self.store).conversation(self.id)?.copy;
            if let Some(copy) = copy.filter(|_| !self.aside) {
                told.push_str(&several_copies(&copy, own));
            }
            briefing.push(told);
        }
        let briefing = (!briefing.is_empty()).then(|| briefing.join("\n\n"));
        let paths: Vec<PathBuf> = others.iter().map(PathBuf::from).collect();
        let door = door(&self.doors, &config);
        let brain = self.brain.as_ref();
        let start = async {
            let pass = door.read_owned().await;
            let place = (Path::new(&folder), paths.as_slice());
            let started = start(
                &config, &mut offer, brain, briefing, place, previous, &choices,
            );
            started.await.map(|started| (started, pass))
        };
        let started = match unless_stopped(start, &mut self.postponed, actions).await {
            Ok(started) => started,
            Err(done) => return self.stopped_early(done).await,
        };
        let ((session, mut events, forgotten), pass) = started?;
        // Settings reported while opening are older than the ones it ended with.
        while let Ok(event) = events.try_recv() {
            match event {
                Event::Commands(_) | Event::Limits(_) | Event::Login(..) | Event::Notice { .. } => {
                    self.handle(Some(event))?
                }
                Event::Usage(usage) if self.counted.is_none() => {
                    self.counted = usage.cost.map(|cost| cost.amount);
                }
                _ => {}
            }
        }
        self.setup.settings.clear();
        self.set_settings(session.settings.clone())?;
        if let Some(mode) = self.mode()
            && fresh
            && !choices.contains_key(&mode.id)
        {
            lock(&self.store).set_own_mode(&self.agent, &mode.value)?;
        }
        let refused = !session.all_folders && others != self.given;
        self.given = others;
        if let Some(title) = lock(&self.store).own_title(self.id)? {
            session.rename(&title)?;
        }
        self.session = Some((session, events));
        self.pass = Some(pass);
        self.hosts = hosts;
        self.set_status(|status| status.live = true);
        self.unaware = fresh || forgotten;
        if self.unaware {
            self.counted = Some(0.0);
            let store = lock(&self.store);
            store.set_told(self.id, &rules)?;
            store.set_told_titles(self.id, &titles)?;
        }
        if forgotten {
            self.plans.clear();
            self.progress = Progress::default();
            self.publish_progress()?;
            self.notice("context_lost", "")?;
        }
        if refused {
            self.notice("one_folder", "")?;
        }
        if !offer.missing.is_empty() {
            self.notice("servers_missing", &offer.missing.join(", "))?;
        }
        Ok(true)
    }

    /// One level only: a conversation opened from another one opens none.
    fn opens_others(&self) -> bool {
        !self.aside && !self.child && self.about.is_none()
    }

    /// What proposes other conversations, for the agent of this one.
    fn proposer(&self) -> Proposer {
        let me = self.me.clone();
        let propose = move |draft: ChildDraft| {
            let (reply, answer) = oneshot::channel();
            let event = Event::Permission {
                title: draft.title.clone(),
                deed: Deed::default(),
                input: None,
                diffs: Vec::new(),
                plan: None,
                site: None,
                note: None,
                child: Some(Box::new(draft)),
                letter: None,
                agent: None,
                choices: Vec::new(),
                reply,
            };
            me.upgrade()?.send(Action::Ask(Box::new(event))).ok()?;
            Some(answer)
        };
        let me = self.me.clone();
        let write = move |letter: Letter| {
            let (reply, answer) = oneshot::channel();
            let event = Event::Permission {
                title: String::new(),
                deed: Deed::default(),
                input: None,
                diffs: Vec::new(),
                plan: None,
                site: None,
                note: None,
                child: None,
                letter: Some(Box::new(letter)),
                agent: None,
                choices: Vec::new(),
                reply,
            };
            me.upgrade()?.send(Action::Ask(Box::new(event))).ok()?;
            Some(answer)
        };
        let agents = read(&self.agents);
        let agents = agents.iter().map(|(id, it)| (id.clone(), it.name.clone()));
        let everyone = self.everyone.clone();
        let status = move |id: i64| {
            let everyone = everyone.upgrade();
            let live = everyone.as_ref().map(|live| lock(live));
            let live = live.as_ref().and_then(|live| live.get(&id));
            live.map_or(Status::default(), |live| lock(&live.status).clone())
        };
        let me = self.me.clone();
        let show = move |child: Child| {
            if let Some(me) = me.upgrade() {
                let _ = me.send(Action::Opened(child));
            }
        };
        Proposer {
            agent: self.agent.clone(),
            agents: agents.collect(),
            store: self.store.clone(),
            opens: self.opens_others(),
            propose: Arc::new(propose),
            write: Arc::new(write),
            reach: Reach {
                origin: self.id,
                status: Box::new(status),
                show: Box::new(show),
            },
        }
    }

    /// The memory, for the agent of this conversation.
    fn memory(&self, brain: Arc<Brain>) -> Memory {
        let me = self.me.clone();
        let propose = move |proposal: Proposal| {
            let (reply, answer) = oneshot::channel();
            let event = Event::Permission {
                title: proposal.draft.title.clone(),
                deed: Deed::default(),
                input: None,
                diffs: Vec::new(),
                plan: None,
                site: None,
                note: Some(Box::new(proposal)),
                child: None,
                letter: None,
                agent: None,
                choices: Vec::new(),
                reply,
            };
            me.upgrade()?.send(Action::Ask(Box::new(event))).ok()?;
            Some(answer)
        };
        Memory {
            brain,
            agent: self.agent.clone(),
            project: self.project.clone(),
            propose: Arc::new(propose),
            refused: Default::default(),
        }
    }

    fn remembers(&self) -> bool {
        self.offered.is_some() && !self.aside
    }

    fn mode(&self) -> Option<&Setting> {
        self.setup.settings.iter().find(|setting| setting.is_mode())
    }

    fn set_settings(&mut self, settings: Vec<Setting>) -> Result<()> {
        setup::replace(&mut self.setup.settings, settings);
        self.publish_setup()
    }

    fn publish_setup(&self) -> Result<()> {
        lock(&self.store).set_setup(self.id, &self.setup, &self.choices)?;
        (self.notify)(Update::Setup {
            conversation: self.id,
            setup: self.setup.clone(),
        });
        Ok(())
    }

    /// Agents tell the cost of the whole session each time.
    fn count(&mut self, cost: Option<&Cost>) -> Result<()> {
        let Some(cost) = cost else {
            return Ok(());
        };
        let before = self.counted.replace(cost.amount);
        let Some(more) = before
            .map(|before| cost.amount - before)
            .filter(|more| *more > 0.0)
        else {
            return Ok(());
        };
        let more = Cost {
            amount: more,
            currency: cost.currency.clone(),
        };
        let seller = (!self.config.accounts.is_empty())
            .then(|| self.setup.seller())
            .flatten();
        lock(&self.store).spend(&self.agent, seller, &more, now())?;
        (self.notify)(Update::Spent {
            agent: self.agent.clone(),
        });
        Ok(())
    }

    fn publish_progress(&self) -> Result<()> {
        lock(&self.store).set_progress(self.id, &self.progress)?;
        (self.notify)(Update::Progress {
            conversation: self.id,
            progress: self.progress.clone(),
        });
        Ok(())
    }

    /// The answers offered to the user, when the question may never have been written.
    fn withdraw_replies(&mut self) -> Result<()> {
        if std::mem::take(&mut self.progress.replies).is_empty() {
            return Ok(());
        }
        self.publish_progress()
    }

    async fn stop(&mut self) -> Result<()> {
        let (prompted, working) = (self.prompted, self.in_turn);
        if self.close().await? && prompted {
            self.notice("stopped", "")?;
            if working {
                self.withdraw_replies()?;
                self.report(false)?;
            }
        }
        Ok(())
    }

    /// Nothing is lost by stopping the agent now: it can go on later with what it knows.
    fn may_rest(&self) -> bool {
        let Some((session, _)) = &self.session else {
            return false;
        };
        let status = lock(&self.status);
        session.resumable
            && session.is_idle()
            && !self.in_turn
            && !self.planned
            && !status.running
            && status.permissions.is_empty()
            && status.questions.is_empty()
            && !status.background.iter().any(Work::is_running)
    }

    /// Stops an agent that does nothing. It starts again when the user writes.
    async fn rest(&mut self) -> Result<()> {
        let over = lock(&self.status).background.clone();
        self.close().await?;
        // What it did in the background can still be read.
        self.set_status(|status| status.background = over);
        Ok(())
    }

    /// Ends the agent and all it started. False if there was none.
    async fn close(&mut self) -> Result<bool> {
        let Some((session, mut events)) = self.session.take() else {
            return Ok(false);
        };
        session.stop().await?;
        // Keep what the agent said before it died.
        while let Ok(event) = events.try_recv() {
            if matches!(
                event,
                Event::NextMessage
                    | Event::Text(_)
                    | Event::Thought(_)
                    | Event::Picture(_)
                    | Event::Tool { .. }
                    | Event::Notice { .. }
            ) {
                self.handle(Some(event))?;
            }
        }
        self.end()?;
        Ok(true)
    }

    fn handle(&mut self, event: Option<Event>) -> Result<()> {
        match event {
            Some(Event::TurnStarted) => {
                self.in_turn = true;
                self.set_status(|status| status.running = true);
                Ok(())
            }
            Some(Event::NextMessage) => {
                self.open_text = None;
                Ok(())
            }
            Some(Event::Text(text)) => self.stream(EntryKind::Assistant, text),
            Some(Event::Thought(text)) => self.stream(EntryKind::Thought, text),
            Some(Event::Picture(image)) => {
                self.open_text = None;
                self.add(EntryKind::Assistant, "", None, None, vec![image])?;
                Ok(())
            }
            Some(Event::Tool {
                id,
                title,
                status,
                diffs,
                output,
                images,
                deed,
                background,
            }) => {
                self.open_text = None;
                self.begin(&id);
                let known = self.tools.remove(&id);
                let (seq, mut tool) = match known {
                    Some((seq, tool)) => (Some(seq), tool),
                    None => (None, Tool::default()),
                };
                if let Some(title) = &title {
                    self.planned |= self.config.background.later.contains(title);
                }
                tool.learn(title, status, diffs, output, images, deed);
                let seq = match seq {
                    Some(seq) => {
                        lock(&self.store).set_tool(self.id, seq, &tool)?;
                        (self.notify)(Update::Entry {
                            conversation: self.id,
                            entry: Entry {
                                seq,
                                at: None,
                                kind: EntryKind::Tool,
                                text: String::new(),
                                code: None,
                                tool: Some(tool.clone()),
                                images: Vec::new(),
                            },
                        });
                        seq
                    }
                    None => self.add(EntryKind::Tool, "", None, Some(tool.clone()), Vec::new())?,
                };
                if let Some(trace) = background {
                    self.add_command(&id, &tool.title, trace);
                }
                self.tools.insert(id, (seq, tool));
                Ok(())
            }
            Some(Event::Agent {
                id,
                title,
                about,
                problem,
                state,
                stoppable,
            }) => {
                self.follow(id.clone(), title, state, stoppable)?;
                if (about.is_none() && problem.is_none()) || !self.tools.contains_key(&id) {
                    return Ok(());
                }
                let mut told = report(id, None, None, problem.unwrap_or_default());
                if let Event::Tool { deed, .. } = &mut told {
                    deed.about = about;
                }
                self.handle(Some(told))
            }
            Some(Event::From { agent, event }) => self.overhear(&agent, *event),
            Some(Event::Report { agent, text, more }) => {
                let Some((_, tool)) = self.tools.get(&agent) else {
                    return Ok(());
                };
                let text = match more {
                    true => format!("{}{text}", tool.output),
                    false => text,
                };
                if text.is_empty() {
                    return Ok(());
                }
                self.handle(Some(report(agent, None, None, text)))
            }
            Some(Event::Permission {
                title,
                deed,
                input,
                diffs,
                plan,
                site,
                note,
                child,
                letter,
                agent,
                choices,
                reply,
            }) => {
                let agent = agent.map(|id| {
                    let title = self.work(&id, |work| work.title.clone());
                    title.unwrap_or(id)
                });
                self.next_request += 1;
                let id = self.next_request;
                self.replies.insert(id, reply);
                self.set_status(|status| {
                    status.permissions.push(Permission {
                        id,
                        title,
                        deed,
                        input,
                        diffs,
                        plan,
                        site,
                        note,
                        child,
                        letter,
                        agent,
                        choices,
                    });
                });
                Ok(())
            }
            Some(Event::Question {
                message,
                fields,
                page,
                reply,
            }) => {
                self.next_request += 1;
                let id = self.next_request;
                self.answers.insert(id, reply);
                let (page, page_id) = page.unzip();
                self.set_status(|status| {
                    status.questions.push(Question {
                        id,
                        message,
                        fields,
                        page,
                        page_id,
                    });
                });
                Ok(())
            }
            Some(Event::PageDone(done)) => {
                // The user went there by another way: nothing is left to answer.
                let asked = lock(&self.status).questions.clone();
                for question in asked {
                    if question.page_id.as_deref() == Some(&*done) {
                        if let Some(reply) = self.answers.remove(&question.id) {
                            let _ = reply.send(Some(Answers::new()));
                        }
                        self.set_status(|status| status.questions.retain(|q| q.id != question.id));
                    }
                }
                Ok(())
            }
            Some(Event::ModeChanged(mode)) => {
                if let Some(setting) = self.setup.settings.iter_mut().find(|s| s.is_mode()) {
                    setting.value.clone_from(&mode);
                    self.choices.insert(setting.id.clone(), mode);
                }
                self.publish_setup()
            }
            Some(Event::Settings(settings)) => self.set_settings(settings),
            Some(Event::SettingChanged {
                id,
                value,
                settings,
            }) => {
                self.choices.insert(id.clone(), value.clone());
                if !settings.is_empty() {
                    return self.set_settings(settings);
                }
                if let Some(setting) = self.setup.settings.iter_mut().find(|s| s.id == id) {
                    setting.value = value;
                }
                self.publish_setup()
            }
            Some(Event::SettingFailed(error)) => {
                // Puts the interface back on the real value.
                self.publish_setup()?;
                self.notice("setting", &error)
            }
            Some(Event::Commands(commands)) => {
                self.setup.commands = commands;
                self.publish_setup()
            }
            Some(Event::Plan { id, plan }) => {
                let known = self.plans.iter().position(|(known, _)| *known == id);
                match (known, plan) {
                    (Some(at), Some(plan)) => self.plans[at].1 = plan,
                    (Some(at), None) => drop(self.plans.remove(at)),
                    (None, Some(plan)) => self.plans.push((id, plan)),
                    (None, None) => return Ok(()),
                }
                let (mut tasks, mut plans) = (Vec::new(), Vec::new());
                for (_, plan) in &self.plans {
                    match plan {
                        Plan::Tasks(list) => tasks.extend(list.iter().cloned()),
                        Plan::Text(text) => plans.push(text.clone()),
                    }
                }
                (self.progress.tasks, self.progress.plans) = (tasks, plans);
                self.publish_progress()
            }
            Some(Event::Notice {
                severity,
                title,
                description,
            }) => {
                let code = match &*severity {
                    "error" => "agent_error",
                    "warning" => "agent_warning",
                    _ => "agent_info",
                };
                let text = [Some(title), description];
                let text: Vec<String> = text.into_iter().flatten().collect();
                self.notice(code, &text.join("\n"))
            }
            Some(Event::Compaction {
                id,
                status,
                summary,
                more,
                error,
            }) => {
                let known = match &mut self.compaction {
                    Some(known) if known.id == id => known,
                    other => other.insert(Compaction {
                        id,
                        text: String::new(),
                        told: None,
                    }),
                };
                if let Some(summary) = summary {
                    known.text = summary;
                }
                known.text.push_str(&more);
                let text = known.text.trim().to_string();
                // An agent may say again that it is over, or tell the rest of the summary then.
                if let Some((seq, told)) = &mut known.told {
                    let rest = text.strip_prefix(&**told).unwrap_or_default().to_string();
                    if rest.is_empty() {
                        return Ok(());
                    }
                    let offset = told.encode_utf16().count();
                    lock(&self.store).append(self.id, *seq, &rest)?;
                    *told = text;
                    (self.notify)(Update::Append {
                        conversation: self.id,
                        seq: *seq,
                        offset,
                        text: rest,
                    });
                    return Ok(());
                }
                let Some(status) = status else {
                    return Ok(());
                };
                let going = status == "in_progress";
                self.set_status(|status| status.compacting = going);
                if going {
                    return Ok(());
                }
                if status == "completed" {
                    self.open_text = None;
                    let code = Some("compacted");
                    let seq = self.add(EntryKind::Notice, &text, code, None, Vec::new())?;
                    if let Some(known) = &mut self.compaction {
                        known.told = Some((seq, text));
                    }
                    return Ok(());
                }
                self.compaction = None;
                if status == "failed" {
                    self.notice("not_compacted", &error.unwrap_or_default())?;
                }
                Ok(())
            }
            Some(Event::Login(state, accounts)) => {
                let login = {
                    let mut logins = lock(&self.logins);
                    let login = logins.entry(self.agent.clone()).or_default();
                    login.learn(&state, accounts);
                    login.clone()
                };
                let agent = self.agent.clone();
                (self.notify)(Update::Login { agent, login });
                Ok(())
            }
            Some(Event::Next(all)) => {
                // It may come just before the end of the turn: never dropped for that.
                let before = (self.progress.next.clone(), self.progress.replies.clone());
                let mut all = replies::suggested(all);
                // One waits in the message field, several are a choice.
                let several = all.len() > 1;
                self.progress.next = if several {
                    None
                } else {
                    all.pop().map(|one| one.text)
                };
                // Those of the tool are for the question that the agent asks: they stay.
                if self.suggested || self.progress.replies.is_empty() {
                    self.suggested = several;
                    self.progress.replies = all;
                }
                if before == (self.progress.next.clone(), self.progress.replies.clone()) {
                    return Ok(());
                }
                self.publish_progress()
            }
            Some(Event::Usage(usage)) => {
                self.count(usage.cost.as_ref())?;
                let usage = Some(usage);
                if self.progress.usage == usage {
                    return Ok(());
                }
                self.progress.usage = usage;
                self.publish_progress()
            }
            Some(Event::Limits(limits)) => {
                lock(&self.limits).insert(self.agent.clone(), limits.clone());
                lock(&self.store).set_limits(&self.agent, &limits)?;
                let agent = self.agent.clone();
                (self.notify)(Update::Limits { agent, limits });
                Ok(())
            }
            Some(Event::Title(title)) => {
                let title = self::title(&title);
                if title.is_empty() {
                    return Ok(());
                }
                let value = lock(&self.store).set_title(self.id, &title)?;
                (self.notify)(Update::Conversation { value });
                Ok(())
            }
            Some(Event::TurnEnded(result)) => {
                self.in_turn = false;
                self.compaction = None;
                self.answers.clear();
                self.open_text = None;
                self.answered = matches!(&result, Ok(reason) if reason == "end_turn");
                if !self.answered {
                    self.withdraw_replies()?;
                }
                // Without a moment when it looks finished.
                let goes_on = self.go_on()?;
                if goes_on {
                    self.answer_asker(true)?;
                } else {
                    let agent = |work: &Work| work.kind == WorkKind::Agent && work.is_running();
                    let left = lock(&self.status).background.iter().any(agent);
                    self.report(self.answered && !self.planned && !left)?;
                }
                self.set_status(|status| {
                    status.running = goes_on;
                    status.compacting = false;
                    // The other agents go on, and still wait for the user.
                    status.permissions.retain(|asked| asked.agent.is_some());
                    status.questions.clear();
                });
                let asked = lock(&self.status).permissions.clone();
                self.replies
                    .retain(|id, _| asked.iter().any(|p| p.id == *id));
                match result {
                    Ok(reason) if reason == "end_turn" => Ok(()),
                    Ok(reason) => self.notice("ended", &reason),
                    Err(failure) if failure.quota => self.notice("quota", &failure.text),
                    Err(failure) if failure.signed_out => self.signed_out(&failure.text),
                    Err(failure) => self.notice("failed", &failure.text),
                }
            }
            Some(Event::Log(_)) => Ok(()),
            Some(Event::Closed(error)) => {
                bail!(error.unwrap_or_else(|| "the agent closed unexpectedly".into()))
            }
            None => bail!("the agent closed unexpectedly"),
        }
    }

    /// Tells the user, once, that a lost copy was made again. The agent learns it with the next
    /// message that reaches it.
    fn tell_copy_again(&mut self) -> Result<()> {
        let store = lock(&self.store);
        let value = store.conversation(self.id)?;
        let Some(mut copy) = value.copy.filter(|copy| !copy.again.is_empty()) else {
            return Ok(());
        };
        let again = std::mem::take(&mut copy.again).join(", ");
        let value = store.set_copy(self.id, &copy, &value.folder)?;
        drop(store);
        (self.notify)(Update::Conversation { value });
        self.notice("copy_again", &again)?;
        self.remade = again;
        Ok(())
    }

    /// Keeps the branch it works on, to tell the user when the project is on another
    /// one later. A separate copy has its own.
    async fn see_branch(&self) -> Result<()> {
        let known = lock(&self.store).conversation(self.id)?;
        if known.copy.is_some() || known.aside {
            return Ok(());
        }
        let branch = branch::current(Path::new(&self.folder)).await;
        if branch != known.branch {
            let store = lock(&self.store);
            store.set_branch(self.id, branch.as_deref())?;
            let value = store.conversation(self.id)?;
            drop(store);
            (self.notify)(Update::Conversation { value });
        }
        Ok(())
    }

    /// Tells which files changed since the message that began the turn. The user may do
    /// without: it never holds back anything, and the panel of the changes says what is wrong.
    async fn sum_up(&mut self, actions: &mut mpsc::UnboundedReceiver<Action>) {
        if let Err(error) = see_copy(&self.store, self.id).await {
            eprintln!("the last commit of a copy is not known: {error:#}");
        }
        let message = self.messages.pop_front();
        // Those said meanwhile were for the same turn, unless they still wait for theirs.
        if self
            .session
            .as_ref()
            .is_none_or(|(session, _)| session.is_idle())
        {
            self.messages.clear();
        }
        let Some(message) = message.filter(|_| !self.untracked) else {
            return;
        };
        let work = tokio::time::timeout(SUMMARY_TIMEOUT, self.turn_changes(message));
        let mut later = Vec::new();
        let found = {
            let mut work = std::pin::pin!(work);
            loop {
                tokio::select! {
                    found = &mut work => break found.ok(),
                    action = actions.recv() => {
                        let Some(action) = action else { break None };
                        let stop = matches!(action, Action::Stop(_));
                        later.push(action);
                        if stop {
                            break None;
                        }
                    }
                }
            }
        };
        self.postponed.extend(later);
        if let Some(Ok(changes)) = found
            && !changes.files.is_empty()
            && let Ok(text) = serde_json::to_string(&changes)
        {
            let _ = self.add(EntryKind::Changes, &text, None, None, Vec::new());
        }
    }

    async fn turn_changes(&self, message: i64) -> Result<TurnChanges> {
        let states = lock(&self.store).states(self.id, message)?;
        let mut files = Vec::new();
        for (name, folder) in self.folders()? {
            let Some((_, tree)) = states.get(&folder_key(&name)) else {
                continue;
            };
            let changes = self.snapshots.compare(Path::new(&folder), tree).await?;
            let root = folder.trim_end_matches(['/', '\\']);
            files.extend(changes.files.into_iter().map(|file| TurnFile {
                path: format!("{root}/{}", file.path),
                kind: file.kind,
                added: file.added,
                removed: file.removed,
            }));
        }
        let more = files.len().saturating_sub(TURN_FILES);
        files.truncate(TURN_FILES);
        Ok(TurnChanges {
            message,
            files,
            more,
        })
    }

    fn begin(&mut self, action: &str) {
        self.begun
            .entry(action.into())
            .or_insert_with(SystemTime::now);
    }

    /// Reads or changes a work of the background.
    fn work<T>(&self, id: &str, change: impl FnOnce(&mut Work) -> T) -> Option<T> {
        let mut status = lock(&self.status);
        status
            .background
            .iter_mut()
            .find(|work| work.id == id)
            .map(change)
    }

    fn add_command(&mut self, id: &str, title: &str, trace: Trace) {
        if self.work(id, |_| ()).is_some() {
            return;
        }
        let since = self.begun.get(id).copied();
        let mut work = Work::new(
            id,
            WorkKind::Command,
            title,
            since.unwrap_or_else(SystemTime::now),
        );
        work.stoppable = true;
        work.trace = Some(trace);
        self.set_status(|status| status.background.push(work));
    }

    /// Another agent began, changed or ended.
    fn follow(
        &mut self,
        id: String,
        title: Option<String>,
        state: Option<WorkState>,
        stoppable: Option<bool>,
    ) -> Result<()> {
        if self.work(&id, |_| ()).is_none() {
            let title = title.as_deref().unwrap_or_default();
            let work = Work::new(&id, WorkKind::Agent, title, SystemTime::now());
            self.set_status(|status| status.background.push(work));
        }
        let answer = self.work(&id, |work| {
            if let Some(title) = &title {
                work.title.clone_from(title);
            }
            if let Some(stoppable) = stoppable {
                work.stoppable = stoppable;
            }
            if let Some(state) = state {
                work.enter(state);
            }
            let answer = if work.is_running() {
                ""
            } else {
                work.answer.trim()
            };
            (work.title.clone(), answer.to_string())
        });
        self.set_status(|_| ());
        if self.go_on()? {
            self.set_status(|status| status.running = true);
        }
        let status = state.map(|state| match state {
            WorkState::Running => "in_progress",
            WorkState::Ended => "completed",
            WorkState::Failed => "failed",
            WorkState::Stopped => "interrupted",
        });
        if title.is_none() && status.is_none() {
            return Ok(());
        }
        let (title, answer) = answer.unwrap_or_default();
        self.handle(Some(report(id, Some(title), status, answer)))
    }

    /// What another agent does is not part of the conversation.
    fn overhear(&mut self, agent: &str, event: Event) -> Result<()> {
        match event {
            Event::Text(text) => {
                self.work(agent, |work| work.say(&text));
            }
            Event::Tool {
                id,
                title,
                background,
                ..
            } => {
                self.begin(&id);
                let title = title.unwrap_or_default();
                if !title.is_empty() && self.work(agent, |work| work.step != title) == Some(true) {
                    self.work(agent, |work| work.act(&title));
                    self.set_status(|_| ());
                }
                if let Some(trace) = background {
                    let title = self.work(agent, |work| work.step.clone());
                    self.add_command(&id, &title.unwrap_or_default(), trace);
                }
            }
            _ => {}
        }
        Ok(())
    }

    fn has_commands(&self) -> bool {
        self.session.is_some()
            && lock(&self.status)
                .background
                .iter()
                .any(|work| work.is_running() && work.trace.is_some())
    }

    /// Notices the commands that ended.
    async fn watch(&mut self) -> Result<()> {
        let Some(job) = self.session.as_ref().and_then(|(session, _)| session.job()) else {
            return Ok(());
        };
        let commands: Vec<(String, Trace, u64)> = lock(&self.status)
            .background
            .iter()
            .filter(|work| work.is_running())
            .filter_map(|work| Some((work.id.clone(), work.trace.clone()?, work.since)))
            .collect();
        let ended = tokio::task::spawn_blocking(move || {
            let mut ended = commands;
            // Not knowing is no proof that it ended.
            ended.retain(|(_, trace, since)| {
                matches!(background::runs(trace, *since, &job), Ok(false))
            });
            ended
        })
        .await?;
        if !ended.is_empty() {
            self.set_status(|status| {
                for work in &mut status.background {
                    if ended.iter().any(|(id, ..)| *id == work.id) {
                        work.enter(WorkState::Ended);
                    }
                }
            });
        }
        Ok(())
    }

    async fn stop_work(&mut self, id: &str) -> Result<()> {
        let Some((session, _)) = &self.session else {
            return Ok(());
        };
        let Some(Some((trace, since))) = self.work(id, |work| {
            work.is_running().then(|| (work.trace.clone(), work.since))
        }) else {
            return Ok(());
        };
        let Some(trace) = trace else {
            // It says itself when it has stopped.
            return session.stop_agent(id);
        };
        let Some(job) = session.job() else {
            return Ok(());
        };
        let killed =
            tokio::task::spawn_blocking(move || background::kill(&trace, since, &job)).await?;
        if let Err(error) = killed {
            return self.notice("work", &format!("{error:#}"));
        }
        self.work(id, |work| work.enter(WorkState::Stopped));
        self.set_status(|_| ());
        Ok(())
    }

    /// Forgets the current session and tells the interface it is over.
    fn end(&mut self) -> Result<()> {
        self.session = None;
        self.pass = None;
        self.hosts.clear();
        self.prompted = false;
        self.in_turn = false;
        self.planned = false;
        self.answered = false;
        self.begun.clear();
        self.replies.clear();
        self.answers.clear();
        self.messages.clear();
        self.open_text = None;
        self.set_status(|status| *status = Status::default());
        let open: Vec<(i64, Tool)> = self
            .tools
            .drain()
            .map(|(_, tool)| tool)
            .filter(|(_, tool)| !matches!(tool.status.as_str(), "completed" | "failed"))
            .collect();
        lock(&self.store).close_tools(Some(self.id))?;
        for (seq, mut tool) in open {
            tool.status = "interrupted".into();
            (self.notify)(Update::Entry {
                conversation: self.id,
                entry: Entry {
                    seq,
                    at: None,
                    kind: EntryKind::Tool,
                    text: String::new(),
                    code: None,
                    tool: Some(tool),
                    images: Vec::new(),
                },
            });
        }
        Ok(())
    }

    fn fail(&mut self, error: &anyhow::Error) {
        let working = lock(&self.status).running;
        let _ = self.end();
        let text = format!("{error:#}");
        let _ = match text.strip_prefix(SIGNED_OUT) {
            Some(why) => self.signed_out(why.trim_start_matches(": ")),
            None => self.notice("failed", &text),
        };
        if working {
            let _ = self.report(false);
        }
    }

    /// The user has to sign in first.
    fn signed_out(&mut self, why: &str) -> Result<()> {
        let login = {
            let mut logins = lock(&self.logins);
            let login = logins.entry(self.agent.clone()).or_default();
            login.state = LoginState::SignedOut;
            login.accounts.clear();
            login.clone()
        };
        let agent = self.agent.clone();
        (self.notify)(Update::Login { agent, login });
        self.notice("signed_out", why)
    }

    fn stream(&mut self, kind: EntryKind, text: String) -> Result<()> {
        if text.is_empty() {
            return Ok(());
        }
        let length = text.encode_utf16().count();
        match &mut self.open_text {
            Some((seq, open, offset)) if *open == kind => {
                lock(&self.store).append(self.id, *seq, &text)?;
                (self.notify)(Update::Append {
                    conversation: self.id,
                    seq: *seq,
                    offset: *offset,
                    text,
                });
                *offset += length;
            }
            _ => {
                let seq = self.add(kind, &text, None, None, Vec::new())?;
                self.open_text = Some((seq, kind, length));
            }
        }
        Ok(())
    }

    fn notice(&mut self, code: &str, text: &str) -> Result<()> {
        self.open_text = None;
        self.add(EntryKind::Notice, text, Some(code), None, Vec::new())?;
        Ok(())
    }

    fn add(
        &self,
        kind: EntryKind,
        text: &str,
        code: Option<&str>,
        tool: Option<Tool>,
        images: Vec<Image>,
    ) -> Result<i64> {
        let entry = lock(&self.store).add(self.id, kind, text, code, tool, images)?;
        let seq = entry.seq;
        (self.notify)(Update::Entry {
            conversation: self.id,
            entry,
        });
        Ok(seq)
    }

    fn set_status(&self, change: impl FnOnce(&mut Status)) {
        let status = {
            let mut status = lock(&self.status);
            change(&mut status);
            status.clone()
        };
        (self.notify)(Update::Status {
            conversation: self.id,
            status,
        });
    }
}

/// Another agent, as one action of the conversation.
fn report(id: String, title: Option<String>, status: Option<&str>, output: String) -> Event {
    Event::Tool {
        id,
        title,
        status: status.map(Into::into),
        diffs: Vec::new(),
        output,
        images: Vec::new(),
        deed: Deed {
            kind: Some("think".into()),
            ..Deed::default()
        },
        background: None,
    }
}

/// Keeps other actions for later. Fails when the user stopped the work, which is
/// then dropped, with every process it owns: they wait for an answer. Of the actions
/// kept, only the messages are left then.
async fn unless_stopped<T>(
    work: impl Future<Output = T>,
    postponed: &mut VecDeque<Action>,
    actions: &mut mpsc::UnboundedReceiver<Action>,
) -> Result<T, Option<oneshot::Sender<()>>> {
    let mut work = Box::pin(work);
    loop {
        tokio::select! {
            result = &mut work => return Ok(result),
            action = actions.recv() => match action {
                Some(Action::Stop(done)) => {
                    postponed.retain(|action| matches!(action, Action::Send(_)));
                    return Err(Some(done));
                }
                Some(action) => postponed.push_back(action),
                None => return Err(None),
            },
        }
    }
}

/// Resumes the previous session, or opens a new one if the agent lost it.
/// The last value tells whether the agent forgot the conversation.
/// `brain` has the servers of the user: those left out become the missing ones.
async fn start(
    config: &AgentConfig,
    offer: &mut Offer,
    brain: Option<&Arc<Brain>>,
    briefing: Option<String>,
    folders: (&Path, &[PathBuf]),
    previous: Option<String>,
    choices: &Choices,
) -> Result<(Session, Events, bool)> {
    let mut attempt = async |previous: Option<&str>| {
        loop {
            let (sender, events) = mpsc::unbounded_channel();
            let (briefing, choices) = (briefing.clone(), choices.clone());
            let opened =
                Session::start_with(config, offer, briefing, folders, previous, choices, sender);
            let error = match opened.await {
                Ok(session) => return Ok((session, events)),
                Err(error) => error,
            };
            // Some agents wait for every server, and one that says nothing must
            // not close the conversation, nor make the agent forget it.
            let silent = match brain {
                Some(brain) if !offer.servers.is_empty() => {
                    connectors::silent(brain, &offer.servers).await
                }
                _ => return Err(error),
            };
            if silent.is_empty() {
                return Err(error);
            }
            offer
                .servers
                .retain(|server| !silent.iter().any(|name| name == connectors::name(server)));
            offer.missing.extend(silent);
        }
    };
    if let Some(previous) = &previous {
        match attempt(Some(previous)).await {
            Ok((session, events)) => return Ok((session, events, false)),
            // Slow is not lost: the session is still there for the next try.
            Err(error) if session::was_late(&error) => return Err(error),
            Err(_) => {}
        }
    }
    let (session, events) = attempt(None).await?;
    Ok((session, events, previous.is_some()))
}

async fn next_event(session: &mut Option<(Session, Events)>) -> Option<Event> {
    match session {
        Some((_, events)) => events.recv().await,
        None => std::future::pending().await,
    }
}

fn title(text: &str) -> String {
    // A message may begin with a text that was pasted.
    let mut lines = text.trim().lines();
    let line = lines
        .find(|line| !line.starts_with("```"))
        .unwrap_or_default();
    match line.char_indices().nth(80) {
        Some((end, _)) => format!("{}…", &line[..end]),
        None => line.into(),
    }
}

fn read(agents: &RwLock<BTreeMap<String, AgentConfig>>) -> AgentsGuard<'_> {
    agents.read().unwrap_or_else(PoisonError::into_inner)
}

/// Fails with `agent_off` if the user turned it off, and `no_agent` if it is gone.
fn wanted(agents: &Agents, id: &str) -> Result<AgentConfig> {
    let agents = read(agents);
    let agent = agents.get(id).context("no_agent")?;
    if agent.off {
        bail!("agent_off");
    }
    Ok(agent.clone())
}

/// A panic elsewhere must not take every conversation down with it.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}
