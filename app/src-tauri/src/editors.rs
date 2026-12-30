//! The code editors of this computer, to open a file or a folder there.

use std::{
    path::{Path, PathBuf},
    process::Command,
};

use anyhow::{Context, Result};
use serde::Serialize;

struct Known {
    id: &'static str,
    name: &'static str,
    /// The programs themselves, not their scripts: a file name must never go
    /// through a command line that interprets it.
    places: &'static [(&'static str, &'static str)],
    at: fn(&str, u32) -> Vec<String>,
}

const KNOWN: &[Known] = &[
    Known {
        id: "vscode",
        name: "VS Code",
        places: &[
            ("LOCALAPPDATA", r"Programs\Microsoft VS Code\Code.exe"),
            ("ProgramFiles", r"Microsoft VS Code\Code.exe"),
        ],
        at: |path, line| vec!["--goto".into(), format!("{path}:{line}")],
    },
    Known {
        id: "cursor",
        name: "Cursor",
        places: &[
            ("LOCALAPPDATA", r"Programs\cursor\Cursor.exe"),
            ("ProgramFiles", r"cursor\Cursor.exe"),
        ],
        at: |path, line| vec!["--goto".into(), format!("{path}:{line}")],
    },
    Known {
        id: "zed",
        name: "Zed",
        places: &[
            ("LOCALAPPDATA", r"Programs\Zed\Zed.exe"),
            ("ProgramFiles", r"Zed\Zed.exe"),
        ],
        at: |path, line| vec![format!("{path}:{line}")],
    },
    Known {
        id: "notepad++",
        name: "Notepad++",
        places: &[
            ("ProgramFiles", r"Notepad++\notepad++.exe"),
            ("ProgramFiles(x86)", r"Notepad++\notepad++.exe"),
        ],
        at: |path, line| vec![format!("-n{line}"), path.into()],
    },
];

#[derive(Serialize)]
pub struct Editor {
    id: &'static str,
    name: &'static str,
}

fn program(known: &Known) -> Option<PathBuf> {
    known.places.iter().find_map(|(root, place)| {
        let program = Path::new(&std::env::var_os(root)?).join(place);
        program.is_file().then_some(program)
    })
}

pub fn installed() -> Vec<Editor> {
    KNOWN
        .iter()
        .filter(|known| program(known).is_some())
        .map(|Known { id, name, .. }| Editor { id, name })
        .collect()
}

/// `path` must be absolute, so that it cannot be read as an option.
pub fn open(id: &str, path: &Path, line: Option<u32>) -> Result<()> {
    let known = KNOWN.iter().find(|known| known.id == id);
    let known = known.context("unknown editor")?;
    let program = program(known).context("this editor is no longer there")?;
    let path = path.to_str().context("unreadable file name")?;
    let args = match line {
        Some(line) => (known.at)(path, line),
        None => vec![path.into()],
    };
    Command::new(program)
        .args(args)
        // Set by some parents, it turns these editors into a bare interpreter.
        .env_remove("ELECTRON_RUN_AS_NODE")
        .spawn()
        .context("the editor could not be started")?;
    Ok(())
}
