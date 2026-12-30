//! The conversations that the user had with an agent outside SEMPER. The agent lists them over ACP, and tells
//! again what was said in the one that the user takes up here.

use std::{
    path::Path,
    sync::{Arc, Mutex},
    time::Duration,
};

use agent_client_protocol::v1::schema::{
    ContentBlock, DeleteSessionRequest, ErrorCode, ListSessionsRequest, LoadSessionRequest,
    SessionNotification, SessionUpdate,
};
use anyhow::{Result, anyhow, bail};
use serde::{Deserialize, Serialize};

use crate::{
    AgentConfig,
    login::with_agent,
    said,
    session::{Event, Heard, Image, translate},
    setup::{self, Setting},
    store::{EntryKind, Tool},
};

/// A long history takes a moment.
const LIMIT: Duration = Duration::from_secs(120);
const LATE: &str = "the agent did not answer in time";
/// Agents give their list in parts. It ends there, for one that would never end.
const PARTS: usize = 20;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Elsewhere {
    pub session: String,
    /// Empty when the agent gives none.
    pub title: String,
    /// When it was last used, as the agent writes it.
    pub at: Option<String>,
}

/// None: the agent cannot tell.
pub(crate) async fn list(config: &AgentConfig, folder: &Path) -> Result<Option<Vec<Elsewhere>>> {
    with_agent(
        config,
        folder,
        (LIMIT, LATE),
        |_| {},
        async |connection, hello| {
            let offered = hello.agent_capabilities;
            if offered.session_capabilities.list.is_none() || !offered.load_session {
                return Ok(None);
            }
            let mut all = Vec::new();
            let mut next = None;
            for _ in 0..PARTS {
                let request = ListSessionsRequest::new().cwd(folder.to_path_buf());
                let part = connection
                    .send_request(request.cursor(next))
                    .block_task()
                    .await
                    .map_err(|error| anyhow!("{error}"))?;
                all.extend(part.sessions.into_iter().map(|session| Elsewhere {
                    session: session.session_id.to_string(),
                    title: session.title.unwrap_or_default().trim().to_string(),
                    at: session.updated_at,
                }));
                next = part.next_cursor;
                if next.is_none() {
                    break;
                }
            }
            Ok(Some(all))
        },
    )
    .await
}

/// Has the agent erase sessions. `done` gets each one that there is nothing more to do for: an agent may not know how.
pub(crate) async fn erase(
    config: &AgentConfig,
    folder: &Path,
    sessions: Vec<String>,
    done: impl Fn(&str) -> Result<()>,
) -> Result<()> {
    with_agent(
        config,
        folder,
        (LIMIT, LATE),
        |_| {},
        async |connection, hello| {
            let offered = hello.agent_capabilities.session_capabilities;
            if offered.delete.is_none() {
                return sessions.iter().try_for_each(|session| done(session));
            }
            for session in sessions {
                let request = DeleteSessionRequest::new(session.clone());
                match connection.send_request(request).block_task().await {
                    Err(error) if error.code != ErrorCode::ResourceNotFound => {}
                    _ => done(&session)?,
                }
            }
            Ok(())
        },
    )
    .await
}

/// One thing that was said or done.
#[derive(Debug, Default)]
pub(crate) struct Past {
    pub kind: Option<EntryKind>,
    pub text: String,
    pub code: Option<&'static str>,
    pub tool: Option<Tool>,
    pub images: Vec<Image>,
    /// What the agent calls it.
    id: Option<String>,
}

pub(crate) struct History {
    pub past: Vec<Past>,
    /// With what it goes on.
    pub settings: Vec<Setting>,
}

