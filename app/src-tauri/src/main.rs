//! The application: a thin shell that gives the engine to the interface.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod awake;
mod dictation;
mod dropped;
mod editors;
mod export;
mod fonts;
mod icon;
mod preview;
mod preview_tools;

use std::{
    collections::BTreeMap,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};

use anyhow::{Context, Result};
use awake::Awake;
use dictation::Dictation;
use editors::Editor;
use export::{Exports, Wanted};
use percent_encoding::percent_decode_str;
use preview::{Place, PreviewView, Previews, address};
use preview_tools::PreviewTools;
use semper_core::{
    AgentDraft, AgentSheet, AgentUpdate, Answers, Artifact, Brain, Branches, Change, ChangesSince,
    ChildDraft, Connector, ConnectorDraft, Conversation, DiagramView, Draft, Elsewhere, Engine,
    FileDiff, FileView, Filed, Fleet, FolderEntry, Found, FoundConnector, FoundSkill, Gift, Given,
    Installers, Layer, Limit, Login, Look, MergePlan, Note, Offered, OfferedTool, Offers, Opened,
    Outcome, Outgoing, OwnFile, Project, Pulse, PutBack, Reach, Release, Runs, Served, Setting,
    Setup, Shell, SignInPages, Skill, SkillView, Spent, Store, Terminals, Unsaved, Update,
    as_on_disk, project_files, terminal_shells,
};
use serde::Serialize;
use tauri::{
    AppHandle, Emitter, Manager, State, UserAttentionType,
    http::{HeaderValue, Method, Request, Response},
    ipc::{Channel, InvokeBody, InvokeResponseBody},
};
use tauri_plugin_opener::OpenerExt;
use tauri_winrt_notification::{Sound, Toast};
use windows::{
    Win32::{
        Foundation::HWND,
        UI::WindowsAndMessaging::{
            FindWindowW, IsIconic, MB_ICONERROR, MB_OK, MessageBoxW, SW_RESTORE,
            SetForegroundWindow, ShowWindow,
        },
    },
    core::{HSTRING, w},
};

/// The interface's end of the update stream. Replaced when the page reloads.
type Listener = Arc<Mutex<Option<Channel<Update>>>>;

/// Agent files that could not be loaded, shown to the user.
struct Problems(Vec<String>);

#[derive(Serialize)]
struct Agent {
    id: String,
    name: String,
    brand: Option<String>,
    account: Option<String>,
    accounts: BTreeMap<String, String>,
    on: bool,
}

#[derive(Serialize)]
struct Overview {
    agents: Vec<Agent>,
    problems: Vec<String>,
    conversations: Vec<Conversation>,
    limits: BTreeMap<String, Vec<Limit>>,
    /// What the agents told of the accounts of the user.
    logins: BTreeMap<String, Login>,
}

/// The agents of the user, as the settings show them.
#[derive(Serialize)]
struct AgentsPage {
    agents: Vec<AgentSheet>,
    /// What each offered to choose in its latest conversation.
    settings: BTreeMap<String, Vec<Setting>>,
    /// All those that can be connected.
    offered: Vec<Offered>,
    installers: Installers,
    problems: Vec<String>,
}

/// What the user allowed for good, and can take back.
#[derive(Serialize)]
struct Allowed {
    folders: Vec<String>,
    sites: Vec<String>,
}

fn text(error: anyhow::Error) -> String {
    format!("{error:#}")
}

/// How often to look whether something has to be sent: a message whose time has come, or what
/// came out of a conversation opened from another one.
const DUE: std::time::Duration = std::time::Duration::from_secs(2);

#[tauri::command]
async fn connect(
    engine: State<'_, Arc<Engine>>,
    problems: State<'_, Problems>,
    listener: State<'_, Listener>,
    terminals: State<'_, Terminals>,
    previews: State<'_, Previews>,
    updates: Channel<Update>,
) -> Result<Overview, String> {
    // Those of a page that is no longer there.
    terminals.close_all();
    previews.place(None).map_err(text)?;
    if let Ok(mut listener) = listener.lock() {
        *listener = Some(updates);
    }
    let conversations = engine.store().conversations().map_err(text)?;
    Ok(Overview {
        agents: engine
            .agents()
            .iter()
            .map(|(id, agent)| Agent {
                id: id.clone(),
                name: agent.name.clone(),
                brand: agent.brand.clone(),
                account: agent.account.clone(),
                accounts: agent.accounts.clone(),
                on: !agent.off,
            })
            .collect(),
        problems: problems.0.clone(),
        conversations,
        limits: engine.limits(),
        logins: engine.logins(),
    })
}

#[tauri::command]
async fn can_open(engine: State<'_, Arc<Engine>>, folder: String) -> Result<bool, String> {
    let store = engine.store();
    store.is_trusted(&folder).map_err(text)
}

/// What each agent told that was paid since then, in milliseconds.
#[tauri::command]
async fn spent(engine: State<'_, Arc<Engine>>, since: i64) -> Result<Vec<Spent>, String> {
    engine.store().spent(since).map_err(text)
}

/// The other folders of a project.
#[tauri::command]
async fn folders(engine: State<'_, Arc<Engine>>, project: String) -> Result<Vec<String>, String> {
    engine.store().folders(&project).map_err(text)
}

/// Fails with `untrusted` until the user trusts it, and with `overlap` if it is
/// inside a folder of the project, or around it.
#[tauri::command]
async fn add_folder(
    engine: State<'_, Arc<Engine>>,
    project: String,
    folder: String,
) -> Result<(), String> {
    engine.add_folder(&project, &folder).map_err(text)
}

/// Its files stay where they are.
#[tauri::command]
async fn remove_folder(
    engine: State<'_, Arc<Engine>>,
    project: String,
    folder: String,
) -> Result<(), String> {
    engine.remove_folder(&project, &folder).map_err(text)
}

/// Downloads a repository below `parent`. Returns its folder.
#[tauri::command]
async fn clone_repository(
    engine: State<'_, Arc<Engine>>,
    address: String,
    parent: PathBuf,
) -> Result<String, String> {
    engine
        .clone_repository(&address, &parent)
        .await
        .map_err(text)
}

/// Makes an empty project below `parent`. Returns its folder.
#[tauri::command]
async fn new_project(
    engine: State<'_, Arc<Engine>>,
    parent: PathBuf,
    name: String,
) -> Result<String, String> {
    engine.new_project(&parent, &name).map_err(text)
}

/// Makes the folder of a conversation without a project. `words` name it.
#[tauri::command]
async fn loose_folder(engine: State<'_, Arc<Engine>>, words: String) -> Result<String, String> {
    engine.loose_folder(&words).map_err(text)
}

/// The folder of such a conversation becomes a project.
#[tauri::command]
async fn make_project(engine: State<'_, Arc<Engine>>, id: i64) -> Result<(), String> {
    engine.make_project(id).map_err(text)
}

/// Where a project that is added would go, unless the user says otherwise.
#[tauri::command]
async fn projects_folder(engine: State<'_, Arc<Engine>>) -> Result<PathBuf, String> {
    let known = engine.projects_folder().map_err(text)?;
    let home = || std::env::home_dir().map(|home| home.join("Projects"));
    known.or_else(home).ok_or_else(|| "no home folder".into())
}

#[tauri::command]
fn stop_download(engine: State<'_, Arc<Engine>>) {
    engine.stop_download();
}

#[tauri::command]
async fn trust(engine: State<'_, Arc<Engine>>, folder: String) -> Result<(), String> {
    engine.trust(&folder, true).await.map_err(text)
}

#[tauri::command]
async fn create(
    engine: State<'_, Arc<Engine>>,
    folder: String,
    agent: String,
) -> Result<Conversation, String> {
    engine.create(&folder, &agent).map_err(text)
}

#[tauri::command]
async fn beginning(engine: State<'_, Arc<Engine>>, agent: String) -> Result<Setup, String> {
    engine.beginning(&agent).map_err(text)
}

