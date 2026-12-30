//! States of a project folder, kept in a hidden Git repository of SEMPER's own.
//! The project does not need Git, and its own repository is never touched.

use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
    process::Output,
    sync::{
        Arc, Mutex,
        atomic::{AtomicU64, Ordering},
    },
};

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use tokio::sync::Mutex as AsyncMutex;

use crate::{FileDiff, worktree, zones, zones::Zone};

/// Larger files are left out: SEMPER can neither show nor undo their changes.
const MAX_FILE: u64 = 10 << 20;
/// A folder with more than this to save at once is not a project.
const MAX_TOTAL: u64 = 1 << 30;
const MAX_FILES: usize = 30_000;

/// Bytes are kept as they are, whatever the user and the project configured.
const CONFIG: &str = "[core]
\tautocrlf = false
\tsafecrlf = false
\tlongpaths = true
\tfsmonitor = false
\tcompression = 1
\tfsync = none
[gc]
\tauto = 0
";
const ATTRIBUTES: &str = "* -text !diff -filter -ident -working-tree-encoding\n";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ChangeKind {
    Added,
    Modified,
    Deleted,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Change {
    /// Relative to the folder, with `/`.
    pub path: String,
    pub kind: ChangeKind,
    pub binary: bool,
    /// A link or another repository, before or after.
    pub link: bool,
    pub added: usize,
    pub removed: usize,
    /// Contents before and after, for `Snapshots::diff`.
    pub old: Option<String>,
    pub new: Option<String>,
}

/// Lines of a file, from 1, before and after a change.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Lines {
    pub old_start: usize,
    pub old_count: usize,
    pub new_start: usize,
    pub new_count: usize,
}

/// What differs between two states of a folder.
#[derive(Debug, Clone, Serialize)]
pub struct Changes {
    pub folder: String,
    pub from: String,
    pub to: String,
    pub files: Vec<Change>,
    /// The parts of the project where they are.
    pub zones: Vec<Zone>,
}

pub(crate) struct Snapshots {
    root: PathBuf,
    /// Git allows one writer at a time in each repository.
    locks: Mutex<HashMap<PathBuf, Arc<AsyncMutex<()>>>>,
}

impl Snapshots {
    pub fn new(root: PathBuf) -> Self {
        Self {
            root,
            locks: Default::default(),
        }
    }

    /// Saves the folder as it is now, and returns the name of that state.
    pub async fn take(&self, folder: &Path) -> Result<String> {
        let repository = self.repository(folder);
        let lock = self.lock(&repository);
        let _writing = lock.lock().await;
        take(&Git { repository, folder }).await
    }

    pub async fn compare(&self, folder: &Path, from: &str) -> Result<Changes> {
        let to = self.take(folder).await?;
        let repository = self.repository(folder);
        let git = Git { repository, folder };
        let mut files = followed(&git, from, &to).await?;
        count_words(&git, from, &to, &mut files).await?;
        let zones = if files.is_empty() {
            Vec::new()
        } else {
            let listed = git
                .run(&["ls-tree", "-r", "-z", "--name-only", name(&to)?], b"")
                .await?;
            let listed = String::from_utf8_lossy(&listed);
            let all: Vec<&str> = listed.split_terminator('\0').collect();
            let changed: Vec<&str> = files.iter().map(|file| file.path.as_str()).collect();
            zones::touched(&all, &changed)
        };
        Ok(Changes {
            folder: folder.to_string_lossy().into_owned(),
            from: from.into(),
            to,
            files,
            zones,
        })
    }

    /// The text of both sides of a change.
    pub async fn diff(&self, folder: &Path, change: &Change) -> Result<FileDiff> {
        let repository = self.repository(folder);
        let git = Git { repository, folder };
        let read = async |content: &Option<String>| match content {
            Some(content) => {
                let bytes = blob(&git, content).await?;
                anyhow::Ok(Some(String::from_utf8_lossy(&bytes).into_owned()))
            }
            None => Ok(None),
        };
        Ok(FileDiff {
            path: folder.join(&change.path),
            old: read(&change.old).await?,
            new: read(&change.new).await?.unwrap_or_default(),
        })
    }

    /// Fails with `changed` if one of `paths` changed since the state `seen`.
    pub async fn check(&self, folder: &Path, seen: &str, paths: &[String]) -> Result<()> {
        let repository = self.repository(folder);
        let lock = self.lock(&repository);
        let _writing = lock.lock().await;
        let paths = paths.iter().map(String::as_str).collect();
        unchanged(&Git { repository, folder }, seen, &paths).await?;
        Ok(())
    }

