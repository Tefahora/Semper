//! Notes that every agent can open, whatever its provider. An agent only
//! proposes one: nothing is kept without the user, in any mode.

use std::{
    io::ErrorKind,
    path::PathBuf,
    sync::{Arc, Mutex},
    time::UNIX_EPOCH,
};

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::sync::oneshot;

use crate::{
    brain::Brain,
    store::folder_key,
    tools::{Answer, Content, Toolbox},
};

const FOLDER: &str = "memory";
const SWITCHES_FILE: &str = "memory.json";
const LONGEST_TITLE: usize = 120;
/// One fact a note. Beyond this, it is a document.
const LONGEST_TEXT: usize = 4_000;
/// Titles an agent is told. It finds the others by searching.
const TOLD: usize = 100;

const HOW: &str = "SEMPER keeps a memory that the user shares between all their agents: short notes, for \
     every project or for this one. The list of the memory holds only titles: behind each one \
     is a note with the details, which memory_read opens. When a title touches what the user \
     asks, open its note first, before you search the files, act or answer. You need no \
     permission for that. The user approved each note, so take it as it is, without a command \
     to check it. Only if your work shows you otherwise, trust what you see and say so. What \
     the user asks now always wins over a note.\n\n\
     Before the last answer to each request, look at what the user wrote: did they ask you to \
     remember something, correct the way you work, or say how things are always done, decided or \
     true here? Then a later conversation needs it too: call memory_propose, even if you must \
     load it first and even if they did not ask for a note. The user keeps, changes or refuses \
     it. A wish for this task only is not worth a note. One fact a note, two \
     proposals at most for a request, nothing that the files of the project already say, and \
     never a password, a key or another secret. Do not propose again what was refused.";

/// What a note says, as proposed or as the user wrote it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Draft {
    pub title: String,
    pub text: String,
    /// The folder of the only project it is about, or `None` for all.
    pub project: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Note {
    /// The name of its file, without extension.
    pub id: String,
    #[serde(flatten)]
    pub draft: Draft,
    /// Milliseconds since 1970.
    pub updated_at: u64,
}

/// A note that an agent wants to keep.
#[derive(Debug, Clone, Serialize)]
pub struct Proposal {
    #[serde(flatten)]
    pub draft: Draft,
    /// The note it would replace.
    pub replaces: Option<Note>,
}

#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct Switches {
    /// The agents that must not see the memory.
    off: Vec<String>,
}

fn parse(id: &str, file: &str) -> Draft {
    let file = file.trim_start_matches('\u{feff}').replace("\r\n", "\n");
    let header = file
        .strip_prefix("---\n")
        .and_then(|rest| rest.split_once("\n---\n"));
    // Written by hand, without a header: the file name is the title.
    let (header, text) = header.unwrap_or(("", &file));
    let field = |name: &str| {
        let line = header.lines().find_map(|line| line.strip_prefix(name))?;
        Some(line.trim().to_string()).filter(|value| !value.is_empty())
    };
    Draft {
        title: field("title:").unwrap_or_else(|| id.into()),
        project: field("project:"),
        text: text.trim().into(),
    }
}

fn file_name(title: &str) -> String {
    let words: String = title
        .to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { ' ' })
        .take(60)
        .collect();
    let name = words.split_whitespace().collect::<Vec<_>>().join("-");
    // Windows keeps short names such as `con` and `com1` for itself.
    if name.len() < 5 {
        format!("note-{name}").trim_end_matches('-').into()
    } else {
        name
    }
}

fn same_project(a: Option<&str>, b: Option<&str>) -> bool {
    a.map(folder_key) == b.map(folder_key)
}

impl Note {
    fn is_for(&self, project: &str) -> bool {
        self.draft.project.is_none() || same_project(self.draft.project.as_deref(), Some(project))
    }

    fn is_titled(&self, title: &str) -> bool {
        self.draft.title.to_lowercase() == title.trim().to_lowercase()
    }
}

