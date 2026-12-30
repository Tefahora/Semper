#![cfg(windows)]

use std::{
    collections::BTreeMap,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, OnceLock, Weak},
    time::Duration,
};

use semper_core::{
    Access, AgentConfig, Answer, BackgroundHints, Brain, ChangesSince, Child, ConnectorDraft,
    Content, Draft, Elsewhere, Engine, Entry, EntryKind, Gift, Login, LoginState, Look, Progress,
    PutBack, Reach, Setting, Setup, Status, Store, TaskHints, Toolbox, TurnChanges, Update,
    UpdateHints, WorkKind, WorkState,
};
use tokio::{sync::mpsc, time::timeout};

type Updates = mpsc::UnboundedReceiver<Update>;

fn folder(name: &str) -> PathBuf {
    let path = Path::new(env!("CARGO_TARGET_TMPDIR")).join(format!("engine-{name}"));
    let _ = std::fs::remove_dir_all(&path);
    let _ = std::fs::remove_dir_all(data(&path));
    std::fs::create_dir_all(&path).unwrap();
    path
}

/// Outside the project, like the real one.
fn data(folder: &Path) -> PathBuf {
    folder.with_extension("data")
}

fn engine(folder: &Path) -> (Engine, Updates) {
    engine_with(folder, vec![])
}

fn engine_with(folder: &Path, args: Vec<String>) -> (Engine, Updates) {
    let config = AgentConfig {
        brand: None,
        name: "fake".into(),
        command: env!("CARGO_BIN_EXE_fake-agent").into(),
        args,
        env: Default::default(),
        env_remove: vec![],
        start: [("$mode".to_string(), "ask".to_string())].into(),
        meta: Default::default(),
        background: BackgroundHints {
            output: Some("/test/output".into()),
            output_after: Some("Output: ".into()),
            process: Some("/pid".into()),
            later: vec!["ping".into()],
        },
        tasks: Some(TaskHints {
            tool: "todo".into(),
            list: "/todos".into(),
        }),
        tells_cost: true,
        early_commands: true,
        skills: None,
        ..Default::default()
    };
    let (sender, updates) = mpsc::unbounded_channel();
    let engine = Engine::new(
        BTreeMap::from([
            ("fake".into(), config.clone()),
            (
                "other".into(),
                AgentConfig {
                    brand: None,
                    name: "Other".into(),
                    offers_choices: true,
                    ..config
                },
            ),
        ]),
        Store::open(&data(folder).join("semper.db")).unwrap(),
        data(folder).join("snapshots"),
        data(folder).join("copies"),
        move |update| {
            let _ = sender.send(update);
        },
    );
    (engine, updates)
}

fn create(engine: &Engine, folder: &Path) -> i64 {
    let folder = folder.to_str().unwrap();
    engine.store().trust(folder).unwrap();
    engine.create(folder, "fake").unwrap().id
}

async fn status(updates: &mut Updates, wanted: impl Fn(&Status) -> bool) -> Status {
    timeout(Duration::from_secs(10), async {
        loop {
            if let Update::Status { status, .. } = updates.recv().await.unwrap()
                && wanted(&status)
            {
                return status;
            }
        }
    })
    .await
    .expect("status never came")
}

/// Once a message that was just sent has been worked on.
async fn settled(updates: &mut Updates) -> Status {
    status(updates, |status| status.running).await;
    status(updates, |status| !status.running).await
}

/// Sends a message and approves the single action it triggers.
async fn approve(engine: &Engine, updates: &mut Updates, id: i64) {
    engine.send(id, "write".into()).unwrap();
    let asked = status(updates, |status| !status.permissions.is_empty()).await;
    engine
        .answer(id, asked.permissions[0].id, "yes".into())
        .unwrap();
    status(updates, |status| !status.running).await;
}

#[tokio::test]
async fn what_the_user_sets_for_an_agent_is_followed() {
    let folder = folder("fleet");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "plan".into()).unwrap();
    settled(&mut updates).await;

    // A new conversation begins as the user wants, in the modes the agent has.
    let setup = engine.store().setup(id).unwrap().0;
    let mode = |setup: &Setup| {
        let mut settings = setup.settings.iter();
        let mode = settings.find(|it| it.category.as_deref() == Some("mode"));
        mode.unwrap().clone()
    };
    let (known, usual) = (mode(&setup), mode(&setup).value);
    let other = known.options.iter().find(|it| it.value != usual).unwrap();
    let mut agents = engine.agents();
    let fake = agents.get_mut("fake").unwrap();
    fake.start = BTreeMap::from([(known.id.clone(), other.value.clone())]);
    fake.env.insert("ACCOUNT".into(), "2".into());
    engine.set_agents(agents.clone());
    let second = create(&engine, &folder);
    assert_eq!(
        mode(&engine.store().setup(second).unwrap().0).value,
        other.value
    );
    let copy = engine.duplicate(id, None, "copy").await.unwrap().id;
    assert_eq!(
        mode(&engine.store().setup(copy).unwrap().0).value,
        other.value
    );

    // The one that runs gets the new settings with the next message.
    let opened = folder.join("resumed.txt");
    assert!(!opened.exists());
    engine.send(id, "plan".into()).unwrap();
    assert!(settled(&mut updates).await.live);
    assert!(opened.exists());
    // Then it stays.
    std::fs::remove_file(&opened).unwrap();
    engine.send(id, "plan".into()).unwrap();
    settled(&mut updates).await;
    assert!(!opened.exists());

    agents.get_mut("fake").unwrap().off = true;
    engine.set_agents(agents);
    let refused = |result: anyhow::Result<()>| result.unwrap_err().to_string() == "agent_off";
    assert!(refused(engine.send(id, "plan".into())));
    let path = folder.to_str().unwrap();
    assert!(refused(engine.create(path, "fake").map(|_| ())));
    engine.stop(id).await.unwrap();
}

#[tokio::test]
async fn the_absence_of_an_agent_is_told() {
    let folder = folder("absent");
    let (engine, mut updates) = engine(&folder);
    let mut agents = engine.agents();
    let id = create(&engine, &folder);
    agents.get_mut("fake").unwrap().command = "no-such-program".into();
    engine.set_agents(agents);
    engine.send(id, "plan".into()).unwrap();
    settled(&mut updates).await;
    let entries = engine.open(id).unwrap().entries;
    let told = entries
        .iter()
        .find(|it| it.code.as_deref() == Some("failed"));
    assert_eq!(told.unwrap().text, "no-such-program: agent_absent");
}

#[tokio::test]
async fn a_conversation_begins_with_what_was_chosen() {
    let folder = folder("begin");
    let (engine, mut updates) = engine(&folder);
    let path = folder.to_str().unwrap();
    let id = create(&engine, &folder);
    assert!(engine.beginning("fake").unwrap().settings.is_empty());
    engine.send(id, "plan".into()).unwrap();
    settled(&mut updates).await;
    assert!(!engine.store().conversation(id).unwrap().empty);

    let known = engine.beginning("fake").unwrap().settings;
    let other = |setting: &Setting| {
        let mut options = setting.options.iter();
        let other = options.find(|option| option.value != setting.value);
        other.map(|option| (setting.id.clone(), option.value.clone()))
    };
    let chosen: BTreeMap<_, _> = known.iter().filter_map(other).collect();
    assert!(!chosen.is_empty());

    // The one that waits is used, even for another agent.
    let blank = engine.create(path, "other").unwrap();
    assert!(blank.empty);
    let begun = engine.begin(path, "fake", false, None, chosen.clone());
    let begun = begun.await.unwrap();
    assert_eq!((begun.id, begun.agent.as_str()), (blank.id, "fake"));
    for setting in engine.store().setup(begun.id).unwrap().0.settings {
        let wanted = chosen.get(&setting.id);
        assert!(wanted.is_none_or(|value| *value == setting.value));
    }
    engine.send(begun.id, "plan".into()).unwrap();
    settled(&mut updates).await;
    for setting in engine.store().setup(begun.id).unwrap().0.settings {
        let wanted = chosen.get(&setting.id);
        assert!(wanted.is_none_or(|value| *value == setting.value));
    }
    let next = engine.begin(path, "fake", false, None, BTreeMap::new());
    assert_ne!(next.await.unwrap().id, begun.id);
    engine.stop(begun.id).await.unwrap();
    engine.stop(id).await.unwrap();
}

#[tokio::test]
async fn an_agent_tells_what_it_offers_before_any_conversation() {
    let folder = folder("look");
    let (engine, mut updates) = engine(&folder);
    assert!(engine.beginning("fake").unwrap().settings.is_empty());
    engine.look("fake").await.unwrap();
    let mut told = || updates.try_recv().ok();
    assert!(
        std::iter::from_fn(&mut told)
            .any(|update| matches!(update, Update::Offered { agent } if agent == "fake"))
    );
    let known = engine.beginning("fake").unwrap().settings;
    assert!(known.iter().any(|setting| !setting.options.is_empty()));
    assert!(engine.store().conversations().unwrap().is_empty());
    // One that began and never started tells nothing new.
    create(&engine, &folder);
    assert_eq!(engine.beginning("fake").unwrap().settings, known);
}

#[tokio::test]
async fn the_branch_of_a_conversation_is_known() {
    let folder = folder("branch");
    let git = |args: &[&str]| {
        let done = std::process::Command::new("git")
            .args(args)
            .current_dir(&folder)
            .output();
        assert!(done.unwrap().status.success(), "{args:?}");
    };
    git(&["init", "-q", "-b", "main"]);
    git(&["config", "user.name", "t"]);
    git(&["config", "user.email", "t@example.com"]);
    git(&["commit", "-q", "--allow-empty", "-m", "first"]);
    git(&["branch", "other"]);
    let (engine, mut updates) = engine(&folder);
    let path = folder.to_str().unwrap();
    let id = create(&engine, &folder);
    let branch = || engine.store().conversation(id).unwrap().branch;
    assert_eq!(branch(), None);
    engine.send(id, "ask".into()).unwrap();
    status(&mut updates, |status| !status.permissions.is_empty()).await;
    assert_eq!(branch().as_deref(), Some("main"));
    let error = engine
        .switch_branch(path, "other", false)
        .await
        .unwrap_err();
    assert_eq!(error.to_string(), "busy");
    // Nor a new one: what the agent commits would go to it.
    let error = engine.switch_branch(path, "new", true).await.unwrap_err();
    assert_eq!(error.to_string(), "busy");
    engine.stop(id).await.unwrap();
    engine.switch_branch(path, "other", false).await.unwrap();
    assert_eq!(branch().as_deref(), Some("main"));

    let copy = engine
        .begin(path, "fake", true, Some("main"), BTreeMap::new())
        .await
        .unwrap();
    let from = copy.copy.unwrap().worktrees[0].from.clone();
    assert_eq!(from.as_deref(), Some("main"));
    let plan = engine.merge_plan(copy.id).await.unwrap();
    assert_eq!(
        (&*plan[0].into, plan[0].started.as_deref()),
        ("other", Some("main"))
    );
    let error = engine.begin(path, "fake", true, Some("gone"), BTreeMap::new());
    assert!(error.await.is_err());
    engine.delete(copy.id, true).await.unwrap();
}

fn notices(entries: &[Entry]) -> Vec<&str> {
    entries
        .iter()
        .filter_map(|entry| entry.code.as_deref())
        .collect()
}

#[tokio::test]
async fn untrusted_folder_is_refused() {
    let folder = folder("untrusted");
    let (engine, _updates) = engine(&folder);
    let error = engine.create(folder.to_str().unwrap(), "fake").unwrap_err();
    assert!(error.to_string().contains("untrusted"));
}

#[tokio::test]
async fn what_follows_from_a_conversation_keeps_its_model() {
    let folder = folder("keeps-model");
    let (engine, _updates) = engine(&folder);
    let id = create(&engine, &folder);
    choose(&engine, id, "model", "big").await;
    engine.stop(id).await.unwrap();
    let mut agents = engine.agents();
    let start = [("$mode", "ask"), ("model", "small")];
    agents.get_mut("fake").unwrap().start =
        start.map(|(id, value)| (id.into(), value.into())).into();
    engine.set_agents(agents);
    let aside = engine.create_aside(id).unwrap().id;
    let page = engine.create_explaining(id, None, "Page").unwrap().id;
    let copy = engine.duplicate(id, None, "Copy").await.unwrap().id;
    for one in [aside, page, copy] {
        assert_eq!(value(&engine, one, "model"), "big");
        assert_eq!(value(&engine, one, "$mode"), "ask");
    }
    // A new one begins as the user set the agent up.
    assert_eq!(value(&engine, create(&engine, &folder), "model"), "small");
}

#[tokio::test]
async fn a_question_apart_knows_the_conversation() {
    let folder = folder("aside");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    let prompt = || std::fs::read_to_string(folder.join("prompt.txt")).unwrap();
    approve(&engine, &mut updates, id).await;
    std::fs::remove_file(folder.join("out.txt")).unwrap();
    std::fs::remove_file(folder.join("outcome.txt")).unwrap();
    let before = engine.open(id).unwrap().entries;

    let aside = engine.create_aside(id).unwrap();
    assert!(aside.aside && aside.origin == Some(id));
    assert!(engine.create_aside(aside.id).is_err());
    assert!(engine.duplicate(aside.id, None, "Copy").await.is_err());
    // Its agent is the usual one: what it asks for reaches the user.
    engine.send(aside.id, "write".into()).unwrap();
    let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
    assert!(!folder.join("out.txt").exists());
    engine
        .answer(aside.id, asked.permissions[0].id, "no".into())
        .unwrap();
    settled(&mut updates).await;
    let told = prompt();
    assert!(
        told.contains("apart from their main") && told.contains("User: write"),
        "{told}"
    );
    choose(&engine, aside.id, "$mode", "auto").await;

    // Nothing new, then something.
    engine.send(aside.id, "say so".into()).unwrap();
    settled(&mut updates).await;
    assert!(!prompt().contains("[SEMPER]"), "{}", prompt());
    engine.send(id, "plan".into()).unwrap();
    settled(&mut updates).await;
    engine.send(aside.id, "say so".into()).unwrap();
    settled(&mut updates).await;
    let told = prompt();
    assert!(
        told.contains("Meanwhile") && told.contains("User: plan"),
        "{told}"
    );
    assert!(!told.contains("User: write"), "{told}");
    let after = engine.open(id).unwrap().entries;
    assert_eq!(after[..before.len()], before);

    // What explains the project is told nothing of the conversation.
    let page = engine.create_explaining(id, None, "The page").unwrap();
    assert!(page.aside && page.explains && page.title == "The page");
    assert!(engine.create_explaining(page.id, None, "").is_err());
    engine.send(page.id, "say so".into()).unwrap();
    settled(&mut updates).await;
    let told = prompt();
    assert!(
        !told.contains("User: plan") && !told.contains("apart from their main"),
        "{told}"
    );
    assert!(!folder.join("out.txt").exists());

    // What compares it with another project gets both, once the user opened the other one.
    let other = folder.with_file_name("asides-other");
    std::fs::create_dir_all(&other).unwrap();
    let beside = other.to_str().unwrap();
    let refused = engine
        .create_comparing(id, beside, None, "Both")
        .unwrap_err();
    assert_eq!(refused.to_string(), "untrusted");
    std::fs::write(folder.join("folders"), "").unwrap();
    std::fs::write(folder.join("prompts"), "").unwrap();
    engine.trust(beside, true).await.unwrap();
    let both = engine.create_comparing(id, beside, None, "Both").unwrap();
    assert!(both.aside && both.folders == [beside]);
    assert!(engine.store().conversation(id).unwrap().folders.is_empty());
    engine.send(both.id, "say so".into()).unwrap();
    settled(&mut updates).await;
    let given = |file: &str| std::fs::read_to_string(folder.join(file)).unwrap();
    assert!(given("system.txt").contains("compare two projects"));
    assert!(given("given.txt").contains("asides-other"));
    assert!(!prompt().contains("User: plan"), "{}", prompt());
    engine.trust(beside, false).await.unwrap();
    assert!(
        engine
            .store()
            .conversation(both.id)
            .unwrap()
            .folders
            .is_empty()
    );

    // They leave with the conversation. A duplicate does not, and is beside it.
    let copy = engine.duplicate(id, None, "Copy").await.unwrap();
    let second = engine.duplicate(copy.id, None, "Copy").await.unwrap();
    assert_eq!((copy.origin, second.origin), (Some(id), Some(id)));
    engine.archive(id, true).await.unwrap();
    assert!(engine.store().conversation(aside.id).unwrap().archived);
    engine.delete(id, false).await.unwrap();
    assert!(engine.store().conversation(aside.id).is_err());
    assert_eq!(engine.store().conversation(copy.id).unwrap().origin, None);
}

