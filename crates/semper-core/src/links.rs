//! Which file of a project needs which other, as the code says it: imports of
//! Rust, JavaScript, TypeScript and Python, and dependencies declared between
//! the packages of the project. What is not sure is left out: a missing link
//! is better than a wrong one.

use std::collections::{BTreeMap, BTreeSet, HashMap};

/// Languages whose imports are read.
pub(crate) const READ: [&str; 6] = [
    "Rust",
    "TypeScript",
    "JavaScript",
    "Python",
    "Vue",
    "Svelte",
];

const SCRIPTS: [&str; 10] = [
    "ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs", "vue", "svelte",
];

/// Folders of a project often have these names. Python then means its own.
const PYTHON: &[&str] = &[
    "abc",
    "argparse",
    "array",
    "ast",
    "asyncio",
    "base64",
    "calendar",
    "cmd",
    "code",
    "codecs",
    "collections",
    "concurrent",
    "contextlib",
    "copy",
    "csv",
    "ctypes",
    "curses",
    "dataclasses",
    "datetime",
    "decimal",
    "email",
    "enum",
    "functools",
    "glob",
    "graphlib",
    "hashlib",
    "html",
    "http",
    "importlib",
    "inspect",
    "io",
    "ipaddress",
    "itertools",
    "json",
    "locale",
    "logging",
    "math",
    "multiprocessing",
    "numbers",
    "operator",
    "os",
    "pathlib",
    "platform",
    "profile",
    "queue",
    "random",
    "re",
    "resource",
    "sched",
    "secrets",
    "select",
    "shutil",
    "signal",
    "site",
    "socket",
    "sqlite3",
    "ssl",
    "statistics",
    "string",
    "struct",
    "subprocess",
    "symbol",
    "sys",
    "tempfile",
    "test",
    "threading",
    "time",
    "token",
    "trace",
    "types",
    "typing",
    "unittest",
    "urllib",
    "uuid",
    "venv",
    "warnings",
    "wave",
    "xml",
    "zipfile",
];

/// What the manifests of a project declare, to follow the imports.
pub(crate) struct Links<'a> {
    files: BTreeSet<&'a str>,
    /// By folder.
    crates: BTreeMap<String, Crate>,
    /// Folders by name, `None` when several have it.
    packages: HashMap<String, Option<String>>,
}

#[derive(Default)]
struct Crate {
    /// As the code writes it.
    name: String,
    /// Crates of the project it may name, with their folder.
    uses: HashMap<String, String>,
    /// The same, with the line that declares it.
    declared: Vec<(String, usize)>,
}

impl<'a> Links<'a> {
    pub fn new(files: &'a [String], read: impl Fn(&str) -> Option<String>) -> Self {
        let mut links = Self {
            files: files.iter().map(String::as_str).collect(),
            crates: BTreeMap::new(),
            packages: HashMap::new(),
        };
        let mut manifests = Vec::new();
        for file in files {
            match split(file).1 {
                "Cargo.toml" => {
                    let Some(text) = read(file) else { continue };
                    let Ok(value) = text.parse::<toml::Table>() else {
                        continue;
                    };
                    manifests.push((split(file).0.to_string(), text, value));
                }
                "package.json" => {
                    let name = read(file)
                        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
                        .and_then(|value| Some(value.get("name")?.as_str()?.to_string()));
                    if let Some(name) = name {
                        links
                            .packages
                            .entry(name)
                            .and_modify(|folder| *folder = None)
                            .or_insert_with(|| Some(split(file).0.into()));
                    }
                }
                _ => {}
            }
        }
        links.crates = crates(&manifests);
        links
    }

    /// The files that `file` needs, each with the line that says so.
    pub fn of(&self, file: &str, text: &str) -> Vec<(&'a str, usize)> {
        let (folder, name) = split(file);
        let extension = name.rsplit_once('.').map_or("", |(_, end)| end);
        let found = match extension.to_ascii_lowercase().as_str() {
            _ if name == "package.json" => self.declared_packages(file, text),
            _ if name == "Cargo.toml" => self
                .crates
                .get(folder)
                .into_iter()
                .flat_map(|own| &own.declared)
                .filter_map(|(folder, line)| Some((self.entry(folder)?, *line)))
                .collect(),
            "rs" => self.rust(file, text),
            "py" | "pyw" => self.python(folder, text),
            other if SCRIPTS.contains(&other) => self.script(folder, text),
            _ => Vec::new(),
        };
        found.into_iter().filter(|(to, _)| *to != file).collect()
    }

