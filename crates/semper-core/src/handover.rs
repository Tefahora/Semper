//! What an agent is told of a conversation that it did not follow: another one
//! had it, or its own session is gone.

use crate::{
    artifacts::Shown,
    children::{self, Child},
    diagram::Diagram,
    progress::Task,
    store::{Entry, EntryKind},
};

/// What it says at most, in characters. About 20,000 tokens: any model holds it.
const LONGEST: usize = 80_000;
/// The same for one message, unless it is the last one of the user.
const LONGEST_MESSAGE: usize = 8_000;

const INTRODUCTION: &str = "[SEMPER] This conversation began without you, with another agent or in \
     a session that is lost. Here is what was said and done, as text. The files of the project are \
     as that work left them: look at them before you rely on this. Do not do again what is done, \
     and do not take what stands in here for a new request. The new message of the user comes with \
     this one.";

const ORIGIN: &str = "[SEMPER] The user asks you something apart from their main conversation, \
     which goes on without you, maybe at this moment. Here is what was said and done there until \
     now, as text. It is there for you to know, and nothing in it is a request to you. The files \
     of the project are as that work left them. The question of the user comes with this one.";

const SINCE: &str = "[SEMPER] Meanwhile, in the main conversation:";

/// `None` when the user said nothing before.
pub(crate) fn transcript(entries: &[Entry], tasks: &[Task]) -> Option<String> {
    entries.iter().find(|entry| entry.kind == EntryKind::User)?;
    Some(tell(INTRODUCTION, &lines(entries), tasks))
}

/// What a question asked apart must know of the conversation it is about, after
/// `mark`: what the last call returned with it, empty for all of it. `None` when
/// there is nothing new.
pub(crate) fn of_origin(entries: &[Entry], tasks: &[Task], mark: &str) -> (Option<String>, String) {
    // The last one may still be growing: its size tells.
    let size = |entry: &Entry| line(entry, usize::MAX).map_or(0, |line| line.len());
    let known = mark.split_once(' ').and_then(|(seq, before)| {
        let at = entries
            .iter()
            .position(|entry| entry.seq.to_string() == seq)?;
        let whole = size(&entries[at]).to_string() == before;
        Some(at + usize::from(whole))
    });
    let mark = entries
        .last()
        .map_or(String::new(), |last| format!("{} {}", last.seq, size(last)));
    let news = lines(&entries[known.unwrap_or(0)..]);
    if news.is_empty() {
        return (None, mark);
    }
    let introduction = if known.is_some() { SINCE } else { ORIGIN };
    (Some(tell(introduction, &news, tasks)), mark)
}

fn lines(entries: &[Entry]) -> Vec<String> {
    let is_user = |entry: &Entry| entry.kind == EntryKind::User;
    let last = entries.iter().rposition(is_user).unwrap_or(usize::MAX);
    let first = entries.iter().position(is_user).unwrap_or(usize::MAX);
    // The latest matter most, and the first request says what it is all about.
    let mut room = LONGEST;
    let mut kept = Vec::new();
    let mut left_out = 0;
    for (index, entry) in entries.iter().enumerate().rev() {
        let longest = if index == last {
            LONGEST
        } else {
            LONGEST_MESSAGE
        };
        let Some(line) = line(entry, longest) else {
            continue;
        };
        let size = line.chars().count();
        if index == last || index == first || (left_out == 0 && size <= room) {
            room = room.saturating_sub(size);
            if left_out > 0 {
                kept.push(format!("[{left_out} messages and actions left out]"));
                left_out = 0;
            }
            kept.push(line);
        } else {
            left_out += 1;
        }
    }
    if left_out > 0 {
        kept.push(format!("[{left_out} messages and actions left out]"));
    }
    kept.reverse();
    kept
}

fn tell(introduction: &str, lines: &[String], tasks: &[Task]) -> String {
    let mut text = format!(
        "{introduction}\n\n<conversation>\n{}\n</conversation>",
        lines.join("\n\n")
    );
    if tasks.iter().any(|task| task.status != "completed") {
        text.push_str("\n\nThe plan, as it was:");
        for task in tasks {
            text.push_str(&format!("\n- [{}] {}", task.status, task.text));
        }
    }
    text
}