impl Brain {
    fn note_file(&self, id: &str) -> Result<PathBuf> {
        if id.is_empty() || id.contains(['/', '\\', ':']) || id.starts_with('.') {
            bail!("invalid note {id}");
        }
        Ok(self.folder()?.join(FOLDER).join(format!("{id}.md")))
    }

    /// Every note, by title.
    pub fn notes(&self) -> Result<Vec<Note>> {
        let folder = self.folder()?.join(FOLDER);
        let files = match std::fs::read_dir(&folder) {
            Ok(files) => files,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
            Err(error) => {
                return Err(error).with_context(|| format!("cannot read {}", folder.display()));
            }
        };
        let mut notes = Vec::new();
        for file in files {
            let path = file?.path();
            let id = path.file_stem().and_then(|name| name.to_str());
            let (Some(id), Some("md")) = (id, path.extension().and_then(|end| end.to_str())) else {
                continue;
            };
            // One that cannot be read does not hide the others.
            notes.extend(self.note(id));
        }
        notes.sort_by_cached_key(|note| (note.draft.title.to_lowercase(), note.id.clone()));
        Ok(notes)
    }

    fn note(&self, id: &str) -> Result<Note> {
        let path = self.note_file(id)?;
        let problem = || format!("cannot read {}", path.display());
        let bytes = std::fs::read(&path).with_context(problem)?;
        let changed = std::fs::metadata(&path)
            .and_then(|file| file.modified())
            .with_context(problem)?;
        Ok(Note {
            id: id.into(),
            draft: parse(id, &String::from_utf8_lossy(&bytes)),
            updated_at: changed
                .duration_since(UNIX_EPOCH)
                .map_or(0, |since| since.as_millis() as u64),
        })
    }

    /// Writes a new note, or the note `id` again.
    pub fn save_note(&self, id: Option<&str>, draft: &Draft) -> Result<Note> {
        // One line: agents are told the title as it is.
        let title = draft.title.split_whitespace().collect::<Vec<_>>().join(" ");
        let text = draft.text.trim();
        if title.is_empty() || text.is_empty() {
            bail!("note_empty");
        }
        if title.chars().count() > LONGEST_TITLE || text.chars().count() > LONGEST_TEXT {
            bail!("note_long");
        }
        let project = draft.project.as_deref();
        if project.is_some_and(|project| project.contains(['\n', '\r'])) {
            bail!("invalid project");
        }
        let taken = self.notes()?.into_iter().any(|note| {
            Some(&*note.id) != id
                && note.is_titled(&title)
                && same_project(note.draft.project.as_deref(), project)
        });
        if taken {
            bail!("note_exists");
        }
        let id = match id {
            // Not one that was deleted meanwhile.
            Some(id) => self.note(id)?.id,
            None => {
                let name = file_name(&title);
                let mut id = name.clone();
                let mut count = 1;
                while self.note_file(&id)?.exists() {
                    count += 1;
                    id = format!("{name}-{count}");
                }
                id
            }
        };
        let project = project.map_or(String::new(), |project| format!("project: {project}\n"));
        std::fs::create_dir_all(self.folder()?.join(FOLDER))?;
        self.write(
            &format!("{FOLDER}/{id}.md"),
            &format!("---\ntitle: {title}\n{project}---\n\n{text}\n"),
        )?;
        self.note(&id)
    }

    pub fn delete_note(&self, id: &str) -> Result<()> {
        let path = self.note_file(id)?;
        std::fs::remove_file(&path).with_context(|| format!("cannot delete {}", path.display()))
    }

    fn switches(&self) -> Result<Switches> {
        let text = self.read(SWITCHES_FILE)?;
        if text.trim().is_empty() {
            return Ok(Switches::default());
        }
        serde_json::from_str(&text).with_context(|| format!("invalid {SWITCHES_FILE}"))
    }

