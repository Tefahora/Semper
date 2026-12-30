//! Provider-neutral core: starts ACP agents described by config files, runs
//! conversations with them and saves everything. Nothing here may name a provider.

mod accounts;
mod artifacts;
mod background;
mod brain;
mod branch;
mod catalog;
mod children;
mod config;
mod connectors;
mod diagram;
mod elsewhere;
mod engine;
mod files;
mod fleet;
mod found;
mod handover;
mod installers;
mod layers;
mod libraries;
mod links;
mod login;
mod memory;
mod merge;
mod packages;
mod parts;
mod places;
mod process;
mod progress;
mod project;
mod pulse;
mod question;
mod quota;
mod registry;
mod replies;
mod repository;
mod said;
mod server;
mod session;
mod setup;
mod skills;
mod snapshot;
mod store;
mod terminal;
mod tools;
mod updates;
mod vault;
mod worktree;
mod zones;

pub use accounts::SignInPages;
pub use artifacts::{
    Artifact, ArtifactKind, ArtifactVersion, Artifacts, Closer, Filed, Look, Served, Shown,
    project_page,
};
pub use background::{Work, WorkKind, WorkState};
pub use brain::Brain;
pub use branch::{Branch, Branches, branches};
pub use catalog::{Offer, Offers, Way, faces, offers};
pub use children::{Child, ChildDraft, Letter, Report};
pub use config::{AgentConfig, BackgroundHints, SkillHints, TaskHints};
pub use connectors::{Connector, ConnectorDraft, OfferedTool, Reach};
pub use diagram::{Diagram, DiagramView};
pub use elsewhere::Elsewhere;
pub use engine::{
    ChangesSince, Engine, Later, Opened, Outgoing, Permission, PutBack, Question, Status,
    TurnChanges, TurnFile, Update,
};
pub use files::{
    FileContent, FileView, FolderEntry, Lock, MediaPart, OwnFile, as_on_disk, list_folder,
    local_path, media_kind, media_part, project_files, read_file, read_own, write_file, write_own,
};
pub use fleet::{AgentDraft, AgentSheet, Fleet, Offered};
pub use found::{FoundConnector, FoundSkill};
pub use installers::Installers;
pub use layers::{Detail, DetailView, Layer};
pub use login::{
    Gift, Given, InSight, Login, LoginAccount, LoginState, LoginWay, Provider, ProviderField,
    Providers,
};
pub use memory::{Draft, Note, Proposal};
pub use merge::{MergeFile, MergePlan};
pub use packages::Packages;
pub use progress::{Cost, Progress, Reply, Task, Usage};
pub use project::{Explanation, Project};
pub use pulse::Pulse;
pub use question::{Answers, Field, FieldKind, FieldOption};
pub use quota::{Limit, Spent};
/// The JSON that tools take and describe themselves with.
pub use serde_json::Value as Json;
pub use server::{LAUNCH_FILE, ServerConfig, Servers, server_configs};
pub use session::{
    Access, Choice, ChoiceKind, Event, Failure, FileDiff, Image, Message, Session, SiteRequest,
};
pub use setup::{Setting, SettingOption, Setup, SlashCommand};
pub use skills::{Skill, SkillView};
pub use snapshot::{Change, ChangeKind, Changes, Lines};
pub use store::{Conversation, Entry, EntryKind, Found, Outcome, Store, Tool};
pub use terminal::{Runs, Shell, Terminals, shells as terminal_shells};
pub use tools::{Answer, BRIDGE, Content, NoTools, Toolbox, bridge};
pub use updates::{AgentUpdate, Release, UpdateHints, newer_release};
pub use worktree::{CopiedFolder, SeparateCopy, Unsaved, Worktree, starting_point};
pub use zones::Zone;
