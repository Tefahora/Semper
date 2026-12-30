//! What the user wants every agent to know, whatever its provider. Plain files,
//! which the user can read, change and take elsewhere.

use std::{io::ErrorKind, path::PathBuf};

use anyhow::{Context, Result};

use crate::{accounts::Accounts, files::write_whole};

/// The same file as at the root of a project, for all of them.
const RULES_FILE: &str = "AGENTS.md";

const RULES: &str = "The user wrote these rules in the AGENTS.md that SEMPER, the application that \
     runs you, gives to every agent for every project. Where the rules of a project differ, follow \
     the project. When the user changes them, SEMPER adds the new ones to their next message.";

pub struct Brain {
    folder: PathBuf,
    pub(crate) accounts: Accounts,
}

impl Brain {
    pub fn new(folder: PathBuf) -> Self {
        Self {
            folder,
            accounts: Accounts::default(),
        }
    }

    /// The folder that holds everything, made if needed.
    pub fn folder(&self) -> Result<&PathBuf> {
        std::fs::create_dir_all(&self.folder)
            .with_context(|| format!("cannot create {}", self.folder.display()))?;
        Ok(&self.folder)
    }

    /// Empty if the file does not exist.
    pub(crate) fn read(&self, name: &str) -> Result<String> {
        let file = self.folder.join(name);
        match std::fs::read_to_string(&file) {
            Ok(text) => Ok(text),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(String::new()),
            Err(error) => Err(error).with_context(|| format!("cannot read {}", file.display())),
        }
    }

    /// Never half written, even if the computer stops.
    pub(crate) fn write(&self, name: &str, text: &str) -> Result<()> {
        Ok(write_whole(&self.folder()?.join(name), text.as_bytes())?)
    }

    /// The file where the user writes what every agent must know, made if needed.
    /// Nothing else is said to agents about how they work.
    pub fn rules_file(&self) -> Result<PathBuf> {
        let file = self.folder()?.join(RULES_FILE);
        std::fs::OpenOptions::new()
            .append(true)
            .create(true)
            .open(&file)
            .with_context(|| format!("cannot open {}", file.display()))?;
        Ok(file)
    }

    /// Empty when the user wrote none.
    pub(crate) fn rules(&self) -> Result<String> {
        let file = self.folder.join(RULES_FILE);
        let bytes = match std::fs::read(&file) {
            Ok(bytes) => bytes,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(String::new()),
            Err(error) => {
                return Err(error).with_context(|| format!("cannot read {}", file.display()));
            }
        };
        // Any editor may have written it: one wrong letter must not stop every agent.
        let text = match bytes.strip_prefix(b"\xff\xfe") {
            Some(wide) => {
                let wide = wide.as_chunks().0.iter();
                let wide: Vec<u16> = wide.map(|two| u16::from_le_bytes(*two)).collect();
                String::from_utf16_lossy(&wide)
            }
            None => String::from_utf8_lossy(&bytes).into_owned(),
        };
        // Some editors of Windows begin a file with this mark.
        Ok(text.trim_start_matches('\u{feff}').trim().into())
    }
}

/// What an agent is told as its session opens.
pub(crate) fn briefing(rules: &str) -> Option<String> {
    let rules = rules.trim();
    (!rules.is_empty()).then(|| format!("{RULES}\n\n{rules}"))
}

/// What goes with the next message once the rules are not those the agent was
/// told. Some agents keep for good what their session opened with.
pub(crate) fn update(rules: &str) -> String {
    match briefing(rules) {
        Some(briefing) => format!(
            "[SEMPER] The user changed their rules. These replace the earlier ones from now on.\n\n\
             {briefing}"
        ),
        None => "[SEMPER] The user removed the rules of the AGENTS.md that SEMPER gives to every \
                 agent. They no longer apply."
            .into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_rules_are_a_file_of_the_user() {
        let folder = std::env::temp_dir().join(format!("semper-brain-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        let brain = Brain::new(folder.clone());
        assert_eq!(brain.rules().unwrap(), "");
        assert!(briefing(&brain.rules().unwrap()).is_none());

        let file = brain.rules_file().unwrap();
        assert!(file.ends_with("AGENTS.md") && file.is_file());
        std::fs::write(&file, "\u{feff}Say please.\r\n").unwrap();
        assert_eq!(brain.rules().unwrap(), "Say please.");
        // As the console of Windows, then an old editor, would write it.
        let wide = "\u{feff}Dis été.".encode_utf16();
        let wide: Vec<u8> = wide.flat_map(u16::to_le_bytes).collect();
        std::fs::write(&file, wide).unwrap();
        assert_eq!(brain.rules().unwrap(), "Dis été.");
        std::fs::write(&file, b"Dis \xe9t\xe9.").unwrap();
        assert_eq!(brain.rules().unwrap(), "Dis \u{fffd}t\u{fffd}.");
        std::fs::write(&file, "Say please.").unwrap();
        // Opening it again changes nothing.
        brain.rules_file().unwrap();
        assert_eq!(brain.rules().unwrap(), "Say please.");
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
