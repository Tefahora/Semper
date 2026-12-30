//! A project at a glance. What SEMPER finds in the files is certain. What an
//! agent explains is kept apart, and always points to lines that exist.

use std::{
    collections::{BTreeMap, BTreeSet, HashMap},
    path::Path,
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::{
    diagram::{self, Diagram, LaneKind},
    files::{self, project_files, text_inside},
    layers::Detail,
    links::{self, Links},
    places::{self, Places},
    store::{Store, folder_key},
    tools::{Answer, Content, Toolbox},
    zones,
};

/// One or two sentences: the page is read in a minute.
const LONGEST_CLAIM: usize = 500;
/// Lines that a source may cover. More would prove nothing.
pub(crate) const LONGEST_SOURCE: usize = 80;
/// Agents often count a few lines too many at the end of a file. Further, they did not read it.
const BEYOND: usize = 3;
/// Lines shown for a link between two parts.
const PROOFS: usize = 3;
/// These rarely import code: no link is missing for them.
const NO_IMPORTS: [&str; 4] = ["HTML", "CSS", "SQL", "Shell"];
/// A part with more than one line of code out of so many must be explained.
const LARGE: usize = 10;
/// Lines of a file that is not seen whole at a glance.
const LONG: usize = 40;
/// Blocks side by side that a window shows without scrolling.
const ACROSS: usize = 4;
/// Parts that an agent is told, the largest first.
pub(crate) const TOLD: usize = 40;

const LANGUAGES: &[(&str, &[&str])] = &[
    ("Rust", &["rs"]),
    ("TypeScript", &["ts", "tsx", "mts", "cts"]),
    ("JavaScript", &["js", "jsx", "mjs", "cjs"]),
    ("Python", &["py", "pyw"]),
    ("C#", &["cs"]),
    ("C/C++", &["c", "h", "cc", "cpp", "cxx", "hpp", "hh"]),
    ("Java", &["java"]),
    ("Kotlin", &["kt", "kts"]),
    ("Go", &["go"]),
    ("Swift", &["swift"]),
    ("Ruby", &["rb"]),
    ("PHP", &["php"]),
    ("Dart", &["dart"]),
    ("Lua", &["lua"]),
    ("Scala", &["scala"]),
    ("Zig", &["zig"]),
    ("HTML", &["html", "htm"]),
    ("CSS", &["css", "scss", "sass", "less"]),
    ("Vue", &["vue"]),
    ("Svelte", &["svelte"]),
    ("SQL", &["sql"]),
    ("Shell", &["sh", "bash", "ps1", "psm1", "bat", "cmd"]),
];

#[derive(Debug, Serialize)]
pub struct Project {
    pub readme: Option<String>,
    pub licence: Option<Licence>,
    /// Lines of code by language, the most used first.
    pub languages: Vec<(&'static str, usize)>,
    pub parts: Vec<Part>,
    /// Which part needs which other, as their code says it.
    pub links: Vec<Link>,
    /// Languages of the project whose links are not looked for.
    pub unread: Vec<&'static str>,
    /// There are more files than those.
    pub truncated: bool,
    pub explanation: Option<Explanation>,
    /// It was explained with other folders than those of now.
    pub outdated: bool,
    /// What each source of each block of its diagram says now.
    pub code: Vec<Vec<String>>,
    /// Its blocks that can be entered.
    pub deep: Vec<String>,
    /// What each source of each step of its example says now.
    pub example_code: Vec<Vec<String>>,
    /// What each source of each table of its data says now.
    pub data_code: Vec<Vec<String>>,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Licence {
    /// Its usual short name, or `None` for one to read.
    pub name: Option<&'static str>,
    pub file: String,
}

#[derive(Debug, Serialize)]
pub struct Part {
    /// Relative to the first folder, with `/`, and empty for its root. Whole in
    /// another folder.
    pub path: String,
    /// Named the same way.
    pub files: Vec<String>,
    /// Lines of code.
    pub lines: usize,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Link {
    pub from: String,
    pub to: String,
    /// The first lines that say it.
    pub proofs: Vec<Proof>,
    /// How many lines say it.
    pub count: usize,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Proof {
    pub path: String,
    pub line: usize,
}

/// What an agent said of a project.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Explanation {
    pub agent: String,
    /// Milliseconds since 1970.
    pub at: u64,
    pub purpose: Claim,
    pub diagram: Diagram,
    /// What happens when it is used: exchanges. Pages of before have none.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub example: Option<Diagram>,
    /// What it keeps: tables. Only of a project that has some.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub data: Option<Diagram>,
    pub start: Vec<Claim>,
    /// The folders of the project besides the first, as they were then.
    #[serde(default)]
    pub folders: Vec<String>,
    /// The blocks that were entered.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub details: Vec<Detail>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Claim {
    /// A command, or nothing for the whole project and for a step done by hand.
    pub about: String,
    pub text: String,
    /// Where to type a command. Empty for the root.
    pub folder: String,
    pub sources: Vec<Source>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Source {
    pub path: String,
    pub line: usize,
    pub end: usize,
    /// Of what these lines said.
    mark: String,
    /// They no longer say it.
    pub stale: bool,
}

/// Reads the whole project: call it where blocking is allowed. Its licence and
/// its first text are those of its first folder.
pub(crate) fn overview(places: &Places) -> Project {
    let mut all = overview_of(places.main(), None);
    for root in places.others() {
        let one = named_from(root, overview_of(Path::new(root), None));
        for (language, lines) in one.languages {
            let mut known = all.languages.iter_mut();
            match known.find(|(known, _)| *known == language) {
                Some((_, total)) => *total += lines,
                None => all.languages.push((language, lines)),
            }
        }
        all.parts.extend(one.parts);
        all.links.extend(one.links);
        for language in one.unread {
            if !all.unread.contains(&language) {
                all.unread.push(language);
            }
        }
        all.truncated |= one.truncated;
    }
    all.languages
        .sort_by_key(|(_, lines)| std::cmp::Reverse(*lines));
    all
}

/// A folder of the project, with the names that it has in the whole.
fn named_from(root: &str, mut one: Project) -> Project {
    let name = |path: &mut String| *path = places::join(root, path);
    for part in &mut one.parts {
        name(&mut part.path);
        part.files.iter_mut().for_each(name);
    }
    for link in &mut one.links {
        name(&mut link.from);
        name(&mut link.to);
        link.proofs
            .iter_mut()
            .for_each(|proof| name(&mut proof.path));
    }
    one
}

/// The files of some parts of the project.
pub(crate) fn files_in(places: &Places, parts: &[String]) -> Vec<String> {
    let roots: BTreeSet<&str> = parts.iter().map(|part| places.root(part)).collect();
    let mut found = Vec::new();
    for root in roots {
        let files = project_files(places.folder(root));
        for (path, files) in zones::parts(files.iter().map(String::as_str)) {
            if parts.contains(&places::join(root, path)) {
                found.extend(files.into_iter().map(|file| places::join(root, file)));
            }
        }
    }
    found
}

/// Some files of the project, each as a part of its own.
pub(crate) fn inside(places: &Places, files: &[String]) -> Project {
    // A block has files of one folder only.
    let root = files.first().map_or("", |file| places.root(file));
    let only = files.iter().map(|file| places.split(file).1).collect();
    named_from(root, overview_of(places.folder(root), Some(&only)))
}

/// `only`: these files, each as a part.
fn overview_of(folder: &Path, only: Option<&BTreeSet<&str>>) -> Project {
    let files = project_files(folder);
    let mut languages: BTreeMap<&str, usize> = BTreeMap::new();
    let mut lines: BTreeMap<&str, usize> = BTreeMap::new();
    let names = files.iter().map(String::as_str);
    let zones: Vec<(&str, Vec<&str>)> = match only {
        Some(only) => names
            .filter(|file| only.contains(file))
            .map(|file| (file, vec![file]))
            .collect(),
        None => zones::parts(names).into_iter().collect(),
    };
    let part_of: HashMap<&str, &str> = zones
        .iter()
        .flat_map(|(path, files)| files.iter().map(|file| (*file, *path)))
        .collect();
    let links = Links::new(&files, |file| text_inside(folder, file).ok());
    let mut linked: BTreeMap<(&str, &str), (Vec<Proof>, usize)> = BTreeMap::new();
    for file in &files {
        let Some(&from) = part_of.get(&**file) else {
            continue;
        };
        let language = language(file);
        if language.is_none() && !file.ends_with("Cargo.toml") && !file.ends_with("package.json") {
            continue;
        }
        let bytes = code(&folder.join(file));
        if let Some(language) = language {
            let count = count_lines(&bytes);
            *languages.entry(language).or_default() += count;
            lines.insert(file, count);
        }
        for (needed, line) in links.of(file, &String::from_utf8_lossy(&bytes)) {
            let Some(&to) = part_of.get(needed).filter(|to| **to != from) else {
                continue;
            };
            let (proofs, count) = linked.entry((from, to)).or_default();
            // One line may need several files of a part.
            if proofs
                .last()
                .is_some_and(|last| last.path == *file && last.line == line)
            {
                continue;
            }
            *count += 1;
            if proofs.len() < PROOFS {
                proofs.push(Proof {
                    path: file.clone(),
                    line,
                });
            }
        }
    }
    let links = linked
        .into_iter()
        .map(|((from, to), (proofs, count))| Link {
            from: from.into(),
            to: to.into(),
            proofs,
            count,
        })
        .collect();
    let parts = zones
        .into_iter()
        .map(|(path, files)| Part {
            path: path.into(),
            lines: files.iter().filter_map(|file| lines.get(file)).sum(),
            files: files.into_iter().map(Into::into).collect(),
        })
        .collect();
    let mut languages: Vec<_> = languages
        .into_iter()
        .filter(|(_, lines)| *lines > 0)
        .collect();
    languages.sort_by_key(|(_, lines)| std::cmp::Reverse(*lines));
    let root = |names: &[&str]| {
        let mut found = files.iter().filter(|file| !file.contains('/'));
        found.find(|file| {
            let name = file.to_lowercase();
            names.iter().any(|start| name.starts_with(start))
        })
    };
    let read = |file: &String| Some((file.clone(), text_inside(folder, file).ok()?));
    Project {
        readme: root(&["readme"]).cloned(),
        licence: root(&["license", "licence", "copying", "unlicense"])
            .and_then(read)
            .map(|(file, text)| Licence {
                name: licence(&text),
                file,
            }),
        unread: languages
            .iter()
            .map(|(name, _)| *name)
            .filter(|name| !links::READ.contains(name) && !NO_IMPORTS.contains(name))
            .collect(),
        languages,
        parts,
        links,
        truncated: files.len() >= files::LIMIT,
        explanation: None,
        outdated: false,
        code: Vec::new(),
        deep: Vec::new(),
        example_code: Vec::new(),
        data_code: Vec::new(),
    }
}

pub(crate) fn language(file: &str) -> Option<&'static str> {
    let (_, extension) = file.rsplit_once('.')?;
    let extension = extension.to_lowercase();
    let known = |(_, all): &&(&str, &[&str])| all.contains(&&*extension);
    LANGUAGES.iter().find(known).map(|(name, _)| *name)
}

/// Nothing for a file too large to be written by hand, or that cannot be read.
fn code(path: &Path) -> Vec<u8> {
    match path.metadata() {
        Ok(data) if data.len() <= files::MAX_TEXT => std::fs::read(path).unwrap_or_default(),
        _ => Vec::new(),
    }
}

fn count_lines(bytes: &[u8]) -> usize {
    let ends = bytes.iter().filter(|byte| **byte == b'\n').count();
    ends + usize::from(bytes.last().is_some_and(|byte| *byte != b'\n'))
}

fn licence(text: &str) -> Option<&'static str> {
    let start: String = text.chars().take(3000).collect();
    let words: Vec<&str> = start.split_whitespace().collect();
    let start = words.join(" ").to_lowercase();
    let has = |words: &str| start.contains(words);
    // Conditions were added to a known one.
    if has("commons clause") {
        return None;
    }
    // The GNU ones name each other further down.
    let title: String = start.chars().take(120).collect();
    let version = |third, second| {
        if title.contains("version 3") {
            Some(third)
        } else if title.contains("version 2") {
            Some(second)
        } else {
            None
        }
    };
    if start.starts_with("gnu affero general public license") {
        return version("AGPL-3.0", "AGPL");
    }
    if start.starts_with("gnu lesser general public license") {
        return version("LGPL-3.0", "LGPL-2.1");
    }
    if start.starts_with("gnu general public license") {
        return version("GPL-3.0", "GPL-2.0");
    }
    if has("apache license version 2.0") {
        Some("Apache-2.0")
    } else if has("mozilla public license version 2.0") {
        Some("MPL-2.0")
    } else if has("permission is hereby granted, free of charge") {
        Some("MIT")
    } else if has("permission to use, copy, modify, and/or distribute this software") {
        Some("ISC")
    } else if has("redistribution and use in source and binary forms") {
        Some("BSD")
    } else if has("this is free and unencumbered software") {
        Some("Unlicense")
    } else {
        None
    }
}

impl Explanation {
    /// Whether it is about these folders.
    /// The same with the files of folders that are somewhere else.
    pub(crate) fn moved<'a>(self, folders: impl Iterator<Item = (&'a str, &'a str)>) -> Self {
        let Ok(mut text) = serde_json::to_string(&self) else {
            return self;
        };
        for (from, to) in folders {
            // A whole path begins its text, with `/` as everywhere here.
            for end in ['/', '"'] {
                text = text.replace(&format!("\"{from}{end}"), &format!("\"{to}{end}"));
            }
        }
        serde_json::from_str(&text).unwrap_or(self)
    }

    pub(crate) fn covers(&self, places: &Places) -> bool {
        let keys = |folders: &[String]| -> BTreeSet<String> {
            folders.iter().map(|folder| folder_key(folder)).collect()
        };
        keys(&self.folders) == keys(places.others())
    }

    /// Finds the lines of the texts again where the files are now, and marks
    /// those that are gone. The diagrams do it for their own.
    pub(crate) fn review(&mut self, places: &Places) {
        let mut read: BTreeMap<String, Option<String>> = BTreeMap::new();
        let claims = std::iter::once(&mut self.purpose).chain(&mut self.start);
        for source in claims.flat_map(|claim| &mut claim.sources) {
            let text = read
                .entry(source.path.clone())
                .or_insert_with(|| places.text(&source.path).ok());
            source.review(text.as_deref().unwrap_or_default());
        }
    }
}

impl Source {
    /// Reads `path:12` or `path:12-30`.
    pub(crate) fn new(places: &Places, written: &str) -> Result<Self> {
        let (path, lines) = written.rsplit_once(':').context("no line")?;
        let (line, end) = lines.split_once('-').unwrap_or((lines, lines));
        let (line, end): (usize, usize) = (line.trim().parse()?, end.trim().parse()?);
        let path = places.name(path);
        let text = places.text(&path)?;
        let lines: Vec<&str> = text.lines().collect();
        if line == 0 || end < line || line > lines.len() || end > lines.len() + BEYOND {
            bail!("the file has {} lines", lines.len());
        }
        let end = end.min(lines.len());
        if end - line >= LONGEST_SOURCE {
            bail!("{LONGEST_SOURCE} lines at most");
        }
        let cited = &lines[line - 1..end];
        if cited.iter().all(|line| line.trim().is_empty()) {
            bail!("nothing is written there");
        }
        Ok(Self {
            path,
            line,
            end,
            mark: mark(cited),
            stale: false,
        })
    }

    pub(crate) fn review(&mut self, text: &str) {
        let lines: Vec<&str> = text.lines().collect();
        let size = self.end - self.line + 1;
        // Usually nothing moved.
        let here = lines.get(self.line - 1..self.end);
        if here.is_some_and(|lines| mark(lines) == self.mark) {
            self.stale = false;
            return;
        }
        let found = lines
            .windows(size)
            .enumerate()
            .filter(|(_, lines)| mark(lines) == self.mark)
            .map(|(place, _)| place + 1)
            .min_by_key(|line| line.abs_diff(self.line));
        self.stale = found.is_none();
        if let Some(line) = found {
            (self.line, self.end) = (line, line + size - 1);
        }
    }
}

/// The same however the lines are indented.
fn mark(lines: &[&str]) -> String {
    let lines: Vec<&str> = lines.iter().map(|line| line.trim()).collect();
    files::fingerprint(lines.join("\n").as_bytes())
}

/// The tools of the application, and those of the page of the project.
pub(crate) struct WithProject {
    pub others: Arc<dyn Toolbox>,
    pub page: Arc<Page>,
}

/// Where the agent of a conversation explains the project.
pub(crate) struct Page {
    pub agent: String,
    pub places: Places,
    /// The project itself, even from a separate copy.
    pub project: String,
    /// See `Conversation::moved`.
    pub moved: Vec<(String, String)>,
    pub store: Arc<Mutex<Store>>,
}

impl Page {
    /// The page of the project, seen from where the agent works.
    pub(crate) fn read(&self, store: &Store) -> Result<Option<Explanation>> {
        let page = store.explanation(&self.project)?;
        let there = || self.moved.iter().map(|(from, to)| (&**from, &**to));
        Ok(page.map(|page| page.moved(there())))
    }

    pub(crate) fn write(&self, store: &Store, page: Explanation) -> Result<()> {
        let back = self.moved.iter().map(|(from, to)| (&**to, &**from));
        store.set_explanation(&self.project, &page.moved(back))
    }
}

impl Toolbox for WithProject {
    fn name(&self) -> &str {
        self.others.name()
    }

    fn instructions(&self) -> &str {
        self.others.instructions()
    }

    fn list(&self) -> Value {
        let mut tools = self.others.list();
        let text = |description: &str| json!({ "type": "string", "description": description });
        let list = |items: Value, description: &str| json!({ "type": "array", "items": items, "description": description });
        let sources = list(
            json!({ "type": "string" }),
            &format!(
                "Where it can be seen: path:12 or path:12-30, relative to the project, or the whole path in \
                 another folder of it. The few lines that show it best, one to three sources of \
                 {LONGEST_SOURCE} lines at most each."
            ),
        );
        let mut diagram = diagram::schema();
        let block = &mut diagram["properties"]["blocks"]["items"];
        block["properties"]["parts"] = list(
            json!({ "type": "string" }),
            "The parts of project_parts it stands for, spelled the same. Empty only outside the \
             code of this project.",
        );
        if let Some(required) = block["required"].as_array_mut() {
            required.push(json!("parts"));
        }
        diagram["description"] = json!(
            "The architecture of the project at a glance. Each block is something the project \
             has, named by what it does for someone who does not know it, not by its folder: 5 to \
             10 blocks, several parts in one block if they serve the same thing. Every large part \
             is in a block, and a lane has 4 blocks at most. Its title is a short name of the whole, not a question. An arrow goes \
             from what uses to what is used, or from who acts to what they act on, and its label \
             says what for. The main ones tell the usual path through the project. \
             If the project has several folders, show them all, each in a lane of its own named \
             after it, and above all how they work together: look in the code for what one \
             calls in another, such as an address, a file or a command."
        );
        let mut example = diagram::exchanges_schema();
        example["description"] = json!(
            "What happens when the project is used, step by step: the one case that shows best \
             what it is for, from who starts it to what they get in the end. Say it with an \
             example of real life, not with the names of functions: 4 to 8 steps. The same thing \
             has the same name as in the diagram. Leave it out only if the project has no code."
        );
        let mut data = diagram::tables_schema();
        data["description"] = json!(
            "The data that the project keeps, if its code has tables, models or collections of a \
             database. Else leave it out."
        );
        let mut detail = diagram.clone();
        let block = &mut detail["properties"]["blocks"]["items"];
        block["properties"]["parts"] = list(
            json!({ "type": "string" }),
            "The files of the block it stands for, spelled as project_parts gives them. Several \
             blocks may share a large file. Empty only outside the code of this project.",
        );
        detail["description"] = json!(
            "How this block works inside, for someone who has just read its text: 3 to 8 blocks, \
             4 at most in a lane, named by what they do. Only what is in its files. Do not draw \
             the blocks around it, nor the people and programs that they already are: SEMPER \
             adds those that your links name by their id. Show at \
             least how it is used, and what it gives. An arrow goes from what uses to what is \
             used, or from who acts to what they act on. The main ones tell the usual path. Its \
             title is the name of the block."
        );
        let mine = [
            json!({
                "name": "project_parts",
                "description": "The parts of this project, with their size and main files, and \
                    which needs which other according to its code. Of all its folders, if it has \
                    several. Only for project_explain and project_detail.",
                "inputSchema": {
                    "type": "object",
                    "properties": { "block": text(
                        "For project_detail: the block to look into. Gives its files, which needs \
                         which other, and the blocks around it."
                    ) },
                },
            }),
            json!({
                "name": "project_explain",
                "description": "Fills the page that explains this project to the user in a minute. \
                    Only when they ask for that page. Call project_parts first, then read the \
                    code. Write in the language of the user, for someone who does not know the \
                    project, in plain words, with no more than the lines you cite show.",
                "inputSchema": {
                    "type": "object",
                    "required": ["purpose", "purpose_sources", "diagram", "example", "start"],
                    "properties": {
                        "purpose": text("What the project does and for whom, in two sentences at most."),
                        "purpose_sources": sources,
                        "diagram": diagram,
                        "example": example,
                        "data": data,
                        "start": list(json!({
                            "type": "object",
                            "required": ["command", "folder", "does", "sources"],
                            "properties": {
                                "command": text("Exactly as to type it in a terminal: the user runs it with a click. Empty if the step is not a command, such as a file to open."),
                                "folder": text("The folder to type it in, relative to the project, or whole in another folder of it. \".\" for its root."),
                                "does": text("What it does, in a few words."),
                                "sources": sources,
                            },
                        }), "The few commands that install, run and test it, in order, the simplest way first: six at \
                             most. Empty if the project does not say. Do not run them."),
                    },
                },
            }),
            json!({
                "name": "project_detail",
                "description": "Shows what is inside a block of the page of this project. Only \
                    when the user asks for it. Call project_parts with this block first, then read \
                    its files. Write in the language of the user, in plain words, with no more \
                    than the lines you cite show.",
                "inputSchema": {
                    "type": "object",
                    "required": ["block", "diagram"],
                    "properties": {
                        "block": text("As the user gave it, such as server or server/orders."),
                        "diagram": detail,
                    },
                },
            }),
        ];
        if let Some(tools) = tools.as_array_mut() {
            tools.extend(mine);
        }
        tools
    }

    fn call(&self, conversation: i64, tool: String, arguments: Value) -> Answer {
        if !tool.starts_with("project_") {
            return self.others.call(conversation, tool, arguments);
        }
        let page = self.page.clone();
        Box::pin(async move {
            let work = tokio::task::spawn_blocking(move || match &*tool {
                "project_parts" => match arguments["block"].as_str() {
                    Some(block) if !block.is_empty() => page.inside(block),
                    _ => Ok(page.parts()),
                },
                "project_detail" => page.detail(arguments),
                "project_explain" => page.explain(arguments),
                _ => bail!("unknown tool {tool}"),
            });
            Ok(vec![Content::Text(work.await??)])
        })
    }
}

#[derive(Deserialize)]
struct Told {
    purpose: String,
    purpose_sources: Vec<String>,
    diagram: Value,
    #[serde(default)]
    example: Option<Value>,
    #[serde(default)]
    data: Option<Value>,
    start: Vec<ToldStart>,
}

#[derive(Deserialize)]
struct ToldStart {
    command: String,
    folder: String,
    does: String,
    sources: Vec<String>,
}

/// The root has no name of its own.
const ROOT: &str = ".";

/// Where a diagram of the project says something else than its code.
pub(crate) fn against_code(diagram: &Diagram, project: &Project, places: &Places) -> Vec<String> {
    let mut problems = Vec::new();
    let known = |path: &String| project.parts.iter().any(|part| part.path == *path);
    let name = |path: &str| if path.is_empty() { ROOT } else { path }.to_string();
    for block in &diagram.blocks {
        for part in block.parts.iter().filter(|part| !known(part)) {
            let id = &block.id;
            problems.push(format!("{id}: {part} is not a part given by project_parts"));
        }
        let roots: BTreeSet<&str> = block.parts.iter().map(|part| places.root(part)).collect();
        if roots.len() > 1 {
            let id = &block.id;
            problems.push(format!(
                "{id}: parts of several folders, one block for each"
            ));
        }
        // Its first line says nothing of what a long file does.
        for source in &block.sources {
            let long = || {
                places
                    .text(&source.path)
                    .is_ok_and(|text| text.lines().count() > LONG)
            };
            if source.end == 1 && language(&source.path).is_some() && long() {
                problems.push(format!(
                    "{}: {}:1 shows nothing, give the lines that do it",
                    block.id, source.path
                ));
            }
        }
        if block.parts.is_empty() && diagram.lanes[block.lane].kind == LaneKind::Code {
            problems.push(format!("{}: which parts does it stand for?", block.id));
        }
    }
    for (index, lane) in diagram.lanes.iter().enumerate() {
        let across = diagram.blocks.iter().filter(|b| b.lane == index).count();
        if across > ACROSS {
            problems.push(format!(
                "lane {}: {across} blocks, {ACROSS} at most to fit in the window. Split it by \
                 role, or group blocks",
                lane.name
            ));
        }
    }
    let total: usize = project.parts.iter().map(|part| part.lines).sum();
    for part in &project.parts {
        let shown = |block: &diagram::Block| block.parts.contains(&part.path);
        if part.lines * LARGE > total && !diagram.blocks.iter().any(shown) {
            let (path, lines) = (name(&part.path), part.lines);
            problems.push(format!("{path}: {lines} lines of code, and in no block"));
        }
    }
    let parts = |id: &str| {
        let block = diagram.blocks.iter().find(|block| block.id == id);
        block.map_or(&[][..], |block| &block.parts)
    };
    for link in &diagram.links {
        let (from, to) = (parts(&link.from), parts(&link.to));
        let need = |from: &[String], to: &[String]| {
            let mut links = project.links.iter();
            links.find(|link| from.contains(&link.from) && to.contains(&link.to))
        };
        // Two blocks that share a part say nothing of each other.
        if from.iter().any(|part| to.contains(part)) || need(from, to).is_some() {
            continue;
        }
        if let Some(proof) = need(to, from).and_then(|link| link.proofs.first()) {
            problems.push(format!(
                "link {} to {}: in the code, {} is the one that needs {} ({}:{}), not the other \
                 way. An arrow goes from what uses to what is used",
                link.from, link.to, link.to, link.from, proof.path, proof.line
            ));
        }
    }
    problems
}

/// What the code needs, the most used first.
pub(crate) fn told_links(links: &[Link]) -> Vec<String> {
    let name = |path: &str| if path.is_empty() { ROOT } else { path }.to_string();
    let mut links: Vec<_> = links.iter().collect();
    links.sort_by_key(|link| std::cmp::Reverse(link.count));
    let mut lines = Vec::new();
    if !links.is_empty() {
        lines.push("What the code needs:".into());
    }
    lines.extend(links.iter().take(TOLD).map(|link| {
        let (from, to) = (name(&link.from), name(&link.to));
        format!("- {from} needs {to}, {} times", link.count)
    }));
    lines
}

/// Milliseconds since 1970.
pub(crate) fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_millis() as u64)
}