#[tokio::test]
async fn trust_can_be_taken_back() {
    let folder = folder("distrust");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    approve(&engine, &mut updates, id).await;
    engine.trust(folder.to_str().unwrap(), false).await.unwrap();
    assert!(!engine.open(id).unwrap().status.live);
    let error = engine.send(id, "write".into()).unwrap_err();
    assert!(error.to_string().contains("untrusted"));
}

#[tokio::test]
async fn what_the_agent_expects_next_waits_for_the_next_message() {
    let folder = folder("next");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "guess".into()).unwrap();
    timeout(Duration::from_secs(10), async {
        loop {
            if let Update::Progress { progress, .. } = updates.recv().await.unwrap()
                && progress.next.as_deref() == Some("run the tests")
            {
                return;
            }
        }
    })
    .await
    .expect("nothing was suggested");
    // It stays without the agent.
    engine.stop(id).await.unwrap();
    let next = || engine.open(id).unwrap().progress.next;
    assert_eq!(next().as_deref(), Some("run the tests"));
    engine.send(id, "say done".into()).unwrap();
    settled(&mut updates).await;
    assert_eq!(next(), None);
}

#[tokio::test]
async fn several_suggestions_are_a_choice() {
    let folder = folder("choices");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "choices".into()).unwrap();
    let progress = timeout(Duration::from_secs(10), async {
        loop {
            if let Update::Progress { progress, .. } = updates.recv().await.unwrap()
                && !progress.replies.is_empty()
            {
                return progress;
            }
        }
    })
    .await
    .expect("nothing was suggested");
    let shown = |progress: Progress| -> Vec<_> {
        let all = progress.replies.into_iter();
        all.map(|it| (it.text, it.about, it.advised)).collect()
    };
    assert_eq!(progress.next, None);
    let advised = ("commit".into(), Some("On this computer".into()), true);
    assert_eq!(shown(progress), [advised, ("not now".into(), None, false)]);
    engine.send(id, "guess".into()).unwrap();
    settled(&mut updates).await;
    assert!(engine.open(id).unwrap().progress.replies.is_empty());
}

#[tokio::test]
async fn offered_replies_wait_for_the_next_message() {
    let folder = folder("replies");
    let (engine, mut updates) = engine(&folder);
    let program = env!("CARGO_BIN_EXE_fake-agent").into();
    let engine = engine.with_tools(Arc::new(TestTools::default()), program);
    let id = create(&engine, &folder);
    let call = r#"call replies_offer {"replies":["Not now",{"reply":"Yes, go on","about":"I run the tests","advised":true}]}"#;
    engine.send(id, call.into()).unwrap();
    settled(&mut updates).await;
    let replies = || engine.open(id).unwrap().progress.replies;
    let shown: Vec<_> = replies()
        .into_iter()
        .map(|it| (it.text, it.about, it.advised))
        .collect();
    let advised = ("Yes, go on".into(), Some("I run the tests".into()), true);
    assert_eq!(shown, [advised, ("Not now".into(), None, false)]);
    engine.stop(id).await.unwrap();
    assert_eq!(replies().len(), 2);
    engine.send(id, "say done".into()).unwrap();
    settled(&mut updates).await;
    assert!(replies().is_empty());

    // Closed is closed, also after a restart: nothing starts the agent for that.
    engine.send(id, call.into()).unwrap();
    settled(&mut updates).await;
    assert_eq!(replies().len(), 2);
    engine.stop(id).await.unwrap();
    engine.close_replies(id).unwrap();
    timeout(Duration::from_secs(10), async {
        while !replies().is_empty() {
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    })
    .await
    .expect("the answers stayed");

    // An agent that sends its own has no tool for that.
    let place = folder.to_str().unwrap();
    let id = engine.create(place, "other").unwrap().id;
    engine.send(id, call.into()).unwrap();
    settled(&mut updates).await;
    assert!(engine.open(id).unwrap().progress.replies.is_empty());
}

#[tokio::test]
async fn a_command_that_ends_too_early_is_followed_to_its_real_end() {
    let folder = folder("early");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "/early".into()).unwrap();
    settled(&mut updates).await;
    let entries = engine.open(id).unwrap().entries;
    assert!(entries.iter().any(|entry| entry.text == "really done"));

    // It can be stopped meanwhile, and does not go on.
    engine.send(id, "/early".into()).unwrap();
    status(&mut updates, |status| status.running).await;
    engine.stop(id).await.unwrap();
    let count = || {
        let entries = engine.open(id).unwrap().entries;
        entries
            .iter()
            .filter(|entry| entry.text == "really done")
            .count()
    };
    tokio::time::sleep(Duration::from_secs(2)).await;
    assert_eq!(count(), 1);
}

#[tokio::test]
async fn conversation_survives_a_restart_of_the_app() {
    let folder = folder("restart");
    let (first, mut updates) = engine(&folder);
    let id = create(&first, &folder);
    approve(&first, &mut updates, id).await;
    let before = first.open(id).unwrap().entries;
    first.stop(id).await.unwrap();
    drop(first);

    let (second, mut updates) = engine(&folder);
    let conversations = second.store().conversations().unwrap();
    assert_eq!(conversations[0].title, "write");
    assert_eq!(second.open(id).unwrap().entries[..before.len()], before);
    approve(&second, &mut updates, id).await;
    // The agent was asked to resume the very same session.
    assert_eq!(
        std::fs::read_to_string(folder.join("resumed.txt")).unwrap(),
        "s1"
    );
    assert_eq!(notices(&second.open(id).unwrap().entries), ["stopped"]);
}

#[tokio::test]
async fn stop_closes_open_actions_and_the_next_message_resumes() {
    let folder = folder("stop");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "hang".into()).unwrap();
    status(&mut updates, |status| status.live).await;
    while !folder.join("child.txt").exists() {
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    engine.stop(id).await.unwrap();

    let opened = engine.open(id).unwrap();
    assert!(!opened.status.running && !opened.status.live);
    let texts: Vec<_> = opened.entries.iter().map(|e| (e.kind, &*e.text)).collect();
    assert_eq!(
        texts,
        [
            (EntryKind::User, "hang"),
            (EntryKind::Assistant, "started"),
            (EntryKind::Tool, ""),
            (EntryKind::Notice, ""),
        ]
    );
    assert_eq!(
        opened.entries[2].tool.as_ref().unwrap().status,
        "interrupted"
    );
    approve(&engine, &mut updates, id).await;
    assert!(folder.join("resumed.txt").exists());
}

/// A message sent while the agent works: the folder is saved first.
#[tokio::test]
async fn stop_ends_the_agent_even_while_the_folder_is_saved() {
    let folder = folder("stop-saving");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "hang".into()).unwrap();
    status(&mut updates, |status| status.live).await;
    let child = folder.join("child.txt");
    while !child.exists() {
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    engine.send(id, "write".into()).unwrap();
    engine.stop(id).await.unwrap();
    let opened = engine.open(id).unwrap();
    assert!(!opened.status.running && !opened.status.live);
    assert_eq!(notices(&opened.entries), ["stopped"]);
}

#[tokio::test]
async fn what_waits_for_the_agent_to_start_is_never_lost() {
    let folder = folder("stop-starting");
    let (engine, _updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.wake(id).unwrap();
    // The first runs, or waits behind the start; the second always waits.
    engine.send(id, "one".into()).unwrap();
    engine.send(id, "two".into()).unwrap();
    // A new conversation of the project does not take its place.
    let path = folder.to_string_lossy();
    let other = engine.begin(&path, "fake", false, None, Default::default());
    assert_ne!(other.await.unwrap().id, id);
    engine.stop(id).await.unwrap();
    let entries = engine.open(id).unwrap().entries;
    let said = entries.iter().filter(|entry| entry.kind == EntryKind::User);
    let said: Vec<&str> = said.map(|entry| &*entry.text).collect();
    assert_eq!(said, ["one", "two"]);
    assert_eq!(notices(&entries), ["stopped"]);
    let found = engine.search("two".into()).await.unwrap();
    assert_eq!(found[0].conversation, id);
}

#[tokio::test]
async fn a_forgotten_session_is_replaced_and_reported() {
    let folder = folder("forgotten");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    approve(&engine, &mut updates, id).await;
    engine.stop(id).await.unwrap();
    std::fs::write(folder.join("forget"), "").unwrap();
    approve(&engine, &mut updates, id).await;
    assert_eq!(
        notices(&engine.open(id).unwrap().entries),
        ["stopped", "context_lost"]
    );
}

/// Reads a file the agent writes at some point.
async fn written(path: PathBuf) -> String {
    timeout(Duration::from_secs(10), async {
        loop {
            match std::fs::read_to_string(&path) {
                Ok(text) if !text.is_empty() => return text,
                _ => tokio::time::sleep(Duration::from_millis(20)).await,
            }
        }
    })
    .await
    .expect("never written")
}

fn value(engine: &Engine, id: i64, setting: &str) -> String {
    let setup = engine.open(id).unwrap().setup;
    let setting = setup.settings.into_iter().find(|s| s.id == setting);
    setting.expect("missing setting").value
}

async fn choose(engine: &Engine, id: i64, setting: &str, wanted: &str) {
    engine.set(id, setting.into(), wanted.into()).unwrap();
    timeout(Duration::from_secs(10), async {
        while engine.open(id).unwrap().setup.settings.is_empty()
            || value(engine, id, setting) != wanted
        {
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    })
    .await
    .expect("setting never changed");
}

#[tokio::test]
async fn chosen_settings_survive_a_restart_but_a_new_conversation_asks_again() {
    let folder = folder("settings");
    let (first, _updates) = engine(&folder);
    let id = create(&first, &folder);
    choose(&first, id, "model", "big").await;
    choose(&first, id, "$mode", "auto").await;
    first.stop(id).await.unwrap();
    drop(first);
    std::fs::remove_file(folder.join("model.txt")).unwrap();

    let (second, mut updates) = engine(&folder);
    second.wake(id).unwrap();
    status(&mut updates, |status| status.live).await;
    let read = |name: &str| std::fs::read_to_string(folder.join(name)).unwrap();
    assert_eq!(read("model.txt"), "big");
    assert_eq!(value(&second, id, "$mode"), "auto");

    let new = create(&second, &folder);
    assert_eq!(value(&second, new, "model"), "big");
    assert_eq!(value(&second, new, "$mode"), "ask");
    second.wake(new).unwrap();
    status(&mut updates, |status| status.live).await;
    assert_eq!(read("mode.txt"), "ask");
    // Nothing was sent: no trace in the conversation.
    second.stop(new).await.unwrap();
    assert!(second.open(new).unwrap().entries.is_empty());
}

#[tokio::test]
async fn an_agent_thinks_at_a_level_that_has_a_name() {
    let folder = folder("level");
    let (engine, mut updates) = engine(&folder);
    let read = || std::fs::read_to_string(folder.join("effort.txt")).unwrap();
    let id = create(&engine, &folder);
    engine.wake(id).unwrap();
    status(&mut updates, |status| status.live).await;
    assert_eq!(
        (&*value(&engine, id, "effort"), &*read()),
        ("medium", "medium")
    );
    let settings = engine.beginning("fake").unwrap().settings;
    let effort = settings.iter().find(|it| it.id == "effort").unwrap();
    assert!(effort.options.iter().all(|it| it.value != "default"));
    // The user has the last word, and another model does not bring the line back.
    choose(&engine, id, "effort", "low").await;
    assert_eq!(read(), "low");
    choose(&engine, id, "model", "big").await;
    assert_eq!(
        (&*value(&engine, id, "effort"), &*read()),
        ("medium", "medium")
    );
    engine.stop(id).await.unwrap();
}

#[tokio::test]
async fn an_agent_begins_in_its_own() {
    let folder = folder("own-mode");
    let (engine, mut updates) = engine(&folder);
    let first = create(&engine, &folder);
    choose(&engine, first, "$mode", "ask").await;
    engine.stop(first).await.unwrap();
    let agent = |start: &[(&str, &str)]| {
        let start = start.iter();
        let config = AgentConfig {
            name: "fake".into(),
            command: env!("CARGO_BIN_EXE_fake-agent").into(),
            start: start
                .map(|(id, value)| (id.to_string(), value.to_string()))
                .collect(),
            ..Default::default()
        };
        engine.set_agents([("fake".to_string(), config)].into());
    };
    agent(&[]);
    // What was chosen in the first one is not the mode it begins in: it has to tell.
    let shown = || {
        let settings = engine.beginning("fake").unwrap().settings;
        let mode = settings.into_iter().find(|setting| setting.id == "$mode");
        mode.unwrap().value
    };
    assert_eq!(shown(), "");
    engine.look("fake").await.unwrap();
    assert_eq!(shown(), "auto");
    // Another one was known: the next conversation puts it right.
    let mut setup = engine.beginning("fake").unwrap();
    let mode = setup.settings.iter_mut().find(|it| it.id == "$mode");
    mode.unwrap().value = "ask".into();
    engine.store().set_offered("fake", &setup).unwrap();
    let own = create(&engine, &folder);
    assert_eq!(value(&engine, own, "$mode"), "ask");
    while updates.try_recv().is_ok() {}
    engine.wake(own).unwrap();
    status(&mut updates, |status| status.live).await;
    assert_eq!(value(&engine, own, "$mode"), "auto");
    assert_eq!(shown(), "auto");
    engine.stop(own).await.unwrap();

    agent(&[("$mode", "ask")]);
    let chosen = create(&engine, &folder);
    while updates.try_recv().is_ok() {}
    engine.wake(chosen).unwrap();
    status(&mut updates, |status| status.live).await;
    assert_eq!(value(&engine, chosen, "$mode"), "ask");
}

/// An agent that offers all that ACP has, and whose account has this name.
fn with_account(engine: &Engine, folder: &Path, name: &str) -> PathBuf {
    let file = data(folder).join("account.txt");
    std::fs::write(&file, name).unwrap();
    let mut agents = engine.agents();
    let fake = agents.get_mut("fake").unwrap();
    let path = file.to_str().unwrap().to_string();
    fake.env.insert("ACCOUNT_FILE".into(), path);
    engine.set_agents(agents);
    file
}

#[tokio::test]
async fn the_user_signs_in_to_an_agent_and_out() {
    let folder = folder("login");
    let (engine, mut updates) = engine(&folder);
    let file = with_account(&engine, &folder, "");
    let id = create(&engine, &folder);

    // Nobody is signed in: the conversation says so, in the words of the agent.
    engine.send(id, "plan".into()).unwrap();
    settled(&mut updates).await;
    let entries = engine.open(id).unwrap().entries;
    let code = |code: &str| {
        let mut entries = entries.iter();
        let found = entries.find(|entry| entry.code.as_deref() == Some(code));
        found.map(|entry| entry.text.clone())
    };
    assert_eq!(code("signed_out").as_deref(), Some("Sign in first"));
    assert_eq!(code("failed"), None);
    assert_eq!(engine.logins()["fake"].state, LoginState::SignedOut);

    let login = engine.login("fake").await.unwrap();
    assert_eq!(login.state, LoginState::SignedOut);
    assert!(login.leaves);
    let ways: Vec<_> = login
        .ways
        .iter()
        .map(|way| (&*way.id, way.terminal))
        .collect();
    assert_eq!(ways, [("browser", false), ("console", true)]);

    let run = engine.sign_in_in_sight("fake", "console").await.unwrap();
    assert_eq!(run.args, ["--login"]);
    assert!(run.env.contains(&("ASKED".into(), "yes".into())));
    assert!(engine.sign_in_in_sight("fake", "browser").await.is_err());

    let login = engine.sign_in("fake", "browser").await.unwrap();
    assert_eq!(login.state, LoginState::SignedIn);
    assert_eq!(login.accounts[0].email.as_deref(), Some("me@example.org"));
    // A new model is known without a conversation.
    engine.look("fake").await.unwrap();
    let known = engine.beginning("fake").unwrap().settings;
    let model = known.iter().find(|setting| setting.id == "model").unwrap();
    assert!(model.options.iter().any(|option| option.value == "newest"));

    // The agent tells that it changed, while it works.
    engine.send(id, "show".into()).unwrap();
    settled(&mut updates).await;
    assert_eq!(engine.logins()["fake"].accounts[0].label, "Other");
    engine.stop(id).await.unwrap();

    let login = engine.sign_out("fake").await.unwrap();
    assert_eq!(login.state, LoginState::SignedOut);
    assert_eq!(std::fs::read_to_string(file).unwrap(), "");
}

#[tokio::test]
async fn a_key_goes_to_the_agent_and_stays_nowhere_in_semper() {
    let folder = folder("providers");
    let (engine, _updates) = engine(&folder);
    with_account(&engine, &folder, "me");
    let gift = |key: &str| -> Gift {
        let gift = serde_json::json!({ "id": "p", "values": { "key": key } });
        serde_json::from_value(gift).unwrap()
    };
    let from = |login: &Login| login.providers.as_ref().unwrap().providers[0].from.clone();
    assert_eq!(from(&engine.login("fake").await.unwrap()), None);

    let (given, login) = engine.give_provider("fake", gift("wrong")).await.unwrap();
    assert_eq!((&*given.outcome, from(&login)), ("refused", None));
    let failed = engine.give_provider("fake", gift("two words")).await;
    assert!(
        failed
            .unwrap_err()
            .to_string()
            .contains("this is not a key")
    );
    let (given, login) = engine.give_provider("fake", gift("sesame")).await.unwrap();
    assert!(given.outcome == "kept" && given.checked);
    assert_eq!(from(&login).as_deref(), Some("vault"));
    assert_eq!(from(&engine.logins()["fake"]).as_deref(), Some("vault"));

    let mut folders = vec![data(&folder)];
    while let Some(at) = folders.pop() {
        for entry in std::fs::read_dir(at).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                folders.push(path);
            } else if let Ok(bytes) = std::fs::read(&path) {
                assert!(!bytes.windows(6).any(|it| it == b"sesame"), "{path:?}");
            }
        }
    }
    let login = engine.remove_provider("fake", "p").await.unwrap();
    assert_eq!(from(&login), None);
}