    /// Puts `paths` back as they were in `target`, unless they changed since
    /// `seen`, the state the user was looking at. Returns the state just
    /// before, which can be the next `target`, and the state after. With `lines`,
    /// only those go back, in the only path.
    pub async fn restore(
        &self,
        folder: &Path,
        target: &str,
        seen: &str,
        paths: &[String],
        lines: Option<Lines>,
    ) -> Result<(String, String)> {
        if lines.is_some() && paths.len() != 1 {
            bail!("lines of several files");
        }
        let repository = self.repository(folder);
        let lock = self.lock(&repository);
        let _writing = lock.lock().await;
        let git = Git { repository, folder };
        let paths: HashSet<&str> = paths.iter().map(String::as_str).collect();
        let before = unchanged(&git, seen, &paths).await?;
        let mut wanted = Vec::new();
        for change in followed(&git, target, &before).await? {
            if paths.contains(change.path.as_str()) {
                let path = inside(folder, &change)?;
                let content = match (&change.old, &change.new, lines) {
                    (Some(old), Some(new), Some(lines)) => {
                        let (old, new) = (blob(&git, old).await?, blob(&git, new).await?);
                        Some(put_back(&old, &new, lines)?)
                    }
                    (_, _, Some(_)) => bail!("this file is not in both states"),
                    (Some(content), _, None) => Some(blob(&git, content).await?),
                    (None, _, None) => None,
                };
                wanted.push((path, content, change.new));
            }
        }
        // Removed first: `a.txt` may come back as `A.txt`, the same file here.
        wanted.sort_by_key(|(_, content, _)| content.is_some());
        // An ignored file, or one that is too large, is in no state: it may have come since.
        let name = |path: &Path| path.to_string_lossy().to_lowercase();
        let goes: HashSet<String> = wanted
            .iter()
            .filter(|(_, content, _)| content.is_none())
            .map(|(path, ..)| name(path))
            .collect();
        let unknown = |(path, content, now): &(PathBuf, Option<Vec<u8>>, Option<String>)| {
            content.is_some()
                && now.is_none()
                && !goes.contains(&name(path))
                && path.symlink_metadata().is_ok_and(|data| !data.is_dir())
        };
        if wanted.iter().any(unknown) {
            bail!("changed");
        }
        for (at, (path, content, now)) in wanted.iter().enumerate() {
            let Err(error) = put(path, content.as_deref()) else {
                continue;
            };
            // All of it or nothing: a program may hold one of the files.
            let mut stuck = Vec::new();
            for (path, _, now) in wanted[..=at].iter().rev() {
                let now = match now {
                    Some(now) => Some(blob(&git, now).await?),
                    None => None,
                };
                let same = now.is_none() && !path.exists();
                if !same && put(path, now.as_deref()).is_err() {
                    stuck.push(path.display().to_string());
                }
            }
            // The one that failed was most often not touched.
            let before = match now {
                Some(now) => Some(blob(&git, now).await?),
                None => None,
            };
            if std::fs::read(path).ok() == before {
                stuck.retain(|other| *other != path.display().to_string());
            }
            if !stuck.is_empty() {
                bail!(
                    "cannot restore {}: {error}. Changed and not put back: {}",
                    path.display(),
                    stuck.join(", ")
                );
            }
            return Err(error).with_context(|| format!("cannot restore {}", path.display()));
        }
        let after = take(&git).await?;
        Ok((before, after))
    }

    pub async fn forget(&self, folder: &Path) -> Result<()> {
        let repository = self.repository(folder);
        let lock = self.lock(&repository);
        let _writing = lock.lock().await;
        if repository.exists() {
            std::fs::remove_dir_all(&repository)?;
        }
        Ok(())
    }

    fn repository(&self, folder: &Path) -> PathBuf {
        let key = crate::store::folder_key(&folder.to_string_lossy());
        let name = crate::files::fingerprint(key.as_bytes());
        self.root.join(format!("{name}.git"))
    }

    fn lock(&self, repository: &Path) -> Arc<AsyncMutex<()>> {
        self.locks
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .entry(repository.into())
            .or_default()
            .clone()
    }
}

struct Git<'a> {
    repository: PathBuf,
    folder: &'a Path,
}