impl Page {
    fn parts(&self) -> String {
        let Project {
            mut parts, links, ..
        } = overview(&self.places);
        // No answer at all looks like a failure.
        if parts.is_empty() {
            return "This project has no files yet, except those that Git may ignore.".into();
        }
        parts.sort_by_key(|part| std::cmp::Reverse((part.lines, part.files.len())));
        let more = parts.len().saturating_sub(TOLD);
        let mut lines: Vec<String> = parts
            .iter()
            .take(TOLD)
            .map(|part| {
                let mut files: Vec<(u64, &str)> = part
                    .files
                    .iter()
                    .map(|file| {
                        let size = self.places.main().join(file).metadata();
                        (size.map_or(0, |data| data.len()), &**file)
                    })
                    .collect();
                files.sort_by_key(|(size, _)| std::cmp::Reverse(*size));
                let main: Vec<&str> = files.iter().take(6).map(|(_, file)| *file).collect();
                format!(
                    "- {}: {} files, {} lines of code. Largest: {}",
                    if part.path.is_empty() {
                        ROOT
                    } else {
                        &part.path
                    },
                    part.files.len(),
                    part.lines,
                    main.join(", ")
                )
            })
            .collect();
        if more > 0 {
            lines.push(format!(
                "{more} smaller parts are left out: do without them."
            ));
        }
        lines.extend(told_links(&links));
        lines.join("\n")
    }