#[tokio::test]
async fn an_agent_tells_what_it_offers_once_signed_in() {
    let folder = folder("late");
    let (engine, _updates) = engine(&folder);
    let file = with_account(&engine, &folder, "");
    let known = || engine.beginning("fake").unwrap().settings;
    engine.look("fake").await.unwrap();
    assert!(known().is_empty());

    // In a terminal: it is asked again when this one ends.
    std::fs::write(&file, "me@example.org").unwrap();
    let login = engine.login("fake").await.unwrap();
    assert_eq!(login.state, LoginState::SignedIn);
    assert!(known().iter().any(|setting| setting.id == "model"));
}

#[tokio::test]
async fn an_agent_begins_as_chosen_and_knows_the_title() {
    let folder = folder("around");
    let (engine, mut updates) = engine(&folder);
    with_account(&engine, &folder, "me");
    let id = create(&engine, &folder);
    engine.rename(id, "Mine").unwrap();
    engine.send(id, "plan".into()).unwrap();
    settled(&mut updates).await;
    assert_eq!(written(folder.join("title.txt")).await, "Mine");
    let hello = std::fs::read_to_string(data(&folder).join("hello.json")).unwrap();
    assert!(hello.contains(r#""name":"semper""#));

    let fast = |id: i64| {
        let settings = engine.store().setup(id).unwrap().0.settings;
        settings.into_iter().find(|setting| setting.id == "fast")
    };
    let setting = fast(id).unwrap();
    assert!(setting.switch);
    assert_eq!(setting.description.as_deref(), Some("Costs more"));
    choose(&engine, id, "fast", "true").await;
    engine.rename(id, "Other").unwrap();
    timeout(Duration::from_secs(10), async {
        while std::fs::read_to_string(folder.join("title.txt")).unwrap() != "Other" {
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    })
    .await
    .unwrap();
    engine.stop(id).await.unwrap();
    assert_eq!(written(folder.join("closed.txt")).await, "yes");

    let chosen = [("model", "big"), ("fast", "true")];
    let chosen = chosen.map(|(id, value)| (id.to_string(), value.to_string()));
    let path = folder.to_str().unwrap();
    let next = engine.begin(path, "fake", false, None, chosen.into());
    let next = next.await.unwrap().id;
    engine.send(next, "plan".into()).unwrap();
    settled(&mut updates).await;
    let begin: serde_json::Value =
        serde_json::from_str(&written(folder.join("begin.txt")).await).unwrap();
    let begin = begin.as_array().unwrap();
    assert!(
        begin
            .iter()
            .any(|it| it["configId"] == "fast" && it["value"] == true)
    );
    assert!(
        begin
            .iter()
            .any(|it| it["configId"] == "model" && it["value"] == "big")
    );
    assert_eq!(fast(next).unwrap().value, "true");
    engine.stop(next).await.unwrap();
}

#[tokio::test]
async fn all_that_an_agent_sends_is_shown() {
    let folder = folder("show");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "show".into()).unwrap();
    status(&mut updates, |status| status.compacting).await;
    status(&mut updates, |status| !status.compacting && !status.running).await;
    let opened = engine.open(id).unwrap();
    let entries = &opened.entries;
    let said: Vec<_> = entries
        .iter()
        .filter(|entry| entry.kind == EntryKind::Assistant)
        .map(|entry| (&*entry.text, entry.images.len()))
        .collect();
    assert_eq!(said, [("Look: ", 0), ("", 1), ("after", 0)]);
    let tool = entries
        .iter()
        .find_map(|entry| entry.tool.as_ref())
        .unwrap();
    assert_eq!(tool.images[0].mime, "audio/wav");
    let place = tool.deed.place.as_ref().unwrap();
    assert_eq!((place.path.to_str(), place.line), (Some("a.rs"), Some(12)));
    let notice = |code: &str| {
        let mut entries = entries.iter();
        let found = entries.find(|entry| entry.code.as_deref() == Some(code));
        found.unwrap().text.clone()
    };
    assert_eq!(notice("agent_warning"), "Old version\nMore");
    assert_eq!(notice("compacted"), "So far, so good");
    assert_eq!(
        notices(entries)
            .iter()
            .filter(|it| **it == "compacted")
            .count(),
        1
    );
    let progress = &opened.progress;
    assert_eq!(progress.tasks.len(), 1);
    assert_eq!(progress.tasks[0].text, "First");
    assert_eq!(progress.plans, ["# All"]);
    engine.stop(id).await.unwrap();
}

#[tokio::test]
async fn a_question_may_be_a_web_page() {
    let folder = folder("page");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "page".into()).unwrap();
    let asked = status(&mut updates, |status| !status.questions.is_empty()).await;
    let page = asked.questions[0].page.as_deref();
    assert_eq!(page, Some("https://example.org/allow"));
    std::fs::write(folder.join("visited"), "").unwrap();
    let done = status(&mut updates, |status| !status.running).await;
    assert!(done.questions.is_empty());
    let reply = written(folder.join("answers.txt")).await;
    assert!(reply.contains("accept"), "{reply}");
    engine.stop(id).await.unwrap();
}

#[tokio::test]
async fn questions_reach_the_user_and_answers_the_agent() {
    let folder = folder("question");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "question".into()).unwrap();
    let asked = status(&mut updates, |status| !status.questions.is_empty()).await;
    let question = &asked.questions[0];
    assert_eq!(question.message, "Which colour?");
    assert_eq!(question.fields[0].options[0].label, "Red");
    let answers = serde_json::json!({ "colour": "red", "sizes": ["s"] });
    engine
        .reply(id, question.id, answers.as_object().cloned())
        .unwrap();
    status(&mut updates, |status| !status.running).await;
    let reply: serde_json::Value =
        serde_json::from_str(&written(folder.join("answers.txt")).await).unwrap();
    assert_eq!(reply["action"], "accept");
    assert_eq!(reply["content"], answers);
}

#[tokio::test]
async fn a_message_sent_during_a_turn_joins_it() {
    let folder = folder("steer");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "steer".into()).unwrap();
    engine.send(id, "more".into()).unwrap();
    assert_eq!(written(folder.join("steered.txt")).await, "more");
    status(&mut updates, |status| status.live && !status.running).await;
    let mut entries = engine.open(id).unwrap().entries;
    entries.retain(|entry| entry.kind == EntryKind::User);
    assert_eq!(
        entries.iter().map(|e| &*e.text).collect::<Vec<_>>(),
        ["steer", "more"]
    );
}

#[tokio::test]
async fn a_message_waits_for_the_next_turn_without_steering() {
    let folder = folder("queue");
    let (engine, mut updates) = engine_with(&folder, vec!["no-steering".into()]);
    let id = create(&engine, &folder);
    engine.send(id, "one".into()).unwrap();
    let first = status(&mut updates, |status| !status.permissions.is_empty()).await;
    engine.send(id, "two".into()).unwrap();
    let first = first.permissions[0].id;
    engine.answer(id, first, "yes".into()).unwrap();
    let second = status(&mut updates, |status| {
        status.permissions.iter().any(|asked| asked.id != first)
    })
    .await;
    assert!(second.running);
    engine
        .answer(id, second.permissions[0].id, "yes".into())
        .unwrap();
    status(&mut updates, |status| !status.running).await;
}

#[tokio::test]
async fn stop_works_while_a_question_waits() {
    let folder = folder("question-stop");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "question".into()).unwrap();
    status(&mut updates, |status| !status.questions.is_empty()).await;
    engine.stop(id).await.unwrap();
    let status = engine.open(id).unwrap().status;
    assert!(!status.live && !status.running && status.questions.is_empty());
}

#[tokio::test]
async fn images_are_saved_and_refused_by_agents_without_support() {
    let folder = folder("image");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    let image = semper_core::Image {
        mime: "image/png".into(),
        data: "AAAA".into(),
        name: None,
    };
    let message = semper_core::Outgoing {
        images: vec![image.clone()],
        ..Default::default()
    };
    engine.send(id, message).unwrap();
    status(&mut updates, |status| status.live && !status.running).await;
    let entries = engine.open(id).unwrap().entries;
    assert_eq!(entries[0].images, [image]);
    assert_eq!(notices(&entries), ["failed"]);
}

#[tokio::test]
async fn progress_is_kept_and_a_finished_plan_leaves_with_the_next_message() {
    let folder = folder("progress");
    let (first, mut updates) = engine(&folder);
    let id = create(&first, &folder);
    first.send(id, "plan".into()).unwrap();
    status(&mut updates, |status| status.live && !status.running).await;
    first.stop(id).await.unwrap();
    drop(first);

    let (second, mut updates) = engine(&folder);
    let progress = second.open(id).unwrap().progress;
    // The list of the tool came last. A task given up is not in it.
    assert_eq!(progress.tasks.len(), 1);
    assert_eq!(progress.tasks[0].text, "Listed");
    let usage = progress.usage.unwrap();
    assert_eq!((usage.used, usage.cost.unwrap().amount), (50, 0.25));
    let spent = || second.store().spent(0).unwrap()[0].amount;
    assert_eq!(spent(), 0.25);
    let entries = second.open(id).unwrap().entries;
    assert!(entries.iter().all(|entry| entry.kind != EntryKind::Tool));
    approve(&second, &mut updates, id).await;
    let progress = second.open(id).unwrap().progress;
    assert!(progress.tasks.is_empty() && progress.usage.is_some());
    // The agent tells the whole cost again: it is not paid twice.
    second.send(id, "plan".into()).unwrap();
    status(&mut updates, |status| status.live && !status.running).await;
    assert_eq!(spent(), 0.25);
}

#[tokio::test]
async fn the_user_title_wins_over_the_one_of_the_agent() {
    let folder = folder("title");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    let title = || engine.store().conversation(id).unwrap().title;
    engine.send(id, "plan".into()).unwrap();
    status(&mut updates, |status| status.live && !status.running).await;
    assert_eq!(title(), "About plan");
    engine.rename(id, " Mine ").unwrap();
    engine.send(id, "plan".into()).unwrap();
    status(&mut updates, |status| status.running).await;
    status(&mut updates, |status| status.live && !status.running).await;
    assert_eq!(title(), "Mine");
}

#[tokio::test]
async fn archiving_and_deleting_close_the_agent() {
    let folder = folder("archive");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    let other = create(&engine, &folder);
    approve(&engine, &mut updates, id).await;
    engine.archive(id, true).await.unwrap();
    assert!(!engine.open(id).unwrap().status.live);
    assert!(engine.store().conversation(id).unwrap().archived);
    approve(&engine, &mut updates, id).await;
    assert!(!engine.store().conversation(id).unwrap().archived);

    assert_eq!(engine.store().search("WRITE").unwrap()[0].conversation, id);
    engine.delete(id, false).await.unwrap();
    assert!(engine.open(id).is_err());
    assert!(engine.store().entries(id).unwrap().is_empty());
    let left = engine.store().conversations().unwrap();
    assert_eq!(left.iter().map(|item| item.id).collect::<Vec<_>>(), [other]);
}

#[tokio::test]
async fn a_plan_to_approve_is_not_an_ordinary_action() {
    let folder = folder("approve-plan");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "leave planning".into()).unwrap();
    let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
    assert_eq!(asked.permissions[0].plan.as_deref(), Some("# Plan"));
}