impl Git<'_> {
    async fn run(&self, args: &[&str], input: &[u8]) -> Result<Vec<u8>> {
        let output = self.output(args, input).await?;
        if !output.status.success() {
            bail!(
                "git {}: {}",
                args[0],
                String::from_utf8_lossy(&output.stderr).trim()
            );
        }
        Ok(output.stdout)
    }

    async fn output(&self, args: &[&str], input: &[u8]) -> Result<Output> {
        let mut command = worktree::command(self.folder, args);
        command.env("GIT_DIR", &self.repository);
        if args[0] != "check-ignore" {
            command.env("GIT_LITERAL_PATHSPECS", "1");
        }
        // `init` refuses it for a repository without files of its own.
        if args[0] != "init" {
            command.env("GIT_WORK_TREE", self.folder);
        }
        worktree::answer(command, input)
            .await
            .context("Git is needed to follow changes, and could not be started")
    }

    /// Where the names left out of a state are, one after the other.
    fn left_out(&self, state: &str) -> PathBuf {
        self.repository.join("left-out").join(state)
    }
}

/// The state of now, where `paths` are as in `seen`.
async fn unchanged(git: &Git<'_>, seen: &str, paths: &HashSet<&str>) -> Result<String> {
    let now = take(git).await?;
    let since = changes(git, seen, &now).await?;
    if since
        .iter()
        .any(|change| paths.contains(change.path.as_str()))
    {
        bail!("changed");
    }
    Ok(now)
}

/// Writes a file, or removes it.
fn put(path: &Path, content: Option<&[u8]>) -> std::io::Result<()> {
    let Some(content) = content else {
        return std::fs::remove_file(path);
    };
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    // A folder may have taken its place. Only an empty one goes.
    let _ = std::fs::remove_dir(path);
    std::fs::write(path, content)
}

async fn take(git: &Git<'_>) -> Result<String> {
    if !git.repository.join("info/attributes").exists() {
        std::fs::create_dir_all(&git.repository)?;
        git.run(&["init", "--quiet", "--bare", "--template="], b"")
            .await?;
        let config = git.repository.join("config");
        let mut text = std::fs::read_to_string(&config)?;
        text.push_str(CONFIG);
        std::fs::write(&config, text)?;
        std::fs::create_dir_all(git.repository.join("info"))?;
        std::fs::write(git.repository.join("info/attributes"), ATTRIBUTES)?;
    }
    // Left by a Git that was killed: nobody else writes here.
    let _ = std::fs::remove_file(git.repository.join("index.lock"));

    let list = ["ls-files", "-z", "-m", "-o", "--exclude-standard"];
    let listed = match git.run(&list, b"").await {
        // The computer may have stopped while it was written: Git makes it again.
        Err(_) if std::fs::remove_file(git.repository.join("index")).is_ok() => {
            git.run(&list, b"").await?
        }
        listed => listed?,
    };
    let mut names: Vec<&[u8]> = listed.split(|byte| *byte == 0).collect();
    names.sort_unstable();
    names.dedup();
    let mut input = Vec::new();
    let mut left_out = Vec::new();
    let (mut total, mut count) = (0, 0);
    for name in names {
        // A trailing slash is another repository inside this one.
        if name.is_empty() || name.ends_with(b"/") {
            continue;
        }
        let path = git.folder.join(&*String::from_utf8_lossy(name));
        if let Ok(data) = path.symlink_metadata() {
            // Git would give up on everything for a single unreadable file.
            if data.len() > MAX_FILE || (data.is_file() && std::fs::File::open(&path).is_err()) {
                left_out.extend_from_slice(name);
                left_out.push(0);
                continue;
            }
            total += data.len();
            count += 1;
        }
        input.extend_from_slice(name);
        input.push(0);
    }
    if total > MAX_TOTAL || count > MAX_FILES {
        bail!("this folder holds too many files");
    }
    if !input.is_empty() {
        let quick = ["update-index", "--add", "--remove", "-z", "--stdin"];
        if git.run(&quick, &input).await.is_err() {
            // Slower, but goes on after an error. It still reports a failure then.
            let careful = [
                "add",
                "--all",
                "--ignore-errors",
                "--pathspec-from-file=-",
                "--pathspec-file-nul",
            ];
            let _ = git.run(&careful, &input).await;
        }
    }
    let tree = git.run(&["write-tree"], b"").await?;
    let tree: String = String::from_utf8(tree)?.trim().into();
    if !left_out.is_empty() {
        let path = git.left_out(&tree);
        std::fs::create_dir_all(path.parent().context("no folder")?)?;
        // The same state can leave out other files later.
        let mut known = std::fs::read(&path).unwrap_or_default();
        if !known.ends_with(&left_out) {
            known.extend(left_out);
            std::fs::write(path, known)?;
        }
    }
    Ok(tree)
}