    fn file(&self, path: &str) -> Option<&'a str> {
        self.files.get(path).copied()
    }

    /// What one gets by naming a crate.
    fn entry(&self, folder: &str) -> Option<&'a str> {
        self.file(&join(folder, "src/lib.rs"))
            .or_else(|| self.file(&join(folder, "Cargo.toml")))
    }

    fn rust(&self, file: &str, text: &str) -> Vec<(&'a str, usize)> {
        let Some((folder, own)) = up(split(file).0)
            .into_iter()
            .find_map(|folder| self.crates.get_key_value(folder))
        else {
            return Vec::new();
        };
        let source = join(folder, "src");
        // Elsewhere, `crate` is the file itself.
        let inside = file.starts_with(&format!("{source}/"))
            && !file.starts_with(&format!("{source}/bin/"))
            && file != join(&source, "main.rs");
        let (code, _) = scan(text, Language::Rust);
        let line = lines(&code);
        let mut found = Vec::new();
        for (place, _) in code.match_indices("::") {
            let start = code[..place]
                .rfind(|letter| !is_word(letter))
                .map_or(0, |end| end + 1);
            let first = &code[start..place];
            // In the middle of a path, or the crate of a macro.
            if first.is_empty() || code[..start].ends_with([':', '$', '#']) {
                continue;
            }
            let line = line(start);
            if first == "crate" {
                if !inside {
                    continue;
                }
                let mut paths = Vec::new();
                tree(&code[place + 2..], &mut Vec::new(), &mut paths);
                for path in paths {
                    if let Some(module) = (1..=path.len()).rev().find_map(|length| {
                        let module = join(&source, &path[..length].join("/"));
                        self.file(&format!("{module}.rs"))
                            .or_else(|| self.file(&format!("{module}/mod.rs")))
                    }) {
                        found.push((module, line));
                    }
                }
            } else if let Some(other) = own.uses.get(first) {
                found.extend(self.entry(other).map(|file| (file, line)));
            } else if first == own.name && !inside {
                found.extend(self.file(&join(&source, "lib.rs")).map(|file| (file, line)));
            }
        }
        found
    }

    fn script(&self, folder: &str, text: &str) -> Vec<(&'a str, usize)> {
        let (code, strings) = scan(text, Language::Script);
        let line = lines(&code);
        let mut found = Vec::new();
        for (place, name) in strings {
            let before = code[..place].trim_end();
            let ends = |word: &str| {
                before
                    .strip_suffix(word)
                    .is_some_and(|rest| !rest.ends_with(|end| is_word(end) || end == '.'))
            };
            let called = before.strip_suffix('(').is_some_and(|rest| {
                let rest = rest.trim_end();
                ["import", "require"].iter().any(|word| {
                    rest.strip_suffix(word)
                        .is_some_and(|rest| !rest.ends_with(|end| is_word(end) || end == '.'))
                })
            });
            if !(ends("from") || ends("import") || called) {
                continue;
            }
            let name = name.split(['?', '#']).next().unwrap_or_default();
            let file = if name.starts_with('.') {
                resolve(folder, name).and_then(|path| self.module(&path))
            } else {
                self.package(name)
            };
            found.extend(file.map(|file| (file, line(place))));
        }
        found
    }

    /// What `./name` means for the tools that build scripts.
    fn module(&self, path: &str) -> Option<&'a str> {
        let with = |path: &str| {
            SCRIPTS
                .iter()
                .find_map(|end| self.file(&format!("{path}.{end}")))
        };
        self.file(path)
            .or_else(|| with(path))
            // TypeScript names the file that it will become.
            .or_else(|| {
                let (path, end) = path.rsplit_once('.')?;
                matches!(end, "js" | "jsx" | "mjs" | "cjs").then(|| with(path))?
            })
            .or_else(|| with(&join(path, "index")))
    }

    fn package(&self, name: &str) -> Option<&'a str> {
        // `@scope/name/inside` or `name/inside`.
        let words = if name.starts_with('@') { 2 } else { 1 };
        let end = name.match_indices('/').nth(words - 1);
        let name = end.map_or(name, |(end, _)| &name[..end]);
        let folder = self.packages.get(name)?.as_ref()?;
        self.file(&join(folder, "package.json"))
    }

    fn declared_packages(&self, file: &str, text: &str) -> Vec<(&'a str, usize)> {
        let Ok(value) = serde_json::from_str::<serde_json::Value>(text) else {
            return Vec::new();
        };
        let mut found = Vec::new();
        for kind in ["dependencies", "devDependencies", "peerDependencies"] {
            let names = value.get(kind).and_then(|names| names.as_object());
            for name in names.into_iter().flat_map(|names| names.keys()) {
                let other = self.package(name).filter(|other| *other != file);
                let start = format!("\"{name}\"");
                let line = text.lines().position(|line| {
                    let rest = line.trim_start().strip_prefix(&start);
                    rest.is_some_and(|rest| rest.trim_start().starts_with(':'))
                });
                found.extend(other.zip(line.map(|line| line + 1)));
            }
        }
        found
    }

    fn python(&self, folder: &str, text: &str) -> Vec<(&'a str, usize)> {
        let (code, _) = scan(text, Language::Python);
        let line = lines(&code);
        let mut found = Vec::new();
        for (place, statement) in statements(&code) {
            let words: Vec<&str> = statement.split_whitespace().collect();
            let mut need = |module: &str, name: Option<&str>| {
                let file = self.python_module(folder, module, name);
                found.extend(file.map(|file| (file, line(place))));
            };
            match words.as_slice() {
                ["import", ..] => {
                    for name in statement.trim_start()["import".len()..].split(',') {
                        need(name.split_whitespace().next().unwrap_or_default(), None);
                    }
                }
                ["from", ..] => {
                    let rest = &statement.trim_start()["from".len()..];
                    let Some((module, names)) = rest.split_once(" import") else {
                        continue;
                    };
                    let module: String = module.split_whitespace().collect();
                    for name in names.split([',', '(', ')']) {
                        if let Some(name) = name.split_whitespace().next() {
                            need(&module, Some(name));
                        }
                    }
                }
                _ => {}
            }
        }
        found
    }

    /// `name` may be a file of the module, or something written in it.
    fn python_module(&self, folder: &str, module: &str, name: Option<&str>) -> Option<&'a str> {
        let path = module.trim_start_matches('.');
        let dots = module.len() - path.len();
        let path = path.replace('.', "/");
        let at = |start: &str| {
            let module = join(start, &path);
            let inside = name
                .filter(|name| *name != "*")
                .map(|name| join(&module, name));
            inside.into_iter().chain([module]).find_map(|path| {
                self.file(&format!("{path}.py"))
                    .or_else(|| self.file(&join(&path, "__init__.py")))
            })
        };
        if dots > 0 {
            return at(up(folder).get(dots - 1)?);
        }
        let first = path.split('/').next().unwrap_or_default();
        if first.is_empty() || PYTHON.contains(&first) {
            return None;
        }
        // Python looks from where it starts: never from inside a package.
        up(folder)
            .into_iter()
            .filter(|start| !self.files.contains(&*join(start, "__init__.py")))
            .find_map(|start| at(start).or_else(|| at(&join(start, "src"))))
    }
}

