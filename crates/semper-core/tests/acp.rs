//! What ACP says, against what SEMPER does with it. A new version of the protocol that brings something makes
//! this fail, until `acp.txt` tells whether it is used, or why not.

use std::{collections::BTreeSet, path::Path, process::Command};

/// What the protocol only tries, and SEMPER uses: as in `Cargo.toml`. The rest of what it tries is not read.
const TRIED: [&str; 4] = [
    "unstable_prompt_suggestions",
    "unstable_quota",
    "unstable_session_cursors",
    "unstable_session_fork",
];

/// The types of the protocol are in a crate, whose source is on this computer.
fn source() -> Vec<String> {
    let answer = Command::new(env!("CARGO"))
        .args(["metadata", "--format-version", "1", "--offline"])
        // Only what this system needs is here.
        .args(["--filter-platform", "x86_64-pc-windows-msvc"])
        .current_dir(env!("CARGO_MANIFEST_DIR"))
        .output()
        .unwrap();
    let all: serde_json::Value = serde_json::from_slice(&answer.stdout).unwrap();
    let packages = all["packages"].as_array().unwrap();
    let schema = packages
        .iter()
        .find(|package| package["name"] == "agent-client-protocol-schema")
        .unwrap();
    let manifest = Path::new(schema["manifest_path"].as_str().unwrap());
    let folder = manifest.with_file_name("src").join("v1");
    // A whole file may be something that is only tried.
    let list = std::fs::read_to_string(folder.join("mod.rs")).unwrap();
    let mut files = Vec::new();
    let mut tried = false;
    for line in list.lines() {
        if let Some(name) = line
            .strip_prefix("mod ")
            .and_then(|it| it.strip_suffix(';'))
        {
            if !tried {
                files.push(std::fs::read_to_string(folder.join(format!("{name}.rs"))).unwrap());
            }
            tried = false;
        } else if line.starts_with("#[cfg(") {
            tried = !TRIED.iter().any(|name| line.contains(name));
        }
    }
    assert!(files.len() > 5);
    files
}

/// `Type.field` and `Type::Value`, as the crate writes them.
fn words(source: &str) -> BTreeSet<String> {
    let mut all = BTreeSet::new();
    // The type that is read, how far it is from the edge, and whether it has fields.
    let mut inside: Option<(String, usize, bool)> = None;
    let mut tried = false;
    let mut left = false;
    for line in source.lines() {
        if line.starts_with("mod test") {
            break;
        }
        let text = line.trim();
        let edge = line.len() - line.trim_start().len();
        if let Some(rule) = text.strip_prefix("#[cfg(")
            && rule.contains("\"unstable")
            && !TRIED.iter().any(|name| rule.contains(name))
        {
            tried = true;
            continue;
        }
        if text.is_empty() || text.starts_with("//") || text.starts_with('#') {
            continue;
        }
        if let Some((name, from, fields)) = &inside {
            if edge == *from && text.starts_with('}') {
                inside = None;
            } else if edge == from + 4 {
                let word = match fields {
                    true => text
                        .strip_prefix("pub ")
                        .and_then(|text| text.split_once(':')),
                    false => text.split_once([',', '(', '{']),
                };
                if let Some((word, _)) = word
                    && word
                        .trim()
                        .chars()
                        .all(|sign| sign.is_alphanumeric() || sign == '_')
                {
                    if !tried && !left && word != "meta" {
                        let between = if *fields { "." } else { "::" };
                        all.insert(format!("{name}{between}{}", word.trim()));
                    }
                    tried = false;
                }
            }
            continue;
        }
        for (start, fields) in [("pub struct ", true), ("pub enum ", false)] {
            if let Some(rest) = text.strip_prefix(start)
                && rest.ends_with('{')
            {
                let name = rest.split([' ', '<']).next().unwrap();
                inside = Some((name.into(), edge, fields));
                left = tried;
            }
        }
        tried = false;
    }
    all
}

#[test]
fn nothing_of_acp_is_forgotten() {
    // A line is a word of the protocol. Behind ` - `, why SEMPER leaves it.
    let known = include_str!("acp.txt").lines();
    let known = known.filter(|line| !line.is_empty() && !line.starts_with('#'));
    let known: BTreeSet<String> = known
        .map(|line| line.split(" - ").next().unwrap().to_string())
        .collect();
    let told: BTreeSet<String> = source().iter().flat_map(|source| words(source)).collect();
    let new: Vec<_> = told.difference(&known).collect();
    let gone: Vec<_> = known.difference(&told).collect();
    assert!(
        new.is_empty() && gone.is_empty(),
        "ACP changed. Use what is new, or say why not, in tests/acp.txt.\nnew: {new:#?}\ngone: {gone:#?}"
    );
}