#[tauri::command]
async fn begin(
    engine: State<'_, Arc<Engine>>,
    folder: String,
    agent: String,
    apart: bool,
    from: Option<String>,
    settings: BTreeMap<String, String>,
) -> Result<Conversation, String> {
    let begun = engine.begin(&folder, &agent, apart, from.as_deref(), settings);
    begun.await.map_err(text)
}

/// Asks an agent that never worked here what it offers.
#[tauri::command]
async fn look(engine: State<'_, Arc<Engine>>, agent: String) -> Result<(), String> {
    engine.look(&agent).await.map_err(text)
}

#[tauri::command]
async fn branches(engine: State<'_, Arc<Engine>>, folder: String) -> Result<Branches, String> {
    // What a repository says of itself can make Git run a program.
    if !engine.store().is_trusted(&folder).map_err(text)? {
        return Ok(Branches::default());
    }
    Ok(semper_core::branches(Path::new(&folder)).await)
}

#[tauri::command]
async fn switch_branch(
    engine: State<'_, Arc<Engine>>,
    folder: String,
    name: String,
    new: bool,
) -> Result<(), String> {
    let done = engine.switch_branch(&folder, &name, new).await;
    done.map_err(text)
}

/// The branch that a separate copy of each folder would start from, if it can have one.
#[tauri::command]
async fn starting_points(
    engine: State<'_, Arc<Engine>>,
    folders: Vec<String>,
) -> Result<Vec<Option<String>>, String> {
    let look = |folder: String| {
        let trusted = engine.store().is_trusted(&folder).unwrap_or(false);
        async move {
            match trusted {
                true => semper_core::starting_point(Path::new(&folder)).await,
                false => None,
            }
        }
    };
    // At the same time: Git takes a moment for each.
    let looks: Vec<_> = folders
        .into_iter()
        .map(|folder| tauri::async_runtime::spawn(look(folder)))
        .collect();
    let mut branches = Vec::new();
    for look in looks {
        branches.push(look.await.ok().flatten());
    }
    Ok(branches)
}

/// What deleting a conversation would lose.
#[tauri::command]
async fn unsaved(engine: State<'_, Arc<Engine>>, id: i64) -> Result<Unsaved, String> {
    engine.unsaved(id).await.map_err(text)
}

/// What bringing the work of a separate copy into the project would do.
#[tauri::command]
async fn merge_plan(engine: State<'_, Arc<Engine>>, id: i64) -> Result<Vec<MergePlan>, String> {
    engine.merge_plan(id).await.map_err(text)
}

#[tauri::command]
async fn merge(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    agreed: Vec<(String, String)>,
) -> Result<(), String> {
    engine.merge(id, &agreed).await.map_err(text)
}

#[tauri::command]
async fn open(engine: State<'_, Arc<Engine>>, id: i64) -> Result<Opened, String> {
    engine.open(id).map_err(text)
}

#[tauri::command]
async fn send(engine: State<'_, Arc<Engine>>, id: i64, message: Outgoing) -> Result<(), String> {
    engine.send(id, message).map_err(text)
}

#[tauri::command]
async fn send_later(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    message: Outgoing,
    at: Option<i64>,
) -> Result<(), String> {
    engine.send_later(id, &message, at).map_err(text)
}

#[tauri::command]
async fn remove_later(engine: State<'_, Arc<Engine>>, id: i64, later: i64) -> Result<bool, String> {
    engine.remove_later(id, later).map_err(text)
}

#[tauri::command]
async fn models(
    engine: State<'_, Arc<Engine>>,
) -> Result<BTreeMap<String, Option<Setting>>, String> {
    engine.models().map_err(text)
}

#[tauri::command]
async fn wake(engine: State<'_, Arc<Engine>>, id: i64) -> Result<(), String> {
    engine.wake(id).map_err(text)
}

#[tauri::command]
async fn set(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    setting: String,
    value: String,
) -> Result<(), String> {
    engine.set(id, setting, value).map_err(text)
}

#[tauri::command]
async fn reply(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    question: u64,
    answers: Option<Answers>,
) -> Result<(), String> {
    engine.reply(id, question, answers).map_err(text)
}

#[tauri::command]
async fn files(engine: State<'_, Arc<Engine>>, id: i64) -> Result<Vec<String>, String> {
    let conversation = engine.store().conversation(id).map_err(text)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut files = project_files(Path::new(&conversation.folder));
        for folder in &conversation.folders {
            let root = folder.replace('\\', "/");
            let others = project_files(Path::new(folder)).into_iter();
            files.extend(others.map(|file| format!("{root}/{file}")));
        }
        files
    })
    .await
    .map_err(|error| error.to_string())
}

/// `path`: from the first folder, or whole in the others.
#[tauri::command]
async fn list_folder(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    path: String,
) -> Result<Vec<FolderEntry>, String> {
    let conversation = engine.store().conversation(id).map_err(text)?;
    tauri::async_runtime::spawn_blocking(move || {
        semper_core::list_folder(Path::new(conversation.folder_of(&path)), &path)
    })
    .await
    .map_err(|error| error.to_string())?
    .map_err(text)
}

#[tauri::command]
async fn answer(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    permission: u64,
    choice: String,
) -> Result<(), String> {
    engine.answer(id, permission, choice).map_err(text)
}

#[tauri::command]
async fn stop(engine: State<'_, Arc<Engine>>, id: i64) -> Result<(), String> {
    engine.stop(id).await.map_err(text)
}

/// The user wants none of the answers that the agent offers.
#[tauri::command]
async fn close_replies(engine: State<'_, Arc<Engine>>, id: i64) -> Result<(), String> {
    engine.close_replies(id).map_err(text)
}

/// Stops one work of the background, not the conversation.
#[tauri::command]
async fn stop_work(engine: State<'_, Arc<Engine>>, id: i64, work: String) -> Result<(), String> {
    engine.stop_work(id, &work).map_err(text)
}

#[tauri::command]
async fn work_output(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    work: String,
) -> Result<String, String> {
    engine.work_output(id, &work).map_err(text)
}

/// Whether the computer must not go to sleep.
#[tauri::command]
async fn keep_awake(awake: State<'_, Awake>, on: bool) -> Result<(), String> {
    awake.keep(on);
    Ok(())
}

#[tauri::command]
async fn rename(engine: State<'_, Arc<Engine>>, id: i64, title: String) -> Result<(), String> {
    engine.rename(id, &title).map_err(text)
}

#[tauri::command]
async fn arrange(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    pinned: bool,
    group: String,
) -> Result<(), String> {
    engine.arrange(id, pinned, &group).map_err(text)
}

#[tauri::command]
async fn allowed(engine: State<'_, Arc<Engine>>) -> Result<Allowed, String> {
    let (folders, sites) = {
        let store = engine.store();
        (
            store.trusted_folders().map_err(text)?,
            store.readable_sites().map_err(text)?,
        )
    };
    Ok(Allowed {
        folders: folders.into_iter().map(as_on_disk).collect(),
        sites,
    })
}

/// The engine follows: a program may have been installed, or a file changed.
fn agents_page(engine: &Engine, fleet: &Fleet) -> Result<AgentsPage> {
    let installers = Installers::look();
    let (configs, problems) = fleet.configs();
    let agents = fleet.sheets()?;
    let store = engine.store();
    let settings = agents.iter().map(|agent| {
        let settings = store.latest_setup(&agent.id)?.0.settings;
        Ok((agent.id.clone(), settings))
    });
    let settings = settings.collect::<Result<_>>()?;
    drop(store);
    engine.set_agents(configs);
    Ok(AgentsPage {
        settings,
        agents,
        offered: fleet.offered(),
        installers,
        problems,
    })
}

#[tauri::command]
async fn agents(
    engine: State<'_, Arc<Engine>>,
    fleet: State<'_, Fleet>,
) -> Result<AgentsPage, String> {
    agents_page(&engine, &fleet).map_err(text)
}

/// Without `id`, a new one, made from `base` if there is one.
#[tauri::command]
async fn save_agent(
    engine: State<'_, Arc<Engine>>,
    fleet: State<'_, Fleet>,
    id: Option<String>,
    base: Option<String>,
    draft: AgentDraft,
) -> Result<AgentsPage, String> {
    match id {
        Some(id) => fleet.save(&id, &draft),
        None => fleet.add(base.as_deref(), &draft).map(|_| ()),
    }
    .and_then(|()| agents_page(&engine, &fleet))
    .map_err(text)
}

