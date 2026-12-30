//! A conversation with an agent in the console, to try the agent without the interface.

use std::{
    io::{BufRead, Write},
    path::{Path, PathBuf},
    time::Duration,
};

use anyhow::{Context, Result, bail};
use semper_core::{AgentConfig, Choice, ChoiceKind, Event, FileDiff, Session};
use tokio::sync::{mpsc, oneshot};

const USAGE: &str = "semper-probe <agent.toml> <folder> [--trust] [--prompt TEXT] \
[--answer allow|reject] [--stop-after SECONDS]
Without --prompt: type a message, or `stop` to stop everything and leave.";

struct Options {
    agent: PathBuf,
    folder: PathBuf,
    trust: bool,
    prompt: Option<String>,
    answer: Option<ChoiceKind>,
    stop_after: Option<u64>,
}

fn options() -> Result<Options> {
    let mut args = std::env::args().skip(1);
    let mut paths = Vec::new();
    let (mut trust, mut prompt, mut answer, mut stop_after) = (false, None, None, None);
    while let Some(arg) = args.next() {
        let mut value = || args.next().with_context(|| format!("{arg} needs a value"));
        match arg.as_str() {
            "--trust" => trust = true,
            "--prompt" => prompt = Some(value()?),
            "--answer" => {
                answer = Some(match value()?.as_str() {
                    "allow" => ChoiceKind::AllowOnce,
                    "reject" => ChoiceKind::RejectOnce,
                    other => bail!("unknown answer {other}"),
                });
            }
            "--stop-after" => stop_after = Some(value()?.parse()?),
            _ if arg.starts_with("--") => bail!("unknown option {arg}\n{USAGE}"),
            _ => paths.push(PathBuf::from(arg)),
        }
    }
    let [agent, folder] = <[PathBuf; 2]>::try_from(paths).ok().context(USAGE)?;
    Ok(Options {
        agent,
        folder,
        trust,
        prompt,
        answer,
        stop_after,
    })
}

fn show(diffs: &[FileDiff]) {
    for diff in diffs {
        println!("  --- {}", diff.path.display());
        for line in diff.old.iter().flat_map(|old| old.lines()) {
            println!("  - {line}");
        }
        for line in diff.new.lines() {
            println!("  + {line}");
        }
    }
}

#[tokio::main]
async fn main() -> Result<()> {
    let options = options()?;
    // A development tool: it always runs from this checkout.
    let root = Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .nth(2)
        .context("no workspace root")?;
    let config = AgentConfig::load(&options.agent, root, &root.join("target"))?;
    let folder = std::path::absolute(&options.folder)?;
    if !folder.is_dir() {
        bail!("{} is not a folder", folder.display());
    }

    let (line_tx, mut lines) = mpsc::unbounded_channel();
    std::thread::spawn(move || {
        for line in std::io::stdin().lock().lines().map_while(Result::ok) {
            if line_tx.send(line).is_err() {
                break;
            }
        }
    });

    if !options.trust {
        println!(
            "{} will use this folder and apply its settings and hooks:\n  {}\nTrust it? [y/N]",
            config.name,
            folder.display()
        );
        if lines.recv().await.as_deref().map(str::trim) != Some("y") {
            return Ok(());
        }
    }

    let (tx, mut events) = mpsc::unbounded_channel();
    let session = Session::start(&config, &folder, None, Default::default(), tx).await?;
    println!(
        "[ready] {} session {} mode {:?}",
        config.name,
        session.id,
        session
            .settings
            .iter()
            .find(|setting| setting.category.as_deref() == Some("mode"))
            .map(|setting| &setting.value)
    );

    let one_shot = options.prompt.is_some();
    if let Some(prompt) = options.prompt {
        session.prompt(prompt.as_str())?;
    }
    let deadline = tokio::time::sleep(Duration::from_secs(options.stop_after.unwrap_or(0)));
    tokio::pin!(deadline);
    let mut stdin_open = true;
    let mut pending: Option<(Vec<Choice>, oneshot::Sender<String>)> = None;

    loop {
        tokio::select! {
                    _ = &mut deadline, if options.stop_after.is_some() => {
                        println!("\n[stop] requested");
                        break;
                    }
                    line = lines.recv(), if stdin_open => {
                        let Some(line) = line else {
                            stdin_open = false;
                            continue;
                        };
                        let line = line.trim();
                        if line == "stop" {
                            break;
                        }
                        match pending.take() {
                            Some((choices, reply)) => {
                                let index = line.parse::<usize>().ok().and_then(|n| n.checked_sub(1));
                                if let Some(choice) = index.and_then(|index| choices.get(index)) {
                                    let _ = reply.send(choice.id.clone());
                                } else {
                                    println!("Type a number from the list.");
                                    pending = Some((choices, reply));
                                }
                            }
                            None if line.is_empty() => {}
                            None => session.prompt(line)?,
                        }
                    }
                    event = events.recv() => match event {
                        Some(Event::Text(text)) => {
                            print!("{text}");
                            std::io::stdout().flush()?;
                        }
                        Some(Event::Thought(_)) => {}
                        Some(Event::Tool { id, title, status, diffs, output, .. }) => {
                            println!(
                                "\n[tool {id}] {} {}",
                                title.unwrap_or_default(),
                                status.unwrap_or_default()
                            );
                            show(&diffs);
        if !output.is_empty() { println!("{output}"); }
                        }
                        Some(Event::Permission { title, input, diffs, choices, reply, .. }) => {
                            println!("\n[permission] {title}\n  {}", input.map_or_default(|input| input.to_string()));
                            show(&diffs);
                            for (index, choice) in choices.iter().enumerate() {
                                println!("  {}. {} ({:?})", index + 1, choice.label, choice.kind);
                            }
                            match options.answer {
                                // Without a matching choice, dropping `reply` cancels the action.
                                Some(kind) => {
                                    if let Some(choice) = choices.iter().find(|c| c.kind == kind) {
                                        println!("  -> {}", choice.label);
                                        let _ = reply.send(choice.id.clone());
                                    }
                                }
                                None => pending = Some((choices, reply)),
                            }
                        }
                        Some(Event::Agent { id, title, state, .. }) => println!(
                            "\n[agent {id}] {} {state:?}",
                            title.unwrap_or_default()
                        ),
                        Some(Event::From { .. } | Event::Report { .. }) => {}
                        // Dropping the reply cancels the question.
                        Some(Event::Question { message, .. }) => println!("\n[question] {message}"),
                        Some(
                            Event::TurnStarted
                            | Event::NextMessage
                            | Event::Settings(_)
                            | Event::SettingChanged { .. }
                            | Event::SettingFailed(_)
                            | Event::Commands(_)
                            | Event::Plan { .. }
                            | Event::Picture(_)
                            | Event::PageDone(_)
                            | Event::Compaction { .. }
                            | Event::Login(..)
                            | Event::Next(_)
                            | Event::Usage(_)
                            | Event::Limits(_)
                            | Event::Title(_),
                        ) => {}
                        Some(Event::Notice { title, .. }) => println!("\n[notice] {title}"),
                        Some(Event::ModeChanged(mode)) => println!("\n[mode] {mode}"),
                        Some(Event::Log(line)) => eprintln!("[agent] {line}"),
                        Some(Event::TurnEnded(result)) => {
                            println!("\n[turn ended] {result:?}");
                            if one_shot {
                                break;
                            }
                        }
                        Some(Event::Closed(error)) => bail!("agent closed: {error:?}"),
                        None => break,
                    }
                }
    }
    session.stop().await?;
    println!("[stopped] no agent process left");
    Ok(())
}