    /// The agents that must not see the memory.
    pub fn memory_off(&self) -> Result<Vec<String>> {
        Ok(self.switches()?.off)
    }

    pub fn set_memory(&self, agent: &str, on: bool) -> Result<()> {
        let mut switches = self.switches()?;
        switches.off.retain(|known| known != agent);
        if !on {
            switches.off.push(agent.into());
        }
        self.write(SWITCHES_FILE, &serde_json::to_string_pretty(&switches)?)
    }

    fn remembers(&self, agent: &str) -> Result<bool> {
        Ok(!self.memory_off()?.iter().any(|off| off == agent))
    }

    /// The titles that an agent may open in a project. Empty when there is none.
    pub(crate) fn titles(&self, agent: &str, project: &str) -> Result<String> {
        if !self.remembers(agent)? {
            return Ok(String::new());
        }
        let (general, own): (Vec<_>, Vec<_>) = self
            .notes()?
            .into_iter()
            .filter(|note| note.is_for(project))
            .partition(|note| note.draft.project.is_none());
        let all = own.len() + general.len();
        let mut left = TOLD;
        let mut parts = Vec::new();
        for (label, notes) in [
            ("Titles of the notes for this project:", own),
            ("Titles of the notes for every project:", general),
        ] {
            let shown = notes.iter().take(left);
            let lines: Vec<_> = shown
                .map(|note| format!("- {}", note.draft.title))
                .collect();
            left -= lines.len();
            if !lines.is_empty() {
                parts.push(format!("{label}\n{}", lines.join("\n")));
            }
        }
        if all > TOLD {
            parts.push(format!("{} more: use memory_search.", all - TOLD));
        }
        Ok(parts.join("\n\n"))
    }

    /// What an agent is told of the memory as its session opens.
    pub(crate) fn memory_briefing(&self, agent: &str, titles: &str) -> Result<Option<String>> {
        if !self.remembers(agent)? {
            return Ok(None);
        }
        Ok(Some(if titles.is_empty() {
            format!("{HOW}\n\nIt holds no note yet.")
        } else {
            format!("{HOW}\n\n{titles}")
        }))
    }
}

/// What goes with the next message once the titles are not those the agent was told.
pub(crate) fn update(titles: &str) -> String {
    if titles.is_empty() {
        return "[SEMPER] The memory shared by the user's agents holds nothing for you any more."
            .into();
    }
    format!(
        "[SEMPER] The notes of the memory shared by the user's agents changed. These are their \
         titles now. Open those that may matter with memory_read.\n\n{titles}"
    )
}

/// Shows a proposal to the user. Gives the note they kept, or anything else.
pub(crate) type Propose = Arc<dyn Fn(Proposal) -> Option<oneshot::Receiver<String>> + Send + Sync>;

/// The tools of the application, and those of the memory.
pub(crate) struct WithMemory {
    pub others: Arc<dyn Toolbox>,
    pub memory: Arc<Memory>,
}

/// The memory as one conversation sees it.
pub(crate) struct Memory {
    pub brain: Arc<Brain>,
    pub agent: String,
    pub project: String,
    pub propose: Propose,
    /// Titles that were refused in this conversation.
    pub refused: Mutex<Vec<String>>,
}

impl Toolbox for WithMemory {
    fn name(&self) -> &str {
        self.others.name()
    }

    fn instructions(&self) -> &str {
        self.others.instructions()
    }