#[tauri::command]
async fn set_agent(
    engine: State<'_, Arc<Engine>>,
    fleet: State<'_, Fleet>,
    id: String,
    on: bool,
) -> Result<AgentsPage, String> {
    let page = || agents_page(&engine, &fleet);
    fleet.set(&id, on).and_then(|()| page()).map_err(text)
}

#[tauri::command]
async fn remove_agent(
    engine: State<'_, Arc<Engine>>,
    fleet: State<'_, Fleet>,
    id: String,
) -> Result<AgentsPage, String> {
    let page = || agents_page(&engine, &fleet);
    fleet.remove(&id).and_then(|()| page()).map_err(text)
}

/// The agents that have a newer version. It takes a few seconds.
#[tauri::command]
async fn agent_updates(
    app: AppHandle,
    engine: State<'_, Arc<Engine>>,
    fleet: State<'_, Fleet>,
) -> Result<Vec<AgentUpdate>, String> {
    // Without the Internet, the last list stays.
    if let Err(error) = fleet.refresh().await {
        eprintln!("ACP registry: {error:#}");
    }
    engine.set_agents(fleet.configs().0);
    // It downloads, and starts the agent: nobody waits for it.
    let own = engine.inner().clone();
    tauri::async_runtime::spawn(async move {
        let fleet = app.state::<Fleet>();
        match fleet.follow(&own).await {
            Ok(true) => own.set_agents(fleet.configs().0),
            Ok(false) => {}
            Err(error) => eprintln!("link of an agent: {error:#}"),
        }
    });
    Ok(engine.updates().await)
}

/// A newer SEMPER. The user downloads it.
#[tauri::command]
async fn newer_release() -> Result<Option<Release>, String> {
    let (repository, installed) = (env!("CARGO_PKG_REPOSITORY"), env!("CARGO_PKG_VERSION"));
    semper_core::newer_release(repository, installed)
        .await
        .map_err(text)
}

/// Returns once it is done: that can be long, as it waits for the agent to finish its work.
#[tauri::command]
async fn update_agent(
    engine: State<'_, Arc<Engine>>,
    agent: String,
    version: String,
) -> Result<(), String> {
    engine.update(&agent, &version).await.map_err(text)
}

/// What the window shows now, as a JPEG image in Base64. Without a part to take:
/// that would change the size of the page for a moment.
#[tauri::command]
async fn picture_window(app: AppHandle) -> Result<String, String> {
    let window = app.get_webview("main").ok_or("no window")?;
    let params = serde_json::json!({ "format": "jpeg", "quality": 92 });
    let answer = preview::devtools(&window, "Page.captureScreenshot", params).await;
    let mut answer = answer.map_err(text)?;
    match answer["data"].take() {
        serde_json::Value::String(picture) => Ok(picture),
        _ => Err("no picture".into()),
    }
}

/// Keeps what a page of the library looks like.
#[tauri::command]
async fn picture_artifact(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    version: i64,
    dark: bool,
    picture: String,
) -> Result<(), String> {
    let artifacts = engine.artifacts().map_err(text)?;
    artifacts.picture(id, version, dark, &picture).map_err(text)
}

#[derive(serde::Serialize)]
struct Memory {
    notes: Vec<Note>,
    /// The agents that must not see them.
    off: Vec<String>,
}

#[tauri::command]
async fn memory(engine: State<'_, Arc<Engine>>) -> Result<Memory, String> {
    let brain = engine.brain().map_err(text)?;
    Ok(Memory {
        notes: brain.notes().map_err(text)?,
        off: brain.memory_off().map_err(text)?,
    })
}

#[tauri::command]
async fn set_memory(engine: State<'_, Arc<Engine>>, agent: String, on: bool) -> Result<(), String> {
    engine
        .brain()
        .and_then(|brain| brain.set_memory(&agent, on))
        .map_err(text)
}

#[tauri::command]
async fn save_note(
    engine: State<'_, Arc<Engine>>,
    id: Option<String>,
    note: Draft,
) -> Result<(), String> {
    let brain = engine.brain().map_err(text)?;
    brain.save_note(id.as_deref(), &note).map_err(text)?;
    Ok(())
}

#[tauri::command]
async fn delete_note(engine: State<'_, Arc<Engine>>, id: String) -> Result<(), String> {
    engine
        .brain()
        .and_then(|brain| brain.delete_note(&id))
        .map_err(text)
}

/// Keeps a note that an agent proposed, as the user left it.
#[tauri::command]
async fn keep_note(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    permission: u64,
    note: Draft,
) -> Result<(), String> {
    engine.keep_note(id, permission, &note).map_err(text)
}

/// Opens the conversation that an agent proposed, as the user left it.
#[tauri::command]
async fn open_child(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    permission: u64,
    draft: ChildDraft,
    settings: BTreeMap<String, String>,
) -> Result<Conversation, String> {
    engine
        .open_child(id, permission, draft, settings)
        .await
        .map_err(text)
}

/// Sends what an agent wrote to another conversation, as the user left it.
#[tauri::command]
async fn send_letter(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    permission: u64,
    to: i64,
    message: String,
) -> Result<(), String> {
    engine
        .send_letter(id, permission, to, &message)
        .map_err(text)
}

#[tauri::command]
async fn skills(engine: State<'_, Arc<Engine>>) -> Result<Vec<Skill>, String> {
    engine.brain().and_then(Brain::skills).map_err(text)
}

/// All of a skill that the user keeps.
#[tauri::command]
async fn skill(engine: State<'_, Arc<Engine>>, name: String) -> Result<SkillView, String> {
    let brain = engine.brain().map_err(text)?;
    brain.skill(&name).map_err(text)
}

/// Those of a folder that the user chose, to be read before any is added.
#[tauri::command]
async fn find_skills(
    engine: State<'_, Arc<Engine>>,
    folder: PathBuf,
) -> Result<Vec<SkillView>, String> {
    let brain = engine.brain().map_err(text)?;
    brain.find_skills(&folder).map_err(text)
}

/// Those that an agent of the user has for itself.
#[tauri::command]
async fn found_skills(
    engine: State<'_, Arc<Engine>>,
    fleet: State<'_, Fleet>,
) -> Result<Vec<FoundSkill>, String> {
    let brain = engine.brain().map_err(text)?;
    Ok(brain.found_skills(&fleet))
}

/// The skills of a link, brought to be read. None is kept yet.
#[tauri::command]
async fn skills_at(engine: State<'_, Arc<Engine>>, link: String) -> Result<Vec<SkillView>, String> {
    let brain = engine.brain().map_err(text)?;
    brain.skills_at(&link).await.map_err(text)
}

#[tauri::command]
async fn add_skill(engine: State<'_, Arc<Engine>>, folder: PathBuf) -> Result<(), String> {
    let brain = engine.brain().map_err(text)?;
    brain.add_skill(&folder).map_err(text)
}

#[tauri::command]
async fn set_skill(engine: State<'_, Arc<Engine>>, name: String, on: bool) -> Result<(), String> {
    let brain = engine.brain().map_err(text)?;
    brain.set_skill(&name, on).map_err(text)
}

#[tauri::command]
async fn delete_skill(engine: State<'_, Arc<Engine>>, name: String) -> Result<(), String> {
    let brain = engine.brain().map_err(text)?;
    brain.delete_skill(&name).map_err(text)
}

#[tauri::command]
async fn connectors(engine: State<'_, Arc<Engine>>) -> Result<Vec<Connector>, String> {
    engine.brain().and_then(Brain::connectors).map_err(text)
}

/// Those that an agent of the user has for itself, without the values of their keys.
#[tauri::command]
async fn found_connectors(
    engine: State<'_, Arc<Engine>>,
    fleet: State<'_, Fleet>,
) -> Result<Vec<FoundConnector>, String> {
    let brain = engine.brain().map_err(text)?;
    brain.found_connectors(&fleet).map_err(text)
}