/// The changes that can be told and undone. A file that one of the states left
/// out, or that Git ignored in `from`, may have been there with contents that
/// nobody kept: undoing it would lose them.
async fn followed(git: &Git<'_>, from: &str, to: &str) -> Result<Vec<Change>> {
    let mut files = changes(git, from, to).await?;
    let mut unknown = ignored_before(git, from, &files).await?;
    for state in [from, to] {
        unknown.extend(names(
            &std::fs::read(git.left_out(state)).unwrap_or_default(),
        ));
    }
    files.retain(|file| !unknown.contains(&file.path));
    Ok(files)
}

/// The new files that the rules of `from` ignored, if these rules changed.
async fn ignored_before(git: &Git<'_>, from: &str, files: &[Change]) -> Result<HashSet<String>> {
    static COUNT: AtomicU64 = AtomicU64::new(0);
    let is_rules = |path: &str| path.rsplit('/').next() == Some(".gitignore");
    let mut added = Vec::new();
    for file in files.iter().filter(|file| file.kind == ChangeKind::Added) {
        // From here, or Git reads a name that begins with `:` as an option.
        added.extend(format!("./{}\0", file.path).into_bytes());
    }
    if added.is_empty() || !files.iter().any(|file| is_rules(&file.path)) {
        return Ok(HashSet::new());
    }
    // Git reads its rules from files only: a folder with nothing else.
    let count = COUNT.fetch_add(1, Ordering::Relaxed);
    let folder = git.repository.join(format!("rules-{count}"));
    let _ = std::fs::remove_dir_all(&folder);
    std::fs::create_dir_all(&folder)?;
    let ignored = async {
        let listed = ["ls-tree", "-r", "-z", "--name-only", name(from)?];
        for path in names(&git.run(&listed, b"").await?).filter(|path| is_rules(path)) {
            let content = git
                .run(&["cat-file", "blob", &format!("{from}:{path}")], b"")
                .await?;
            let place = folder.join(&path);
            std::fs::create_dir_all(place.parent().context("no folder")?)?;
            std::fs::write(place, content)?;
        }
        let rules = Git {
            repository: git.repository.clone(),
            folder: &folder,
        };
        let args = ["check-ignore", "--no-index", "-z", "--stdin"];
        let output = rules.output(&args, &added).await?;
        // 1 when it found none.
        if !matches!(output.status.code(), Some(0 | 1)) {
            bail!(
                "git check-ignore: {}",
                String::from_utf8_lossy(&output.stderr).trim()
            );
        }
        let ignored = names(&output.stdout);
        Ok(ignored
            .filter_map(|path| path.strip_prefix("./").map(String::from))
            .collect())
    }
    .await;
    let _ = std::fs::remove_dir_all(&folder);
    ignored
}

fn names(list: &[u8]) -> impl Iterator<Item = String> {
    list.split(|byte| *byte == 0)
        .filter(|name| !name.is_empty())
        .map(|name| String::from_utf8_lossy(name).into_owned())
}

async fn changes(git: &Git<'_>, from: &str, to: &str) -> Result<Vec<Change>> {
    let args = [
        "diff-tree",
        "-r",
        "-z",
        "--no-renames",
        "--no-abbrev",
        "--raw",
        "--numstat",
        name(from)?,
        name(to)?,
    ];
    let output = git.run(&args, b"").await?;
    parse(&String::from_utf8_lossy(&output))
}

/// A line that only ends another way did not change for who reads it: an agent
/// often writes a whole Windows file again with the ends of Unix. The file stays
/// in the list, to be undone: Git alone would leave it out.
async fn count_words(git: &Git<'_>, from: &str, to: &str, files: &mut [Change]) -> Result<()> {
    let rewritten = |file: &Change| {
        file.kind == ChangeKind::Modified && !file.binary && file.added > 0 && file.removed > 0
    };
    if !files.iter().any(rewritten) {
        return Ok(());
    }
    let args = [
        "diff-tree",
        "-r",
        "-z",
        "--no-renames",
        "--numstat",
        "--ignore-cr-at-eol",
        name(from)?,
        name(to)?,
    ];
    let output = git.run(&args, b"").await?;
    let output = String::from_utf8_lossy(&output);
    let mut counts = HashMap::new();
    for part in output.split_terminator('\0') {
        let mut fields = part.splitn(3, '\t');
        if let (Some(added), Some(removed), Some(path)) =
            (fields.next(), fields.next(), fields.next())
        {
            let count = (added.parse().unwrap_or(0), removed.parse().unwrap_or(0));
            counts.insert(path, count);
        }
    }
    for file in files.iter_mut().filter(|file| rewritten(file)) {
        (file.added, file.removed) = counts.get(&*file.path).copied().unwrap_or_default();
    }
    Ok(())
}

