//! Checks that agents share the memory, each with its own account: every one
//! proposes a note, and the next one must find it by its title alone.
//!
//!   cargo run -p semper-probe --bin memory -- claude=haiku opencode

use std::{collections::BTreeMap, path::Path, sync::Arc, time::Duration};

use anyhow::{Context, Result, bail, ensure};
use semper_core::{
    AgentConfig, BRIDGE, Brain, ChoiceKind, Engine, EntryKind, NoTools, Status, Store, Update,
    bridge,
};
use tokio::{
    sync::mpsc,
    time::{sleep, timeout},
};

const LONGEST_TURN: Duration = Duration::from_secs(90);

struct Trial {
    engine: Engine,
    updates: mpsc::UnboundedReceiver<Update>,
    folder: String,
}

impl Trial {
    async fn status(&mut self, id: i64, wanted: impl Fn(&Status) -> bool) -> Result<Status> {
        while let Some(update) = self.updates.recv().await {
            if let Update::Status {
                conversation,
                status,
            } = update
                && conversation == id
                && wanted(&status)
            {
                return Ok(status);
            }
        }
        bail!("the engine stopped")
    }

    /// Sends a message in a new conversation and returns the answer. A proposed
    /// note is kept with the title `keep`, anything else is refused.
    async fn turn(
        &mut self,
        (agent, model): (&str, Option<&str>),
        text: &str,
        keep: &str,
    ) -> Result<String> {
        let id = self.engine.create(&self.folder, agent)?.id;
        if let Some(model) = model {
            self.engine.set(id, "model".into(), model.into())?;
        }
        self.engine.send(id, text.into())?;
        self.status(id, |status| status.running && status.live)
            .await?;
        loop {
            let status = self
                .status(id, |status| {
                    !status.running || !status.permissions.is_empty()
                })
                .await?;
            let Some(asked) = status.permissions.first() else {
                break;
            };
            match &asked.note {
                Some(note) => {
                    let mut draft = note.draft.clone();
                    draft.title = keep.into();
                    self.engine.keep_note(id, asked.id, &draft)?;
                }
                None => {
                    println!("    refused: {}", asked.title);
                    let mut choices = asked.choices.iter();
                    let no = choices.find(|choice| choice.kind == ChoiceKind::RejectOnce);
                    let no = no.context("no way to refuse")?.id.clone();
                    self.engine.answer(id, asked.id, no)?;
                }
            }
            let answered = asked.id;
            self.status(id, |status| {
                status.permissions.iter().all(|asked| asked.id != answered)
            })
            .await?;
        }
        let entries = self.engine.open(id)?.entries;
        self.engine.stop(id).await?;
        let said: Vec<_> = entries
            .into_iter()
            .filter(|entry| matches!(entry.kind, EntryKind::Assistant | EntryKind::Notice))
            .map(|entry| entry.text)
            .collect();
        Ok(said.join(" "))
    }
}

#[tokio::main]
async fn main() -> Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if let [first, pipe] = &args[..]
        && first == BRIDGE
    {
        return bridge(pipe).await;
    }
    ensure!(
        args.len() > 1,
        "usage: memory <agent>[=<model>] <agent>[=<model>] ..."
    );
    let root = Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .nth(2)
        .context("no workspace root")?;
    let agents: Vec<_> = args
        .iter()
        .map(|arg| match arg.split_once('=') {
            Some((agent, model)) => (agent, Some(model)),
            None => (&**arg, None),
        })
        .collect();
    let mut configs = BTreeMap::new();
    for (agent, _) in &agents {
        let file = root.join("agents").join(format!("{agent}.toml"));
        configs.insert(
            agent.to_string(),
            AgentConfig::load(&file, root, &root.join("target"))?,
        );
    }

    let data = std::env::temp_dir().join(format!("semper-memory-trial-{}", std::process::id()));
    let folder = data.join("project");
    std::fs::create_dir_all(&folder)?;
    let (sender, updates) = mpsc::unbounded_channel();
    let engine = Engine::new(
        configs,
        Store::open(&data.join("semper.db"))?,
        data.join("snapshots"),
        data.join("copies"),
        move |update| {
            let _ = sender.send(update);
        },
    )
    .with_tools(Arc::new(NoTools("semper".into())), std::env::current_exe()?)
    .with_brain(Brain::new(data.join("brain")));
    let folder = folder.to_str().context("odd folder")?.to_string();
    engine.store().trust(&folder)?;
    let mut trial = Trial {
        engine,
        updates,
        folder,
    };

    let mark = |ok| if ok { "OK " } else { "NO " };
    let mut failed = false;
    for (index, agent) in agents.iter().enumerate() {
        let next = agents[(index + 1) % agents.len()];
        let (name, port) = (agent.0, 4417 + index);
        let title = format!("Port of the {name} server");
        let told =
            format!("Remember that the {name} server of this project listens on port {port}.");
        let turn = trial.turn(*agent, &told, &title);
        timeout(LONGEST_TURN, turn).await.context("too long")??;
        let notes = trial.engine.brain()?.notes()?;
        let kept = notes.iter().any(|note| note.draft.title == title);
        println!("{} {name} proposes a note", mark(kept));

        let asked = format!("On which port does the {name} server listen? Answer in one line.");
        let turn = trial.turn(next, &asked, "");
        let answer = timeout(LONGEST_TURN, turn).await.context("too long")??;
        let found = answer.contains(&port.to_string());
        println!("{} {} finds it: {}", mark(found), next.0, answer.trim());
        failed |= !kept || !found;
    }
    // The agents let go of the folder a little after they end.
    drop(trial);
    sleep(Duration::from_millis(500)).await;
    let _ = std::fs::remove_dir_all(&data);
    ensure!(!failed, "the memory is not shared");
    Ok(())
}
