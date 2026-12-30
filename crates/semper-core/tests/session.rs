#![cfg(windows)]

use std::collections::BTreeMap;
use std::{
    path::{Path, PathBuf},
    time::Duration,
};

use semper_core::{AgentConfig, BackgroundHints, ChoiceKind, Event, Session, TaskHints};
use tokio::{sync::mpsc, time::timeout};

fn config() -> AgentConfig {
    AgentConfig {
        brand: None,
        name: "fake".into(),
        command: env!("CARGO_BIN_EXE_fake-agent").into(),
        args: vec![],
        env: Default::default(),
        env_remove: vec![],
        meta: Default::default(),
        background: BackgroundHints {
            output: Some("/test/output".into()),
            output_after: Some("Output: ".into()),
            process: Some("/pid".into()),
            later: vec![],
        },
        tasks: Some(TaskHints {
            tool: "todo".into(),
            list: "/todos".into(),
        }),
        tells_cost: true,
        offers_choices: false,
        skills: None,
        ..Default::default()
    }
}

/// The mode where it asks before it acts.
fn ask() -> BTreeMap<String, String> {
    [("$mode".to_string(), "ask".to_string())].into()
}

fn folder(name: &str) -> PathBuf {
    let path = Path::new(env!("CARGO_TARGET_TMPDIR")).join(name);
    let _ = std::fs::remove_dir_all(&path);
    std::fs::create_dir_all(&path).unwrap();
    path
}

async fn next(events: &mut mpsc::UnboundedReceiver<Event>) -> Event {
    loop {
        let event = timeout(Duration::from_secs(10), events.recv())
            .await
            .expect("no event")
            .expect("closed");
        if !matches!(event, Event::TurnStarted | Event::Limits(_)) {
            return event;
        }
    }
}

fn alive(pid: &str) -> bool {
    let output = std::process::Command::new("tasklist")
        .args(["/NH", "/FO", "CSV", "/FI", &format!("PID eq {pid}")])
        .output()
        .unwrap();
    String::from_utf8_lossy(&output.stdout).contains(&format!("\"{pid}\""))
}

async fn answer(name: &str, kind: ChoiceKind) -> PathBuf {
    let folder = folder(name);
    let (tx, mut events) = mpsc::unbounded_channel();
    let session = Session::start(&config(), &folder, None, ask(), tx)
        .await
        .unwrap();
    session.prompt("write").unwrap();
    let Event::Permission {
        choices,
        reply,
        diffs,
        input,
        ..
    } = next(&mut events).await
    else {
        panic!("expected a permission request");
    };
    assert!(!folder.join("out.txt").exists(), "written before approval");
    assert_eq!(diffs[0].new, "hello");
    assert!(input.unwrap().to_string().contains("out.txt"));
    let choice = choices
        .into_iter()
        .find(|choice| choice.kind == kind)
        .unwrap();
    reply.send(choice.id).unwrap();
    let Event::TurnEnded(Ok(reason)) = next(&mut events).await else {
        panic!("turn failed");
    };
    assert_eq!(reason, "end_turn");
    session.stop().await.unwrap();
    folder
}

#[tokio::test]
async fn allowed_action_runs_in_the_chosen_mode() {
    let folder = answer("allow", ChoiceKind::AllowOnce).await;
    assert_eq!(
        std::fs::read_to_string(folder.join("out.txt")).unwrap(),
        "hello"
    );
    assert_eq!(
        std::fs::read_to_string(folder.join("mode.txt")).unwrap(),
        "ask"
    );
}

#[tokio::test]
async fn rejected_action_does_not_run() {
    let folder = answer("reject", ChoiceKind::RejectOnce).await;
    assert!(!folder.join("out.txt").exists());
}

#[tokio::test]
async fn stop_cancels_a_pending_permission() {
    let folder = folder("pending");
    let (tx, mut events) = mpsc::unbounded_channel();
    let session = Session::start(&config(), &folder, None, ask(), tx)
        .await
        .unwrap();
    session.prompt("write").unwrap();
    // Keep `reply` alive: the cancellation itself must answer the agent.
    let Event::Permission { reply, .. } = next(&mut events).await else {
        panic!("expected a permission request");
    };
    session.stop().await.unwrap();
    drop(reply);
    assert_eq!(
        std::fs::read_to_string(folder.join("outcome.txt")).unwrap(),
        "cancelled"
    );
    assert!(!folder.join("out.txt").exists());
}

#[tokio::test]
async fn stop_kills_background_processes_of_a_stuck_agent() {
    let folder = folder("hang");
    let (tx, mut events) = mpsc::unbounded_channel();
    let session = Session::start(&config(), &folder, None, ask(), tx)
        .await
        .unwrap();
    session.prompt("hang").unwrap();
    assert!(matches!(next(&mut events).await, Event::Text(_)));
    let pid = std::fs::read_to_string(folder.join("child.txt")).unwrap();
    assert!(alive(&pid));
    session.stop().await.unwrap();
    assert!(!alive(&pid));
}