    fn explain(&self, arguments: Value) -> Result<String> {
        let told: Told = serde_json::from_value(arguments).context("Not kept")?;
        let project = overview(&self.places);
        let mut problems = Vec::new();
        let diagram = match diagram::read(&self.places, diagram::coded(told.diagram), &[]) {
            Ok(mut diagram) => {
                diagram.calm();
                problems.extend(against_code(&diagram, &project, &self.places));
                Some(diagram)
            }
            Err(problem) => {
                problems.push(format!("In the diagram: {problem:#}"));
                None
            }
        };
        let example = match told.example {
            Some(told) => diagram::read_exchanges(&self.places, diagram::coded(told))
                .map_err(|problem| problems.push(format!("In the example: {problem:#}")))
                .ok(),
            None => {
                if !project.languages.is_empty() {
                    problems.push("no example: what happens when the project is used?".into());
                }
                None
            }
        };
        let data = told.data.and_then(|told| {
            diagram::read_tables(&self.places, diagram::coded(told))
                .map_err(|problem| problems.push(format!("In the data: {problem:#}")))
                .ok()
        });
        let mut claim = |about: String, text: String, sources: Vec<String>| {
            let name = if about.is_empty() { ROOT } else { &about };
            if text.trim().is_empty() || text.chars().count() > LONGEST_CLAIM {
                problems.push(format!("{name}: 1 to {LONGEST_CLAIM} characters"));
            }
            if sources.is_empty() {
                problems.push(format!(
                    "{name}: no source. Name the lines that show it, such as src/main.rs:12-30"
                ));
            }
            let sources = sources
                .iter()
                .filter_map(|written| match Source::new(&self.places, written) {
                    Ok(source) => Some(source),
                    Err(problem) => {
                        problems.push(format!("{written}: {problem:#}"));
                        None
                    }
                })
                .collect();
            Claim {
                text: text.trim().into(),
                about,
                folder: String::new(),
                sources,
            }
        };
        let purpose = claim(String::new(), told.purpose, told.purpose_sources);
        let start: Vec<_> = told
            .start
            .into_iter()
            .map(|step| Claim {
                folder: self.places.name(&step.folder),
                ..claim(step.command, step.does, step.sources)
            })
            .collect();
        for step in &start {
            if !self.places.has_folder(&step.folder) {
                problems.push(format!("{}: no such folder in the project", step.folder));
            }
        }
        let Some(diagram) = diagram.filter(|_| problems.is_empty()) else {
            bail!(
                "Nothing was kept. Correct this and send everything again:\n{}",
                problems.join("\n")
            );
        };
        let explanation = Explanation {
            agent: self.agent.clone(),
            at: now(),
            purpose,
            diagram,
            example,
            data,
            start,
            folders: self.places.others().to_vec(),
            // They were about other blocks.
            details: Vec::new(),
        };
        let store = self
            .store
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        self.write(&store, explanation)?;
        drop(store);
        Ok(
            "The user sees it now on the page of the project. Say so in one sentence, without \
            repeating it."
                .into(),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_empty_project_says_so() {
        let folder = std::env::temp_dir().join(format!("semper-empty-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let page = Page {
            agent: String::new(),
            places: Places::new(&folder, &[]),
            project: String::new(),
            moved: Vec::new(),
            store: Arc::new(Mutex::new(Store::open(Path::new(":memory:")).unwrap())),
        };
        let told = page.parts();
        std::fs::remove_dir_all(&folder).unwrap();
        assert!(told.contains("no files yet"), "{told}");
    }

    #[test]
    fn the_longest_source_is_told_wherever_one_is_asked() {
        fn look(value: &Value, found: &mut Vec<String>) {
            for (name, inside) in value.as_object().into_iter().flatten() {
                if name.ends_with("sources") && inside["type"] == "array" {
                    found.push(inside["description"].to_string());
                }
                look(inside, found);
            }
        }
        let places = Places::new(".", &[]);
        let others = crate::tools::NoTools(String::new());
        let tools = WithProject {
            others: Arc::new(diagram::WithDiagram::new(
                Arc::new(others),
                places.clone(),
                Arc::new(|_| true),
            )),
            page: Arc::new(Page {
                agent: String::new(),
                places,
                project: String::new(),
                moved: Vec::new(),
                store: Arc::new(Mutex::new(Store::open(Path::new(":memory:")).unwrap())),
            }),
        };
        for tool in tools.list().as_array().unwrap() {
            let mut found = Vec::new();
            look(tool, &mut found);
            assert_eq!(found.is_empty(), tool["name"] == "project_parts", "{tool}");
            let limit = format!("{LONGEST_SOURCE} lines at most each");
            assert!(found.iter().all(|told| told.contains(&limit)), "{found:?}");
        }
    }

    #[test]
    fn a_project_is_read_without_any_agent() {
        let folder = std::env::temp_dir().join(format!("semper-project-{}", std::process::id()));
        std::fs::create_dir_all(folder.join("src")).unwrap();
        let write = |name: &str, text: &str| std::fs::write(folder.join(name), text).unwrap();
        write("README.md", "# Name\n");
        write(
            "LICENSE",
            "MIT License\n\nPermission is hereby granted, free\nof charge, to any person\n",
        );
        write("src/a.rs", "one\ntwo");
        write("src/b.PY", "one\n");
        write("main.py", "import src.c\nimport src.c, src.c\n");
        write("src/c.py", "");
        write("src/d.go", "x\n");
        write("src/data.json", "{}\n");
        let places = Places::new(&folder, &[]);
        let project = overview(&places);
        std::fs::remove_dir_all(&folder).unwrap();
        assert_eq!(project.readme.as_deref(), Some("README.md"));
        assert_eq!(project.licence.unwrap().name, Some("MIT"));
        assert_eq!(project.languages, [("Python", 3), ("Rust", 2), ("Go", 1)]);
        let parts: Vec<_> = project
            .parts
            .iter()
            .map(|part| (&*part.path, part.files.len(), part.lines))
            .collect();
        assert_eq!(parts, [("", 3, 2), ("src", 5, 4)]);
        let proof = |line| Proof {
            path: "main.py".into(),
            line,
        };
        assert_eq!(
            project.links,
            [Link {
                from: "".into(),
                to: "src".into(),
                proofs: vec![proof(1), proof(2)],
                count: 2,
            }]
        );
        assert_eq!(project.unread, ["Go"]);
    }

    #[test]
    fn a_diagram_must_agree_with_the_code() {
        let folder = std::env::temp_dir().join(format!("semper-agree-{}", std::process::id()));
        for (name, text) in [
            ("web/a.py", "import data.b\n"),
            ("data/b.py", "x = 1\n"),
            ("other/c.py", "y = 1\n"),
            ("web/package.json", "{}"),
            ("data/package.json", "{}"),
            ("other/package.json", "{}"),
        ] {
            let path = folder.join(name);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }
        let places = Places::new(&folder, &[]);
        let project = overview(&places);
        let check = |from: &str, to: &str, last: &str| {
            let block = |id: &str, parts: &[&str]| {
                json!({
                    "id": id, "lane": "App", "title": id, "detail": "", "text": "It works.",
                    "icon": "gear", "sources": ["web/a.py:1"], "parts": parts,
                })
            };
            let told = json!({
                "title": "All",
                "lanes": [{ "name": "App", "kind": "code" }],
                "blocks": [block("page", &["web/"]), block("store", &["data", last])],
                "links": [{ "from": from, "to": to, "kind": "main" }],
            });
            against_code(
                &diagram::read(&places, told, &[]).unwrap(),
                &project,
                &places,
            )
            .join("\n")
        };
        assert_eq!(check("page", "store", "other"), "");
        assert!(check("store", "page", "other").contains("page is the one that needs store"));
        assert!(check("page", "store", "data").contains("other: 1 lines of code, and in no block"));
        assert!(check("page", "store", "gone").contains("gone is not a part"));
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn several_folders_are_one_project() {
        let base = std::env::temp_dir().join(format!("semper-together-{}", std::process::id()));
        for (name, text) in [
            ("shop/page.py", "one\n"),
            ("shop/LICENSE", "All rights reserved.\n"),
            ("api/main.py", "import store.db\n"),
            ("api/package.json", "{}"),
            ("api/store/db.py", "x = 1\n"),
            ("api/store/package.json", "{}"),
        ] {
            let path = base.join(name);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }
        let api = base.join("api").to_string_lossy().into_owned();
        let root = api.replace('\\', "/");
        let places = Places::new(base.join("shop"), &[api]);
        let project = overview(&places);
        let parts: Vec<_> = project.parts.iter().map(|part| &*part.path).collect();
        let store = format!("{root}/store");
        assert_eq!(parts, ["", &root, &store]);
        assert_eq!(project.languages, [("Python", 3)]);
        assert_eq!(project.links[0].from, root);
        assert_eq!(project.links[0].proofs[0].path, format!("{root}/main.py"));

        let check = |server: &[&str]| {
            let block = |id: &str, source: &str, parts: &[&str]| {
                json!({
                    "id": id, "lane": "All", "title": id, "detail": "", "text": "It works.",
                    "icon": "gear", "sources": [source], "parts": parts,
                })
            };
            let told = json!({
                "title": "All",
                "lanes": [{ "name": "All", "kind": "code" }],
                "blocks": [block("page", "page.py:1", &["."]), block("api", "api/main.py:1", server)],
                "links": [{ "from": "page", "to": "api", "kind": "main" }],
            });
            against_code(
                &diagram::read(&places, told, &[]).unwrap(),
                &project,
                &places,
            )
            .join("\n")
        };
        assert_eq!(check(&["api", "api/store"]), "");
        assert!(check(&["api", "api/store", "."]).contains("parts of several folders"));
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn a_licence_is_named_only_when_it_is_sure() {
        let gnu =
            |name: &str| format!("  GNU {name} GENERAL PUBLIC LICENSE\n Version 3, 29 June 2007");
        assert_eq!(licence(&gnu("AFFERO")), Some("AGPL-3.0"));
        assert_eq!(licence(&gnu("LESSER")), Some("LGPL-3.0"));
        assert_eq!(
            licence(
                "GNU GENERAL PUBLIC LICENSE\nVersion 2, June 1991\n ... GNU Lesser General Public License"
            ),
            Some("GPL-2.0")
        );
        assert_eq!(
            licence("Apache License\n  Version 2.0, January 2004"),
            Some("Apache-2.0")
        );
        assert_eq!(
            licence("Commons Clause\nPermission is hereby granted, free of charge"),
            None
        );
        assert_eq!(licence("All rights reserved."), None);
    }

    #[test]
    fn a_source_follows_its_lines_until_they_change() {
        let folder = std::env::temp_dir().join(format!("semper-source-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("a.txt"), "one\ntwo\n\nthree\n").unwrap();
        let mut source = Source::new(&Places::new(&folder, &[]), ".\\a.txt:1-2").unwrap();
        assert_eq!((&*source.path, source.line, source.end), ("a.txt", 1, 2));
        for wrong in [
            "a.txt",
            "a.txt:0",
            "a.txt:3",
            "a.txt:2-9",
            "a.txt:2-1",
            "b.txt:1",
            "../a.txt:1",
        ] {
            assert!(
                Source::new(&Places::new(&folder, &[]), wrong).is_err(),
                "{wrong}"
            );
        }
        let long = Source::new(&Places::new(&folder, &[]), "a.txt:4-6").unwrap();
        assert_eq!((long.line, long.end), (4, 4));
        std::fs::remove_dir_all(&folder).unwrap();
        source.review("new\n  one\n  two\n");
        assert_eq!((source.line, source.end, source.stale), (2, 3, false));
        source.review("one\nor two\n");
        assert!(source.stale);
        source.review("");
        assert!(source.stale);
        // An undo brings it back.
        source.review("new\none\ntwo\n");
        assert_eq!((source.line, source.stale), (2, false));
    }

    #[test]
    fn a_page_is_the_same_from_a_separate_copy() {
        let page = |root: &str| {
            let sources = ["a.js", &format!("{root}/a.js")].map(|path| Source {
                path: path.into(),
                ..serde_json::from_value(
                    json!({ "path": "", "line": 1, "end": 1, "mark": "x", "stale": false }),
                )
                .unwrap()
            });
            Explanation {
                agent: "a".into(),
                at: 1,
                purpose: Claim {
                    about: String::new(),
                    text: "Not D:/x/api/ here".into(),
                    folder: root.into(),
                    sources: sources.into(),
                },
                diagram: serde_json::from_value(
                    json!({ "title": "", "lanes": [], "blocks": [], "links": [] }),
                )
                .unwrap(),
                example: None,
                data: None,
                start: Vec::new(),
                folders: vec![root.into(), "D:/x/api2".into()],
                details: Vec::new(),
            }
        };
        let (there, copy) = ("D:/x/api", "E:/copies/shop-1/api");
        assert_eq!(page(there).moved([(there, copy)].into_iter()), page(copy));
        assert_eq!(page(copy).moved([(copy, there)].into_iter()), page(there));
    }
}
