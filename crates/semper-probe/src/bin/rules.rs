//! In which file agents write the rules of a new project: the one that all of them read.
//!
//!   cargo run -p semper-probe --bin rules -- claude=haiku opencode

use std::{collections::BTreeMap, path::Path, sync::Arc, time::Duration};

use anyhow::{Context, Result, ensure};
use semper_core::{
    AgentConfig, BRIDGE, Brain, ChoiceKind, Engine, EntryKind, NoTools, Store, Update, bridge,
};
use tokio::{sync::mpsc, time::timeout};

const LONGEST_TURN: Duration = Duration::from_secs(240);

/// What is asked, and the instruction file that is already there.
const ASKED: [(&str, Option<&str>); 3] = [
    ("/init", None),
    (
        "Set this project up: write the file of instructions for the agents, in five lines.",
        None,
    ),
    (
        "Add to the instructions of the project: comments are in English.",
        Some("CLAUDE.md"),
    ),
];

#[tokio::main]
async fn main() -> Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if let [first, pipe] = &args[..]
        && first == BRIDGE
    {
        return bridge(pipe).await;
    }
    ensure!(!args.is_empty(), "usage: rules <agent>[=<model>] ...");
    let base = std::env::temp_dir().join(format!("semper-rules-trial-{}", std::process::id()));
    let mut trials = Vec::new();
    for arg in &args {
        let (agent, model) = match arg.split_once('=') {
            Some((agent, model)) => (agent.to_string(), Some(model.to_string())),
            None => (arg.clone(), None),
        };
        for (index, (asked, there)) in ASKED.iter().enumerate() {
            let place = base.join(format!("{}-{index}", arg.replace('=', "-")));
            let trial = trial(agent.clone(), model.clone(), asked, *there, place);
            trials.push((
                arg,
                asked,
                there.unwrap_or("AGENTS.md"),
                tokio::spawn(timeout(LONGEST_TURN, trial)),
            ));
        }
    }
    let mut failed = false;
    for (agent, asked, wanted, trial) in trials {
        let (files, said) = trial.await?.context("too long")??;
        let good = files == [wanted];
        failed |= !good;
        let mark = if good { "OK " } else { "NO " };
        println!("{mark} {agent}, {asked}\n    {files:?} {}", said.trim());
    }
    // The agents let go of the folder a little after they end.
    tokio::time::sleep(Duration::from_millis(500)).await;
    let _ = std::fs::remove_dir_all(&base);
    ensure!(!failed, "the rules are not where all agents read them");
    Ok(())
}

/// The instruction files that a new project ends with, and the last words of the agent.
async fn trial(
    agent: String,
    model: Option<String>,
    asked: &str,
    there: Option<&str>,
    place: std::path::PathBuf,
) -> Result<(Vec<String>, String)> {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .nth(2)
        .context("no workspace root")?;
    let file = root.join("agents").join(format!("{agent}.toml"));
    let config = AgentConfig::load(&file, root, &root.join("target"))?;
    let project = place.join("project");
    std::fs::create_dir_all(&project)?;
    std::fs::write(
        project.join("sum.py"),
        "def total(a, b):\n    return a + b\n",
    )?;
    std::fs::write(project.join("README.md"), "# Sum\n\nRun `python sum.py`.\n")?;
    if let Some(name) = there {
        std::fs::write(project.join(name), "# Sum\n\n- Python 3 only.\n")?;
    }
    let (sender, mut updates) = mpsc::unbounded_channel();
    let engine = Engine::new(
        BTreeMap::from([(agent.clone(), config)]),
        Store::open(&place.join("semper.db"))?,
        place.join("snapshots"),
        place.join("copies"),
        move |update| {
            let _ = sender.send(update);
        },
    )
    .with_tools(Arc::new(NoTools("semper".into())), std::env::current_exe()?)
    .with_brain(Brain::new(place.join("brain")));
    let folder = project.to_str().context("odd folder")?;
    engine.store().trust(folder)?;
    let id = engine.create(folder, &agent)?.id;
    if let Some(model) = model {
        engine.set(id, "model".into(), model)?;
    }
    engine.send(id, asked.into())?;
    let (mut began, mut answered) = (false, None);
    while let Some(update) = updates.recv().await {
        let Update::Status { status, .. } = update else {
            continue;
        };
        began |= status.running && status.live;
        if let Some(ask) = status.permissions.first()
            && answered != Some(ask.id)
        {
            answered = Some(ask.id);
            // Only files of the trial: a command is refused.
            let wanted = match ask.diffs.is_empty() {
                true => ChoiceKind::RejectOnce,
                false => ChoiceKind::AllowOnce,
            };
            let choice = ask.choices.iter().find(|choice| choice.kind == wanted);
            engine.answer(id, ask.id, choice.context("no such choice")?.id.clone())?;
        }
        if let Some(question) = status.questions.first() {
            engine.reply(id, question.id, None)?;
        }
        if began && !status.running {
            break;
        }
    }
    let entries = engine.open(id)?.entries;
    engine.stop(id).await?;
    let mut said = entries
        .into_iter()
        .rev()
        .filter(|entry| matches!(entry.kind, EntryKind::Assistant | EntryKind::Notice));
    let said = said
        .next()
        .map_or_default(|entry| format!("{} {}", entry.code.unwrap_or_default(), entry.text));
    Ok((instructions(&project)?, said.chars().take(200).collect()))
}

fn instructions(project: &Path) -> Result<Vec<String>> {
    let mut files: Vec<String> = std::fs::read_dir(project)?
        .filter_map(|entry| entry.ok()?.file_name().into_string().ok())
        .filter(|name| name.ends_with(".md") && name != "README.md")
        .collect();
    files.sort();
    Ok(files)
}