/// With its keys, which go to the vault.
#[tauri::command]
async fn add_found_connector(
    engine: State<'_, Arc<Engine>>,
    fleet: State<'_, Fleet>,
    name: String,
    reach: Reach,
) -> Result<(), String> {
    let brain = engine.brain().map_err(text)?;
    let added = brain.add_found_connector(&fleet, &name, &reach);
    added.map_err(text)
}

/// `known`: it replaces the one of this name.
#[tauri::command]
async fn save_connector(
    engine: State<'_, Arc<Engine>>,
    draft: ConnectorDraft,
    known: bool,
) -> Result<(), String> {
    let brain = engine.brain().map_err(text)?;
    brain.save_connector(&draft, known).map_err(text)
}

#[tauri::command]
async fn set_connector(
    engine: State<'_, Arc<Engine>>,
    name: String,
    on: bool,
) -> Result<(), String> {
    let brain = engine.brain().map_err(text)?;
    brain.set_connector(&name, on).map_err(text)
}

#[tauri::command]
async fn delete_connector(engine: State<'_, Arc<Engine>>, name: String) -> Result<(), String> {
    let brain = engine.brain().map_err(text)?;
    brain.delete_connector(&name).map_err(text)
}

/// The user signs in to its service, in their own browser.
#[tauri::command]
async fn sign_in_connector(
    app: AppHandle,
    engine: State<'_, Arc<Engine>>,
    name: String,
    pages: SignInPages,
) -> Result<(), String> {
    let brain = engine.brain().map_err(text)?;
    let us = app.package_info().name.clone();
    let open = |address: &str| Ok(app.opener().open_url(address, None::<&str>)?);
    let signed = brain.sign_in(&name, &us, &pages, open).await;
    signed.map_err(text)
}

#[tauri::command]
async fn stop_sign_in(engine: State<'_, Arc<Engine>>) -> Result<(), String> {
    engine.stop_sign_in();
    engine
        .brain()
        .map(semper_core::Brain::stop_sign_in)
        .map_err(text)
}

#[tauri::command]
async fn sign_out_connector(engine: State<'_, Arc<Engine>>, name: String) -> Result<(), String> {
    let brain = engine.brain().map_err(text)?;
    brain.sign_out(&name).map_err(text)
}

/// Runs it to know its tools, and nothing of it stays.
#[tauri::command]
async fn try_connector(
    engine: State<'_, Arc<Engine>>,
    draft: ConnectorDraft,
) -> Result<Vec<OfferedTool>, String> {
    let brain = engine.brain().map_err(text)?;
    brain.try_connector(&draft).await.map_err(text)
}

/// What the public catalogue has for these words. Nothing of it is added here.
#[tauri::command]
async fn offers(words: String, after: Option<String>) -> Result<Offers, String> {
    semper_core::offers(&words, after.as_deref())
        .await
        .map_err(text)
}

/// The pictures of those that are shown, by their address.
#[tauri::command]
async fn faces(
    addresses: Vec<String>,
) -> Result<std::collections::HashMap<String, String>, String> {
    semper_core::faces(addresses).await.map_err(text)
}

/// Opens the folder of what every agent knows.
#[tauri::command]
async fn show_brain(app: AppHandle, engine: State<'_, Arc<Engine>>) -> Result<(), String> {
    let folder = engine.brain().and_then(Brain::folder).map_err(text)?;
    app.opener()
        .open_path(folder.to_string_lossy(), None::<&str>)
        .map_err(|error| error.to_string())
}

/// One of the files where the user sets up an agent, or the AGENTS.md that they all get.
fn own_file(
    engine: &Engine,
    fleet: &Fleet,
    agent: Option<&str>,
    path: &str,
) -> Result<PathBuf, String> {
    match agent {
        Some(id) => fleet.own_file(id, Path::new(path)).map_err(text),
        None => engine.brain().and_then(Brain::rules_file).map_err(text),
    }
}

#[tauri::command]
async fn read_own(
    engine: State<'_, Arc<Engine>>,
    fleet: State<'_, Fleet>,
    agent: Option<String>,
    path: String,
) -> Result<OwnFile, String> {
    let file = own_file(&engine, &fleet, agent.as_deref(), &path)?;
    semper_core::read_own(&file).map_err(text)
}

/// Returns the new version. Fails with `changed`, as `write_file`.
#[tauri::command]
async fn write_own(
    engine: State<'_, Arc<Engine>>,
    fleet: State<'_, Fleet>,
    agent: Option<String>,
    path: String,
    content: String,
    version: Option<String>,
) -> Result<String, String> {
    let file = own_file(&engine, &fleet, agent.as_deref(), &path)?;
    semper_core::write_own(&file, &content, version.as_deref()).map_err(text)
}

#[tauri::command]
async fn distrust(engine: State<'_, Arc<Engine>>, folder: String) -> Result<(), String> {
    engine.trust(&folder, false).await.map_err(text)
}

#[tauri::command]
async fn archive(
    engine: State<'_, Arc<Engine>>,
    terminals: State<'_, Terminals>,
    previews: State<'_, Previews>,
    id: i64,
    archived: bool,
) -> Result<(), String> {
    if archived {
        terminals.close_conversation(id);
        previews.close(id).await.map_err(text)?;
    }
    engine.archive(id, archived).await.map_err(text)
}

#[tauri::command]
async fn delete(
    engine: State<'_, Arc<Engine>>,
    terminals: State<'_, Terminals>,
    previews: State<'_, Previews>,
    id: i64,
    discard: bool,
) -> Result<(), String> {
    terminals.close_conversation(id);
    previews.close(id).await.map_err(text)?;
    engine.delete(id, discard).await.map_err(text)?;
    // It starts the agent: nobody waits for it.
    let engine = engine.inner().clone();
    tauri::async_runtime::spawn(async move { erase(&engine).await });
    Ok(())
}

#[tauri::command]
async fn search(engine: State<'_, Arc<Engine>>, words: String) -> Result<Vec<Found>, String> {
    engine.search(words).await.map_err(text)
}

/// How the last answer ended.
#[tauri::command]
async fn outcome(engine: State<'_, Arc<Engine>>, id: i64) -> Result<Outcome, String> {
    engine.store().outcome(id).map_err(text)
}

/// Tells the user about a conversation, and opens it if they click.
#[tauri::command]
async fn notify(
    app: AppHandle,
    id: i64,
    title: String,
    body: String,
    sound: bool,
) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main")
        && !window.is_focused().unwrap_or(false)
    {
        let _ = window.request_user_attention(Some(UserAttentionType::Informational));
    }
    // Windows only shows notifications of installed programs.
    let sender = if cfg!(debug_assertions) {
        Toast::POWERSHELL_APP_ID.to_string()
    } else {
        app.config().identifier.clone()
    };
    Toast::new(&sender)
        .title(&title)
        .text1(&body)
        .sound(sound.then_some(Sound::Default))
        .on_activated(move |_| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
            let _ = app.emit("open-conversation", id);
            Ok(())
        })
        .show()
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn changes(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    latest: bool,
) -> Result<Option<ChangesSince>, String> {
    engine.changes(id, latest).await.map_err(text)
}

/// What changed since that message, whoever did it.
#[tauri::command]
async fn changes_from(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    seq: i64,
) -> Result<Option<ChangesSince>, String> {
    engine.changes_from(id, seq).await.map_err(text)
}

/// A diagram of a conversation, with its code as it is now.
#[tauri::command]
async fn diagram(engine: State<'_, Arc<Engine>>, id: i64, seq: i64) -> Result<DiagramView, String> {
    let engine = engine.inner().clone();
    tauri::async_runtime::spawn_blocking(move || engine.diagram(id, seq).map_err(text))
        .await
        .map_err(|error| error.to_string())?
}

/// What agents made for the project of a conversation.
#[tauri::command]
async fn artifacts(engine: State<'_, Arc<Engine>>, id: i64) -> Result<Vec<Artifact>, String> {
    engine.made_artifacts(id).map_err(text)
}