pub(crate) async fn read(config: &AgentConfig, folder: &Path, session: &str) -> Result<History> {
    let heard = Arc::new(Mutex::new(Vec::new()));
    let hearing = heard.clone();
    let of = session.to_string();
    let hear = move |said: SessionNotification| {
        if said.session_id.to_string() == of {
            hearing.lock().unwrap().push(said.update);
        }
    };
    let meta = (!config.meta.is_empty()).then(|| config.meta.clone());
    let work = async |connection: agent_client_protocol::v1::ConnectionTo<_>, _| {
        let request = LoadSessionRequest::new(session.to_string(), folder).meta(meta);
        let loaded = connection.send_request(request).block_task().await;
        let loaded = loaded.map_err(|error| anyhow!("{error}"))?;
        let options = loaded.config_options.unwrap_or_default();
        Ok(setup::settings(options, loaded.modes.as_ref()))
    };
    let settings = with_agent(config, folder, (LIMIT, LATE), hear, work).await?;
    let updates = std::mem::take(&mut *heard.lock().unwrap());
    let past = past(updates, config);
    if past.is_empty() {
        bail!("elsewhere_empty");
    }
    Ok(History { past, settings })
}

fn past(updates: Vec<SessionUpdate>, config: &AgentConfig) -> Vec<Past> {
    let mut heard = Heard::default();
    let mut all: Vec<Past> = Vec::new();
    for update in updates {
        if let SessionUpdate::UserMessageChunk(chunk) = update {
            let id = chunk.message_id.map(|id| id.to_string());
            let words = matches!(chunk.content, ContentBlock::Text(_));
            let said = said::block(chunk.content);
            let message = open(&mut all, EntryKind::User, id);
            // What is not words has its own line.
            if !words && !said.text.is_empty() && !message.text.is_empty() {
                message.text.push('\n');
            }
            message.text.push_str(&said.text);
            message.images.extend(said.images);
            continue;
        }
        let id = match &update {
            SessionUpdate::AgentMessageChunk(chunk) => chunk.message_id.as_ref(),
            SessionUpdate::AgentThoughtChunk(chunk) => chunk.message_id.as_ref(),
            _ => None,
        };
        let id = id.map(|id| id.to_string());
        match translate(update, config, &mut heard) {
            Some(Event::Text(text)) => {
                open(&mut all, EntryKind::Assistant, id)
                    .text
                    .push_str(&text);
            }
            Some(Event::Thought(text)) => {
                open(&mut all, EntryKind::Thought, id).text.push_str(&text);
            }
            Some(Event::Picture(image)) => all.push(Past {
                kind: Some(EntryKind::Assistant),
                images: vec![image],
                ..Past::default()
            }),
            Some(Event::Tool {
                id,
                title,
                status,
                diffs,
                output,
                images,
                deed,
                background: _,
            }) => {
                let known = all
                    .iter()
                    .rposition(|one| one.tool.is_some() && one.id.as_ref() == Some(&id));
                let at = known.unwrap_or_else(|| {
                    all.push(Past {
                        kind: Some(EntryKind::Tool),
                        tool: Some(Tool::default()),
                        id: Some(id),
                        ..Past::default()
                    });
                    all.len() - 1
                });
                if let Some(tool) = &mut all[at].tool {
                    tool.learn(title, status, diffs, output, images, deed);
                }
            }
            Some(Event::Compaction {
                status: Some(status),
                summary,
                ..
            }) if status == "completed" => all.push(Past {
                kind: Some(EntryKind::Notice),
                text: summary.unwrap_or_default(),
                code: Some("compacted"),
                ..Past::default()
            }),
            _ => {}
        }
    }
    all.retain(|one| {
        let shown = one.tool.is_some() || one.code.is_some() || !one.images.is_empty();
        shown || !one.text.trim().is_empty()
    });
    for one in &mut all {
        one.text.truncate(one.text.trim_end().len());
    }
    all
}

/// The message that goes on, or a new one.
fn open(all: &mut Vec<Past>, kind: EntryKind, id: Option<String>) -> &mut Past {
    let same = all.last().is_some_and(|last| {
        last.kind == Some(kind)
            && (last.images.is_empty() || kind == EntryKind::User)
            && last.id == id
    });
    if !same {
        all.push(Past {
            kind: Some(kind),
            id,
            ..Past::default()
        });
    }
    all.last_mut().expect("one was just added")
}
