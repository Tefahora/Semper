//! How far an agent is: its plan, and how full its context is.

use agent_client_protocol::v1::schema::PlanEntry;
use serde::{Deserialize, Serialize};

use crate::session::wire_name;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Task {
    pub text: String,
    /// `pending`, `in_progress` or `completed`.
    pub status: String,
}

/// One plan of the agent, which may have several.
#[derive(Debug, Clone, PartialEq)]
pub enum Plan {
    Tasks(Vec<Task>),
    /// In Markdown.
    Text(String),
}

/// How full the memory of the agent is, in tokens.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Usage {
    pub used: u64,
    pub size: u64,
    /// What the conversation cost so far, if the user pays by use.
    #[serde(default)]
    pub cost: Option<Cost>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Cost {
    pub amount: f64,
    /// ISO 4217.
    pub currency: String,
}

/// Where the agent stands, as it last reported.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Progress {
    /// Of all its plans, one after the other.
    pub tasks: Vec<Task>,
    /// Its plans that are no list, in Markdown.
    #[serde(default)]
    pub plans: Vec<String>,
    pub usage: Option<Usage>,
    /// What the user will probably ask next, as the agent wrote it.
    #[serde(default)]
    pub next: Option<String>,
    /// Answers that the agent offers to the question at the end of its last message.
    #[serde(default)]
    pub replies: Vec<Reply>,
}

/// One answer that the user can take with a click.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(from = "Written")]
pub struct Reply {
    /// Sent as the message of the user.
    pub text: String,
    /// What it brings, in a few words.
    pub about: Option<String>,
    /// The one that the agent would take. At most one of them.
    pub advised: bool,
}

/// Only the words is enough: some agents write it so, and the base has older ones.
#[derive(Deserialize)]
#[serde(untagged)]
enum Written {
    Bare(String),
    Whole {
        #[serde(alias = "reply")]
        text: String,
        #[serde(default)]
        about: Option<String>,
        #[serde(default)]
        advised: bool,
    },
}

impl From<Written> for Reply {
    fn from(written: Written) -> Self {
        match written {
            Written::Bare(text) => Self {
                text,
                about: None,
                advised: false,
            },
            Written::Whole {
                text,
                about,
                advised,
            } => Self {
                text,
                about,
                advised,
            },
        }
    }
}

impl Progress {
    pub(crate) fn is_done(&self) -> bool {
        self.tasks.iter().all(|task| task.status == "completed")
    }
}

/// The list that a tool of the agent received. `None` if it is not one.
pub(crate) fn listed(tasks: &serde_json::Value) -> Option<Vec<Task>> {
    let mut list = Vec::new();
    for task in tasks.as_array()? {
        let status = task.get("status")?.as_str()?;
        let text = task.get("content")?.as_str()?;
        match status {
            "pending" | "in_progress" | "completed" => list.push(Task {
                text: text.into(),
                status: status.into(),
            }),
            // Given up.
            _ => {}
        }
    }
    Some(list)
}

pub(crate) fn tasks(entries: Vec<PlanEntry>) -> Vec<Task> {
    entries
        .into_iter()
        .map(|entry| Task {
            text: entry.content,
            status: wire_name(&entry.status),
        })
        .collect()
}