#[tokio::test]
async fn every_change_since_a_message_can_be_undone() {
    let folder = folder("changes");
    std::fs::write(folder.join("mine.txt"), "mine").unwrap();
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    assert!(engine.changes(id, false).await.unwrap().is_none());
    approve(&engine, &mut updates, id).await;
    approve(&engine, &mut updates, id).await;

    let paths = |since: &ChangesSince| -> Vec<String> {
        let files = since.folders[0].files.iter();
        files.map(|file| file.path.clone()).collect()
    };
    // The conversation says it too.
    let entries = engine.open(id).unwrap().entries;
    let told = entries
        .iter()
        .find(|entry| entry.kind == EntryKind::Changes);
    let told: TurnChanges = serde_json::from_str(&told.unwrap().text).unwrap();
    assert!(
        told.files
            .iter()
            .any(|file| file.path.ends_with("/out.txt"))
    );
    assert!(
        !told
            .files
            .iter()
            .any(|file| file.path.ends_with("/mine.txt"))
    );
    // The fake agent writes the same things again: nothing new.
    let latest = engine.changes(id, true).await.unwrap().unwrap();
    assert!(paths(&latest).is_empty());
    let all = engine.changes(id, false).await.unwrap().unwrap();
    assert!(all.seq < latest.seq);
    let changed = paths(&all);
    assert!(changed.contains(&"out.txt".into()) && !changed.contains(&"mine.txt".into()));

    let restore = async |target: &str, seen: &str, redo| {
        let part = PutBack {
            folder: folder.to_string_lossy().into(),
            target: target.into(),
            seen: seen.into(),
            paths: vec!["out.txt".into()],
            lines: None,
        };
        engine.restore(id, vec![part], redo).await
    };
    let (from, to) = (&all.folders[0].from, &all.folders[0].to);
    engine.send(id, "write".into()).unwrap();
    let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
    let refused = restore(from, to, false).await;
    assert_eq!(refused.unwrap_err().to_string(), "busy");
    engine
        .answer(id, asked.permissions[0].id, "no".into())
        .unwrap();
    status(&mut updates, |status| !status.running).await;

    let next = restore(from, to, false).await.unwrap().remove(0);
    assert!(!folder.join("out.txt").exists());
    assert_eq!(notices(&engine.open(id).unwrap().entries), ["restored"]);
    restore(&next.target, &next.seen, true).await.unwrap();
    assert_eq!(
        notices(&engine.open(id).unwrap().entries),
        ["restored", "redone"]
    );
    assert!(folder.join("out.txt").exists());

    let snapshots = data(&folder).join("snapshots");
    assert_eq!(std::fs::read_dir(&snapshots).unwrap().count(), 1);
    engine.delete(id, false).await.unwrap();
    assert_eq!(std::fs::read_dir(&snapshots).unwrap().count(), 0);
}

#[derive(Default)]
struct TestTools(OnceLock<Weak<Engine>>);

impl Toolbox for TestTools {
    fn name(&self) -> &str {
        "test"
    }

    fn instructions(&self) -> &str {
        ""
    }

    fn list(&self) -> serde_json::Value {
        serde_json::json!([{ "name": "launch", "inputSchema": { "type": "object" } }])
    }

    fn call(&self, conversation: i64, tool: String, arguments: serde_json::Value) -> Answer {
        let engine = self.0.get().and_then(Weak::upgrade);
        Box::pin(async move {
            let Some(engine) = engine.filter(|_| tool == "launch") else {
                anyhow::bail!("unknown tool {tool}");
            };
            if engine.ask(conversation, "npm start", arguments).await {
                Ok(vec![Content::Text("started".into())])
            } else {
                anyhow::bail!("refused")
            }
        })
    }
}