/// Those of every project.
#[tauri::command]
async fn all_artifacts(engine: State<'_, Arc<Engine>>) -> Result<Vec<Filed>, String> {
    let artifacts = engine.artifacts().map_err(text)?;
    artifacts.all().map_err(text)
}

#[tauri::command]
async fn artifact_text(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    version: i64,
) -> Result<String, String> {
    let artifacts = engine.artifacts().map_err(text)?;
    artifacts.text(id, version).map_err(text)
}

#[tauri::command]
async fn restore_artifact(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    version: i64,
) -> Result<(), String> {
    let artifacts = engine.artifacts().map_err(text)?;
    artifacts.restore(id, version).map(drop).map_err(text)
}

/// `path` is the one the user just chose.
#[tauri::command]
async fn save_artifact(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    version: i64,
    path: PathBuf,
) -> Result<(), String> {
    let artifacts = engine.artifacts().map_err(text)?;
    artifacts.save(id, version, &path).map_err(text)
}

/// Writes the page of a project, that the interface made. `path` is the one the user just chose.
#[tauri::command]
async fn save_page(path: PathBuf, page: String) -> Result<(), String> {
    std::fs::write(path, page).map_err(|error| error.to_string())
}

/// Writes a page or a document as a PDF or a picture.
#[tauri::command]
async fn export_artifact(
    app: AppHandle,
    id: i64,
    version: i64,
    wanted: Wanted,
    path: PathBuf,
) -> Result<(), String> {
    let page = format!("http://artifact.localhost/{id}/{version}");
    export::export(&app, &page, wanted, &path)
        .await
        .map_err(text)
}

/// The same for what the interface drew and gives with it, such as a diagram.
#[tauri::command]
async fn export_drawing(app: AppHandle, wanted: Wanted, path: PathBuf) -> Result<(), String> {
    if wanted.document.is_none() {
        return Err("nothing to write".into());
    }
    export::export(&app, "", wanted, &path).await.map_err(text)
}

/// Opens it in the application that Windows has for it: the browser, for a page.
#[tauri::command]
async fn open_artifact(
    app: AppHandle,
    engine: State<'_, Arc<Engine>>,
    id: i64,
    version: i64,
) -> Result<(), String> {
    let artifacts = engine.artifacts().map_err(text)?;
    let file = artifacts.copy(id, version).map_err(text)?;
    app.opener()
        .open_path(file.to_string_lossy(), None::<&str>)
        .map_err(|error| error.to_string())
}

/// Opens a video or a sound in the player of the user. Nothing else: a program would start.
#[tauri::command]
async fn open_media(
    app: AppHandle,
    engine: State<'_, Arc<Engine>>,
    id: i64,
    path: String,
) -> Result<(), String> {
    let conversation = engine.store().conversation(id).map_err(text)?;
    let folder = Path::new(conversation.folder_of(&path));
    let file = semper_core::local_path(folder, &path).map_err(text)?;
    if !file.is_file() || semper_core::media_kind(&file).is_none() {
        return Err("not a video nor a sound".into());
    }
    app.opener()
        .open_path(file.to_string_lossy(), None::<&str>)
        .map_err(|error| error.to_string())
}

/// What the user changed by hand: a new version.
#[tauri::command]
async fn write_artifact(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    content: String,
) -> Result<(), String> {
    let artifacts = engine.artifacts().map_err(text)?;
    artifacts.rewrite(id, &content).map(drop).map_err(text)
}

#[tauri::command]
async fn delete_artifact(engine: State<'_, Arc<Engine>>, id: i64) -> Result<(), String> {
    engine
        .artifacts()
        .and_then(|artifacts| artifacts.delete(id))
        .map_err(text)
}

/// How Tauri names the windows that the main page opens for its panels.
const DETACHED: &str = "main-created-";

/// Answers `http://artifact.<host>/...`, to the interface only: the web pages of
/// the preview must not read what agents made.
fn serve_artifact(app: &AppHandle, webview: &str, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let served = || {
        let uri = request.uri();
        let engine = app.try_state::<Arc<Engine>>()?;
        let path = uri.path_and_query()?.as_str();
        if uri.host()? == "localhost" && uri.path() == "/document" {
            return app.state::<Exports>().document();
        }
        if uri.host()? == "localhost"
            && let Some(page) = uri.path().strip_prefix("/page/")
        {
            return project_page(&engine, page);
        }
        engine.artifacts().ok()?.answer(uri.host()?, path).ok()
    };
    let ours =
        webview == "main" || webview.starts_with(DETACHED) || webview.starts_with(export::LABEL);
    let mine = ours && request.method() == Method::GET;
    if mine && let Some(part) = media(app, request) {
        return part;
    }
    let answer = match mine.then(served).flatten() {
        Some(served) => Response::builder()
            .header("Content-Type", served.mime)
            .header("Content-Security-Policy", served.rules)
            .header("X-Content-Type-Options", "nosniff")
            .header("X-DNS-Prefetch-Control", "off")
            .header("Referrer-Policy", "no-referrer")
            .body(served.bytes),
        None => Response::builder().status(404).body(Vec::new()),
    };
    let mut answer = answer.unwrap_or_default();
    if request.uri().host() != Some("localhost") {
        // A page is a stranger to all, also to its libraries. What agents made
        // stays unreadable to it.
        let anyone = HeaderValue::from_static("*");
        answer
            .headers_mut()
            .insert("Access-Control-Allow-Origin", anyone);
    }
    answer
}

/// Some of a video or a sound: for the files that the user opens, `/media/`, or
/// for a page of the project, which only gets those of its project.
fn media(app: &AppHandle, request: &Request<Vec<u8>>) -> Option<Response<Vec<u8>>> {
    let uri = request.uri();
    if uri.host()? != "localhost" {
        return None;
    }
    let (file, inside) = match uri.path().strip_prefix("/media/") {
        Some(file) => (file, false),
        None => (uri.path().strip_prefix("/page/")?, true),
    };
    let (id, path) = file.split_once('/')?;
    let path = percent_decode_str(path).decode_utf8().ok()?;
    semper_core::media_kind(Path::new(&*path))?;
    let engine = app.try_state::<Arc<Engine>>()?;
    let conversation = engine.store().conversation(id.parse().ok()?).ok()?;
    let folder = Path::new(conversation.folder_of(&path));
    let range = request.headers().get("Range")?.to_str().ok()?;
    let part = semper_core::media_part(folder, &path, range, inside).ok()?;
    let answer = Response::builder()
        .header("Content-Type", part.mime)
        .header("Content-Security-Policy", "default-src 'none'; sandbox")
        .header("X-Content-Type-Options", "nosniff")
        .header("Accept-Ranges", "bytes")
        .header("Cache-Control", "no-store");
    let (start, total) = (part.start, part.total);
    match part.bytes {
        Some(bytes) => {
            let last = start + bytes.len() as u64 - 1;
            answer
                .status(206)
                .header("Content-Range", format!("bytes {start}-{last}/{total}"))
                .body(bytes)
        }
        None => answer
            .status(416)
            .header("Content-Range", format!("bytes */{total}"))
            .body(Vec::new()),
    }
    .ok()
}

/// A page of the project, as `<conversation>/<path>`.
fn project_page(engine: &Engine, page: &str) -> Option<Served> {
    let (id, path) = page.split_once('/')?;
    let conversation = engine.store().conversation(id.parse().ok()?).ok()?;
    let path = percent_decode_str(path).decode_utf8().ok()?;
    let folder = Path::new(conversation.folder_of(&path));
    let own = format!("http://artifact.localhost/page/{id}/");
    semper_core::project_page(folder, &path, &own).ok()
}

/// Puts a visual of a conversation in the list of its project.
#[tauri::command]
async fn keep_artifact(engine: State<'_, Arc<Engine>>, id: i64) -> Result<(), String> {
    let artifacts = engine.artifacts().map_err(text)?;
    artifacts.keep(id).map_err(text)
}

