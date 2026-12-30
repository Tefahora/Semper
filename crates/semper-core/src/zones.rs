//! The parts of a project, to read it from far: each is a folder that says
//! something by itself. Found from the names of the files alone.

use std::collections::{BTreeMap, BTreeSet};

use serde::Serialize;

/// A folder with one of these is a part of its own: a tool builds it alone.
const MANIFESTS: [&str; 10] = [
    "Cargo.toml",
    "package.json",
    "pyproject.toml",
    "setup.py",
    "go.mod",
    "pom.xml",
    "build.gradle",
    "build.gradle.kts",
    "composer.json",
    "pubspec.yaml",
];
const MANIFEST_ENDS: [&str; 4] = [".csproj", ".fsproj", ".vbproj", ".vcxproj"];
/// A part with more files than this is cut again, if it has folders.
const LARGE: usize = 30;
/// A folder with fewer files stays with the one around it.
const SMALL: usize = 2;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Zone {
    /// Relative to the project, with `/`. Empty for its root.
    pub path: String,
    /// Files in it, without those of the zones inside.
    pub size: usize,
    /// Places in the list of changes.
    pub changes: Vec<usize>,
}

/// The zones that `changed` touches, by path. `files` are those of the
/// project; what was deleted from it is only in `changed`.
pub fn touched(files: &[&str], changed: &[&str]) -> Vec<Zone> {
    let places: BTreeMap<&str, usize> = changed.iter().copied().zip(0..).collect();
    let all = files.iter().chain(changed).copied();
    parts(all)
        .into_iter()
        .map(|(path, files)| Zone {
            path: path.into(),
            size: files.len(),
            changes: files
                .iter()
                .filter_map(|file| places.get(file).copied())
                .collect(),
        })
        .filter(|zone| !zone.changes.is_empty())
        .collect()
}

/// All the parts of a project, by path, with their files.
pub fn parts<'a>(files: impl IntoIterator<Item = &'a str>) -> BTreeMap<&'a str, Vec<&'a str>> {
    let files: BTreeSet<&str> = files.into_iter().collect();
    let manifests: BTreeSet<&str> = files
        .iter()
        .filter(|file| is_manifest(file))
        .map(|file| parent(file))
        .collect();
    let large = LARGE.max(files.len() / 4);
    let mut built: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
    for file in files {
        let mut folder = parent(file);
        while !folder.is_empty() && !manifests.contains(folder) {
            folder = parent(folder);
        }
        built.entry(folder).or_default().push(file);
    }
    let mut zones = BTreeMap::new();
    for (path, files) in built {
        cut(path, files, large, &mut zones);
    }
    zones
}

fn cut<'a>(
    path: &'a str,
    files: Vec<&'a str>,
    large: usize,
    zones: &mut BTreeMap<&'a str, Vec<&'a str>>,
) {
    if !path.is_empty() && files.len() <= large {
        zones.entry(path).or_default().extend(files);
        return;
    }
    let mut folders: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
    for file in files {
        folders.entry(child(path, file)).or_default().push(file);
    }
    for (folder, files) in folders {
        if folder == path || files.len() < SMALL {
            zones.entry(path).or_default().extend(files);
        } else {
            cut(folder, files, large, zones);
        }
    }
}

fn is_manifest(file: &str) -> bool {
    let name = file.rsplit('/').next().unwrap_or(file);
    MANIFESTS.contains(&name) || MANIFEST_ENDS.iter().any(|end| name.ends_with(end))
}

fn parent(path: &str) -> &str {
    path.rfind('/').map_or("", |end| &path[..end])
}

/// The folder just under `path` that leads to `file`, or `path` itself.
fn child<'a>(path: &'a str, file: &'a str) -> &'a str {
    let start = if path.is_empty() { 0 } else { path.len() + 1 };
    match file[start..].find('/') {
        Some(end) => &file[..start + end],
        None => path,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names(files: &[&str], changed: &[&str]) -> Vec<(String, usize, usize)> {
        touched(files, changed)
            .into_iter()
            .map(|zone| (zone.path, zone.size, zone.changes.len()))
            .collect()
    }

    #[test]
    fn a_part_is_a_folder_or_what_a_tool_builds_alone() {
        let screens: Vec<String> = (0..40).map(|n| format!("app/src/{n}.tsx")).collect();
        let mut files = vec![
            "README.md",
            "app/package.json",
            "app/shell/Cargo.toml",
            "app/shell/src/main.rs",
            "bench/deep/a.mjs",
            "bench/deep/b.mjs",
            "crates/core/Cargo.toml",
            "crates/core/src/lib.rs",
            "lonely/one.txt",
            "é/à.txt",
            "é/ù/ç.txt",
        ];
        files.extend(screens.iter().map(String::as_str));
        let mut changed = files.clone();
        changed.push("crates/core/src/gone.rs");
        let expected = [
            ("", 2, 2),
            // Large: its folder stands apart.
            ("app", 1, 1),
            ("app/shell", 2, 2),
            ("app/src", 40, 40),
            ("bench", 2, 2),
            ("crates/core", 3, 3),
            ("é", 2, 2),
        ];
        let expected = expected.map(|(path, size, count)| (path.to_string(), size, count));
        assert_eq!(names(&files, &changed), expected);

        // Only what was touched, and each change once, at its own place.
        let some = touched(
            &files,
            &["bench/deep/b.mjs", "app/src/3.tsx", "bench/new.mjs"],
        );
        let places: Vec<_> = some
            .iter()
            .map(|zone| (&*zone.path, zone.changes.clone()))
            .collect();
        assert_eq!(places, [("app/src", vec![1]), ("bench", vec![0, 2])]);
    }

    #[test]
    fn everything_in_one_folder_is_cut_deeper() {
        let files: Vec<String> = (0..120)
            .map(|n| format!("src/main/{}/{n}.java", ["shop", "users", "mail"][n % 3]))
            .collect();
        let files: Vec<&str> = files.iter().map(String::as_str).collect();
        let found: Vec<_> = names(&files, &files)
            .into_iter()
            .map(|zone| zone.0)
            .collect();
        assert_eq!(found, ["src/main/mail", "src/main/shop", "src/main/users"]);
        assert_eq!(names(&[], &["a.txt"]), [(String::new(), 1, 1)]);
        assert!(touched(&files, &[]).is_empty());
    }
}