#[tokio::test]
async fn a_project_has_several_folders() {
    let folder = folder("several");
    let other = folder.join("..").join("semper-several-other");
    let _ = std::fs::remove_dir_all(&other);
    std::fs::create_dir_all(&other).unwrap();
    let other = other.canonicalize().unwrap();
    // As the user would name it.
    let other = PathBuf::from(other.to_str().unwrap().trim_start_matches(r"\\?\"));
    std::fs::write(folder.join("folders"), "").unwrap();
    std::fs::write(folder.join("prompts"), "").unwrap();
    let (main, second) = (folder.to_str().unwrap(), other.to_str().unwrap());
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    approve(&engine, &mut updates, id).await;
    assert!(!other.join("out.txt").exists());

    let refused = |project: &str, folder: &str| {
        let refused = engine.add_folder(project, folder);
        refused.unwrap_err().to_string()
    };
    assert_eq!(refused(main, second), "untrusted");
    engine.store().trust(second).unwrap();
    std::fs::create_dir_all(folder.join("inside")).unwrap();
    let inside = folder.join("inside");
    assert_eq!(refused(main, inside.to_str().unwrap()), "overlap");
    engine.add_folder(main, second).unwrap();
    assert_eq!(refused(main, second), "overlap");
    let conversation = engine.store().conversation(id).unwrap();
    assert_eq!(conversation.folders, [second]);
    let file = other.join("out.txt").to_string_lossy().replace('\\', "/");
    assert_eq!(conversation.folder_of(&file), second);
    assert_eq!(conversation.folder_of("out.txt"), main);
    let mine = other.join("mine.txt").to_string_lossy().replace('\\', "/");
    let place = Path::new(conversation.folder_of(&mine));
    semper_core::write_file(place, &mine, "x", None).unwrap();
    let elsewhere = data(&folder).join("no.txt");
    let elsewhere = elsewhere.to_str().unwrap();
    let place = Path::new(conversation.folder_of(elsewhere));
    assert!(semper_core::write_file(place, elsewhere, "x", None).is_err());

    // The agent that runs gets it with the next message, and forgets nothing.
    approve(&engine, &mut updates, id).await;
    assert!(folder.join("resumed.txt").exists());
    assert!(other.join("out.txt").exists());
    let told = std::fs::read_to_string(folder.join("system.txt")).unwrap();
    assert!(told.contains("several folders"));
    assert!(notices(&engine.open(id).unwrap().entries).is_empty());

    let latest = engine.changes(id, true).await.unwrap().unwrap();
    assert_eq!(latest.folders.len(), 2);
    let all = engine.changes(id, false).await.unwrap().unwrap();
    assert!(all.seq < latest.seq);
    assert_eq!(all.folders[1].files[0].path, "out.txt");
    let change = &all.folders[1].files[0];
    let diff = engine.diff(id, second, change).await.unwrap();
    assert_eq!(diff.new, "hello");
    assert!(engine.diff(id, "C:/Windows", change).await.is_err());

    let parts = || -> Vec<PutBack> {
        all.folders
            .iter()
            .map(|part| PutBack {
                folder: part.folder.clone(),
                target: part.from.clone(),
                seen: part.to.clone(),
                paths: vec!["out.txt".into()],
                lines: None,
            })
            .collect()
    };
    // One that changed since keeps the others as they are.
    std::fs::write(other.join("out.txt"), "mine").unwrap();
    let error = engine.restore(id, parts(), false).await.unwrap_err();
    assert_eq!(error.to_string(), "changed");
    assert!(folder.join("out.txt").exists());
    std::fs::write(other.join("out.txt"), "hello").unwrap();
    let undo = engine.restore(id, parts(), false).await.unwrap();
    assert!(!folder.join("out.txt").exists() && !other.join("out.txt").exists());
    engine.restore(id, undo, true).await.unwrap();
    assert!(folder.join("out.txt").exists() && other.join("out.txt").exists());

    // Without trust, it leaves the project, and no file goes.
    engine.trust(second, false).await.unwrap();
    assert!(engine.store().conversation(id).unwrap().folders.is_empty());
    assert!(other.join("out.txt").exists());

    engine.store().trust(second).unwrap();
    engine.add_folder(main, second).unwrap();
    std::fs::remove_file(folder.join("folders")).unwrap();
    approve(&engine, &mut updates, id).await;
    assert_eq!(
        notices(&engine.open(id).unwrap().entries),
        ["restored", "redone", "stopped", "one_folder"]
    );
    engine.remove_folder(main, second).unwrap();
    assert!(engine.store().conversation(id).unwrap().folders.is_empty());
    engine.delete(id, false).await.unwrap();
}

#[tokio::test]
async fn the_agent_uses_tools_the_user_approves() {
    let folder = folder("tools");
    let (engine, mut updates) = engine(&folder);
    let tools = Arc::new(TestTools::default());
    let program = env!("CARGO_BIN_EXE_fake-agent").into();
    let engine = Arc::new(engine.with_tools(tools.clone(), program));
    tools.0.set(Arc::downgrade(&engine)).unwrap();
    let id = create(&engine, &folder);
    let result = || std::fs::read_to_string(folder.join("tools.txt")).unwrap();

    for (choice, expected) in [("no", "refused"), ("always", "started")] {
        engine.send(id, "use tools".into()).unwrap();
        let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
        assert_eq!(asked.permissions[0].title, "npm start");
        engine
            .answer(id, asked.permissions[0].id, choice.into())
            .unwrap();
        status(&mut updates, |status| !status.running).await;
        assert!(result().contains(expected), "{}", result());
    }
    // Allowed for good, but only this exact action, in this conversation.
    engine.send(id, "use tools".into()).unwrap();
    let done = status(&mut updates, |status| {
        !status.running || !status.permissions.is_empty()
    });
    assert!(done.await.permissions.is_empty());
    engine.stop(id).await.unwrap();
    assert!(
        !engine
            .ask(id, "npm start", serde_json::json!({ "a": 2 }))
            .await
    );
}

/// As its session opens, directly or with the tools, but never twice. Then with
/// a message, only when they changed.
#[tokio::test]
async fn every_agent_gets_the_rules_of_the_user() {
    for direct in [true, false] {
        let folder = folder(&format!("rules-{direct}"));
        if direct {
            std::fs::write(folder.join("prompts"), "").unwrap();
        }
        let (engine, mut updates) = engine(&folder);
        let tools = Arc::new(TestTools::default());
        let program = env!("CARGO_BIN_EXE_fake-agent").into();
        let brain = Brain::new(data(&folder).join("brain"));
        let engine = Arc::new(engine.with_tools(tools.clone(), program).with_brain(brain));
        tools.0.set(Arc::downgrade(&engine)).unwrap();
        let id = create(&engine, &folder);
        let brain = engine.brain().unwrap();
        let file = brain.rules_file().unwrap();
        brain.set_memory("fake", false).unwrap();

        let read = |name| std::fs::read_to_string(folder.join(name)).unwrap();
        // What went with the text of the message.
        let note = || {
            let blocks: Vec<serde_json::Value> = serde_json::from_str(&read("prompt.txt")).unwrap();
            blocks.get(1).map(|block| block["text"].to_string())
        };
        // The rules, whether the agent starts again, and whether it needs a note.
        let steps = [
            ("One.", true, false),
            ("One.", false, false),
            ("Two.", false, true),
            ("Two.", false, false),
            ("Three.", true, true),
            ("Three.", true, false),
            ("", false, true),
            ("", true, false),
        ];
        for (index, (rules, starts, noted)) in steps.into_iter().enumerate() {
            std::fs::write(&file, rules).unwrap();
            if starts {
                engine.stop(id).await.unwrap();
            }
            engine.send(id, "use tools".into()).unwrap();
            let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
            engine
                .answer(id, asked.permissions[0].id, "no".into())
                .unwrap();
            status(&mut updates, |status| !status.running).await;
            let note = note();
            assert_eq!(note.is_some(), noted, "step {index}");
            assert!(note.is_none_or(|note| note.contains(rules)));
            if starts {
                let (system, instructions) = (read("system.txt"), read("instructions.txt"));
                if rules.is_empty() {
                    // Only where the rules of a project go, and what the tools say of themselves.
                    let how = "SEMPER, the application that runs you, lets the user";
                    if direct {
                        assert!(system.contains(&format!("\"text\":\"{how}")), "{system}");
                        assert!(system.ends_with("you must load it first.\"}]}"), "{system}");
                    } else {
                        assert_eq!(system, "null");
                        assert!(instructions.starts_with(how), "{instructions}");
                    }
                    assert!(instructions.contains("When the user asks for a diagram"));
                } else {
                    assert_eq!(system.contains(rules), direct, "{system}");
                    assert_eq!(instructions.contains(rules), !direct, "{instructions}");
                }
            }
        }

        // A command stays alone, and going back makes sure the agent knows.
        std::fs::write(&file, "Four.").unwrap();
        for (text, noted) in [("/hello", false), ("hello", true), ("again", false)] {
            engine.send(id, text.into()).unwrap();
            let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
            engine
                .answer(id, asked.permissions[0].id, "no".into())
                .unwrap();
            status(&mut updates, |status| !status.running).await;
            assert_eq!(note().is_some(), noted, "{text}");
        }
        let entries = engine.open(id).unwrap().entries;
        let last = entries.iter().rfind(|entry| entry.kind == EntryKind::User);
        engine.rewind(id, last.unwrap().seq, vec![]).await.unwrap();
        engine.send(id, "plan".into()).unwrap();
        status(&mut updates, |status| status.running).await;
        status(&mut updates, |status| !status.running).await;
        assert!(note().is_some());
    }
}

#[tokio::test]
async fn an_agent_explains_a_project_with_lines_that_exist() {
    let folder = folder("explain");
    std::fs::create_dir_all(folder.join("src")).unwrap();
    std::fs::write(folder.join("src/a.rs"), "fn a() {}\nfn b() {}\n").unwrap();
    std::fs::write(folder.join("src/b.rs"), "fn c() {}\n").unwrap();
    let (engine, mut updates) = engine(&folder);
    let program = env!("CARGO_BIN_EXE_fake-agent").into();
    let engine = engine.with_tools(Arc::new(TestTools::default()), program);
    let chat = create(&engine, &folder);
    let id = engine.create_explaining(chat, None, "Page").unwrap().id;
    let answer = || std::fs::read_to_string(folder.join("tools.txt")).unwrap();
    let explain = |part: &str, source: &str| {
        let folder_of = if part == "src" { "./src/" } else { "../" };
        let arguments = serde_json::json!({
            "purpose": "It tests.",
            "purpose_sources": [source],
            "diagram": {
                "title": "The whole",
                "lanes": [{ "name": "You", "kind": "person" }, { "name": "Code", "kind": "code" }],
                "blocks": [
                    { "id": "you", "lane": "You", "title": "You", "detail": "", "text": "Runs it." },
                    {
                        "id": "code", "lane": "Code", "title": "Code", "detail": "", "text": "It runs.",
                        "sources": ["src/b.rs:1"], "parts": [part],
                    },
                ],
                "links": [{ "from": "you", "to": "code", "kind": "main" }],
            },
            "example": {
                "title": "It is used",
                "actors": [{ "name": "You", "kind": "person" }, { "name": "Code", "kind": "code" }],
                "steps": [
                    { "from": "You", "to": "Code", "title": "Ask", "kind": "main", "text": "They ask." },
                    {
                        "from": "Code", "to": "You", "title": "Answer", "kind": "answer", "text": "It answers.",
                        "sources": [source.replace("a.rs", "b.rs").replace(":2", ":1")],
                    },
                ],
            },
            "start": [{ "command": "cargo run", "folder": folder_of, "does": "Runs it.", "sources": ["src/a.rs:1"] }],
        });
        format!("call project_explain {arguments}")
    };

    // One mistake, and nothing is kept.
    engine
        .send(id, (&*explain("lib", "src/a.rs:9")).into())
        .unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(answer().contains("lib is not a part"), "{}", answer());
    assert!(answer().contains("the file has 2 lines"), "{}", answer());
    assert!(answer().contains("In the example: "), "{}", answer());
    assert!(answer().contains("../: no such folder") || answer().contains("..: no such folder"));
    assert!(engine.project(id).unwrap().explanation.is_none());

    engine.send(id, "call project_parts {}".into()).unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(
        answer().contains("- src: 2 files, 3 lines of code"),
        "{}",
        answer()
    );

    engine
        .send(id, (&*explain("src", "src/a.rs:2")).into())
        .unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(answer().contains("The user sees it"), "{}", answer());
    std::fs::write(
        folder.join("src/a.rs"),
        "// New\nfn a() {}\nfn b(x: u8) {}\n",
    )
    .unwrap();
    let project = engine.project(id).unwrap();
    assert_eq!(project.code, [vec![], vec!["fn c() {}".to_string()]]);
    assert_eq!(
        project.example_code,
        [vec![], vec!["fn c() {}".to_string()]]
    );
    let explained = project.explanation.unwrap();
    assert_eq!(explained.example.unwrap().exchanges.len(), 2);
    assert!(explained.purpose.sources[0].stale);
    assert_eq!(explained.diagram.blocks[1].parts, ["src"]);
    assert_eq!(explained.start[0].folder, "src");
    assert_eq!(
        (
            explained.start[0].sources[0].line,
            explained.start[0].sources[0].stale
        ),
        (2, false)
    );

    // Inside the block.
    assert!(engine.layer(id, &["code".into()]).unwrap().detail.is_none());
    assert!(engine.layer(id, &["you".into()]).unwrap().parts.is_empty());
    engine
        .send(id, "call project_parts {\"block\": \"code\"}".into())
        .unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(answer().contains("- src/b.rs: 1 lines"), "{}", answer());
    assert!(answer().contains("- you: You, uses it."), "{}", answer());
    let detail = |file: &str, from: &str| {
        let block = |id: &str, file: &str| {
            serde_json::json!({
                "id": id, "lane": "Code", "title": id, "detail": "", "text": "It works.",
                "icon": "gear", "sources": [format!("{file}:1")], "parts": [file],
            })
        };
        let arguments = serde_json::json!({
            "block": "code",
            "diagram": {
                "title": "Code",
                "lanes": [{ "name": "Code", "kind": "code" }],
                "blocks": [block("a", "src/a.rs"), block("b", file)],
                "links": [
                    { "from": from, "to": "a", "kind": "main" },
                    { "from": "a", "to": "b", "kind": "side" },
                ],
            },
        });
        format!("call project_detail {arguments}")
    };
    std::fs::write(folder.join("other.rs"), "fn d() {}\n").unwrap();
    engine.send(id, (&*detail("other.rs", "b")).into()).unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(
        answer().contains("other.rs is not a file of this block"),
        "{}",
        answer()
    );
    assert!(answer().contains("how is it used?"), "{}", answer());
    engine
        .send(id, (&*detail("src/b.rs", "you")).into())
        .unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(answer().contains("The user sees it"), "{}", answer());
    let layer = engine.layer(id, &["code".into()]).unwrap();
    assert_eq!(layer.trail[0].title, "Code");
    let diagram = layer.detail.unwrap().view.diagram;
    let lanes: Vec<_> = diagram.lanes.iter().map(|lane| &*lane.name).collect();
    assert_eq!(lanes, ["You", "Code"]);
    let blocks = diagram.blocks.iter();
    let blocks: Vec<_> = blocks.map(|b| (&*b.id, b.lane, b.around)).collect();
    assert_eq!(blocks, [("you", 0, true), ("a", 1, false), ("b", 1, false)]);
    assert!(engine.layer(id, &["code".into(), "gone".into()]).is_err());

    std::fs::remove_file(folder.join("other.rs")).unwrap();
    // Told again, the page has other blocks: nothing is known of their inside.
    engine
        .send(id, (&*explain("src", "src/a.rs:2")).into())
        .unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(engine.layer(id, &["code".into()]).unwrap().detail.is_none());
}

#[tokio::test]
async fn an_agent_draws_in_the_conversation() {
    let folder = folder("draw");
    std::fs::write(folder.join("a.rs"), "fn a() {}\nfn b() {}\n").unwrap();
    let (engine, mut updates) = engine(&folder);
    let program = env!("CARGO_BIN_EXE_fake-agent").into();
    let engine = engine.with_tools(Arc::new(TestTools::default()), program);
    let id = create(&engine, &folder);
    let answer = || std::fs::read_to_string(folder.join("tools.txt")).unwrap();
    let draw = |source: &str| {
        let block = |id: &str| {
            serde_json::json!({
                "id": id, "lane": "App", "title": id, "detail": "", "text": "It works.",
                "icon": "gear", "sources": [source],
            })
        };
        let arguments = serde_json::json!({
            "title": "How it works",
            "lanes": [{ "name": "App", "kind": "code" }],
            "blocks": [block("one"), block("two")],
            "links": [{ "from": "one", "to": "two", "label": "", "kind": "main" }],
        });
        format!("call diagram_show {arguments}")
    };
    let drawn = || {
        let entries = engine.open(id).unwrap().entries;
        let drawn = entries.iter().find(|e| e.kind == EntryKind::Diagram);
        drawn.map(|entry| entry.seq)
    };

    engine.send(id, (&*draw("a.rs:3")).into()).unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(answer().contains("the file has 2 lines"), "{}", answer());
    assert_eq!(drawn(), None);

    engine.send(id, (&*draw("a.rs:2")).into()).unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(answer().contains("The user sees it"), "{}", answer());
    let view = engine.diagram(id, drawn().unwrap()).unwrap();
    assert_eq!(view.diagram.title, "How it works");
    assert_eq!(view.code[0], ["fn b() {}"]);
    assert!(engine.diagram(id, 1).is_err());
}

/// The last report that a conversation got from another one.
fn heard(engine: &Engine, id: i64) -> Vec<(Child, i64)> {
    let entries = engine.store().entries(id).unwrap();
    let children = entries.iter().filter(|it| it.kind == EntryKind::Child);
    children
        .map(|it| (serde_json::from_str(&it.text).unwrap(), it.seq))
        .collect()
}

#[tokio::test]
async fn a_conversation_opened_from_another_reports_there() {
    let folder = folder("child");
    std::fs::write(folder.join("prompts"), "").unwrap();
    let (engine, mut updates) = engine(&folder);
    let program = env!("CARGO_BIN_EXE_fake-agent").into();
    let engine = engine.with_tools(Arc::new(TestTools::default()), program);
    let read = |name| std::fs::read_to_string(folder.join(name)).unwrap();
    let propose = |brief: &str| {
        let arguments = serde_json::json!({ "title": "Second bug", "brief": brief, "copy": false });
        format!("call conversation_propose {arguments}")
    };
    let id = create(&engine, &folder);

    // The user refuses: nothing began.
    engine.send(id, (&*propose("say no")).into()).unwrap();
    let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
    let first = asked.permissions[0].child.clone().unwrap();
    assert_eq!((&*first.agent, first.apart), ("fake", false));
    engine
        .answer(id, asked.permissions[0].id, "no".into())
        .unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(read("tools.txt").contains("did not open"));
    assert_eq!(engine.store().conversations().unwrap().len(), 1);

    // Opened, with a brief that the user changed.
    engine.send(id, (&*propose("say later")).into()).unwrap();
    let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
    let mut draft = *asked.permissions[0].child.clone().unwrap();
    draft.brief = "say It is fixed".into();
    let permission = asked.permissions[0].id;
    let child = engine
        .open_child(id, permission, draft.clone(), Default::default())
        .await
        .unwrap();
    assert!(child.child && child.origin == Some(id) && child.title == "Second bug");
    let until = async |done: &dyn Fn() -> bool| {
        timeout(Duration::from_secs(10), async {
            while !done() {
                tokio::time::sleep(Duration::from_millis(20)).await;
            }
        })
        .await
        .expect("it never came");
    };
    until(&|| {
        engine.send_reports().unwrap();
        folder.join("heard.txt").exists()
    })
    .await;
    assert!(read("tools.txt").contains("changed the brief"));
    assert!(
        engine
            .open_child(id, permission, draft, Default::default())
            .await
            .is_err()
    );
    let told = read("heard.txt");
    assert!(told.contains("It is fixed") && told.contains("not of the user"));
    let known = heard(&engine, id);
    assert_eq!(known.len(), 2);
    assert!(known[0].0.report.is_none());
    let report = known[1].0.report.clone().unwrap();
    assert_eq!((&*report.text, report.ended), ("It is fixed", None));
    until(&|| !engine.open(id).unwrap().status.running).await;

    // Its agent opens no other one.
    engine.send(child.id, (&*propose("say no")).into()).unwrap();
    until(&|| read("tools.txt").contains("unknown tool")).await;
    until(&|| !engine.open(child.id).unwrap().status.running).await;
    assert!(read("system.txt").contains("opened from another one"));

    // What the user asked there goes with their next message, and wakes nobody.
    engine.send(child.id, "say Fixed better".into()).unwrap();
    until(&|| {
        let said = engine.store().entries(child.id).unwrap();
        said.iter().any(|entry| entry.text == "Fixed better")
            && !engine.open(child.id).unwrap().status.running
    })
    .await;
    engine.send_reports().unwrap();
    assert_eq!(heard(&engine, id).len(), 2);
    engine.send(id, "say thanks".into()).unwrap();
    until(&|| heard(&engine, id).len() == 3).await;
    until(&|| !engine.open(id).unwrap().status.running).await;
    assert!(read("prompt.txt").contains("Fixed better"));
    engine.send(id, "say bye".into()).unwrap();
    until(&|| read("prompt.txt").contains("say bye")).await;
    assert!(!read("prompt.txt").contains("Fixed better"));

    // It stays when the conversation it comes from goes.
    engine.delete(id, false).await.unwrap();
    let left = engine.store().conversation(child.id).unwrap();
    assert_eq!(left.origin, None);
    engine.stop(child.id).await.unwrap();
}

#[tokio::test]
async fn an_agent_writes_to_any_conversation_that_the_user_allows() {
    let folder = folder("exchange");
    std::fs::write(folder.join("prompts"), "").unwrap();
    let (engine, mut updates) = engine(&folder);
    let program = env!("CARGO_BIN_EXE_fake-agent").into();
    let engine = engine.with_tools(Arc::new(TestTools::default()), program);
    let read = |name| std::fs::read_to_string(folder.join(name)).unwrap_or_default();
    let until = async |done: &dyn Fn() -> bool| {
        timeout(Duration::from_secs(10), async {
            while !done() {
                tokio::time::sleep(Duration::from_millis(20)).await;
            }
        })
        .await
        .expect("it never came");
    };
    let rests = |id: i64| !engine.open(id).unwrap().status.running;
    let from_agents = |id: i64| {
        let entries = engine.store().entries(id).unwrap();
        let sent = entries.into_iter().filter(|it| it.kind == EntryKind::User);
        let sent = sent.filter_map(|it| Some((it.text, it.code?)));
        sent.collect::<Vec<_>>()
    };
    let id = create(&engine, &folder);
    let other = create(&engine, &folder);
    engine.rename(other, "Paint the boat").unwrap();
    let call = |name: &str, text: &str| {
        let arguments = serde_json::json!({ "conversation": name, "message": text });
        format!("call conversation_write {arguments}")
    };

    // The user refuses: nobody gets it.
    engine.send(id, (&*call("boat", "say no")).into()).unwrap();
    let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
    let letter = asked.permissions[0].letter.clone().unwrap();
    assert_eq!((letter.to, &*letter.message), (Some(other), "say no"));
    engine
        .answer(id, asked.permissions[0].id, "no".into())
        .unwrap();
    until(&|| rests(id)).await;
    assert!(read("tools.txt").contains("did not send"));
    assert!(from_agents(other).is_empty() && heard(&engine, id).is_empty());

    // A name that says nothing: the user chooses, and changes the message.
    engine.send(id, (&*call("car", "say no")).into()).unwrap();
    until(&|| !engine.open(id).unwrap().status.permissions.is_empty()).await;
    let asked = engine.open(id).unwrap().status.permissions[0].clone();
    assert_eq!(asked.letter.unwrap().to, None);
    assert!(engine.send_letter(id, asked.id, id, "say Blue").is_err());
    assert!(engine.send_letter(id, asked.id, other, "/clear").is_err());
    engine.send_letter(id, asked.id, other, "say Blue").unwrap();
    until(&|| !from_agents(other).is_empty() && rests(other) && rests(id)).await;
    assert!(read("tools.txt").contains("changed the message"));
    let code = format!("agent:{id}");
    assert_eq!(from_agents(other), [("say Blue".into(), code.clone())]);

    // What the user asks there next is not a part of the answer.
    engine.send(other, "say Secret".into()).unwrap();
    until(&|| rests(other)).await;
    engine.send_reports().unwrap();
    until(&|| heard(&engine, id).len() == 2 && rests(id)).await;
    let known = heard(&engine, id);
    assert_eq!(known[0].0.sent.as_deref(), Some("say Blue"));
    assert_eq!(known[1].0.report.as_ref().unwrap().text, "Blue");
    assert!(read("heard.txt").contains("not of the user") && !read("heard.txt").contains("Secret"));

    // It goes on without the user, three times in all since they last spoke.
    let mut heard_so_far = 2;
    for text in ["say One", "say Two", "say Three"] {
        engine.send(id, (&*call("boat", text)).into()).unwrap();
        until(&|| read("tools.txt").contains("Sent.") && rests(id)).await;
        engine.send_due().unwrap();
        until(&|| from_agents(other).iter().any(|it| it.0 == text) && rests(other)).await;
        engine.send_reports().unwrap();
        heard_so_far += 2;
        until(&|| heard(&engine, id).len() == heard_so_far && rests(id)).await;
    }

    engine.send(id, "call conversation_look {}".into()).unwrap();
    until(&|| read("tools.txt").contains("which you wrote to") && rests(id)).await;

    // It goes with what is deleted.
    engine.delete(other, false).await.unwrap();
    engine.send(id, "call conversation_look {}".into()).unwrap();
    until(&|| read("tools.txt").contains("you wrote to none") && rests(id)).await;
    engine.stop(id).await.unwrap();
}

#[tokio::test]
async fn an_agent_goes_on_with_the_conversation_it_proposed() {
    let folder = folder("child-more");
    std::fs::write(folder.join("prompts"), "").unwrap();
    let (engine, mut updates) = engine(&folder);
    let program = env!("CARGO_BIN_EXE_fake-agent").into();
    let engine = engine.with_tools(Arc::new(TestTools::default()), program);
    let read = |name| std::fs::read_to_string(folder.join(name)).unwrap_or_default();
    let until = async |done: &dyn Fn() -> bool| {
        timeout(Duration::from_secs(10), async {
            while !done() {
                tokio::time::sleep(Duration::from_millis(20)).await;
            }
        })
        .await
        .expect("it never came");
    };
    let rests = |id: i64| !engine.open(id).unwrap().status.running;
    let said = |id: i64, text: &str| {
        let entries = engine.store().entries(id).unwrap();
        let mut said = entries.iter().filter(|it| it.kind == EntryKind::Assistant);
        said.any(|it| it.text == text)
    };
    let id = create(&engine, &folder);
    // What the tool answers to the agent of the first conversation.
    let call = async |tool: &str, arguments: serde_json::Value| {
        let _ = std::fs::remove_file(folder.join("tools.txt"));
        let message = format!("call {tool} {arguments}");
        engine.send(id, (&*message).into()).unwrap();
        until(&|| folder.join("tools.txt").exists() && rests(id)).await;
        read("tools.txt")
    };
    let arguments = serde_json::json!({ "title": "Bug", "brief": "say Done", "copy": true });
    let message = format!("call conversation_propose {arguments}");
    engine.send(id, (&*message).into()).unwrap();
    let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
    // Without Git, there is no copy, and the agent knows it.
    let mut draft = *asked.permissions[0].child.clone().unwrap();
    draft.apart = false;
    let permission = asked.permissions[0].id;
    let child = engine
        .open_child(id, permission, draft, Default::default())
        .await
        .unwrap()
        .id;
    until(&|| said(child, "Done") && rests(child) && rests(id)).await;
    let told = read("tools.txt");
    assert!(told.contains("same folder as you") && told.contains("no separate copy"));
    engine.send_reports().unwrap();
    until(&|| heard(&engine, id).len() == 2 && rests(id)).await;

    let told = call("conversation_look", serde_json::json!({})).await;
    assert!(told.contains(&format!("- {child} ")), "{told}");
    assert!(told.contains("has ended its work"), "{told}");
    let more = |text: &str| serde_json::json!({ "conversation": child, "message": text });
    let told = call("conversation_continue", more("/clear")).await;
    assert!(told.contains("cannot begin with /"), "{told}");
    let other = create(&engine, &folder);
    let wrong = serde_json::json!({ "conversation": other, "message": "say no" });
    let told = call("conversation_continue", wrong).await;
    assert!(told.contains("was opened from this one"), "{told}");

    // It gets the message as the one of an agent, and its answer comes back by itself.
    let told = call("conversation_continue", more("say Better")).await;
    assert!(told.contains("Sent."), "{told}");
    engine.send_due().unwrap();
    until(&|| said(child, "Better") && rests(child)).await;
    let last = |id: i64| {
        let entries = engine.store().entries(id).unwrap();
        let mut sent = entries.into_iter().filter(|it| it.kind == EntryKind::User);
        sent.next_back().unwrap()
    };
    assert_eq!(last(child).text, "say Better");
    assert_eq!(last(child).code.as_deref(), Some("agent"));
    assert!(read("prompt.txt").contains("not the words of the user"));
    engine.send_reports().unwrap();
    until(&|| heard(&engine, id).len() == 3 && rests(id)).await;
    let known = heard(&engine, id);
    assert_eq!(known[2].0.report.as_ref().unwrap().text, "Better");

    // After the user stopped it, only they make it go on.
    engine.send(child, "ask".into()).unwrap();
    until(&|| !engine.open(child).unwrap().status.permissions.is_empty()).await;
    engine.stop(child).await.unwrap();
    let told = call("conversation_continue", more("say again")).await;
    assert!(told.contains("the user stopped it"), "{told}");
    engine.stop(id).await.unwrap();
}

#[tokio::test]
async fn another_agent_begins_in_its_own_mode_or_the_one_the_user_picks() {
    let folder = folder("child-rights");
    let (engine, mut updates) = engine(&folder);
    let program = env!("CARGO_BIN_EXE_fake-agent").into();
    let mut agents = engine.agents();
    // The user made it begin without asking.
    let other = agents.get_mut("other").unwrap();
    other.start = [("$mode".to_string(), "auto".to_string())].into();
    engine.set_agents(agents);
    let engine = engine.with_tools(Arc::new(TestTools::default()), program);
    let id = create(&engine, &folder);
    let open = async |updates: &mut Updates, chosen: BTreeMap<String, String>| {
        let arguments = serde_json::json!({ "title": "Try", "brief": "say hello", "copy": false,
            "agent": "Other" });
        let message = format!("call conversation_propose {arguments}");
        engine.send(id, (&*message).into()).unwrap();
        let asked = status(updates, |status| !status.permissions.is_empty()).await;
        let draft = *asked.permissions[0].child.clone().unwrap();
        assert_eq!(draft.agent, "other");
        let child = engine
            .open_child(id, asked.permissions[0].id, draft, chosen)
            .await
            .unwrap();
        let mode = value(&engine, child.id, "$mode");
        engine.stop(child.id).await.unwrap();
        engine.stop(id).await.unwrap();
        mode
    };
    assert_eq!(open(&mut updates, BTreeMap::new()).await, "auto");
    let ask = [("$mode".to_string(), "ask".to_string())].into();
    assert_eq!(open(&mut updates, ask).await, "ask");
}

#[tokio::test]
async fn agents_share_the_notes_the_user_keeps() {
    let folder = folder("memory");
    std::fs::write(folder.join("prompts"), "").unwrap();
    let (engine, mut updates) = engine(&folder);
    let program = env!("CARGO_BIN_EXE_fake-agent").into();
    let brain = Brain::new(data(&folder).join("brain"));
    let engine = engine
        .with_tools(Arc::new(TestTools::default()), program)
        .with_brain(brain);
    let brain = engine.brain().unwrap();
    let read = |name| std::fs::read_to_string(folder.join(name)).unwrap();
    let call = |tool: &str, arguments: serde_json::Value| format!("call {tool} {arguments}");
    let propose = |title: &str, text: &str| {
        let arguments = serde_json::json!({ "title": title, "text": text, "scope": "project" });
        call("memory_propose", arguments)
    };
    let open = call("memory_read", serde_json::json!({ "title": "use PNPM" }));

    let id = create(&engine, &folder);
    engine
        .send(id, (&*propose("Use npm", "It is there.")).into())
        .unwrap();
    let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
    let note = asked.permissions[0].note.clone().unwrap();
    assert!(note.replaces.is_none());
    assert_eq!(note.draft.project.as_deref(), folder.to_str());
    // An answer alone keeps nothing.
    engine
        .answer(id, asked.permissions[0].id, "yes".into())
        .unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(read("tools.txt").contains("refused this note"));
    assert!(brain.notes().unwrap().is_empty());
    assert!(
        engine
            .keep_note(id, asked.permissions[0].id, &note.draft)
            .is_err()
    );
    // Nor is the user asked twice.
    engine
        .send(id, (&*propose("use NPM", "Really.")).into())
        .unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(read("tools.txt").contains("already refused"));

    // Kept, as the user changed it.
    engine
        .send(id, (&*propose("Use yarn", "Faster.")).into())
        .unwrap();
    let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
    let mut draft = asked.permissions[0].note.clone().unwrap().draft;
    draft.title = "Use pnpm".into();
    engine
        .keep_note(id, asked.permissions[0].id, &draft)
        .unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(read("tools.txt").contains("changed this note"));
    // Its agent knows already.
    engine.send(id, (&*open).into()).unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(read("tools.txt").contains("Faster."));
    assert!(!read("prompt.txt").contains("[SEMPER]"));

    // Another conversation is told the title, then of what changes.
    let other = create(&engine, &folder);
    engine
        .send(other, (&*propose("Use pnpm", "Much faster.")).into())
        .unwrap();
    let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
    assert!(read("system.txt").contains("- Use pnpm"));
    assert!(!read("system.txt").contains("Faster."));
    let note = asked.permissions[0].note.clone().unwrap();
    assert_eq!(note.replaces.unwrap().draft.text, "Faster.");
    engine
        .keep_note(other, asked.permissions[0].id, &note.draft)
        .unwrap();
    status(&mut updates, |status| !status.running).await;
    let notes = brain.notes().unwrap();
    assert_eq!((notes.len(), &*notes[0].draft.text), (1, "Much faster."));

    let general = Draft {
        title: "Tabs".into(),
        text: "Not spaces.".into(),
        project: None,
    };
    brain.save_note(None, &general).unwrap();
    engine.send(id, (&*open).into()).unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(read("prompt.txt").contains("- Tabs"));
    brain.set_memory("fake", false).unwrap();
    engine.send(id, (&*open).into()).unwrap();
    status(&mut updates, |status| !status.running).await;
    assert!(read("tools.txt").contains("turned the memory off"));
    assert!(read("prompt.txt").contains("holds nothing for you"));
    engine.stop(id).await.unwrap();
    engine.stop(other).await.unwrap();
}

#[tokio::test]
async fn sites_open_to_the_agent_one_by_one() {
    let folder = folder("sites");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    // No agent, nobody to ask for.
    assert!(!engine.ask_site(id, "a.com", Access::Read).await.unwrap());

    engine.send(id, "steer".into()).unwrap();
    status(&mut updates, |status| status.running).await;
    let mut last = 0;
    let mut asked = async |answers: &str, access| {
        let ask = engine.ask_site(id, "a.com", access);
        let same = engine.ask_site(id, "a.com", access);
        let answer = async {
            // Not one that was already answered.
            let status = status(&mut updates, |status| {
                status.permissions.iter().any(|new| new.id > last)
            })
            .await;
            let [permission] = &status.permissions[..] else {
                panic!("asked twice")
            };
            assert_eq!(permission.site.as_ref().unwrap().access, access);
            last = permission.id;
            let count = permission.choices.len();
            engine.answer(id, permission.id, answers.into()).unwrap();
            count
        };
        let (first, second, count) = tokio::join!(ask, same, answer);
        assert_eq!(first.unwrap(), second.unwrap());
        (engine.site_access(id, "a.com").unwrap(), count)
    };
    assert_eq!(asked("no", Access::Read).await, (None, 3));
    assert_eq!(asked("always", Access::Read).await, (Some(Access::Read), 3));
    // Acting cannot be allowed for good.
    assert_eq!(asked("always", Access::Act).await, (Some(Access::Read), 2));
    assert_eq!(asked("once", Access::Act).await, (Some(Access::Act), 2));

    // Reading was allowed everywhere, acting only here.
    assert_eq!(
        engine.site_access(id + 1, "a.com").unwrap(),
        Some(Access::Read)
    );
    assert_eq!(engine.site_access(id, "b.com").unwrap(), None);
    engine.forget_site("a.com").unwrap();
    assert_eq!(engine.site_access(id, "a.com").unwrap(), None);
    engine.stop(id).await.unwrap();
}

#[tokio::test]
async fn a_separate_copy_follows_the_conversation() {
    let folder = folder("apart");
    let git = |args: &[&str]| {
        let done = std::process::Command::new("git")
            .args(["-c", "user.name=t", "-c", "user.email=t@example.com"])
            .args(args)
            .current_dir(&folder)
            .output()
            .unwrap();
        assert!(done.status.success(), "{done:?}");
    };
    let (engine, mut updates) = engine(&folder);
    let project = folder.to_str().unwrap();
    engine.store().trust(project).unwrap();
    git(&["init", "-q"]);
    assert!(engine.create_apart(project, "fake", None).await.is_err());
    assert!(engine.store().conversations().unwrap().is_empty());

    git(&["commit", "-qm", "first", "--allow-empty"]);
    // The home page wants a conversation meanwhile: not that one, which nobody wrote in yet.
    let (made, other) = tokio::join!(
        engine.create_apart(project, "fake", None),
        engine.begin(project, "fake", false, None, Default::default()),
    );
    let (made, other) = (made.unwrap(), other.unwrap());
    assert_ne!(made.id, other.id);
    engine.delete(other.id, false).await.unwrap();
    let (id, work) = (made.id, PathBuf::from(&made.folder));
    assert_eq!(made.copy.unwrap().project, project);
    // Nothing in it yet: archiving removes it, a message brings it back.
    engine.archive(id, true).await.unwrap();
    assert!(!work.exists());
    approve(&engine, &mut updates, id).await;
    assert!(work.join("out.txt").exists());
    assert!(!folder.join("out.txt").exists());

    engine.archive(id, true).await.unwrap();
    assert!(work.join("out.txt").exists());
    assert!(engine.unsaved(id).await.unwrap().files > 0);
    let refused = engine.delete(id, false).await.unwrap_err();
    assert_eq!(refused.to_string(), "unsaved");
    engine.delete(id, true).await.unwrap();
    assert!(!work.exists());
    assert!(engine.store().conversations().unwrap().is_empty());
}

#[tokio::test]
async fn a_separate_copy_has_every_folder_of_the_project() {
    let folder = folder("apart-several");
    let beside = |name: &str| {
        let other = folder.with_file_name(format!("semper-apart-several-{name}"));
        let _ = std::fs::remove_dir_all(&other);
        std::fs::create_dir_all(&other).unwrap();
        std::fs::write(other.join("a.txt"), "one\n").unwrap();
        other
    };
    let (api, docs) = (beside("api"), beside("docs"));
    let git = |folder: &Path, args: &[&str]| {
        let done = std::process::Command::new("git")
            .args(["-c", "user.name=t", "-c", "user.email=t@example.com"])
            .args(args)
            .current_dir(folder)
            .output()
            .unwrap();
        assert!(done.status.success(), "{done:?}");
    };
    std::fs::write(folder.join("folders"), "").unwrap();
    std::fs::write(folder.join("prompts"), "").unwrap();
    for folder in [&folder, &api] {
        git(folder, &["init", "-q"]);
        git(folder, &["add", "."]);
        git(folder, &["commit", "-qm", "first"]);
    }
    let (engine, mut updates) = engine(&folder);
    let [main, second, third] = [&folder, &api, &docs].map(|path| path.to_str().unwrap());
    for folder in [main, second, third] {
        engine.store().trust(folder).unwrap();
    }
    engine.add_folder(main, second).unwrap();
    engine.add_folder(main, third).unwrap();

    let made = engine.create_apart(main, "fake", None).await.unwrap();
    let (id, work) = (made.id, PathBuf::from(&made.folder));
    let copy = PathBuf::from(&made.folders[0]);
    assert_eq!(made.copy.unwrap().worktrees.len(), 2);
    assert_eq!(copy, work.with_file_name("semper-apart-several-api"));
    // No Git there: it is the folder itself.
    assert_eq!(made.folders[1], third);

    approve(&engine, &mut updates, id).await;
    assert!(work.join("out.txt").exists() && copy.join("out.txt").exists());
    assert!(!folder.join("out.txt").exists() && !api.join("out.txt").exists());
    let told = std::fs::read_to_string(work.join("system.txt")).unwrap();
    assert!(told.contains("commit in each one"));
    assert!(told.contains("is not a copy"));

    git(&copy, &["add", "."]);
    git(&copy, &["commit", "-qm", "work"]);
    let plans = engine.merge_plan(id).await.unwrap();
    assert_eq!((plans[0].commits, plans[1].commits), (0, 1));
    let agreed: Vec<_> = plans.into_iter().map(|plan| (plan.from, plan.to)).collect();
    engine.merge(id, &agreed).await.unwrap();
    assert!(api.join("out.txt").exists());

    // Taking its trust back takes the copy too.
    engine.trust(second, false).await.unwrap();
    assert_eq!(engine.store().conversation(id).unwrap().folders, [third]);
    engine.delete(id, true).await.unwrap();
    assert!(!work.exists() && !copy.exists() && docs.join("a.txt").exists());
}

#[tokio::test]
async fn the_limits_of_an_account_are_shared_by_its_conversations() {
    let folder = folder("limits");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.wake(id).unwrap();
    let mut seen = Vec::new();
    timeout(Duration::from_secs(10), async {
        while seen.len() < 2 {
            if let Update::Limits { agent, limits } = updates.recv().await.unwrap() {
                assert_eq!((agent.as_str(), limits.len()), ("fake", 2));
                assert_eq!(limits[1].status.as_deref(), Some("exceeded"));
                seen.push(limits[0].percent.unwrap());
                engine.send(id, "plan".into()).unwrap();
            }
        }
    })
    .await
    .unwrap();
    assert_eq!(seen, [40.0, 90.0]);
    assert_eq!(engine.limits()["fake"][0].percent, Some(90.0));
    engine.stop(id).await.unwrap();
    drop(engine);
    let (engine, _updates) = self::engine(&folder);
    assert_eq!(engine.limits()["fake"][0].percent, Some(90.0));
}

#[tokio::test]
async fn the_user_arranges_the_list_and_takes_trust_back() {
    let folder = folder("arrange");
    let (first, _updates) = engine(&folder);
    let id = create(&first, &folder);
    first.arrange(id, true, " Site ").unwrap();
    first.rename(id, "kept").unwrap();
    drop(first);
    let (second, _updates) = engine(&folder);
    let item = second.store().conversations().unwrap().remove(0);
    assert_eq!((item.pinned, item.group.as_str()), (true, "Site"));

    let trusted = second.store().trusted_folders().unwrap();
    assert_eq!(trusted.len(), 1);
    second.store().distrust(&trusted[0]).unwrap();
    assert!(second.create(folder.to_str().unwrap(), "fake").is_err());
    // An older conversation does not start its agent either.
    let untrusted = |result: anyhow::Result<()>| result.unwrap_err().to_string() == "untrusted";
    assert!(untrusted(second.wake(id)));
    assert!(untrusted(second.send(id, "hello".into())));
    // A refused message does not come back by itself.
    let (third, _updates) = engine(&folder);
    assert!(third.store().later(id).unwrap().is_empty());
    drop(third);
    assert!(untrusted(second.set(id, "mode".into(), "ask".into())));
    assert!(untrusted(
        second.duplicate(id, None, "copy").await.map(|_| ())
    ));
    assert!(!folder.join("out.txt").exists());
    second.store().trust(folder.to_str().unwrap()).unwrap();
    second.wake(id).unwrap();
}

#[tokio::test]
async fn a_conversation_goes_back_and_is_duplicated() {
    let folder = folder("branch");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    approve(&engine, &mut updates, id).await;
    std::fs::write(folder.join("mine.txt"), "before").unwrap();
    approve(&engine, &mut updates, id).await;
    approve(&engine, &mut updates, id).await;
    let messages = |id| -> Vec<i64> {
        let entries = engine.open(id).unwrap().entries.into_iter();
        entries
            .filter(|entry| entry.kind == EntryKind::User)
            .map(|entry| entry.seq)
            .collect()
    };
    let forked = || std::fs::read_to_string(data(&folder).join("forked")).unwrap();
    let sent = messages(id);
    assert_eq!(sent.len(), 3);

    // All of it, in the mode where the agent begins.
    choose(&engine, id, "$mode", "auto").await;
    let copy = engine.duplicate(id, None, "Copy").await.unwrap();
    assert_eq!((copy.title.as_str(), forked().as_str()), ("Copy", "all"));
    assert_eq!(messages(copy.id), sent);
    assert_eq!(value(&engine, copy.id, "$mode"), "ask");

    // The same text three times: the second one is meant.
    let copy = engine.duplicate(id, Some(sent[1]), "Half").await.unwrap();
    assert_eq!(forked(), "c1");
    assert_eq!(messages(copy.id), sent[..1]);
    assert_eq!(messages(id), sent);

    // Back to the third, with a file.
    std::fs::write(folder.join("mine.txt"), "after").unwrap();
    let mut since = engine.changes_from(id, sent[2]).await.unwrap().unwrap();
    let changes = since.folders.remove(0);
    let files = PutBack {
        folder: changes.folder,
        target: changes.from,
        seen: changes.to,
        paths: vec!["mine.txt".into()],
        lines: None,
    };
    engine.rewind(id, sent[2], vec![files]).await.unwrap();
    assert_eq!(forked(), "c2");
    assert_eq!(messages(id), sent[..2]);
    assert_eq!(
        std::fs::read_to_string(folder.join("mine.txt")).unwrap(),
        "before"
    );
    // The agent continues the copy that ends there.
    approve(&engine, &mut updates, id).await;
    assert_eq!(
        std::fs::read_to_string(folder.join("resumed.txt")).unwrap(),
        "s2"
    );
    assert_eq!(messages(id).len(), 3);
    // It may give that copy another name.
    engine.send(id, "plan".into()).unwrap();
    status(&mut updates, |status| !status.running).await;
    assert_eq!(engine.store().conversation(id).unwrap().title, "write");

    // A message the agent never got makes the place uncertain: nothing changes.
    std::fs::write(data(&folder).join("history"), r#"["write"]"#).unwrap();
    let before = engine.open(id).unwrap().entries;
    let error = engine.rewind(id, sent[1], vec![]).await.unwrap_err();
    assert_eq!(error.to_string(), "no_point");
    assert_eq!(engine.open(id).unwrap().entries, before);

    // Before the first message, there is nothing to remember.
    engine.rewind(id, sent[0], vec![]).await.unwrap();
    assert!(engine.open(id).unwrap().entries.is_empty());
    assert_eq!(engine.store().conversation(id).unwrap().session, None);
}

#[tokio::test]
async fn an_agent_that_does_nothing_is_stopped_and_goes_on_later() {
    let folder = folder("rest");
    let (engine, mut updates) = engine(&folder);
    let engine = engine.with_rest(Duration::from_millis(300));
    let id = create(&engine, &folder);

    // Not while it waits for the user.
    engine.send(id, "write".into()).unwrap();
    let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
    tokio::time::sleep(Duration::from_millis(900)).await;
    assert!(engine.open(id).unwrap().status.live);
    engine
        .answer(id, asked.permissions[0].id, "yes".into())
        .unwrap();

    status(&mut updates, |status| !status.live && !status.running).await;
    let kinds = |engine: &Engine| {
        let entries = engine.open(id).unwrap().entries;
        entries
            .iter()
            .filter(|it| it.kind == EntryKind::Notice)
            .count()
    };
    assert_eq!(kinds(&engine), 0);

    // The same session, and nothing to tell.
    assert!(!folder.join("resumed.txt").exists());
    engine.send(id, "plan".into()).unwrap();
    assert!(settled(&mut updates).await.live);
    assert!(folder.join("resumed.txt").exists());
    assert_eq!(kinds(&engine), 0);
    engine.stop(id).await.unwrap();
}

#[tokio::test]
async fn an_update_waits_for_the_agent_and_a_new_message_waits_for_the_update() {
    let folder = folder("update");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    // Its own program, that takes a moment to update itself.
    let version = folder.join("version.txt");
    let program = folder.join("program.cmd");
    std::fs::write(&version, "a 1.9.0").unwrap();
    let text = "@if %1==--version (type \"%~dp0version.txt\" & exit /b)\r\n\
        @ping -n 3 127.0.0.1 >nul\r\n@if %2==1.10.0 echo a %2>\"%~dp0version.txt\"\r\n";
    std::fs::write(&program, text).unwrap();
    let mut agents = engine.agents();
    let fake = agents.get_mut("fake").unwrap();
    fake.program_variable = Some("ITS_PROGRAM".into());
    fake.env
        .insert("ITS_PROGRAM".into(), program.to_string_lossy().into());
    fake.update = Some(UpdateHints {
        package: "none".into(),
        args: vec!["update".into(), "#".into()],
    });
    engine.set_agents(agents);
    let told = || std::fs::read_to_string(&version).unwrap();

    engine.send(id, "write".into()).unwrap();
    let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
    let engine = Arc::new(engine);
    let other = engine.clone();
    let update = tokio::spawn(async move { other.update("fake", "1.10.0").await });
    tokio::time::sleep(Duration::from_secs(3)).await;
    assert!(!update.is_finished() && engine.open(id).unwrap().status.live);
    assert!(told().contains("1.9.0"));

    engine
        .answer(id, asked.permissions[0].id, "yes".into())
        .unwrap();
    status(&mut updates, |status| !status.live && !status.running).await;
    tokio::time::sleep(Duration::from_secs(1)).await;
    engine.send(id, "plan".into()).unwrap();
    status(&mut updates, |status| status.live).await;
    assert!(told().contains("1.10.0"));
    timeout(Duration::from_secs(20), update)
        .await
        .unwrap()
        .unwrap()
        .unwrap();
    // It is the same conversation.
    assert!(folder.join("resumed.txt").exists());
    engine.stop(id).await.unwrap();

    // Nothing changed: that is told.
    let error = engine.update("fake", "3.0.0").await.unwrap_err();
    assert_eq!(error.to_string(), "fake: update_failed");
}

#[tokio::test]
async fn an_agent_with_work_left_or_planned_is_not_stopped() {
    let folder = folder("planned");
    let (engine, mut updates) = engine(&folder);
    let engine = engine.with_rest(Duration::from_millis(300));
    // The fake agent says "ping" for the command it leaves running.
    for planned in [true, false] {
        let mut agents = engine.agents();
        let fake = agents.get_mut("fake").unwrap();
        fake.background.later.retain(|_| planned);
        engine.set_agents(agents);
        let id = create(&engine, &folder);
        engine.send(id, "detach".into()).unwrap();
        status(&mut updates, |status| {
            !status.running && status.background.len() == 1
        })
        .await;
        tokio::time::sleep(Duration::from_millis(900)).await;
        assert!(engine.open(id).unwrap().status.live);
        engine.stop_work(id, "d1").unwrap();
        status(&mut updates, |status| {
            status.background[0].state == WorkState::Stopped
        })
        .await;
        tokio::time::sleep(Duration::from_millis(1500)).await;
        let now = engine.open(id).unwrap().status;
        assert_eq!(now.live, planned);
        assert_eq!(now.background.len(), 1);
        engine.stop(id).await.unwrap();
    }
}

#[tokio::test]
async fn background_work_is_followed_and_stopped_one_by_one() {
    let folder = folder("background");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "delegate".into()).unwrap();
    let after = status(&mut updates, |status| {
        !status.running && status.background.len() == 2 && !status.permissions.is_empty()
    })
    .await;
    // The turn is over, and the other agent still waits for an answer.
    let asked = &after.permissions[0];
    assert_eq!(asked.agent.as_deref(), Some("Helper"));
    engine.answer(id, asked.id, "yes".into()).unwrap();
    assert_eq!(written(folder.join("child-outcome.txt")).await, "yes");

    let work = |kind| {
        let status = engine.open(id).unwrap().status;
        status
            .background
            .into_iter()
            .find(|w| w.kind == kind)
            .unwrap()
    };
    let helper = work(WorkKind::Agent);
    assert_eq!((&*helper.id, &*helper.step), ("c1", "Look around"));
    assert_eq!(
        engine.work_output(id, "c1").unwrap(),
        "> Look around\n\nFound it"
    );
    // What it says is not said by the agent of the conversation.
    let entries = engine.open(id).unwrap().entries;
    let said: Vec<_> = entries
        .iter()
        .filter(|e| e.kind == EntryKind::Assistant)
        .map(|e| &*e.text)
        .collect();
    assert_eq!(said, ["one message", "one message"]);

    // Files cannot be put back while it may change them.
    let error = engine.rewind(id, 1, vec![]).await.unwrap_err();
    assert_eq!(error.to_string(), "busy");
    engine.stop_work(id, "c1").unwrap();
    status(&mut updates, |status| {
        status.background[0].state == WorkState::Stopped
    })
    .await;
    let entries = engine.open(id).unwrap().entries;
    let tool = entries.iter().find_map(|e| e.tool.as_ref()).unwrap();
    assert_eq!(
        (&*tool.title, &*tool.status, &*tool.output),
        ("Helper", "interrupted", "Found it")
    );

    // The command goes on, through several looks.
    tokio::time::sleep(Duration::from_millis(2500)).await;
    assert_eq!(work(WorkKind::Command).state, WorkState::Running);
    assert!(engine.work_output(id, "b1").unwrap().contains("127.0.0.1"));
    engine.stop_work(id, "b1").unwrap();
    status(&mut updates, |status| {
        status.background[1].state == WorkState::Stopped
    })
    .await;
    let ping = std::fs::read_to_string(folder.join("child.txt")).unwrap();
    assert!(!is_running(&ping));
    // The agent itself is still there.
    assert!(engine.open(id).unwrap().status.live);

    // One that ends by itself is noticed.
    engine.send(id, "delegate".into()).unwrap();
    status(&mut updates, |status| {
        !status.running && status.background.len() == 2
    })
    .await;
    let ping = std::fs::read_to_string(folder.join("child.txt")).unwrap();
    let killed = std::process::Command::new("taskkill")
        .args(["/F", "/PID", &ping])
        .output();
    assert!(killed.unwrap().status.success());
    status(&mut updates, |status| {
        status
            .background
            .iter()
            .any(|w| w.kind == WorkKind::Command && w.state == WorkState::Ended)
    })
    .await;
    engine.stop(id).await.unwrap();
    assert!(engine.open(id).unwrap().status.background.is_empty());
}

#[tokio::test]
async fn a_pdf_is_sent_as_a_document() {
    let folder = folder("pdf");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    let pdf = semper_core::Image {
        mime: "application/pdf".into(),
        data: "JVBERg==".into(),
        name: Some("mon rapport.pdf".into()),
    };
    let message = semper_core::Outgoing {
        text: "plan".into(),
        images: vec![pdf.clone()],
        files: vec![],
        ..Default::default()
    };
    engine.send(id, message).unwrap();
    status(&mut updates, |status| !status.running).await;
    let sent = std::fs::read_to_string(folder.join("prompt.txt")).unwrap();
    let sent: serde_json::Value = serde_json::from_str(&sent).unwrap();
    assert_eq!(sent[1]["type"], "resource");
    assert_eq!(sent[1]["resource"]["blob"], "JVBERg==");
    assert_eq!(sent[1]["resource"]["mimeType"], "application/pdf");
    assert_eq!(engine.open(id).unwrap().entries[0].images, [pdf]);
}

fn is_running(process: &str) -> bool {
    let list = std::process::Command::new("tasklist")
        .args(["/NH", "/FI", &format!("PID eq {process}")])
        .output()
        .unwrap();
    String::from_utf8_lossy(&list.stdout).contains(process)
}

#[tokio::test]
async fn a_command_is_followed_by_the_process_the_agent_tells() {
    let folder = folder("detached");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    engine.send(id, "detach".into()).unwrap();
    status(&mut updates, |status| {
        !status.running && status.background.len() == 1
    })
    .await;
    tokio::time::sleep(Duration::from_millis(2500)).await;
    let state = || engine.open(id).unwrap().status.background[0].state;
    assert_eq!(state(), WorkState::Running);
    assert_eq!(engine.work_output(id, "d1").unwrap(), "so far");
    let ping = std::fs::read_to_string(folder.join("child.txt")).unwrap();
    engine.stop_work(id, "d1").unwrap();
    status(&mut updates, |status| {
        status.background[0].state == WorkState::Stopped
    })
    .await;
    assert!(!is_running(&ping));
    assert!(engine.open(id).unwrap().status.live);

    engine.send(id, "detach".into()).unwrap();
    status(&mut updates, |status| {
        !status.running && status.background.len() == 1
    })
    .await;
    let ping = std::fs::read_to_string(folder.join("child.txt")).unwrap();
    let killed = std::process::Command::new("taskkill")
        .args(["/F", "/PID", &ping])
        .output()
        .unwrap();
    assert!(killed.status.success());
    status(&mut updates, |status| {
        status.background[0].state == WorkState::Ended
    })
    .await;
}

#[tokio::test]
async fn an_agent_that_crashed_starts_again() {
    let folder = folder("crash");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    for (index, text) in ["crash", "leave"].into_iter().enumerate() {
        engine.send(id, text.into()).unwrap();
        status(&mut updates, |status| status.live).await;
        status(&mut updates, |status| !status.live).await;
        approve(&engine, &mut updates, id).await;
        // Said once, however it went.
        let entries = engine.open(id).unwrap().entries;
        let notices = entries.iter().filter(|e| e.kind == EntryKind::Notice);
        let codes: Vec<_> = notices.map(|e| e.code.as_deref().unwrap()).collect();
        assert_eq!(codes, vec!["failed"; index + 1], "{text}");
    }
}

#[tokio::test]
async fn another_agent_goes_on_when_the_credit_is_gone() {
    let folder = folder("handover");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    let prompt = || std::fs::read_to_string(folder.join("prompt.txt")).unwrap();

    approve(&engine, &mut updates, id).await;
    assert!(!prompt().contains("[SEMPER]"), "{}", prompt());
    engine.send(id, "spend".into()).unwrap();
    settled(&mut updates).await;
    let last = engine.open(id).unwrap().entries.pop().unwrap();
    assert_eq!(
        (last.code.as_deref(), &*last.text),
        (Some("quota"), "Nothing left")
    );

    let choices = BTreeMap::from([("model".to_string(), "big".to_string())]);
    assert!(engine.hand_over(id, "fake", choices.clone()).await.is_err());
    // It begins in the mode that the user chose for it.
    engine.look("other").await.unwrap();
    let mut agents = engine.agents();
    agents.get_mut("other").unwrap().start = [("$mode".to_string(), "ask".to_string())].into();
    engine.set_agents(agents);
    engine.hand_over(id, "other", choices).await.unwrap();
    assert_eq!(value(&engine, id, "$mode"), "ask");
    while updates.try_recv().is_ok() {}
    assert_eq!(engine.store().conversation(id).unwrap().agent, "other");

    // It gets the past once, and not as its own message.
    approve(&engine, &mut updates, id).await;
    let told = prompt();
    assert!(
        told.contains("<conversation>") && told.contains("User: spend"),
        "{told}"
    );
    let opened = engine.open(id).unwrap();
    assert!(!notices(&opened.entries).contains(&"context_lost"));
    let model = opened
        .setup
        .settings
        .iter()
        .find(|s| s.id == "model")
        .unwrap();
    assert_eq!(model.value, "big");
    approve(&engine, &mut updates, id).await;
    assert!(!prompt().contains("<conversation>"), "{}", prompt());

    // The title stays, whatever the new agent says.
    engine.send(id, "plan".into()).unwrap();
    settled(&mut updates).await;
    assert_eq!(engine.store().conversation(id).unwrap().title, "write");

    // Going back to before it came: a new session, with the text of the rest.
    let second = opened
        .entries
        .iter()
        .filter(|e| e.kind == EntryKind::User)
        .nth(1)
        .unwrap();
    engine.rewind(id, second.seq, vec![]).await.unwrap();
    while updates.try_recv().is_ok() {}
    approve(&engine, &mut updates, id).await;
    let told = prompt();
    assert!(
        told.contains("<conversation>") && !told.contains("User: spend"),
        "{told}"
    );
}

/// The servers of the user go to the agent, and one that does not work does not close the conversation.
#[tokio::test]
async fn a_broken_server_does_not_close_the_conversation() {
    let folder = folder("servers");
    let (engine, mut updates) = engine(&folder);
    let brain = Brain::new(data(&folder).join("brain"));
    let broken = ConnectorDraft {
        name: "broken".into(),
        reach: Reach::Program {
            command: "cmd".into(),
            args: vec!["/c".into(), "exit".into()],
        },
        secrets: Default::default(),
        account: false,
    };
    brain.save_connector(&broken, false).unwrap();
    let engine = Arc::new(engine.with_brain(brain));
    let id = create(&engine, &folder);
    engine.send(id, "write".into()).unwrap();
    status(&mut updates, |status| status.live).await;
    let given = std::fs::read_to_string(folder.join("servers.txt")).unwrap();
    assert_eq!(given, "[]");
    let told = engine
        .open(id)
        .unwrap()
        .entries
        .into_iter()
        .any(|entry| entry.kind == EntryKind::Notice && entry.text == "broken");
    assert!(told);
    engine.stop(id).await.unwrap();
}

#[tokio::test]
async fn an_artifact_outlives_its_conversation() {
    let folder = folder("artifacts");
    let (engine, mut updates) = engine(&folder);
    let tools = Arc::new(TestTools::default());
    let program = env!("CARGO_BIN_EXE_fake-agent").into();
    let looks = Arc::new(Mutex::new(Vec::new()));
    let seen = looks.clone();
    let look: Look = Arc::new(move |id, version, _| {
        seen.lock().unwrap().push((id, version));
        Box::pin(async { anyhow::bail!("no screen") })
    });
    let engine = engine
        .with_tools(tools.clone(), program)
        .with_artifacts(data(&folder).join("artifacts"), Some(look));
    let engine = Arc::new(engine);
    tools.0.set(Arc::downgrade(&engine)).unwrap();
    let id = create(&engine, &folder);
    let page = r#"{"title":"Sales","kind":"page","content":"<p>1</p>"}"#;
    engine
        .send(id, (&*format!("call artifact_show {page}")).into())
        .unwrap();
    status(&mut updates, |status| status.live && !status.running).await;
    let entries = engine.open(id).unwrap().entries;
    let told = entries
        .iter()
        .any(|entry| entry.kind == EntryKind::Artifact);
    assert!(told);
    assert_eq!(engine.made_artifacts(id).unwrap().len(), 1);
    assert_eq!(*looks.lock().unwrap(), [(1, 1)]);
    {
        let all = engine.artifacts().unwrap().all().unwrap();
        assert_eq!(all[0].conversation, Some(id));
        // Corrected in the same answer: the same card. Asked for by the user: another one.
        let cards = || {
            let entries = engine.open(id).unwrap().entries.into_iter();
            let cards = entries.filter(|entry| entry.kind == EntryKind::Artifact);
            let read =
                |entry: Entry| serde_json::from_str::<serde_json::Value>(&entry.text).unwrap();
            cards
                .map(read)
                .map(|card| (card["version"].as_i64(), card["label"].as_i64()))
                .collect::<Vec<_>>()
        };
        let edit =
            |number| format!(r#"call artifact_edit {{"artifact":1,"content":"<p>{number}</p>"}}"#);
        let two = format!("{}\n{}", edit(2), edit(3));
        engine.send(id, (&*two).into()).unwrap();
        settled(&mut updates).await;
        assert_eq!(cards(), [(Some(1), Some(1)), (Some(3), Some(2))]);
        looks.lock().unwrap().truncate(1);
        // In the chat it is small, and the answer waits: not looked at.
        let page = page.replace("}", r#","where":"chat"}"#);
        engine
            .send(id, (&*format!("call artifact_show {page}")).into())
            .unwrap();
        settled(&mut updates).await;
        assert_eq!(looks.lock().unwrap().len(), 1);
    }
    engine.delete(id, true).await.unwrap();
    {
        let id = create(&engine, &folder);
        assert_eq!(engine.made_artifacts(id).unwrap()[0].title, "Sales");
        // The library has it too, and knows that its conversation is gone.
        let all = engine.artifacts().unwrap().all().unwrap();
        assert_eq!(all.len(), 1);
        assert_eq!(
            (&*all[0].artifact.title, all[0].conversation),
            ("Sales", None)
        );
    }
}

#[tokio::test]
async fn a_conversation_without_a_project_has_its_own_folder() {
    let project = folder("loose");
    let (engine, _updates) = engine(&project);
    let make = |words: &str| engine.loose_folder(words).unwrap();
    let begin = async |folder: &str| {
        let begun = engine.begin(folder, "fake", false, None, BTreeMap::new());
        begun.await.unwrap()
    };
    let words = "Explique-moi : c'est quoi <la> récursivité, avec un exemple simple ?";
    let (first, second) = (make(words), make(words));
    let name = "Explique-moi c'est quoi la";
    assert!(first.ends_with(name), "{first}");
    assert!(second.ends_with(&format!("{name} 2")), "{second}");
    for odd in ["", "???", "con", "aux ."] {
        assert!(Path::new(&make(odd)).is_dir());
    }

    // It works without a question, and is not one of the projects.
    let one = begin(&first).await;
    let two = begin(&second).await;
    assert!(one.loose && two.loose);
    assert_eq!(engine.projects_folder().unwrap(), None);
    let trusted = || engine.store().trusted_folders().unwrap().len();
    let before = trusted();

    // Turned into a project, it stays where it is, with its conversation.
    engine.make_project(one.id).unwrap();
    let now = engine.store().conversation(one.id).unwrap();
    assert_eq!((now.loose, now.folder), (false, first.clone()));
    assert_eq!(trusted(), before + 1);
    assert!(engine.projects_folder().unwrap().is_some());
    engine.delete(one.id, false).await.unwrap();
    assert!(Path::new(&first).is_dir());

    // An empty folder goes with its conversation. What was made in one stays.
    engine.delete(two.id, false).await.unwrap();
    assert!(!Path::new(&second).exists());
    assert!(!engine.store().is_trusted(&second).unwrap());
    let third = make(words);
    let three = begin(&third).await;
    std::fs::write(Path::new(&third).join("notes.md"), "mine").unwrap();
    engine.delete(three.id, false).await.unwrap();
    assert!(Path::new(&third).join("notes.md").is_file());
}

#[tokio::test]
async fn messages_follow_each_other_until_one_is_not_answered() {
    let folder = folder("later");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    let said = |engine: &Engine| -> Vec<String> {
        let entries = engine.open(id).unwrap().entries;
        let users = entries.into_iter().filter(|e| e.kind == EntryKind::User);
        users.map(|e| e.text).collect()
    };
    let left = |engine: &Engine| engine.open(id).unwrap().later;

    engine.send(id, "write".into()).unwrap();
    let asked = status(&mut updates, |status| !status.permissions.is_empty()).await;
    for text in ["plan", "spend", "plan again"] {
        engine.send_later(id, &text.into(), None).unwrap();
    }
    assert_eq!((said(&engine).len(), left(&engine).len()), (1, 3));
    engine
        .answer(id, asked.permissions[0].id, "yes".into())
        .unwrap();
    // It never looks finished in between.
    status(&mut updates, |status| !status.running).await;
    assert_eq!(said(&engine), ["write", "plan", "spend"]);
    // The account has nothing left: the rest waits.
    let rest = left(&engine);
    assert_eq!(rest.len(), 1);
    assert!(engine.remove_later(id, rest[0].id).unwrap());
    assert!(!engine.remove_later(id, rest[0].id).unwrap());

    // The agent had just finished: it goes at once.
    engine.send_later(id, &"plan".into(), None).unwrap();
    settled(&mut updates).await;
    assert_eq!((said(&engine).len(), left(&engine).len()), (4, 0));

    // To stop is to stop.
    engine.send(id, "hang".into()).unwrap();
    engine.send_later(id, &"plan".into(), None).unwrap();
    engine.stop(id).await.unwrap();
    tokio::time::sleep(Duration::from_millis(300)).await;
    assert_eq!((said(&engine).len(), left(&engine).len()), (5, 1));
}

#[tokio::test]
async fn a_message_goes_at_its_time() {
    let folder = folder("due");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    let times = |engine: &Engine| -> Vec<bool> {
        let later = engine.open(id).unwrap().later;
        later.iter().map(|later| later.at.is_some()).collect()
    };
    let far = Some(i64::MAX);

    engine.send_later(id, &"plan".into(), far).unwrap();
    engine.send_later(id, &"plan".into(), far).unwrap();
    assert_eq!(times(&engine), [true]);
    engine.send_due().unwrap();
    assert_eq!(times(&engine), [true]);
    // The user goes on without waiting.
    engine.send(id, "plan".into()).unwrap();
    assert!(times(&engine).is_empty());
    settled(&mut updates).await;

    engine.send_later(id, &"plan".into(), Some(1)).unwrap();
    engine.send_due().unwrap();
    settled(&mut updates).await;
    assert!(times(&engine).is_empty());

    // Its time came while the app was closed: nothing starts by itself.
    engine.send_later(id, &"plan".into(), Some(1)).unwrap();
    engine.stop(id).await.unwrap();
    drop(engine);
    let (engine, _updates) = self::engine(&folder);
    assert_eq!(times(&engine), [false]);
    engine.send_due().unwrap();
    assert_eq!(times(&engine), [false]);
}

#[tokio::test]
async fn the_user_goes_on_with_a_conversation_from_elsewhere() {
    let folder = folder("elsewhere");
    let (engine, mut updates) = engine(&folder);
    let place = folder.to_str().unwrap();
    // This agent cannot tell.
    let _ = create(&engine, &folder);
    assert_eq!(engine.elsewhere("fake", place).await.unwrap(), None);

    with_account(&engine, &folder, "me");
    std::fs::write(folder.join("only-load"), "").unwrap();
    let all = engine.elsewhere("fake", place).await.unwrap().unwrap();
    let titles: Vec<_> = all.iter().map(|one| &*one.title).collect();
    assert_eq!(titles, ["First", "Second"]);

    let taken = engine.take_up("fake", place, all[0].clone()).await.unwrap();
    assert_eq!(
        (&*taken.title, taken.updated_at),
        ("First", 1_767_323_045_000)
    );
    let said = |id| {
        let entries = engine.store().entries(id).unwrap().into_iter();
        let words =
            entries.map(|one| (one.kind, one.text, one.tool.map(|tool| tool.status), one.at));
        words.collect::<Vec<_>>()
    };
    let before = said(taken.id);
    let expected = [
        (
            EntryKind::User,
            "Do it\n[a.rs](<C:/a.rs>)".into(),
            None,
            None,
        ),
        (EntryKind::Assistant, "On it.".into(), None, None),
        (
            EntryKind::Tool,
            String::new(),
            Some("completed".into()),
            None,
        ),
        (EntryKind::Assistant, "Done".into(), None, None),
    ];
    assert_eq!(before, expected);
    // It is here now.
    let left = engine.elsewhere("fake", place).await.unwrap().unwrap();
    assert_eq!(left.len(), 1);
    let twice = engine.take_up("fake", place, all[0].clone()).await;
    assert_eq!(twice.unwrap_err().to_string(), "elsewhere_known");

    // It goes on in the same session, and what the agent tells again is not said twice.
    engine.send(taken.id, "plan".into()).unwrap();
    settled(&mut updates).await;
    let loaded = std::fs::read_to_string(folder.join("loaded.txt")).unwrap();
    assert_eq!(loaded, "xx");
    let after = said(taken.id);
    assert_eq!(after[..4], expected);
    assert_eq!((after[4].0, &*after[4].1), (EntryKind::User, "plan"));
    assert!(!after.iter().any(|one| one.0 == EntryKind::Notice));
}

#[tokio::test]
async fn what_the_user_deletes_goes_from_the_agent_too() {
    let folder = folder("erased");
    let (engine, mut updates) = engine(&folder);
    let id = create(&engine, &folder);
    let erased = data(&folder).join("erased.txt");
    engine.send(id, "plan".into()).unwrap();
    settled(&mut updates).await;
    let first = engine.store().conversation(id).unwrap().session.unwrap();

    // The agent goes on in another session: the one before is still of this conversation.
    engine.store().set_session(id, "later").unwrap();
    with_account(&engine, &folder, "me");
    engine.erase().await.unwrap();
    assert!(!erased.exists());
    let place = folder.to_str().unwrap();
    let from = |session: &str| Elsewhere {
        session: session.into(),
        title: String::new(),
        at: None,
    };
    let known = engine.take_up("fake", place, from(&first)).await;
    assert_eq!(known.unwrap_err().to_string(), "elsewhere_known");

    // An agent that is not there is asked another time.
    engine.delete(id, false).await.unwrap();
    let agents = engine.agents();
    engine.set_agents(Default::default());
    engine.erase().await.unwrap();
    assert!(!erased.exists());
    engine.set_agents(agents);
    engine.erase().await.unwrap();
    let said = std::fs::read_to_string(&erased).unwrap();
    let mut said: Vec<_> = said.split_whitespace().collect();
    said.sort();
    let mut both = [&*first, "later"];
    both.sort();
    assert_eq!(said, both);

    // Once is enough.
    std::fs::remove_file(&erased).unwrap();
    engine.erase().await.unwrap();
    assert!(!erased.exists());
}