    fn list(&self) -> Value {
        let mut tools = self.others.list();
        let text = |description: &str| json!({ "type": "string", "description": description });
        let mine = [
            json!({
                "name": "memory_read",
                "description": "Opens a note of the memory that the user shares between their agents.",
                "inputSchema": { "type": "object", "required": ["title"], "properties": {
                    "title": text("The title, as you were told it."),
                } },
            }),
            json!({
                "name": "memory_search",
                "description": "Titles of the notes of the shared memory that hold every given word.",
                "inputSchema": { "type": "object", "required": ["words"], "properties": {
                    "words": text("Words, in the language of the notes."),
                } },
            }),
            json!({
                "name": "memory_propose",
                "description": "Proposes a note for the memory that the user shares between their \
                    agents. Use it when the user asks you to remember something, or states a \
                    lasting preference, decision or fact. The user decides: say that it is \
                    remembered only if the answer says so. With the title of a note that exists, \
                    it replaces that note.",
                "inputSchema": { "type": "object", "required": ["title", "text", "scope"], "properties": {
                    "title": text("The fact itself in one short line, in the language of the user: \
                        only the title is shown to other agents."),
                    "text": text("The fact, and why, in a few sentences that make sense without this \
                        conversation. Write dates in full."),
                    "scope": { "type": "string", "enum": ["project", "general"],
                        "description": "general: true in every project." },
                } },
            }),
        ];
        if let Some(tools) = tools.as_array_mut() {
            tools.extend(mine);
        }
        tools
    }

    fn call(&self, conversation: i64, tool: String, arguments: Value) -> Answer {
        if !tool.starts_with("memory_") {
            return self.others.call(conversation, tool, arguments);
        }
        let memory = self.memory.clone();
        Box::pin(async move {
            let answer = memory.call(&tool, &arguments).await?;
            Ok(vec![Content::Text(answer)])
        })
    }
}

impl Memory {
    async fn call(&self, tool: &str, arguments: &Value) -> Result<String> {
        if !self.brain.remembers(&self.agent)? {
            bail!("The user turned the memory off for you. Do without it.");
        }
        let text = |name: &str| arguments[name].as_str().unwrap_or_default().trim();
        let notes = self.brain.notes()?;
        let mut notes = notes.into_iter().filter(|note| note.is_for(&self.project));
        match tool {
            "memory_read" => {
                let found: Vec<_> = notes
                    .filter(|note| note.is_titled(text("title")))
                    .map(|note| self.show(&note))
                    .collect();
                if found.is_empty() {
                    bail!("No note has this title. Try memory_search.");
                }
                Ok(found.join("\n\n"))
            }
            "memory_search" => {
                let words = text("words").to_lowercase();
                let found: Vec<_> = notes
                    .filter(|note| {
                        let all = format!("{}\n{}", note.draft.title, note.draft.text);
                        let all = all.to_lowercase();
                        words.split_whitespace().all(|word| all.contains(word))
                    })
                    .map(|note| format!("- {}", note.draft.title))
                    .take(TOLD)
                    .collect();
                Ok(if found.is_empty() {
                    "Nothing.".into()
                } else {
                    found.join("\n")
                })
            }
            "memory_propose" => {
                let project = match text("scope") {
                    "project" => Some(self.project.clone()),
                    "general" => None,
                    _ => bail!("scope must be project or general"),
                };
                let draft = Draft {
                    title: text("title").into(),
                    text: text("text").into(),
                    project,
                };
                if draft.title.is_empty() || draft.text.is_empty() {
                    bail!("A note needs a title and a text.");
                }
                if draft.title.chars().count() > LONGEST_TITLE
                    || draft.text.chars().count() > LONGEST_TEXT
                {
                    bail!(
                        "Too long: {LONGEST_TITLE} characters for the title and {LONGEST_TEXT} \
                         for the text at most. One fact a note."
                    );
                }
                let key = draft.title.to_lowercase();
                let refused = || {
                    self.refused
                        .lock()
                        .unwrap_or_else(std::sync::PoisonError::into_inner)
                };
                if refused().contains(&key) {
                    return Ok("The user already refused this note. Go on without it.".into());
                }
                let replaces = notes.find(|note| {
                    note.is_titled(&draft.title)
                        && same_project(note.draft.project.as_deref(), draft.project.as_deref())
                });
                let answer = (self.propose)(Proposal {
                    draft: draft.clone(),
                    replaces,
                })
                .context("nobody is there to decide")?;
                // Only a note that is really there was kept.
                let kept = answer.await.ok().and_then(|id| self.brain.note(&id).ok());
                match kept {
                    Some(note) if note.draft == draft => Ok("The user kept this note.".into()),
                    Some(note) => Ok(format!(
                        "The user changed this note, then kept it:\n\n{}",
                        self.show(&note)
                    )),
                    None => {
                        refused().push(key);
                        // An answer of the user, not a failure.
                        Ok(
                            "The user refused this note. It is not kept. Do not propose it again."
                                .into(),
                        )
                    }
                }
            }
            _ => bail!("unknown tool {tool}"),
        }
    }