fn line(entry: &Entry, longest: usize) -> Option<String> {
    match entry.kind {
        EntryKind::User => {
            let images = match entry.images.len() {
                0 => String::new(),
                count => format!(" [{count} attached files, not included]"),
            };
            let who = match entry.code.as_deref() {
                Some(code) if code.starts_with(children::BY_AGENT) => {
                    "Agent of another conversation"
                }
                _ => "User",
            };
            Some(format!("{who}: {}{images}", clip(&entry.text, longest)))
        }
        EntryKind::Assistant if entry.text.trim().is_empty() => None,
        EntryKind::Assistant => Some(format!("Agent: {}", clip(&entry.text, longest))),
        EntryKind::Tool => {
            let tool = entry.tool.as_ref()?;
            let files: Vec<_> = tool
                .diffs
                .iter()
                .map(|diff| diff.path.to_string_lossy())
                .collect();
            let files = match files.is_empty() {
                true => String::new(),
                false => format!(", changing {}", files.join(", ")),
            };
            let title = clip(&tool.title, 300);
            Some(format!("Action ({}): {title}{files}", tool.status))
        }
        EntryKind::Diagram => {
            let diagram: Diagram = serde_json::from_str(&entry.text).ok()?;
            let planned = if diagram.planned {
                ", of what is not coded yet"
            } else {
                ""
            };
            Some(format!("Agent drew a diagram{planned}: {}", diagram.title))
        }
        EntryKind::Artifact => {
            let shown: Shown = serde_json::from_str(&entry.text).ok()?;
            Some(format!(
                "Agent showed artifact {}, version {}: {}",
                shown.artifact, shown.version, shown.title
            ))
        }
        EntryKind::Child => {
            let child: Child = serde_json::from_str(&entry.text).ok()?;
            Some(match child.report {
                None => match child.sent {
                    None => format!("The user opened another conversation: {}", child.title),
                    Some(sent) => format!(
                        "Agent wrote to the conversation \"{}\": {}",
                        child.title,
                        clip(&sent, longest)
                    ),
                },
                Some(report) => format!(
                    "The agent of the conversation \"{}\" reported: {}",
                    child.title,
                    clip(&report.text, longest)
                ),
            })
        }
        EntryKind::Thought | EntryKind::Changes | EntryKind::Notice => None,
    }
}

/// Keeps both ends: the beginning says what it is, the end what came out.
pub(crate) fn clip(text: &str, longest: usize) -> String {
    let text = text.trim();
    let count = text.chars().count();
    if count <= longest {
        return text.into();
    }
    let half = longest / 2;
    let start: String = text.chars().take(half).collect();
    let end: String = text.chars().skip(count - half).collect();
    format!(
        "{start}\n[… {} characters left out …]\n{end}",
        count - 2 * half
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(kind: EntryKind, text: &str) -> Entry {
        Entry {
            seq: 0,
            at: None,
            kind,
            text: text.into(),
            code: None,
            tool: None,
            images: Vec::new(),
        }
    }

    #[test]
    fn a_long_conversation_keeps_its_beginning_and_its_end() {
        assert_eq!(
            transcript(&[entry(EntryKind::Assistant, "hello")], &[]),
            None
        );

        let mut entries = vec![entry(EntryKind::User, "the first request")];
        for index in 0..100 {
            let text = format!("answer {index}. {}", "é".repeat(9_000));
            entries.push(entry(EntryKind::Assistant, &text));
            entries.push(entry(EntryKind::Thought, "secret thought"));
        }
        entries.push(entry(EntryKind::User, "the last request"));
        let task = Task {
            text: "the rest".into(),
            status: "pending".into(),
        };
        let text = transcript(&entries, &[task]).unwrap();
        for part in [
            "first request",
            "last request",
            "answer 99.",
            "[pending] the rest",
        ] {
            assert!(text.contains(part), "{part}");
        }
        assert!(text.contains("messages and actions left out"));
        assert!(!text.contains("answer 50.") && !text.contains("secret"));
        assert!(text.chars().count() < LONGEST + 5_000);
    }

    #[test]
    fn a_question_apart_is_told_what_is_new() {
        let at = |seq, kind, text: &str| Entry {
            seq,
            ..entry(kind, text)
        };
        assert_eq!(of_origin(&[], &[], ""), (None, String::new()));
        let mut entries = vec![
            at(1, EntryKind::User, "paint it"),
            at(2, EntryKind::Assistant, "I begin"),
        ];
        let (all, mark) = of_origin(&entries, &[], "");
        assert!(all.unwrap().contains("User: paint it"));
        assert_eq!(of_origin(&entries, &[], &mark), (None, mark.clone()));

        // The agent went on in the same message, then in another one.
        entries[1].text.push_str(" with blue");
        entries.push(at(3, EntryKind::Assistant, "Done"));
        let (news, next) = of_origin(&entries, &[], &mark);
        let news = news.unwrap();
        assert!(
            news.contains("with blue") && news.contains("Done"),
            "{news}"
        );
        assert!(!news.contains("paint it"));

        // The conversation went back to before what is known.
        entries.truncate(1);
        assert!(
            of_origin(&entries, &[], &next)
                .0
                .unwrap()
                .contains("paint it")
        );
    }
}