fn crates(manifests: &[(String, String, toml::Table)]) -> BTreeMap<String, Crate> {
    let package = |value: &toml::Table| {
        let name = value.get("package")?.get("name")?.as_str()?;
        Some(name.to_string())
    };
    let library = |value: &toml::Table| {
        let named = value.get("lib").and_then(|lib| lib.get("name")?.as_str());
        let name = named.map(Into::into).or_else(|| package(value));
        Some(name?.replace('-', "_"))
    };
    let folder_of = |name: &str| {
        let mut all = manifests
            .iter()
            .filter(|(.., value)| package(value).as_deref() == Some(name));
        let found = all.next()?;
        all.next().is_none().then(|| found.0.clone())
    };
    let mut found = BTreeMap::new();
    for (folder, text, value) in manifests {
        let Some(name) = library(value) else { continue };
        let mut own = Crate {
            name,
            ..Crate::default()
        };
        let targets = value.get("target").and_then(|all| all.as_table());
        let tables = std::iter::once(value).chain(
            targets
                .into_iter()
                .flat_map(|all| all.values().filter_map(|target| target.as_table())),
        );
        for table in tables {
            for kind in ["dependencies", "dev-dependencies", "build-dependencies"] {
                let all = table.get(kind).and_then(|all| all.as_table());
                for (key, wanted) in all.into_iter().flatten() {
                    // Without a path, it is one of the same name from elsewhere.
                    let other = if let Some(path) = wanted.get("path").and_then(|it| it.as_str()) {
                        resolve(folder, &path.replace('\\', "/"))
                    } else if wanted.get("workspace").is_some() {
                        folder_of(key)
                    } else {
                        None
                    };
                    let Some(other) = other else { continue };
                    let Some((.., known)) = manifests.iter().find(|(at, ..)| *at == other) else {
                        continue;
                    };
                    let name = if package(known).as_ref() == Some(key) {
                        library(known)
                    } else {
                        Some(key.replace('-', "_"))
                    };
                    own.uses.extend(name.map(|name| (name, other.clone())));
                    let section = format!("dependencies.{key}]");
                    let line = text.lines().position(|line| {
                        let line = line.trim();
                        let rest = line.trim_start_matches('"').strip_prefix(&**key);
                        rest.is_some_and(|rest| rest.starts_with([' ', '=', '.', '"']))
                            || line.starts_with('[') && line.ends_with(&section)
                    });
                    own.declared.extend(line.map(|line| (other, line + 1)));
                }
            }
        }
        found.insert(folder.clone(), own);
    }
    found
}