/// `:<modes> <old> <new> <kind>`, then the path, for every file; then
/// `<added>\t<removed>\t<path>` for every file, with `-` for binary ones.
fn parse(output: &str) -> Result<Vec<Change>> {
    let mut parts = output.split_terminator('\0');
    let mut files: Vec<Change> = Vec::new();
    let mut places = HashMap::new();
    while let Some(part) = parts.next() {
        if let Some(raw) = part.strip_prefix(':') {
            let fields: Vec<&str> = raw.split(' ').collect();
            let [mode, new_mode, old, new, kind] = fields[..] else {
                bail!("unexpected answer from Git");
            };
            let path = parts.next().context("unexpected answer from Git")?;
            places.insert(path, files.len());
            files.push(Change {
                path: path.into(),
                kind: match kind {
                    "A" => ChangeKind::Added,
                    "D" => ChangeKind::Deleted,
                    _ => ChangeKind::Modified,
                },
                binary: false,
                link: [mode, new_mode]
                    .iter()
                    .any(|mode| ["120000", "160000"].contains(mode)),
                added: 0,
                removed: 0,
                old: (kind != "A").then(|| old.into()),
                new: (kind != "D").then(|| new.into()),
            });
        } else {
            let mut fields = part.splitn(3, '\t');
            let mut next = || fields.next().context("unexpected answer from Git");
            let (added, removed, path) = (next()?, next()?, next()?);
            if let Some(file) = places.get(path).and_then(|place| files.get_mut(*place)) {
                file.binary = added == "-";
                file.added = added.parse().unwrap_or(0);
                file.removed = removed.parse().unwrap_or(0);
            }
        }
    }
    Ok(files)
}

/// Where to restore a change. Never through a link, which may lead out of the
/// folder.
fn inside(folder: &Path, change: &Change) -> Result<PathBuf> {
    let mut path = folder.to_path_buf();
    let mut link = change.link;
    for part in change.path.split('/') {
        path.push(part);
        link |= path.symlink_metadata().is_ok_and(|data| data.is_symlink());
    }
    if link {
        bail!("{} is a link: undo it by hand", change.path);
    }
    Ok(path)
}

/// `new`, where some lines are as in `old`. Not a byte of the others changes, and
/// those that come back end as they do, if each file has one way to end them.
fn put_back(old: &[u8], new: &[u8], lines: Lines) -> Result<Vec<u8>> {
    let part = |text: &[u8], start: usize, count: usize| {
        let ends: Vec<usize> = text
            .split_inclusive(|byte| *byte == b'\n')
            .scan(0, |end, line| {
                *end += line.len();
                Some(*end)
            })
            .collect();
        let at = |line: usize| match line {
            0 => Some(0),
            line => ends.get(line - 1).copied(),
        };
        let first = start.checked_sub(1)?;
        Some(at(first)?..at(first.checked_add(count)?)?)
    };
    let from = part(old, lines.old_start, lines.old_count).context("changed")?;
    let to = part(new, lines.new_start, lines.new_count).context("changed")?;
    let back = &old[from];
    // `None` too when a file mixes them: then nothing says which one is right.
    let end = |text| {
        let text = std::str::from_utf8(text).ok()?;
        text.contains('\n').then(|| crate::files::line_end(text))?
    };
    let back = match (std::str::from_utf8(back), end(old), end(new)) {
        (Ok(back), Some(before), Some(now)) => back.replace(before, now).into_bytes(),
        _ => back.to_vec(),
    };
    Ok([&new[..to.start], &back, &new[to.end..]].concat())
}

async fn blob(git: &Git<'_>, content: &str) -> Result<Vec<u8>> {
    git.run(&["cat-file", "blob", name(content)?], b"").await
}

