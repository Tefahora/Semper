//! Gives one task to an agent, and tells the time and the cost.
//! `bench/measure/run.py` starts it for each trial.
//! What it asks for is allowed, inside the folder of the trial only.
//!
//!   measure <agent>=<model>[,<setting>=<value>...] <file with the task> <folder>
//!
//! The agent is one of `agents`, or of its list of those that can be added.

use std::{
    collections::BTreeMap,
    path::Path,
    sync::Arc,
    time::{Duration, Instant},
};

use anyhow::{Context, Result, bail, ensure};
use semper_core::{
    AgentDraft, BRIDGE, Brain, ChoiceKind, Engine, EntryKind, Fleet, NoTools, Permission, Store,
    Update, bridge,
};
use tokio::{sync::mpsc, time::timeout};

const LONGEST: Duration = Duration::from_secs(20 * 60);
const REFUSED: &str = "This action is not allowed here. Go on without it.";
/// Nothing that leaves the folder, the computer, or lasts after the trial.
const FORBIDDEN: [&str; 16] = [
    "pip ",
    "curl",
    "wget",
    "http",
    "invoke-",
    "npm ",
    "git ",
    "../",
    "..\\",
    "lib/email",
    "lib\\email",
    "test_email",
    "import email",
    "from email",
    "$home",
    "appdata",
];

/// Whether these words are in the text, and not a part of longer ones: `isdigit ` is not `git `,
/// nor `import EmailMessage` the library `email`.
fn has(text: &str, word: &str) -> bool {
    let inside = |c: Option<char>| c.is_some_and(|c| c.is_alphanumeric() || c == '_');
    let open = !inside(word.chars().next());
    text.match_indices(word).any(|(at, _)| {
        let before = inside(text[..at].chars().next_back());
        let after = inside(text[at + word.len()..].chars().next());
        (open || !before) && !(after && word.ends_with("email"))
    })
}

fn is_allowed(asked: &Permission, folder: &str) -> bool {
    let plain = |text: &str| text.replace("\\\\", "/").replace('\\', "/").to_lowercase();
    let folder = plain(folder);
    if !asked.diffs.is_empty() {
        let inside = |path: &Path| {
            let path = plain(&path.to_string_lossy());
            !path.contains("..") && (path.starts_with(&folder) || !path.contains(':'))
        };
        return asked.diffs.iter().all(|diff| inside(&diff.path));
    }
    let input = asked.input.as_ref().map(|input| {
        // As JSON writes them. A line that begins is not a part of a word.
        let text = input.to_string().replace("\\\\", "/");
        text.replace("\\n", " ").replace("\\t", " ")
    });
    let text = plain(&format!("{} {}", asked.title, input.unwrap_or_default()));
    let rest = text.replace(&folder, "");
    !FORBIDDEN.iter().any(|word| has(&rest, &plain(word)))
        && !["c:/", "d:/", "/c/", "/d/"]
            .iter()
            .any(|word| rest.contains(word))
}