/// The paths of `a::{b, c::d}`, up to what is not a path.
fn tree<'t>(text: &'t str, before: &mut Vec<&'t str>, found: &mut Vec<Vec<&'t str>>) -> usize {
    let depth = before.len();
    let mut place = 0;
    let skip = |place: usize| place + text[place..].len() - text[place..].trim_start().len();
    loop {
        place = skip(place);
        if text[place..].starts_with('{') {
            place += 1;
            loop {
                place += tree(&text[place..], before, found);
                place = skip(place);
                match text[place..].chars().next() {
                    Some(',') => place += 1,
                    Some('}') => {
                        place += 1;
                        break;
                    }
                    _ => break,
                }
            }
            break;
        }
        let end = text[place..].find(|letter| !is_word(letter));
        let word = &text[place..end.map_or(text.len(), |end| place + end)];
        place += word.len();
        if !word.is_empty() {
            before.push(word);
        }
        if !word.is_empty() && text[place..].starts_with("::") {
            place += 2;
            continue;
        }
        found.push(before.clone());
        // `as name`, or the star of everything.
        let rest = text[place..].find([',', '}', ';', '\n', '(', ')']);
        place = rest.map_or(text.len(), |rest| place + rest);
        break;
    }
    before.truncate(depth);
    place
}

#[derive(Clone, Copy, PartialEq)]
enum Language {
    Rust,
    Script,
    Python,
}

