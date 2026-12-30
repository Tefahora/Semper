//! Short answers that the agent offers under its last message. The user takes one with a click,
//! or writes their own.

use std::sync::Arc;

use anyhow::{Result, bail};
use serde_json::{Value, json};

use crate::{
    progress::Reply,
    tools::{Answer, Content, Toolbox},
};

const TOOL: &str = "replies_offer";
/// More would be a form, and agents have one for that.
const MOST: usize = 4;
/// A button, in characters.
const LONGEST: usize = 60;
/// The line under it.
const ABOUT: usize = 140;

/// Some agents only load a tool when they know that they need it.
const INSTRUCTIONS: &str = "When your message ends with a question to the user that has a few \
     short answers, such as whether to go on, offer them with replies_offer just before you write \
     that message, even if you must load it first: they answer with a click.";

/// False if the conversation is over.
type Offer = Arc<dyn Fn(Vec<Reply>) -> bool + Send + Sync>;

/// The tools of the application, and the one that offers answers.
pub(crate) struct WithReplies {
    others: Arc<dyn Toolbox>,
    instructions: String,
    offer: Offer,
}

impl WithReplies {
    pub(crate) fn new(others: Arc<dyn Toolbox>, offer: Offer) -> Self {
        Self {
            instructions: format!("{}\n\n{INSTRUCTIONS}", others.instructions())
                .trim_start()
                .into(),
            others,
            offer,
        }
    }
}

impl Toolbox for WithReplies {
    fn name(&self) -> &str {
        self.others.name()
    }

    fn instructions(&self) -> &str {
        &self.instructions
    }

    fn list(&self) -> Value {
        let mut tools = self.others.list();
        if let Some(tools) = tools.as_array_mut() {
            tools.push(json!({
                "name": TOOL,
                "description": format!("Shows up to {MOST} answers to click under the \
                    message that ends your turn. For a question at its end that the user can answer \
                    in a few words. Call it just before you write that message, then ask the \
                    question in it: do not list them there. They stay free to write something else. \
                    Not when nothing is asked, and not to wait for a choice in the middle of your \
                    work."),
                "inputSchema": {
                    "type": "object",
                    "required": ["replies"],
                    "additionalProperties": false,
                    "properties": { "replies": {
                        "type": "array",
                        "minItems": 1,
                        "maxItems": MOST,
                        "description": "In the language of the user. The one you advise first.",
                        "items": {
                            "type": "object",
                            "required": ["reply", "about"],
                            "additionalProperties": false,
                            "properties": {
                                "reply": { "type": "string", "maxLength": LONGEST,
                                    "description": format!("Sent as the message of the user: as they \
                                        would say it, clear by itself, in at most {LONGEST} \
                                        characters") },
                                "about": { "type": "string", "maxLength": ABOUT,
                                    "description": "What you will then do, or what it changes, in \
                                        one short line that does not repeat the reply" },
                                "advised": { "type": "boolean",
                                    "description": "True for the one you would take, if there is one" },
                            },
                        },
                    } },
                },
            }));
        }
        tools
    }

    fn call(&self, conversation: i64, tool: String, arguments: Value) -> Answer {
        if tool != TOOL {
            return self.others.call(conversation, tool, arguments);
        }
        let offer = self.offer.clone();
        Box::pin(async move {
            if !offer(read(&arguments)?) {
                bail!("the conversation is closed");
            }
            let told = "They show once your turn is over. Write your message now.";
            Ok(vec![Content::Text(told.into())])
        })
    }
}

fn read(arguments: &Value) -> Result<Vec<Reply>> {
    let mut replies: Vec<Reply> = Vec::new();
    for reply in arguments["replies"].as_array().into_iter().flatten() {
        let Ok(mut reply) = serde_json::from_value::<Reply>(reply.clone()) else {
            bail!("each one is {{ reply, about, advised }}");
        };
        let is_line = |text: &str, most| !text.contains('\n') && text.chars().count() <= most;
        reply.text = reply.text.trim().into();
        if reply.text.is_empty() || !is_line(&reply.text, LONGEST) {
            bail!("each reply is one line of 1 to {LONGEST} characters");
        }
        let about = reply.about.map(|about| about.trim().to_string());
        reply.about = about.filter(|about| !about.is_empty() && *about != reply.text);
        if reply
            .about
            .as_ref()
            .is_some_and(|about| !is_line(about, ABOUT))
        {
            bail!("what is about a reply is one line of {ABOUT} characters at most");
        }
        if !replies.iter().any(|known| known.text == reply.text) {
            replies.push(reply);
        }
    }
    if replies.is_empty() || replies.len() > MOST {
        bail!("give 1 to {MOST} replies");
    }
    Ok(in_order(replies))
}

/// Those that came over ACP: nobody can be told that they are too long, or too many.
pub(crate) fn suggested(all: Vec<Reply>) -> Vec<Reply> {
    let mut replies: Vec<Reply> = Vec::new();
    for mut reply in all {
        let about = reply.about.as_deref().unwrap_or_default();
        let about = about.split_whitespace().collect::<Vec<_>>().join(" ");
        reply.about = (!about.is_empty() && about.chars().count() <= ABOUT).then_some(about);
        if replies.len() < MOST && !replies.iter().any(|known| known.text == reply.text) {
            replies.push(reply);
        }
    }
    in_order(replies)
}

fn in_order(mut replies: Vec<Reply>) -> Vec<Reply> {
    // Several say nothing.
    if replies.iter().filter(|reply| reply.advised).count() > 1 {
        replies.iter_mut().for_each(|reply| reply.advised = false);
    }
    // It is also the one of the shortcut.
    replies.sort_by_key(|reply| !reply.advised);
    replies
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_few_short_replies() {
        let read = |replies: Value| {
            let replies = read(&json!({ "replies": replies })).ok()?;
            Some(
                replies
                    .into_iter()
                    .map(|reply| reply.text)
                    .collect::<Vec<_>>(),
            )
        };
        assert_eq!(
            read(json!([" Yes ", "No", "Yes"])),
            Some(vec!["Yes".into(), "No".into()])
        );
        assert_eq!(read(json!([])), None);
        assert_eq!(read(json!(["a", ""])), None);
        assert_eq!(read(json!(["a\nb"])), None);
        assert_eq!(read(json!(["é".repeat(LONGEST + 1)])), None);
        assert_eq!(read(json!(["1", "2", "3", "4", "5"])), None);
        assert_eq!(read(json!([{ "about": "nothing to send" }])), None);
        assert_eq!(
            read(json!([{ "reply": "a", "about": "é".repeat(ABOUT + 1) }])),
            None
        );
        assert!(read(json!(["é".repeat(LONGEST)])).is_some());
    }

    #[test]
    fn one_at_most_is_advised_and_it_comes_first() {
        let read = |replies: Value| read(&json!({ "replies": replies })).unwrap();
        let two = read(json!([{ "reply": "No", "about": " " },
            { "reply": "Yes", "about": "I save it", "advised": true }]));
        assert_eq!(
            (&*two[0].text, two[0].about.as_deref()),
            ("Yes", Some("I save it"))
        );
        assert_eq!((two[0].advised, two[1].advised), (true, false));
        assert_eq!(two[1].about, None);
        let both =
            read(json!([{ "reply": "A", "advised": true }, { "reply": "B", "advised": true }]));
        assert!(both.iter().all(|reply| !reply.advised) && both[0].text == "A");
        // As the base keeps it.
        let kept = serde_json::to_value(&two).unwrap();
        assert_eq!(serde_json::from_value::<Vec<Reply>>(kept).unwrap(), two);
    }
}