/// The project of a conversation at a glance.
/// What is inside a block of the page of a project.
#[tauri::command]
async fn layer(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    path: Vec<String>,
) -> Result<Layer, String> {
    let engine = engine.inner().clone();
    tauri::async_runtime::spawn_blocking(move || engine.layer(id, &path).map_err(text))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn project(engine: State<'_, Arc<Engine>>, id: i64) -> Result<Project, String> {
    let engine = engine.inner().clone();
    tauri::async_runtime::spawn_blocking(move || engine.project(id).map_err(text))
        .await
        .map_err(|error| error.to_string())?
}

/// How its project lives: what Git tells of it.
#[tauri::command]
async fn pulse(engine: State<'_, Arc<Engine>>, id: i64) -> Result<Pulse, String> {
    engine.pulse(id).await.map_err(text)
}

/// Makes a conversation to ask questions about this one.
#[tauri::command]
async fn create_aside(engine: State<'_, Arc<Engine>>, id: i64) -> Result<Conversation, String> {
    engine.create_aside(id).map_err(text)
}

/// Makes a conversation that explains the project of this one. Without `agent`, by the same agent.
#[tauri::command]
async fn create_explaining(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    agent: Option<String>,
    settings: BTreeMap<String, String>,
    title: String,
) -> Result<Conversation, String> {
    let chosen = agent.map(|agent| (agent, settings.into_iter().collect()));
    engine.create_explaining(id, chosen, &title).map_err(text)
}

/// Makes a conversation that compares the project of this one with the one of the folder `beside`.
#[tauri::command]
async fn create_comparing(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    beside: String,
    agent: Option<String>,
    settings: BTreeMap<String, String>,
    title: String,
) -> Result<Conversation, String> {
    let chosen = agent.map(|agent| (agent, settings.into_iter().collect()));
    engine
        .create_comparing(id, &beside, chosen, &title)
        .map_err(text)
}

/// Copies a conversation, whole or up to the message `before`.
#[tauri::command]
async fn duplicate(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    before: Option<i64>,
    title: String,
) -> Result<Conversation, String> {
    engine.duplicate(id, before, &title).await.map_err(text)
}

/// Goes on with another agent, which gets what was said and done as text.
#[tauri::command]
async fn hand_over(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    agent: String,
    settings: BTreeMap<String, String>,
) -> Result<(), String> {
    engine.hand_over(id, &agent, settings).await.map_err(text)
}

/// Removes a message and all that follows, and puts `files` back.
#[tauri::command]
async fn rewind(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    seq: i64,
    files: Vec<PutBack>,
) -> Result<(), String> {
    engine.rewind(id, seq, files).await.map_err(text)
}

#[tauri::command]
async fn diff(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    folder: String,
    change: Change,
) -> Result<FileDiff, String> {
    engine.diff(id, &folder, &change).await.map_err(text)
}

#[tauri::command]
async fn restore(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    files: Vec<PutBack>,
    redo: bool,
) -> Result<Vec<PutBack>, String> {
    engine.restore(id, files, redo).await.map_err(text)
}

#[tauri::command]
async fn read_file(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    path: String,
) -> Result<FileView, String> {
    let conversation = engine.store().conversation(id).map_err(text)?;
    tauri::async_runtime::spawn_blocking(move || {
        semper_core::read_file(Path::new(conversation.folder_of(&path)), &path)
    })
    .await
    .map_err(|error| error.to_string())?
    .map_err(text)
}

/// Fails with `changed` if the file is no longer the one the user started from.
#[tauri::command]
async fn write_file(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    path: String,
    content: String,
    version: Option<String>,
) -> Result<String, String> {
    let conversation = engine.store().conversation(id).map_err(text)?;
    let folder = conversation.folder_of(&path).to_string();
    tauri::async_runtime::spawn_blocking(move || {
        semper_core::write_file(Path::new(&folder), &path, &content, version.as_deref())
    })
    .await
    .map_err(|error| error.to_string())?
    .map_err(text)
}

#[tauri::command]
async fn editors() -> Vec<Editor> {
    editors::installed()
}

#[tauri::command]
async fn fonts() -> Result<Vec<fonts::Font>, String> {
    fonts::installed().map_err(|error| error.to_string())
}

/// What can run in a terminal.
#[tauri::command]
async fn shells() -> Vec<Shell> {
    terminal_shells()
}

/// Opens a file of the conversation, or its folder, in an editor.
#[tauri::command]
async fn edit(
    engine: State<'_, Arc<Engine>>,
    id: i64,
    editor: String,
    path: String,
    line: Option<u32>,
) -> Result<(), String> {
    let folder = engine.store().conversation(id).map_err(text)?.folder;
    let path = semper_core::local_path(Path::new(&folder), &path).map_err(text)?;
    editors::open(&editor, &path, line).map_err(text)
}

#[tauri::command]
async fn elsewhere(
    engine: State<'_, Arc<Engine>>,
    agent: String,
    folder: String,
) -> Result<Option<Vec<Elsewhere>>, String> {
    engine.elsewhere(&agent, &folder).await.map_err(text)
}

#[tauri::command]
async fn take_up(
    engine: State<'_, Arc<Engine>>,
    agent: String,
    folder: String,
    from: Elsewhere,
) -> Result<Conversation, String> {
    let taken = engine.take_up(&agent, &folder, from).await;
    taken.map_err(text)
}

#[tauri::command]
async fn agent_login(engine: State<'_, Arc<Engine>>, agent: String) -> Result<Login, String> {
    engine.login(&agent).await.map_err(text)
}

/// The agent does it alone, most often in the browser.
#[tauri::command]
async fn sign_in_agent(
    engine: State<'_, Arc<Engine>>,
    agent: String,
    way: String,
) -> Result<Login, String> {
    engine.sign_in(&agent, &way).await.map_err(text)
}

#[tauri::command]
async fn sign_out_agent(engine: State<'_, Arc<Engine>>, agent: String) -> Result<Login, String> {
    engine.sign_out(&agent).await.map_err(text)
}

/// A key that is in `gift` goes to the agent, and nowhere else.
#[tauri::command]
async fn give_provider(
    engine: State<'_, Arc<Engine>>,
    agent: String,
    gift: Gift,
) -> Result<(Given, Login), String> {
    engine.give_provider(&agent, gift).await.map_err(text)
}

#[tauri::command]
async fn remove_provider(
    engine: State<'_, Arc<Engine>>,
    agent: String,
    provider: String,
) -> Result<Login, String> {
    let removed = engine.remove_provider(&agent, &provider).await;
    removed.map_err(text)
}

/// A terminal where the agent itself asks what it needs. It ends with it.
#[tauri::command]
async fn open_sign_in(
    engine: State<'_, Arc<Engine>>,
    terminals: State<'_, Terminals>,
    agent: String,
    way: String,
    size: (u16, u16),
    output: Channel<InvokeResponseBody>,
) -> Result<u64, String> {
    let run = engine.sign_in_in_sight(&agent, &way).await.map_err(text)?;
    let home = std::env::var("USERPROFILE").map_err(|_| "no home folder")?;
    let runs = Runs::Program(&run);
    let show = shows(output);
    terminals
        .open(0, Path::new(&home), runs, size, show)
        .map_err(text)
}

fn shows(output: Channel<InvokeResponseBody>) -> impl Fn(Option<&[u8]>) + Send + 'static {
    move |bytes| {
        let bytes = bytes.unwrap_or_default().to_vec();
        let _ = output.send(InvokeResponseBody::Raw(bytes));
    }
}

/// `output` receives bytes, then an empty message once the shell has ended.
#[tauri::command]
async fn open_terminal(
    engine: State<'_, Arc<Engine>>,
    terminals: State<'_, Terminals>,
    id: i64,
    within: String,
    shell: String,
    size: (u16, u16),
    output: Channel<InvokeResponseBody>,
) -> Result<u64, String> {
    // Before any conversation, to install an agent.
    let folder = match id {
        0 => std::env::var("USERPROFILE").map_err(|_| "no home folder")?,
        _ => folder_within(&engine, id, &within)?,
    };
    let runs = Runs::Shell(&shell);
    terminals
        .open(id, Path::new(&folder), runs, size, shows(output))
        .map_err(text)
}