/// The code alone: comments and strings become spaces, so that nothing moves.
/// The strings on one line are given apart, with their place.
fn scan(text: &str, language: Language) -> (String, Vec<(usize, String)>) {
    let bytes = text.as_bytes();
    let mut code: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut strings = Vec::new();
    let until = |from: usize, end: &str| {
        let found = text.get(from..).and_then(|rest| rest.find(end));
        found.map_or(bytes.len(), |place| from + place + end.len())
    };
    // Where a string ends, from what follows its first quote.
    let closed = |mut place: usize, quote: u8, lines: bool| {
        while place < bytes.len() {
            match bytes[place] {
                b'\\' => place += 1,
                b'\n' if !lines => return (place, false),
                byte if byte == quote => return (place + 1, true),
                _ => {}
            }
            place += 1;
        }
        (bytes.len(), false)
    };
    let mut place = 0;
    while place < bytes.len() {
        let rest = &bytes[place..];
        let end = match (language, bytes[place]) {
            (Language::Python, b'#') => Some(until(place, "\n") - 1),
            (Language::Python, b'"' | b'\'') => {
                let quote = &text[place..place + 1];
                if rest.starts_with(quote.repeat(3).as_bytes()) {
                    Some(until(place + 3, &quote.repeat(3)))
                } else {
                    Some(closed(place + 1, bytes[place], false).0)
                }
            }
            (Language::Python, _) => None,
            (_, b'/') if rest.starts_with(b"//") => Some(until(place, "\n") - 1),
            (Language::Rust, b'/') if rest.starts_with(b"/*") => {
                let (mut at, mut depth) = (place + 2, 1);
                while at < bytes.len() && depth > 0 {
                    if bytes[at..].starts_with(b"/*") {
                        (at, depth) = (at + 2, depth + 1);
                    } else if bytes[at..].starts_with(b"*/") {
                        (at, depth) = (at + 2, depth - 1);
                    } else {
                        at += 1;
                    }
                }
                Some(at)
            }
            (_, b'/') if rest.starts_with(b"/*") => Some(until(place + 2, "*/")),
            (Language::Script, b'`') => Some(closed(place + 1, b'`', true).0),
            (Language::Script, quote @ (b'"' | b'\'')) => {
                let (end, whole) = closed(place + 1, quote, false);
                if whole {
                    strings.push((place, text[place + 1..end - 1].to_string()));
                }
                Some(end)
            }
            (Language::Rust, b'"') => {
                // `r#"` ends with as many marks.
                let marks = code.iter().rev().take_while(|byte| **byte == b'#').count();
                let raw = code[..code.len() - marks].last() == Some(&b'r');
                Some(if raw {
                    until(place + 1, &format!("\"{}", "#".repeat(marks)))
                } else {
                    closed(place + 1, b'"', true).0
                })
            }
            // A character, not a lifetime.
            (Language::Rust, b'\'') => match rest.get(1) {
                Some(b'\\') => Some(closed(place + 1, b'\'', false).0),
                Some(_) => {
                    let letter = text[place + 1..].chars().next().map_or(1, char::len_utf8);
                    (rest.get(1 + letter) == Some(&b'\'')).then_some(place + 2 + letter)
                }
                None => None,
            },
            _ => None,
        };
        // An escaped last letter, or a comment without an end of line.
        let end = end.map(|end| end.clamp(place + 1, bytes.len()));
        if let Some(end) = end {
            let blank = |byte: &u8| if *byte == b'\n' { b'\n' } else { b' ' };
            code.extend(bytes[place..end].iter().map(blank));
            place = end;
        } else {
            // One byte for one byte, whatever the alphabet.
            code.push(if bytes[place].is_ascii() {
                bytes[place]
            } else {
                b'_'
            });
            place += 1;
        }
    }
    (String::from_utf8(code).unwrap_or_default(), strings)
}

/// Those of Python that may import, with their place. One may go on inside
/// brackets, or after a `\`.
fn statements(code: &str) -> Vec<(usize, String)> {
    let mut found = Vec::new();
    let (mut start, mut depth) = (0, 0_i32);
    let mut last = ' ';
    for (place, letter) in code.char_indices().chain([(code.len(), '\n')]) {
        match letter {
            '(' | '[' | '{' => depth += 1,
            ')' | ']' | '}' => depth -= 1,
            '\n' | ';' if depth <= 0 && last != '\\' => {
                let text = &code[start..place];
                let word = text.trim_start();
                if word.starts_with("import ") || word.starts_with("from ") {
                    let place = start + text.len() - word.len();
                    found.push((place, word.replace(['\n', '\\'], " ")));
                }
                (start, depth) = (place + 1, 0);
            }
            _ => {}
        }
        if letter != '\r' {
            last = letter;
        }
    }
    found
}

fn is_word(letter: char) -> bool {
    letter.is_ascii_alphanumeric() || letter == '_'
}

/// Tells the line of a place.
fn lines(code: &str) -> impl Fn(usize) -> usize {
    let ends: Vec<usize> = code.match_indices('\n').map(|(place, _)| place).collect();
    move |place| ends.partition_point(|end| *end < place) + 1
}