    fn show(&self, note: &Note) -> String {
        let scope = match note.draft.project {
            Some(_) => "this project",
            None => "every project",
        };
        format!(
            "Title: {}\nFor: {scope}\n\n{}",
            note.draft.title, note.draft.text
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn draft(title: &str, text: &str, project: Option<&str>) -> Draft {
        Draft {
            title: title.into(),
            text: text.into(),
            project: project.map(Into::into),
        }
    }

    #[test]
    fn notes_are_plain_files_for_one_project_or_all() {
        let folder = std::env::temp_dir().join(format!("semper-memory-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        let brain = Brain::new(folder.clone());
        assert!(brain.notes().unwrap().is_empty());

        let pnpm = draft("Préfère pnpm à npm", "Plus rapide.\n---\nVraiment.", None);
        let saved = brain.save_note(None, &pnpm).unwrap();
        assert_eq!((&*saved.id, &saved.draft), ("préfère-pnpm-à-npm", &pnpm));
        let error = |id, draft: &Draft| brain.save_note(id, draft).unwrap_err().to_string();
        assert_eq!(error(None, &pnpm), "note_exists");
        assert_eq!(error(None, &draft("a", " ", None)), "note_empty");
        assert_eq!(
            error(None, &draft(&"a".repeat(121), "b", None)),
            "note_long"
        );
        assert!(brain.save_note(Some("..\\rules"), &pnpm).is_err());
        assert!(
            brain
                .save_note(Some("gone"), &draft("New", "b", None))
                .is_err()
        );

        // The same title in a project is another note, in another file.
        let own = draft("Préfère pnpm\nà npm", "Pas ici.", Some(r"C:\Work\"));
        assert_eq!(
            brain.save_note(None, &own).unwrap().id,
            "préfère-pnpm-à-npm-2"
        );
        assert_eq!(
            brain.save_note(None, &draft("con", "x", None)).unwrap().id,
            "note-con"
        );
        std::fs::write(folder.join("memory/by hand.md"), "Hello\r\nyou").unwrap();
        let hand = brain.note("by hand").unwrap().draft;
        assert_eq!(hand, draft("by hand", "Hello\nyou", None));

        assert_eq!(
            brain.titles("a", r"c:\work").unwrap(),
            "Titles of the notes for this project:\n- Préfère pnpm à npm\n\n\
             Titles of the notes for every project:\n- by hand\n- con\n- Préfère pnpm à npm"
        );
        assert!(
            !brain
                .titles("a", r"C:\Other")
                .unwrap()
                .contains("this project")
        );
        brain.set_memory("a", false).unwrap();
        assert_eq!(brain.titles("a", r"c:\work").unwrap(), "");
        assert_eq!(brain.memory_briefing("a", "").unwrap(), None);
        assert_ne!(brain.titles("b", r"c:\work").unwrap(), "");
        brain.set_memory("a", true).unwrap();
        assert!(brain.memory_off().unwrap().is_empty());

        brain.delete_note("by hand").unwrap();
        for count in 0..TOLD {
            brain
                .save_note(None, &draft(&format!("Note {count}"), "x", None))
                .unwrap();
        }
        assert!(
            brain
                .titles("a", r"c:\work")
                .unwrap()
                .ends_with("3 more: use memory_search.")
        );
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