/// Names come back from the interface: they must not be read as options.
fn name(name: &str) -> Result<&str> {
    if name.len() < 40 || !name.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        bail!("unknown state");
    }
    Ok(name)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn changes_are_seen_undone_and_redone() {
        let base = std::env::temp_dir().join(format!("semper-snapshot-{}", std::process::id()));
        let folder = base.join("project é");
        std::fs::create_dir_all(folder.join("out")).unwrap();
        let write = |name: &str, text: &[u8]| std::fs::write(folder.join(name), text).unwrap();
        let read = |name: &str| std::fs::read(folder.join(name)).ok();
        write(".gitignore", b"out/\n");
        // Neither may change a single byte.
        write(".gitattributes", b"* text=auto eol=lf\n");
        write("kept.txt", b"one\r\ntwo\n");
        write("gone.bin", b"\0\x01");
        write("big.dat", &vec![0; MAX_FILE as usize + 1]);

        let snapshots = Snapshots::new(base.join("snapshots"));
        let start = snapshots.take(&folder).await.unwrap();
        write("kept.txt", b"one\r\nthree\n");
        write("new é.txt", b"new\n");
        write("out/ignored.txt", b"x");
        write("big.dat", b"small now");
        std::fs::remove_file(folder.join("gone.bin")).unwrap();

        let seen = snapshots.compare(&folder, &start).await.unwrap();
        let found: Vec<_> = seen
            .files
            .iter()
            .map(|file| (&*file.path, file.kind, file.added, file.removed))
            .collect();
        assert_eq!(
            found,
            [
                ("gone.bin", ChangeKind::Deleted, 0, 0),
                ("kept.txt", ChangeKind::Modified, 1, 1),
                ("new é.txt", ChangeKind::Added, 1, 0),
            ]
        );
        assert!(seen.files[0].binary);
        // What Git ignores is not counted, what is gone is.
        let [root] = &seen.zones[..] else {
            panic!("{:?}", seen.zones);
        };
        assert_eq!((root.size, &root.changes[..]), (6, &[0, 1, 2][..]));
        let diff = snapshots.diff(&folder, &seen.files[1]).await.unwrap();
        assert_eq!(diff.old.as_deref(), Some("one\r\ntwo\n"));

        let paths = ["kept.txt", "new é.txt", "gone.bin"].map(String::from);
        let (before, after) = snapshots
            .restore(&folder, &start, &seen.to, &paths, None)
            .await
            .unwrap();
        assert_eq!(read("kept.txt").unwrap(), b"one\r\ntwo\n");
        assert_eq!(read("gone.bin").unwrap(), b"\0\x01");
        assert_eq!(read("new é.txt"), None);
        assert_eq!(read("out/ignored.txt").unwrap(), b"x");

        // Something changed since: nothing is touched.
        write("kept.txt", b"mine");
        let refused = snapshots
            .restore(&folder, &before, &after, &paths, None)
            .await;
        assert_eq!(refused.unwrap_err().to_string(), "changed");
        assert_eq!(read("kept.txt").unwrap(), b"mine");
        assert_eq!(read("new é.txt"), None);

        write("kept.txt", b"one\r\ntwo\n");
        snapshots
            .restore(&folder, &before, &after, &paths, None)
            .await
            .unwrap();
        assert_eq!(read("kept.txt").unwrap(), b"one\r\nthree\n");
        assert_eq!(read("new é.txt").unwrap(), b"new\n");
        assert!(!folder.join(".git").exists());

        assert!(snapshots.compare(&folder, "--output=x").await.is_err());
        snapshots.forget(&folder).await.unwrap();
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[tokio::test]
    async fn other_line_ends_are_not_other_lines() {
        let base = std::env::temp_dir().join(format!("semper-ends-{}", std::process::id()));
        let folder = base.join("project");
        std::fs::create_dir_all(&folder).unwrap();
        let write = |name: &str, text: &str| std::fs::write(folder.join(name), text).unwrap();
        let read = |name: &str| std::fs::read_to_string(folder.join(name)).unwrap();
        write("ends.txt", "a\r\nb\r\n");
        write("words.txt", "a\r\nb\r\nc\r\n");
        let snapshots = Snapshots::new(base.join("snapshots"));
        let start = snapshots.take(&folder).await.unwrap();
        write("ends.txt", "a\nb\n");
        write("words.txt", "a\nB\nc\n");

        let seen = snapshots.compare(&folder, &start).await.unwrap();
        let found: Vec<_> = seen
            .files
            .iter()
            .map(|file| (&*file.path, file.added, file.removed))
            .collect();
        assert_eq!(found, [("ends.txt", 0, 0), ("words.txt", 1, 1)]);

        // The line that comes back ends as the others now do.
        let line = Lines {
            old_start: 2,
            old_count: 1,
            new_start: 2,
            new_count: 1,
        };
        let words = ["words.txt".to_string()];
        let (_, after) = snapshots
            .restore(&folder, &start, &seen.to, &words, Some(line))
            .await
            .unwrap();
        assert_eq!(read("words.txt"), "a\nb\nc\n");
        // And a file that only ends its lines another way can still be undone.
        let ends = ["ends.txt".to_string()];
        snapshots
            .restore(&folder, &start, &after, &ends, None)
            .await
            .unwrap();
        assert_eq!(read("ends.txt"), "a\r\nb\r\n");
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[tokio::test]
    async fn undo_never_loses_what_was_not_saved() {
        let base = std::env::temp_dir().join(format!("semper-unsaved-{}", std::process::id()));
        let folder = base.join("project");
        std::fs::create_dir_all(folder.join("sub")).unwrap();
        let write = |name: &str, text: &[u8]| std::fs::write(folder.join(name), text).unwrap();
        write(".gitignore", b"*.env\n!shared.env\n");
        write("sub/.gitignore", b"local.txt\n");
        write("secret.env", b"mine");
        write("sub/local.txt", b"mine");
        write("grows.dat", b"small");
        let snapshots = Snapshots::new(base.join("snapshots"));
        let start = snapshots.take(&folder).await.unwrap();

        // Ignored until the agent changes the rules, then too large to be saved.
        std::fs::remove_file(folder.join(".gitignore")).unwrap();
        write("sub/.gitignore", b"");
        write("shared.env", b"new");
        write("new.txt", b"new");
        write("grows.dat", &vec![1; MAX_FILE as usize + 1]);
        let seen = snapshots.compare(&folder, &start).await.unwrap();
        let paths: Vec<_> = seen.files.iter().map(|file| file.path.clone()).collect();
        assert_eq!(
            paths,
            [".gitignore", "new.txt", "shared.env", "sub/.gitignore"]
        );
        // Even when asked.
        let all = [
            &paths[..],
            &["secret.env", "sub/local.txt", "grows.dat"].map(String::from),
        ]
        .concat();
        snapshots
            .restore(&folder, &start, &seen.to, &all, None)
            .await
            .unwrap();
        assert!(!folder.join("new.txt").exists() && folder.join(".gitignore").exists());
        assert!(!folder.join("shared.env").exists());
        for name in ["secret.env", "sub/local.txt"] {
            assert_eq!(std::fs::read(folder.join(name)).unwrap(), b"mine");
        }
        let size = folder.join("grows.dat").metadata().unwrap().len();
        assert_eq!(size, MAX_FILE + 1);

        // The agent removes a file and ignores its name, then the user makes a new one.
        write("local.json", b"old");
        let start = snapshots.take(&folder).await.unwrap();
        std::fs::remove_file(folder.join("local.json")).unwrap();
        write(".gitignore", b"*.env\nlocal.json\n");
        let seen = snapshots.compare(&folder, &start).await.unwrap();
        write("local.json", b"mine");
        let paths = ["local.json".to_string()];
        let refused = snapshots
            .restore(&folder, &start, &seen.to, &paths, None)
            .await;
        assert_eq!(refused.unwrap_err().to_string(), "changed");
        assert_eq!(std::fs::read(folder.join("local.json")).unwrap(), b"mine");
        std::fs::remove_file(folder.join("local.json")).unwrap();
        snapshots
            .restore(&folder, &start, &seen.to, &paths, None)
            .await
            .unwrap();
        assert_eq!(std::fs::read(folder.join("local.json")).unwrap(), b"old");
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[tokio::test]
    async fn undo_is_whole_or_nothing_and_a_damaged_index_is_made_again() {
        use std::os::windows::fs::OpenOptionsExt;
        let base = std::env::temp_dir().join(format!("semper-whole-{}", std::process::id()));
        let folder = base.join("project");
        std::fs::create_dir_all(&folder).unwrap();
        let write = |name: &str, text: &str| std::fs::write(folder.join(name), text).unwrap();
        let read = |name: &str| std::fs::read_to_string(folder.join(name)).ok();
        write("a.txt", "a");
        write("b.txt", "b");
        let snapshots = Snapshots::new(base.join("snapshots"));
        let start = snapshots.take(&folder).await.unwrap();
        write("a.txt", "a2");
        write("b.txt", "b2");
        write("c.txt", "new");
        let index = snapshots.repository(&folder).join("index");
        std::fs::write(index, "damaged").unwrap();
        let seen = snapshots.take(&folder).await.unwrap();
        let paths = ["a.txt", "b.txt", "c.txt"].map(String::from);
        // Others can only read it.
        let mut held = std::fs::OpenOptions::new();
        let held = held.read(true).share_mode(1).open(folder.join("b.txt"));
        let undone = snapshots.restore(&folder, &start, &seen, &paths, None);
        assert!(undone.await.is_err());
        let now = ["a.txt", "b.txt", "c.txt"].map(read);
        drop(held);
        let undone = snapshots.restore(&folder, &start, &seen, &paths, None);
        undone.await.unwrap();
        let after = ["a.txt", "b.txt", "c.txt"].map(read);
        std::fs::remove_dir_all(&base).unwrap();
        assert_eq!(now, ["a2", "b2", "new"].map(|text| Some(text.into())));
        assert_eq!(after, [Some("a".into()), Some("b".into()), None]);
    }

    #[tokio::test]
    async fn undo_handles_case_and_never_follows_links() {
        let base = std::env::temp_dir().join(format!("semper-links-{}", std::process::id()));
        let folder = base.join("project");
        let outside = base.join("outside");
        std::fs::create_dir_all(folder.join("sub")).unwrap();
        std::fs::create_dir_all(&outside).unwrap();
        std::fs::write(folder.join("Name.txt"), "kept").unwrap();
        std::fs::write(folder.join("sub/a.txt"), "inside").unwrap();
        std::fs::write(outside.join("a.txt"), "outside").unwrap();
        let snapshots = Snapshots::new(base.join("snapshots"));
        let start = snapshots.take(&folder).await.unwrap();

        std::fs::rename(folder.join("Name.txt"), folder.join("name.txt")).unwrap();
        let seen = snapshots.compare(&folder, &start).await.unwrap();
        let paths: Vec<_> = seen.files.iter().map(|file| file.path.clone()).collect();
        snapshots
            .restore(&folder, &start, &seen.to, &paths, None)
            .await
            .unwrap();
        assert_eq!(
            std::fs::read_to_string(folder.join("Name.txt")).unwrap(),
            "kept"
        );

        std::fs::remove_dir_all(folder.join("sub")).unwrap();
        let made = std::process::Command::new("cmd")
            .args(["/c", "mklink", "/J", "sub", "..\\outside"])
            .current_dir(&folder)
            .output()
            .unwrap();
        assert!(made.status.success());
        let seen = snapshots.compare(&folder, &start).await.unwrap();
        let paths: Vec<_> = seen.files.iter().map(|file| file.path.clone()).collect();
        assert!(!paths.is_empty());
        let refused = snapshots
            .restore(&folder, &start, &seen.to, &paths, None)
            .await;
        assert!(refused.unwrap_err().to_string().contains("is a link"));
        assert_eq!(
            std::fs::read_to_string(outside.join("a.txt")).unwrap(),
            "outside"
        );
        std::fs::remove_dir(folder.join("sub")).unwrap();
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[tokio::test]
    async fn only_some_lines_go_back() {
        let base = std::env::temp_dir().join(format!("semper-lines-{}", std::process::id()));
        let folder = base.join("project");
        std::fs::create_dir_all(&folder).unwrap();
        let file = folder.join("a.txt");
        let (old, new) = ("one\r\ntwo\nthree\nfour", "ONE\ntwo\nthree\n3.5\nfour\n");
        std::fs::write(&file, old).unwrap();
        let snapshots = Snapshots::new(base.join("snapshots"));
        let start = snapshots.take(&folder).await.unwrap();
        std::fs::write(&file, new).unwrap();
        let seen = snapshots.compare(&folder, &start).await.unwrap();

        let paths = ["a.txt".to_string()];
        let lines = |old_start, old_count, new_start, new_count| Lines {
            old_start,
            old_count,
            new_start,
            new_count,
        };
        // Out of the file: nothing changes.
        for wrong in [lines(0, 1, 1, 1), lines(1, 9, 1, 1), lines(1, 1, 9, 1)] {
            let refused = snapshots.restore(&folder, &start, &seen.to, &paths, Some(wrong));
            assert!(refused.await.is_err());
        }
        assert_eq!(std::fs::read_to_string(&file).unwrap(), new);

        let first = Some(lines(1, 1, 1, 1));
        let (before, after) = snapshots
            .restore(&folder, &start, &seen.to, &paths, first)
            .await
            .unwrap();
        let half = "one\r\ntwo\nthree\n3.5\nfour\n";
        assert_eq!(std::fs::read_to_string(&file).unwrap(), half);
        // What the user saw is no longer there.
        let late = snapshots.restore(&folder, &start, &seen.to, &paths, first);
        assert_eq!(late.await.unwrap_err().to_string(), "changed");

        let last = Some(lines(4, 1, 4, 2));
        snapshots
            .restore(&folder, &start, &after, &paths, last)
            .await
            .unwrap();
        assert_eq!(std::fs::read_to_string(&file).unwrap(), old);
        let now = snapshots.take(&folder).await.unwrap();
        snapshots
            .restore(&folder, &before, &now, &paths, None)
            .await
            .unwrap();
        assert_eq!(std::fs::read_to_string(&file).unwrap(), new);
        std::fs::remove_dir_all(&base).unwrap();
    }
}