fn split(path: &str) -> (&str, &str) {
    path.rsplit_once('/').unwrap_or(("", path))
}

fn join(folder: &str, path: &str) -> String {
    match (folder, path) {
        ("", path) => path.into(),
        (folder, "") => folder.into(),
        _ => format!("{folder}/{path}"),
    }
}

/// A folder, then those around it, up to the root.
fn up(folder: &str) -> Vec<&str> {
    let mut all = vec![folder];
    while let Some(last) = all.last().filter(|last| !last.is_empty()) {
        all.push(split(last).0);
    }
    all
}

/// `path` seen from a folder, or nothing when it leaves the project.
fn resolve(folder: &str, path: &str) -> Option<String> {
    let mut words: Vec<&str> = folder.split('/').filter(|word| !word.is_empty()).collect();
    for word in path.split('/') {
        match word {
            "" | "." => {}
            ".." => {
                words.pop()?;
            }
            word => words.push(word),
        }
    }
    Some(words.join("/"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `from:line > to` for each link of a project.
    fn links(files: &[(&str, &str)]) -> Vec<String> {
        let names: Vec<String> = files.iter().map(|(name, _)| name.to_string()).collect();
        let read = |name: &str| {
            let file = files.iter().find(|(file, _)| *file == name)?;
            Some(file.1.to_string())
        };
        let links = Links::new(&names, read);
        let of = |(name, text): &(&str, &str)| {
            let found = links.of(name, text);
            let show = |(to, line)| format!("{name}:{line} > {to}");
            found.into_iter().map(show).collect::<Vec<_>>()
        };
        files.iter().flat_map(of).collect()
    }

    #[test]
    fn rust_follows_modules_and_the_crates_of_the_project() {
        let found = links(&[
            ("Cargo.toml", "[workspace]\nmembers = [\"core\", \"app\"]\n"),
            ("core/Cargo.toml", "[package]\nname = \"my-core\"\n"),
            (
                "core/src/lib.rs",
                "mod a;\nuse crate::{\n    a::{self, Thing as Other},\n    deep::inner::Name,\n};\n// crate::b::x\nconst X: &str = \"crate::b\";\nconst R: &str = r#\"a \" crate::b\"#;\nfn f<'a>(x: &'a str) -> char { '\"' }\nfn g() { crate::b::go() }\nmacro_rules! m { () => { $crate::b::x } }\n",
            ),
            ("core/src/a.rs", "use super::b;\nuse std::io;\n"),
            ("core/src/b.rs", "/* crate::a /* crate::a */ crate::a */\n"),
            ("core/src/deep/mod.rs", ""),
            ("core/src/deep/inner.rs", ""),
            ("core/tests/t.rs", "use my_core::a;\nuse crate::a;\n"),
            (
                "app/Cargo.toml",
                "[package]\nname = \"app\"\n\n[dependencies]\nserde = \"1\"\nmy-core = { path = \"../core\" }\n",
            ),
            (
                "app/src/main.rs",
                "fn main() { my_core::a::go(); serde::x(); other::my_core::a() }\n",
            ),
            // Not declared: something else has this name.
            (
                "lone/Cargo.toml",
                "[package]\nname = \"lone\"\n[dependencies]\nmy-core = \"2\"\n",
            ),
            ("lone/src/lib.rs", "use my_core::a;\n"),
        ]);
        assert_eq!(
            found,
            [
                "core/src/lib.rs:2 > core/src/a.rs",
                "core/src/lib.rs:2 > core/src/a.rs",
                "core/src/lib.rs:2 > core/src/deep/inner.rs",
                "core/src/lib.rs:10 > core/src/b.rs",
                "core/tests/t.rs:1 > core/src/lib.rs",
                "app/Cargo.toml:6 > core/src/lib.rs",
                "app/src/main.rs:1 > core/src/lib.rs",
            ]
        );
    }

    #[test]
    fn scripts_follow_files_and_the_packages_of_the_project() {
        let found = links(&[
            ("package.json", "{ \"name\": \"all\" }"),
            ("ui/package.json", "{ \"name\": \"@me/ui\" }"),
            ("ui/index.ts", ""),
            (
                "web/package.json",
                "{\n  \"name\": \"web\",\n  \"dependencies\": {\n    \"@me/ui\": \"*\",\n    \"react\": \"1\"\n  }\n}",
            ),
            (
                "web/src/a.tsx",
                "import {\n  B,\n} from \"./b\";\nimport './style.css?inline';\nimport { x } from '@me/ui/x';\nimport React from \"react\";\n// import \"./no\"\nconst s = 'import \"./no\"';\nconst t = `\nimport x from \"./no\"`;\nconst y = await import(\"../lib/c.js\");\nconst z = require('../lib');\nexport * from \"../../../out\";\nArray.from(\"./no\");\nconst r = /['\"]/;\nimport \"./no\";\n",
            ),
            ("web/src/b.ts", ""),
            ("web/src/no.ts", ""),
            ("web/src/style.css", ""),
            ("web/lib/c.ts", ""),
            ("web/lib/index.js", ""),
        ]);
        assert_eq!(
            found,
            [
                "web/package.json:4 > ui/package.json",
                "web/src/a.tsx:3 > web/src/b.ts",
                "web/src/a.tsx:4 > web/src/style.css",
                "web/src/a.tsx:5 > ui/package.json",
                "web/src/a.tsx:11 > web/lib/c.ts",
                "web/src/a.tsx:12 > web/lib/index.js",
                "web/src/a.tsx:16 > web/src/no.ts",
            ]
        );
    }

    #[test]
    fn python_follows_modules_from_where_it_starts() {
        let found = links(&[
            ("src/shop/__init__.py", ""),
            (
                "src/shop/cart.py",
                "from .tools import money\nfrom . import tools\nfrom .. import no\nimport tools\n",
            ),
            ("src/shop/tools/__init__.py", ""),
            (
                "src/shop/tools/money.py",
                "\"\"\"\nimport shop.cart\n\"\"\"\nx = 'import shop'  # import shop\nif x:\n    from shop.cart import (\n        a,\n        b as c,\n    )\n",
            ),
            (
                "tests/test_cart.py",
                "import os, shop.cart as cart\nfrom shop import cart; import helper\nimport logging\nfrom logging import handlers\n",
            ),
            (
                "tests/helper.py",
                "import requests\r\nfrom shop.tools \\\r\n  import money\r\n",
            ),
            ("logging/handlers.py", ""),
        ]);
        assert_eq!(
            found,
            [
                "src/shop/cart.py:1 > src/shop/tools/money.py",
                "src/shop/cart.py:2 > src/shop/tools/__init__.py",
                "src/shop/tools/money.py:6 > src/shop/cart.py",
                "src/shop/tools/money.py:6 > src/shop/cart.py",
                "tests/test_cart.py:1 > src/shop/cart.py",
                "tests/test_cart.py:2 > src/shop/cart.py",
                "tests/test_cart.py:2 > tests/helper.py",
                "tests/helper.py:2 > src/shop/tools/money.py",
            ]
        );
    }

    #[test]
    fn anything_can_be_read_without_harm() {
        let pieces = [
            "'",
            "\"",
            "`",
            "\\",
            "/*",
            "*/",
            "//",
            "#",
            "r#\"",
            "é",
            "crate::{",
            "{",
            "}",
            "::",
            "import ",
            "from . import (",
            "\n",
            "\r\n",
            "b'",
            "\"\"\"",
            "require(",
            "a",
            ",",
        ];
        let mut seed: usize = 7;
        for _ in 0..4000 {
            let mut text = String::new();
            for _ in 0..12 {
                seed = seed.wrapping_mul(1_103_515_245).wrapping_add(12_345);
                text.push_str(pieces[(seed >> 16) % pieces.len()]);
            }
            for name in ["a/src/x.rs", "x.ts", "x.py"] {
                let found = links(&[("a/Cargo.toml", "[package]\nname = \"a\"\n"), (name, &text)]);
                assert!(found.is_empty(), "{text:?} {found:?}");
            }
            for language in [Language::Rust, Language::Script, Language::Python] {
                assert_eq!(scan(&text, language).0.len(), text.len(), "{text:?}");
            }
        }
    }
}