/// A folder that an agent named, only if it is in the project.
fn folder_within(engine: &Engine, id: i64, within: &str) -> Result<String, String> {
    let conversation = engine.store().conversation(id).map_err(text)?;
    if within.is_empty() || within == "." {
        return Ok(conversation.folder);
    }
    let folder = Path::new(&conversation.folder).join(within);
    let real = folder
        .canonicalize()
        .map_err(|error| format!("{}: {error}", folder.display()))?;
    let known = std::iter::once(&conversation.folder)
        .chain(&conversation.folders)
        .filter_map(|folder| Path::new(folder).canonicalize().ok())
        .any(|folder| real.starts_with(folder));
    if !known || !real.is_dir() {
        return Err(format!("{}: not in the project", folder.display()));
    }
    // As it was named: some programs refuse the form of `canonicalize`.
    Ok(folder.to_string_lossy().replace('/', "\\"))
}

/// Not async, so that keys arrive in the order they were typed.
#[tauri::command]
fn write_terminal(terminals: State<'_, Terminals>, terminal: u64, text: String) {
    terminals.write(terminal, text);
}

#[tauri::command]
fn shown_terminal(terminals: State<'_, Terminals>, terminal: u64, count: usize) {
    terminals.shown(terminal, count);
}

#[tauri::command]
fn resize_terminal(
    terminals: State<'_, Terminals>,
    terminal: u64,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    terminals.resize(terminal, cols, rows).map_err(text)
}

#[tauri::command]
async fn close_terminal(terminals: State<'_, Terminals>, terminal: u64) -> Result<(), String> {
    terminals.close(terminal);
    Ok(())
}

#[tauri::command]
async fn preview(previews: State<'_, Previews>, id: i64) -> Result<PreviewView, String> {
    previews.view(id).map_err(text)
}

/// Opens what the user wrote in the tab they see, or in a new one.
#[tauri::command]
async fn open_preview(
    previews: State<'_, Previews>,
    id: i64,
    url: String,
    new: bool,
) -> Result<(), String> {
    let tab = previews.shown(id).ok();
    let current = match &tab {
        Some(tab) => tab.current().await.ok().map(String::from),
        None => None,
    };
    let url = address(&url, current.as_deref()).map_err(text)?;
    let tab = tab.filter(|_| !new);
    previews.open(id, tab, url, false).await.map_err(text)
}

#[tauri::command]
async fn show_tab(previews: State<'_, Previews>, id: i64, tab: u64) -> Result<(), String> {
    previews.show(id, tab, false).map_err(text)
}

#[tauri::command]
async fn close_tab(previews: State<'_, Previews>, id: i64, tab: u64) -> Result<(), String> {
    previews.close_tab(id, tab).map_err(text)
}

/// Takes back what the agents may do on a site.
#[tauri::command]
async fn forget_site(engine: State<'_, Arc<Engine>>, site: String) -> Result<(), String> {
    engine.forget_site(&site).map_err(text)
}

#[tauri::command]
async fn clear_cookies(previews: State<'_, Previews>, id: i64) -> Result<(), String> {
    previews.clear_cookies(id).map_err(text)
}

#[tauri::command]
async fn move_preview(previews: State<'_, Previews>, id: i64, way: String) -> Result<(), String> {
    let tab = previews.shown(id).map_err(text)?;
    tab.go(&way).await.map_err(text)
}

/// `id` is null to hide every page.
#[tauri::command]
async fn place_preview(
    previews: State<'_, Previews>,
    id: Option<i64>,
    place: Option<Place>,
) -> Result<(), String> {
    previews.place(id.zip(place)).map_err(text)
}

/// The user saw the command next to the button.
#[tauri::command]
async fn start_server(
    previews: State<'_, Previews>,
    id: i64,
    name: String,
    command: Option<String>,
) -> Result<(), String> {
    let (folder, configs) = previews.configs(id).map_err(text)?;
    let config = configs
        .iter()
        .find(|config| config.name == name && config.shown() == command)
        .ok_or("changed")?;
    previews
        .start(id, &folder, config, false)
        .await
        .map_err(text)
}

#[tauri::command]
async fn stop_server(previews: State<'_, Previews>, id: i64, name: String) -> Result<(), String> {
    let folder = previews.folder(id).map_err(text)?;
    previews.servers.stop(&folder, &name).await.map_err(text)
}

#[tauri::command]
async fn server_logs(
    previews: State<'_, Previews>,
    id: i64,
    name: String,
) -> Result<String, String> {
    let folder = previews.folder(id).map_err(text)?;
    previews.servers.logs(&folder, &name, 500).map_err(text)
}

#[derive(Serialize)]
struct DictationState {
    ready: bool,
    /// Of what has to be downloaded first.
    size: u64,
}

#[tauri::command]
async fn dictation(dictation: State<'_, Dictation>) -> Result<DictationState, String> {
    Ok(DictationState {
        ready: dictation.is_ready(),
        size: dictation::SIZE,
    })
}

/// False if the user stopped it.
#[tauri::command]
async fn prepare_dictation(
    dictation: State<'_, Dictation>,
    came: Channel<u64>,
) -> Result<bool, String> {
    let told = |size| {
        let _ = came.send(size);
    };
    dictation.prepare(told).await.map_err(text)
}

#[tauri::command]
async fn stop_dictation(dictation: State<'_, Dictation>) -> Result<(), String> {
    dictation.stop();
    Ok(())
}

#[tauri::command]
async fn remove_dictation(dictation: State<'_, Dictation>) -> Result<(), String> {
    dictation.remove().await.map_err(text)
}

/// The sound is the body of the request.
#[tauri::command]
async fn dictate(
    dictation: State<'_, Dictation>,
    request: tauri::ipc::Request<'_>,
) -> Result<String, String> {
    let InvokeBody::Raw(sound) = request.body() else {
        return Err("no sound".into());
    };
    dictation.write(sound).await.map_err(text)
}

/// Node and other tools do not understand the `\\?\` prefix.
fn plain(path: PathBuf) -> PathBuf {
    match path.to_str().and_then(|path| path.strip_prefix(r"\\?\")) {
        Some(path) => path.into(),
        None => path,
    }
}

fn setup(app: &mut tauri::App) -> Result<()> {
    // Development builds use the checkout; installed ones carry their own copy.
    let root = if cfg!(debug_assertions) {
        let app = Path::new(env!("CARGO_MANIFEST_DIR"));
        app.ancestors().nth(2).context("no checkout")?.into()
    } else {
        plain(app.path().resource_dir()?)
    };
    // What is large, and only makes sense on this computer.
    let (data, heavy) = match std::env::var_os("SEMPER_DATA_DIR").map(PathBuf::from) {
        Some(folder) => (folder.clone(), folder),
        None => (app.path().app_data_dir()?, app.path().app_local_data_dir()?),
    };
    let store = Store::open(&data.join("semper.db"))?;
    let (fleet, mut problems) = Fleet::load(&root, &data, &heavy);
    let (agents, more) = fleet.configs();
    problems.extend(more);
    app.manage(fleet);
    let listener = Listener::default();
    let updates = listener.clone();
    app.manage(listener);
    app.manage(Awake::new());
    app.manage(Dictation::new(heavy.join("dictation")));
    app.manage(Terminals::default());
    app.manage(Problems(problems));
    app.manage(Exports::default());
    app.manage(Previews::new(app.handle(), data.join("preview")));
    let tools = Arc::new(PreviewTools(app.handle().clone()));
    let own_data = std::env::var_os("SEMPER_DATA_DIR").is_some();
    let name = app.config().product_name.clone().unwrap_or_default();
    let looks = app.handle().clone();
    let look: Look = Arc::new(move |id, version, closer| {
        let app = looks.clone();
        Box::pin(async move {
            match closer {
                Some(closer) => export::closer(&app, id, version, closer).await,
                None => export::see(&app, id, version).await,
            }
        })
    });
    let mut engine = Engine::new(
        agents,
        store,
        data.join("snapshots"),
        heavy.join("copies"),
        move |update| {
            if let Ok(updates) = updates.lock()
                && let Some(channel) = &*updates
            {
                let _ = channel.send(update);
            }
        },
    )
    .with_tools(tools, std::env::current_exe()?)
    .with_brain(Brain::new(data.join("brain")))
    .with_artifacts(data.join("artifacts"), Some(look));
    // What agents make there is the user's: where they can find it, and not with the data of the app.
    if let Some(home) = std::env::home_dir().filter(|_| !own_data) {
        engine = engine.with_loose(home.join(&name));
    }
    let engine = Arc::new(engine);
    app.manage(engine.clone());
    tauri::async_runtime::spawn(async move {
        // What could not be done in the last run. It may take long: the messages do not wait for it.
        let left = engine.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(DUE).await;
            erase(&left).await;
        });
        loop {
            tokio::time::sleep(DUE).await;
            if let Err(error) = engine.send_due().and_then(|()| engine.send_reports()) {
                eprintln!("a message could not be sent: {error:#}");
            }
        }
    });
    let main = app.get_webview_window("main").context("no main window")?;
    main.set_title(&title(app.config()))?;
    if let Err(error) = icon::sharpen(HWND(main.hwnd()?.0), main.scale_factor()?) {
        eprintln!("icon: {error:#}");
    }
    dropped::listen(app.handle())?;
    dictation::allow_microphone(app.handle())?;
    Ok(())
}