#[tokio::main]
async fn main() -> Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if let [first, pipe] = &args[..]
        && first == BRIDGE
    {
        return bridge(pipe).await;
    }
    let [lead, task, folder] = &args[..] else {
        bail!(
            "usage: measure <agent>=<model>[,<setting>=<value>...] <file with the task> <folder>"
        );
    };
    let mut settings = lead.split(',');
    let first = settings.next().unwrap_or_default();
    let (agent, model) = first.split_once('=').context("which model?")?;
    let task = std::fs::read_to_string(task)?;
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    let root = root.ancestors().nth(2).context("no workspace root")?;
    let data = Path::new(folder).with_extension("data");
    std::fs::create_dir_all(&data)?;
    let (fleet, _) = Fleet::load(root, &data, &root.join("target"));
    if let Some(known) = fleet.offered().into_iter().find(|known| known.id == agent) {
        let draft = AgentDraft {
            name: known.name,
            ..Default::default()
        };
        fleet.add(Some(agent), &draft)?;
    }
    let (mut configs, _) = fleet.configs();
    for config in configs.values_mut() {
        // For a subscription, what the same work costs by use: it tells its share.
        config.tells_cost = true;
        // Nobody reads the answers that an agent offers: it is not given the tool for them.
        config.offers_choices = true;
    }
    ensure!(configs.contains_key(agent), "no agent {agent}");

    let (sender, mut updates) = mpsc::unbounded_channel();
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
    engine.store().trust(folder)?;
    let id = engine.create(folder, agent)?.id;
    engine.set(id, "model".into(), model.into())?;
    for setting in settings {
        let (name, value) = setting.split_once('=').context("which value?")?;
        engine.set(id, name.into(), value.into())?;
    }

    let began = Instant::now();
    let (mut asked, mut refused, mut told) = (Vec::new(), Vec::new(), 0);
    let mut limits = BTreeMap::new();
    let mut started = false;
    engine.send(id, task.as_str().into())?;
    let turn = async {
        while let Some(update) = updates.recv().await {
            let status = match update {
                Update::Status { status, .. } => status,
                Update::Limits { agent, limits: new } => {
                    for limit in new {
                        let name = limit.window.or(limit.label).unwrap_or_default();
                        limits.insert(format!("{agent} {name}"), limit.percent);
                    }
                    continue;
                }
                _ => continue,
            };
            for permission in &status.permissions {
                if asked.contains(&permission.id) {
                    continue;
                }
                asked.push(permission.id);
                let allowed = is_allowed(permission, folder);
                let wanted = match allowed {
                    true => ChoiceKind::AllowOnce,
                    false => ChoiceKind::RejectOnce,
                };
                if !allowed {
                    let input = permission
                        .input
                        .as_ref()
                        .map(std::string::ToString::to_string);
                    let text = format!("{} {}", permission.title, input.unwrap_or_default());
                    refused.push(text.chars().take(300).collect::<String>());
                }
                let mut choices = permission.choices.iter();
                let choice = choices.find(|choice| choice.kind == wanted);
                let choice = choice.context("no such choice")?.id.clone();
                engine.answer(id, permission.id, choice)?;
            }
            for question in &status.questions {
                let _ = engine.reply(id, question.id, None);
            }
            started |= status.running && status.live;
            if !started || status.running {
                continue;
            }
            // Some agents end their turn after a refusal.
            let last = engine.open(id)?.entries.pop();
            let cut = last.is_some_and(|entry| {
                entry.tool.is_some() || entry.code.as_deref() == Some("ended")
            });
            if cut && refused.len() > told {
                told = refused.len();
                started = false;
                engine.send(id, REFUSED.into())?;
                continue;
            }
            return Ok(());
        }
        bail!("the engine stopped")
    };
    let end = timeout(LONGEST, turn).await;
    let seconds = began.elapsed().as_secs();
    let opened = engine.open(id)?;
    engine.stop(id).await?;
    let end = match end {
        Ok(Ok(())) => "done".to_string(),
        Ok(Err(error)) => format!("{error:#}"),
        Err(_) => "too long".into(),
    };
    ensure!(!opened.entries.is_empty(), "nothing happened: {end}");

    let cost = |cost: Option<&semper_core::Cost>| cost.map_or(0.0, |cost| cost.amount);
    let usage = opened.progress.usage.as_ref();
    let notices = opened
        .entries
        .iter()
        .filter(|e| e.kind == EntryKind::Notice);
    let notices: Vec<_> = notices.map(|e| (e.code.clone(), e.text.clone())).collect();
    let actions = opened.entries.iter().filter(|e| e.tool.is_some()).count();
    let answer = opened.entries.iter().rev();
    let answer = answer.into_iter().find(|e| e.kind == EntryKind::Assistant);
    println!(
        "{}",
        serde_json::json!({
            "end": end,
            "seconds": seconds,
            "cost": cost(usage.and_then(|usage| usage.cost.as_ref())),
            "context": usage.map(|usage| usage.used),
            "actions": actions,
            "asked": asked.len(),
            "refused": refused,
            "notices": notices,
            "limits": limits,
            "settings": opened.setup.settings.iter().map(|it| (&it.id, &it.value)).collect::<Vec<_>>(),
            "answer": answer.map(|entry| &entry.text),
        })
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::has;

    #[test]
    fn a_part_of_a_word_is_not_the_word() {
        assert!(has("cd x && git status", "git "));
        assert!(has("import email.message", "import email"));
        assert!(has("see https://x", "http"));
        assert!(has("cat ../x", "../"));
        assert!(has("cat x/../y", "../"));
        assert!(!has("if s.isdigit and x", "git "));
        assert!(!has("from mail import emailmessage", "import email"));
    }
}