/// There is no page yet to say it, nor a language.
fn cannot_start(reason: &str) {
    let text = HSTRING::from(reason);
    unsafe {
        MessageBoxW(None, &text, w!("Semper cannot start"), MB_OK | MB_ICONERROR);
    }
}

async fn erase(engine: &Engine) {
    if let Err(error) = engine.erase().await {
        eprintln!("conversations left at an agent: {error:#}");
    }
}

fn title(config: &tauri::Config) -> String {
    let name = config.product_name.clone().unwrap_or_default();
    match cfg!(debug_assertions) {
        true => format!("{name} (dev)"),
        false => name,
    }
}

/// Started by an agent, only to link it to the application that is running.
fn bridge(pipe: &str) -> ! {
    let linked = tauri::async_runtime::block_on(semper_core::bridge(pipe));
    std::process::exit(linked.is_err().into())
}

/// One at a time on the same data: a second one would take what is at work for finished.
/// `None` when there is one already, and it is shown.
fn alone(data: &Path, title: &str) -> Option<std::fs::File> {
    let _ = std::fs::create_dir_all(data);
    let Ok(file) = std::fs::File::create(data.join("running")) else {
        // What is wrong with the folder is told later.
        return std::fs::File::open(std::env::current_exe().ok()?).ok();
    };
    // The one before may be closing.
    for _ in 0..25 {
        if !matches!(file.try_lock(), Err(std::fs::TryLockError::WouldBlock)) {
            return Some(file);
        }
        // SAFETY: a window that is gone meanwhile only makes the calls fail.
        unsafe {
            if let Ok(window) = FindWindowW(None, &HSTRING::from(title)) {
                if IsIconic(window).as_bool() {
                    let _ = ShowWindow(window, SW_RESTORE);
                }
                let _ = SetForegroundWindow(window);
                return None;
            }
        }
        std::thread::sleep(std::time::Duration::from_millis(200));
    }
    None
}

fn main() {
    let mut args = std::env::args().skip(1);
    if args.next().is_some_and(|arg| arg == semper_core::BRIDGE) {
        bridge(&args.next().unwrap_or_default());
    }
    let mut context = tauri::generate_context!();
    // One that is being made never touches the data of the one that is installed.
    if cfg!(debug_assertions) {
        context.config_mut().identifier.push_str(".dev");
    }
    let config = context.config();
    let data = match (
        std::env::var_os("SEMPER_DATA_DIR"),
        std::env::var_os("APPDATA"),
    ) {
        (Some(folder), _) => PathBuf::from(folder),
        (None, folder) => PathBuf::from(folder.unwrap_or_default()).join(&config.identifier),
    };
    let Some(_running) = alone(&data, &title(config)) else {
        return;
    };
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            // It would take over the links of the pages in the preview.
            tauri_plugin_opener::Builder::new()
                .open_js_links_on_click(false)
                .build(),
        )
        .register_asynchronous_uri_scheme_protocol("artifact", |context, request, answer| {
            let (app, webview) = (
                context.app_handle().clone(),
                context.webview_label().to_string(),
            );
            tauri::async_runtime::spawn_blocking(move || {
                answer.respond(serve_artifact(&app, &webview, &request));
            });
        })
        // Those that the page opens for its panels: they have the buttons of SEMPER, as the main one.
        .plugin(
            tauri::plugin::Builder::<tauri::Wry>::new("frame")
                .on_window_ready(|window| {
                    if window.label().starts_with(DETACHED) {
                        // Not from here: it is still being made, and both would wait for each other.
                        tauri::async_runtime::spawn(async move {
                            // The page would take the place of the frame, and be larger each time.
                            let bare = window.inner_size().and_then(|size| {
                                window.set_decorations(false)?;
                                window.set_size(size)
                            });
                            if let Err(error) = bare {
                                eprintln!("frame: {error}");
                            }
                            if let (Ok(own), Ok(scale)) = (window.hwnd(), window.scale_factor())
                                && let Err(error) = icon::sharpen(HWND(own.0), scale)
                            {
                                eprintln!("icon: {error:#}");
                            }
                        });
                    }
                })
                .build(),
        )
        .setup(|app| {
            setup(app).inspect_err(|error| cannot_start(&format!("{error:#}")))?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            connect,
            can_open,
            folders,
            add_folder,
            remove_folder,
            stop_download,
            clone_repository,
            new_project,
            loose_folder,
            make_project,
            projects_folder,
            trust,
            create,
            beginning,
            begin,
            starting_points,
            look,
            branches,
            switch_branch,
            unsaved,
            merge_plan,
            merge,
            open,
            send,
            send_later,
            remove_later,
            wake,
            models,
            set,
            answer,
            reply,
            files,
            list_folder,
            stop,
            stop_work,
            close_replies,
            work_output,
            keep_awake,
            dictation,
            prepare_dictation,
            stop_dictation,
            remove_dictation,
            dictate,
            rename,
            arrange,
            allowed,
            spent,
            agents,
            save_agent,
            set_agent,
            remove_agent,
            agent_updates,
            newer_release,
            update_agent,
            picture_window,
            picture_artifact,
            memory,
            set_memory,
            save_note,
            delete_note,
            keep_note,
            open_child,
            send_letter,
            show_brain,
            read_own,
            write_own,
            skills,
            skill,
            find_skills,
            skills_at,
            found_skills,
            add_skill,
            set_skill,
            delete_skill,
            connectors,
            found_connectors,
            add_found_connector,
            save_connector,
            set_connector,
            delete_connector,
            sign_in_connector,
            stop_sign_in,
            agent_login,
            elsewhere,
            take_up,
            sign_in_agent,
            sign_out_agent,
            give_provider,
            remove_provider,
            open_sign_in,
            sign_out_connector,
            try_connector,
            offers,
            faces,
            distrust,
            archive,
            delete,
            search,
            notify,
            outcome,
            changes,
            changes_from,
            project,
            diagram,
            layer,
            artifacts,
            all_artifacts,
            artifact_text,
            restore_artifact,
            save_artifact,
            export_artifact,
            export_drawing,
            save_page,
            open_artifact,
            open_media,
            write_artifact,
            delete_artifact,
            keep_artifact,
            create_aside,
            create_explaining,
            create_comparing,
            pulse,
            duplicate,
            rewind,
            hand_over,
            diff,
            restore,
            read_file,
            write_file,
            editors,
            fonts,
            shells,
            edit,
            open_terminal,
            write_terminal,
            shown_terminal,
            resize_terminal,
            close_terminal,
            preview,
            open_preview,
            show_tab,
            close_tab,
            forget_site,
            clear_cookies,
            move_preview,
            place_preview,
            start_server,
            stop_server,
            server_logs
        ])
        .on_window_event(|window, event| {
            // The panels in windows of their own live in the page of this one.
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        })
        .run(context)
        .expect("the application could not start");
}
