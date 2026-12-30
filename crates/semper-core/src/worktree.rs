//! A copy of a project for one conversation: a Git worktree on its own branch,
//! for each repository that its folders are in. They are laid out as the originals,
//! so that a path from one to another still works.
//! Agents then work side by side without touching the same files. A copy is
//! only removed when nothing in it would be lost, or when the user says so.

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    process::{Output, Stdio},
};

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use tokio::{io::AsyncWriteExt, process::Command};

use crate::{
    branch,
    store::{folder_key, is_within},
};

/// Lists ignored files that a copy needs too, such as `.env`. Same file and
/// same syntax as other tools: the patterns of `.gitignore`.
const INCLUDE_FILE: &str = ".worktreeinclude";
/// A copy on its way out. What could not be deleted is retried at next start.
const REMOVED: &str = ".removed";
const NOT_BACK: &str = "the separate copy could not be brought back";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SeparateCopy {
    /// The first folder of the project, as the user chose it.
    pub project: String,
    /// Holds all of it.
    pub root: PathBuf,
    /// Every folder of the project when it was made, the first one first.
    pub folders: Vec<CopiedFolder>,
    /// One for each repository. One that is inside another comes after it.
    pub worktrees: Vec<Worktree>,
    /// It was lost and made again from there, branches or commits. Until the user and the
    /// agent are told.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub again: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CopiedFolder {
    pub from: String,
    /// The same as `from` for a folder that cannot be copied: agents then work
    /// in the folder itself.
    pub to: String,
    pub branch: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Worktree {
    /// A folder of the project that is in this repository.
    pub project: String,
    /// The root of the copy. The conversation may work in a folder below.
    pub root: PathBuf,
    pub branch: String,
    /// The commit it started from.
    pub base: String,
    /// The branch of that commit, if it was on one.
    #[serde(default)]
    pub from: Option<String>,
    /// The last commit seen there, for when its branch is gone.
    #[serde(default)]
    pub last: Option<String>,
}

/// What removing a copy would lose.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct Unsaved {
    /// Files changed or added since the last commit.
    pub files: usize,
    /// Commits that are on no branch, or that cannot be checked.
    pub commits: bool,
}

impl Unsaved {
    fn is_none(self) -> bool {
        self == Self::default()
    }
}

/// The branch, or the commit, that a copy of `folder` would start from. `None`
/// if it cannot have one: no Git, no commit yet, or a folder Git ignores.
pub async fn starting_point(folder: &Path) -> Option<String> {
    let commit = git(folder, &["rev-parse", "--verify", "HEAD^{commit}"], b"")
        .await
        .ok()?;
    below(folder, "HEAD").await.ok()?;
    let branch = git(folder, &["symbolic-ref", "--short", "-q", "HEAD"], b"").await;
    Some(branch.unwrap_or_else(|_| short(&commit)))
}

/// Where `folder` is in its repository, checked in a commit.
async fn below(folder: &Path, commit: &str) -> Result<String> {
    let prefix = git(folder, &["rev-parse", "--show-prefix"], b"").await?;
    let prefix = prefix.trim_end_matches('/').to_string();
    if !prefix.is_empty() {
        let tree = format!("{commit}:{prefix}");
        git(folder, &["cat-file", "-e", &tree], b"")
            .await
            .context("this folder is not in the last commit of the branch")?;
    }
    Ok(prefix)
}

/// Where a folder is in Git.
struct Origin {
    /// The root of its repository.
    top: String,
    /// The folder, from there.
    prefix: String,
    /// The last commit.
    base: String,
    branch: Option<String>,
}

/// `branch`: the one to start from, instead of the one the folder is on.
async fn origin(folder: &Path, branch: Option<&str>) -> Result<Origin> {
    let commit = format!("{}^{{commit}}", branch.unwrap_or("HEAD"));
    let base = git(folder, &["rev-parse", "--verify", &commit], b"")
        .await
        .context("a separate copy needs a Git project with at least one commit")?;
    Ok(Origin {
        prefix: below(folder, &base).await?,
        top: git(folder, &["rev-parse", "--show-toplevel"], b"").await?,
        base,
        branch: match branch {
            Some(branch) => Some(branch.into()),
            None => branch::current(folder).await,
        },
    })
}

/// How many folders, from the root of the disk, hold all of these. Never the
/// whole of one: each keeps its name.
fn shared(tops: &[Vec<&str>]) -> usize {
    let Some(first) = tops.first() else { return 0 };
    let same = |at: &usize| {
        tops.iter()
            .all(|top| top.len() > at + 1 && folder_key(top[*at]) == folder_key(first[*at]))
    };
    (0..first.len()).take_while(same).count()
}

/// Makes a copy of the last commit of the folders of a project, below `root`.
/// One that Git cannot copy is left out of it: agents work in the folder itself.
/// `from`: the branch to start from, by folder, if not the one it is on.
pub async fn create(
    root: &Path,
    folders: &[String],
    id: i64,
    from: &HashMap<String, String>,
) -> Result<SeparateCopy> {
    let project = folders.first().context("a project has a folder")?;
    let mut origins = Vec::new();
    let mut problem = None;
    for folder in folders {
        let from = from.get(folder).map(String::as_str);
        origins.push(match origin(Path::new(folder), from).await {
            // It would start from somewhere else than the user chose.
            Err(error) if from.is_some() => return Err(error),
            Ok(origin) => Some(origin),
            Err(error) => {
                problem.get_or_insert(error);
                None
            }
        });
    }
    // Folders of one repository share its copy.
    let mut found: Vec<(&Origin, &String)> = Vec::new();
    for (origin, folder) in origins.iter().zip(folders) {
        if let Some(origin) = origin
            && !found
                .iter()
                .any(|(known, _)| folder_key(&known.top) == folder_key(&origin.top))
        {
            found.push((origin, folder));
        }
    }
    let Some((first, _)) = found.first() else {
        return Err(problem.context("nothing to copy")?);
    };
    let name = match folders.len() {
        1 => Path::new(&first.top).file_name(),
        _ => Path::new(project).file_name(),
    };
    let name = name.unwrap_or_default().to_string_lossy().into_owned();
    // A repository that holds another one has to be there first.
    let keys: Vec<String> = found
        .iter()
        .map(|(origin, _)| folder_key(&origin.top.replace('/', "\\")))
        .collect();
    found.sort_by_cached_key(|(origin, _)| {
        let key = folder_key(&origin.top.replace('/', "\\"));
        keys.iter().filter(|other| is_within(&key, other)).count()
    });

    tokio::fs::create_dir_all(root).await?;
    let holder = numbers(id)
        .map(|number| root.join(format!("{name}-{number}")))
        .find(|path| !path.exists())
        .context("no name is free for the copy")?;
    let mut copy = SeparateCopy {
        project: project.clone(),
        root: holder.clone(),
        folders: Vec::new(),
        worktrees: Vec::new(),
        again: Vec::new(),
    };
    let made = lay_out(&mut copy, &found, folders.len() > 1, id).await;
    if let Err(error) = made {
        remove(&copy, true, true).await?;
        return Err(error);
    }
    let copied = |origin: &Origin| {
        let same = |(known, _): &(&Origin, _)| folder_key(&known.top) == folder_key(&origin.top);
        let worktree = &copy.worktrees[found.iter().position(same)?];
        let to = match origin.prefix.as_str() {
            "" => worktree.root.clone(),
            prefix => worktree.root.join(prefix.replace('/', "\\")),
        };
        Some((to.to_string_lossy().into_owned(), worktree.branch.clone()))
    };
    let folders = origins.iter().zip(folders).map(|(origin, folder)| {
        let (to, branch) = match origin.as_ref().and_then(copied) {
            Some((to, branch)) => (to, Some(branch)),
            None => (folder.clone(), None),
        };
        CopiedFolder {
            from: folder.clone(),
            to,
            branch,
        }
    });
    let folders = folders.collect();
    copy.folders = folders;
    Ok(copy)
}

/// The number of the conversation. The ones of a lost database may be taken.
fn numbers(id: i64) -> impl Iterator<Item = String> {
    (0..100).map(move |attempt| match attempt {
        0 => id.to_string(),
        attempt => format!("{id}-{attempt}"),
    })
}

/// Makes the worktrees one by one: `copy` always tells what there is to remove.
async fn lay_out(
    copy: &mut SeparateCopy,
    found: &[(&Origin, &String)],
    several: bool,
    id: i64,
) -> Result<()> {
    let split = |(origin, _): &(&Origin, _)| -> Vec<String> {
        let parts = origin.top.split('/').filter(|part| !part.is_empty());
        parts.map(|part| part.replace(':', "")).collect()
    };
    let tops: Vec<Vec<String>> = found.iter().map(split).collect();
    let tops: Vec<Vec<&str>> = tops
        .iter()
        .map(|top| top.iter().map(String::as_str).collect())
        .collect();
    let above = shared(&tops);
    for ((origin, folder), top) in found.iter().zip(&tops) {
        let root = match several {
            true => top[above..]
                .iter()
                .fold(copy.root.clone(), |path, part| path.join(part)),
            false => copy.root.clone(),
        };
        let worktree = Worktree {
            project: folder.to_string(),
            root,
            branch: free_branch(Path::new(folder), id).await?,
            base: origin.base.clone(),
            from: origin.branch.clone(),
            last: None,
        };
        copy.worktrees.push(worktree.clone());
        add(&worktree, Some(&worktree.base)).await?;
        include(Path::new(&origin.top), &worktree.root)
            .await
            .with_context(|| format!("files of {INCLUDE_FILE} could not be copied"))?;
    }
    Ok(())
}

async fn free_branch(folder: &Path, id: i64) -> Result<String> {
    for number in numbers(id) {
        let branch = format!("semper/{number}");
        let reference = format!("refs/heads/{branch}");
        let taken = git(folder, &["show-ref", "--verify", "-q", &reference], b"").await;
        if taken.is_err() {
            return Ok(branch);
        }
    }
    bail!("no name is free for the branch")
}

/// `start`: the commit where its branch begins, if there is none yet.
async fn add(copy: &Worktree, start: Option<&String>) -> Result<()> {
    let root = copy.root.to_str().context("unreadable folder name")?;
    let project = Path::new(&copy.project);
    let args: &[&str] = match start {
        Some(start) => &[
            "worktree",
            "add",
            "--no-track",
            "-b",
            &copy.branch,
            root,
            start,
        ],
        None => &["worktree", "add", root, &copy.branch],
    };
    git(project, args, b"").await.map(|_| ())
}

/// Copies the ignored files that the project asks for.
async fn include(from: &Path, to: &Path) -> Result<()> {
    if !from.join(INCLUDE_FILE).is_file() {
        return Ok(());
    }
    let patterns = format!("--exclude-from={INCLUDE_FILE}");
    let wanted = git(
        from,
        &["ls-files", "-z", "--others", "--ignored", &patterns],
        b"",
    )
    .await?;
    if wanted.is_empty() {
        return Ok(());
    }
    // Fails when none is ignored: a new file nobody committed is not copied.
    let ignored = git(from, &["check-ignore", "-z", "--stdin"], wanted.as_bytes()).await;
    let ignored = ignored.unwrap_or_default();
    for path in ignored.split('\0').filter(|path| !path.is_empty()) {
        let (source, target) = (from.join(path), to.join(path));
        if !tokio::fs::symlink_metadata(&source).await?.is_file() {
            continue;
        }
        if let Some(parent) = target.parent() {
            tokio::fs::create_dir_all(parent).await?;
        }
        tokio::fs::copy(&source, &target).await?;
    }
    Ok(())
}

/// Nothing to work in: no folder, or what is left of one that Git removed while a
/// program was in it.
fn is_missing(copy: &Worktree) -> bool {
    !copy.root.join(".git").exists()
}

/// Part of it has to be brought back.
pub(crate) fn is_lost(copy: &SeparateCopy) -> bool {
    copy.worktrees.iter().any(is_missing)
}

/// Remembers the last commit of each repository. True when one is new.
pub(crate) async fn see(copy: &mut SeparateCopy) -> bool {
    let mut new = false;
    for worktree in &mut copy.worktrees {
        if is_missing(worktree) {
            continue;
        }
        let args = ["rev-parse", "--verify", "-q", "HEAD^{commit}"];
        let last = git(&worktree.root, &args, b"").await.ok();
        if last.is_some() && last != worktree.last {
            worktree.last = last;
            new = true;
        }
    }
    new
}

/// Brings back a copy that was removed. Its folders are the same as before. True when
/// `copy` changed: a branch was gone too, and begins again from somewhere else. Then
/// `copy` says it, even if the rest fails.
pub async fn bring_back(copy: &mut SeparateCopy) -> Result<bool> {
    let told = copy.again.len();
    for worktree in &mut copy.worktrees {
        bring_one_back(worktree, &mut copy.again).await?;
    }
    Ok(copy.again.len() > told)
}

async fn bring_one_back(copy: &mut Worktree, told: &mut Vec<String>) -> Result<()> {
    if !is_missing(copy) {
        return Ok(());
    }
    let project = PathBuf::from(&copy.project);
    // Only an empty folder goes. Files that Git left there stay, next to it.
    let _ = tokio::fs::remove_dir(&copy.root).await;
    if copy.root.exists() {
        tokio::fs::rename(&copy.root, aside(&copy.root)).await?;
    }
    // Git may still count on the one that was there.
    if !copy.root.exists() {
        let _ = git(&project, &["worktree", "remove", &as_git(&copy.root)?], b"").await;
    }
    let reference = format!("refs/heads/{}", copy.branch);
    let kept = git(&project, &["show-ref", "--verify", "-q", &reference], b"").await;
    if kept.is_ok() {
        add(copy, None).await.context(NOT_BACK)?;
    } else {
        let last = copy.last.clone().unwrap_or_else(|| copy.base.clone());
        let done = last != copy.base;
        // Git forgets in time a commit that no branch holds.
        let commit = format!("{last}^{{commit}}");
        let known = git(&project, &["cat-file", "-e", &commit], b"").await;
        let held = held(&project, copy, known.is_ok().then_some(&last)).await;
        let mut again = None;
        if done || held.as_ref().is_some_and(|(commit, _)| *commit != last) {
            let branch = held.as_ref().and_then(|(_, branch)| branch.clone());
            let commit = held.as_ref().map_or(&last, |(commit, _)| commit);
            again = Some(branch.unwrap_or_else(|| short(commit)));
        }
        let start = held.as_ref().map_or(&last, |(commit, _)| commit);
        add(copy, Some(start)).await.context(NOT_BACK)?;
        told.extend(again);
        // Work that is nowhere else is still work done since the first commit: with another
        // one, removing the copy would take its branch for one where nothing was done.
        copy.last = Some(match held {
            Some((commit, branch)) => {
                copy.base = commit.clone();
                copy.from = branch;
                commit
            }
            None => last,
        });
    }
    let top = git(&project, &["rev-parse", "--show-toplevel"], b"").await?;
    include(Path::new(&top), &copy.root).await
}

/// A free name next to a folder.
fn aside(root: &Path) -> PathBuf {
    let name = |number: usize| PathBuf::from(format!("{}.old{number}", root.display()));
    let mut names = (1..).map(name);
    names.find(|name| !name.exists()).unwrap_or_default()
}

/// The project as it is now, if it holds the last commit of a copy, or if this one is
/// gone: its commit and branch.
async fn held(
    project: &Path,
    copy: &Worktree,
    last: Option<&String>,
) -> Option<(String, Option<String>)> {
    let now = branch::current(project).await;
    for (reference, branch) in [
        (copy.from.as_deref(), copy.from.clone()),
        (Some("HEAD"), now),
    ] {
        let Some(reference) = reference else { continue };
        let Ok(found) = origin(project, Some(reference)).await else {
            continue;
        };
        let Some(last) = last else {
            return Some((found.base, branch));
        };
        let args = ["merge-base", "--is-ancestor", last, &found.base];
        if git(project, &args, b"").await.is_ok() {
            return Some((found.base, branch));
        }
    }
    None
}

fn short(commit: &str) -> String {
    commit.chars().take(7).collect()
}

pub async fn unsaved(copy: &SeparateCopy) -> Result<Unsaved> {
    let mut all = Unsaved::default();
    for worktree in &copy.worktrees {
        let one = unsaved_in(worktree, copy).await?;
        all.files += one.files;
        all.commits |= one.commits;
    }
    all.files += beside(&copy.root, &copy.worktrees);
    Ok(all)
}

/// What the agent left next to the repositories, where Git sees nothing.
fn beside(folder: &Path, worktrees: &[Worktree]) -> usize {
    let key = |path: &Path| folder_key(&path.to_string_lossy());
    let here = key(folder);
    if worktrees
        .iter()
        .any(|one| is_within(&here, &key(&one.root)))
    {
        return 0;
    }
    let Ok(entries) = std::fs::read_dir(folder) else {
        return 0;
    };
    let count = |path: PathBuf| {
        let own = key(&path);
        match worktrees.iter().any(|one| is_within(&key(&one.root), &own)) {
            true => beside(&path, worktrees),
            false => 1,
        }
    };
    entries.flatten().map(|entry| count(entry.path())).sum()
}

/// Of one repository. Those that are inside it count for themselves.
pub(crate) async fn unsaved_in(copy: &Worktree, whole: &SeparateCopy) -> Result<Unsaved> {
    if !copy.root.exists() {
        return Ok(Unsaved::default());
    }
    let args = [
        "status",
        "--porcelain",
        "-z",
        "--no-renames",
        "--untracked-files=all",
        "--ignore-submodules=none",
    ];
    let files = git(&copy.root, &args, b"").await?;
    let is_other = |line: &str| {
        let path = line
            .strip_prefix("?? ")
            .and_then(|path| path.strip_suffix('/'));
        path.is_some_and(|path| {
            let path = folder_key(&copy.root.join(path).to_string_lossy());
            let mut others = whole.worktrees.iter();
            others.any(|other| folder_key(&other.root.to_string_lossy()) == path)
        })
    };
    // The agent may have left the branch.
    let args = [
        "for-each-ref",
        "--count=1",
        "--contains=HEAD",
        "refs/heads",
        "refs/remotes",
    ];
    let branches = git(&copy.root, &args, b"").await?;
    Ok(Unsaved {
        files: files
            .split('\0')
            .filter(|line| !line.is_empty() && !is_other(line))
            .count(),
        // Projects inside the project keep their own commits in the copy.
        commits: branches.is_empty() || copy.root.join(".gitmodules").exists(),
    })
}

/// Removes a copy, and its branches where nothing was committed. Unless
/// `discard`, does nothing when something would be lost, and returns false. Without `git`, the
/// repository is not told: Git can run a program that it names.
pub async fn remove(copy: &SeparateCopy, discard: bool, git: bool) -> Result<bool> {
    if copy.root.exists() {
        if !discard && !unsaved(copy).await?.is_none() {
            return Ok(false);
        }
        // All or nothing: this fails if a program still uses the copy.
        let mut gone = copy.root.clone().into_os_string();
        gone.push(REMOVED);
        let gone = PathBuf::from(gone);
        if gone.exists() {
            erase(gone.clone()).await?;
        }
        tokio::fs::rename(&copy.root, &gone)
            .await
            .context("a program still uses the separate copy")?;
        // Not by Git, which could follow a link out of the copy.
        let _ = erase(gone).await;
    }
    if git {
        for worktree in &copy.worktrees {
            forget(worktree).await?;
        }
    }
    Ok(true)
}

/// Tells the repository that a worktree is gone.
async fn forget(copy: &Worktree) -> Result<()> {
    let project = Path::new(&copy.project);
    if !project.is_dir() {
        return Ok(());
    }
    let root = as_git(&copy.root)?;
    // Already forgotten is as good.
    let _ = git(project, &["worktree", "remove", "--force", &root], b"").await;
    let reference = format!("refs/heads/{}", copy.branch);
    let tip = git(project, &["rev-parse", "--verify", "-q", &reference], b"").await;
    if tip.is_ok_and(|tip| tip == copy.base) {
        // Refused, rightly, if the user is on that branch.
        let _ = git(project, &["branch", "-D", &copy.branch], b"").await;
    }
    Ok(())
}

/// The path of a folder that is gone, as Git noted it: with the whole names of what is still above it. Git does not
/// know it by a short one (`C:\Users\SOMEON~1`), nor through a link.
fn as_git(folder: &Path) -> Result<String> {
    let mut real = folder.to_path_buf();
    for above in folder.ancestors().skip(1) {
        if let Ok(found) = above.canonicalize() {
            real = found.join(folder.strip_prefix(above)?);
            break;
        }
    }
    let real = real.to_str().context("unreadable folder name")?;
    Ok(match real.strip_prefix(r"\\?\UNC\") {
        Some(shared) => format!(r"\\{shared}"),
        None => real.strip_prefix(r"\\?\").unwrap_or(real).into(),
    })
}

/// Deletes a folder without ever following a link.
async fn erase(folder: PathBuf) -> Result<()> {
    tokio::task::spawn_blocking(move || std::fs::remove_dir_all(folder)).await??;
    Ok(())
}

/// Deletes what could not be when copies were removed.
pub fn clean(root: &Path) {
    for file in std::fs::read_dir(root).into_iter().flatten().flatten() {
        if file.file_name().to_string_lossy().ends_with(REMOVED) {
            let _ = std::fs::remove_dir_all(file.path());
        }
    }
}

/// Runs the user's Git in their repository. Returns what it wrote.
pub(crate) async fn git(folder: &Path, args: &[&str], input: &[u8]) -> Result<String> {
    let output = run(folder, args, input).await?;
    if !output.status.success() {
        bail!("{}", String::from_utf8_lossy(&output.stderr).trim());
    }
    Ok(String::from_utf8(output.stdout)?
        .trim_end_matches('\n')
        .into())
}

/// Like `git`, for the commands whose exit code is an answer.
pub(crate) async fn run(folder: &Path, args: &[&str], input: &[u8]) -> Result<Output> {
    answer(command(folder, args), input).await
}

pub(crate) async fn answer(mut command: Command, input: &[u8]) -> Result<Output> {
    // Windows would say it of the program: Git would look like it is not installed.
    let folder = command.as_std().get_current_dir();
    if folder.is_some_and(|folder| !folder.is_dir()) {
        bail!("folder_gone");
    }
    let mut child = command
        .stdin(Stdio::piped())
        .spawn()
        .context("Git could not be started")?;
    let mut stdin = child.stdin.take().context("no input")?;
    let write = async {
        let written = stdin.write_all(input).await;
        drop(stdin);
        written
    };
    let (_, output) = tokio::join!(write, child.wait_with_output());
    Ok(output?)
}

/// Git, whatever this app was started from, and without a question or a window.
pub(crate) fn command(folder: &Path, args: &[&str]) -> Command {
    let mut command = Command::new("git");
    for (name, _) in std::env::vars_os() {
        if name.to_string_lossy().starts_with("GIT_") {
            command.env_remove(name);
        }
    }
    command
        .args(["-c", "core.longpaths=true"])
        .args(args)
        .current_dir(folder)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_OPTIONAL_LOCKS", "0")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .creation_flags(crate::process::CREATE_NO_WINDOW)
        .kill_on_drop(true);
    command
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn run(folder: &Path, args: &[&str]) -> String {
        git(folder, args, b"").await.unwrap()
    }

    fn write(path: PathBuf, text: &str) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    }

    async fn project(name: &str) -> (PathBuf, PathBuf) {
        let base = std::env::temp_dir().join(format!("semper-copy-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let project = base.join("project");
        write(project.join("app/a.txt"), "one");
        write(project.join(".gitignore"), "*.env\nout/\nlink\n");
        write(project.join(INCLUDE_FILE), "*.env\nnew.txt\n");
        run(&project, &["init", "-q", "-b", "main"]).await;
        for (name, value) in [("user.name", "t"), ("user.email", "t@example.com")] {
            run(&project, &["config", name, value]).await;
        }
        assert_eq!(starting_point(&project).await, None);
        run(&project, &["add", "."]).await;
        run(&project, &["commit", "-qm", "first"]).await;
        write(project.join("app/.env"), "secret");
        write(project.join("out/b.txt"), "built");
        write(project.join("new.txt"), "not committed");
        (base, project)
    }

    #[tokio::test]
    async fn copies_and_removes_without_loss() {
        let (base, project) = project("life").await;
        let root = base.join("copies");
        let app = project.join("app");
        assert_eq!(starting_point(&app).await.as_deref(), Some("main"));
        assert_eq!(starting_point(&project.join("out")).await, None);

        // From a folder below the root, with the ignored file it needs.
        let mut copy = create(
            &root,
            &[app.to_str().unwrap().into()],
            7,
            &Default::default(),
        )
        .await
        .unwrap();
        let work = PathBuf::from(&copy.folders[0].to);
        assert_eq!(copy.worktrees[0].branch, "semper/7");
        assert_eq!(work, root.join("project-7").join("app"));
        assert!(work.join("a.txt").exists());
        assert!(work.join(".env").exists());
        assert!(!copy.root.join("out").exists());
        assert!(!copy.root.join("new.txt").exists());

        // A changed file, then a new one, keep it there.
        write(work.join("a.txt"), "two");
        write(work.join("c.txt"), "new");
        let lost = unsaved(&copy).await.unwrap();
        assert_eq!((lost.files, lost.commits), (2, false));
        assert!(!remove(&copy, false, true).await.unwrap());
        assert_eq!(std::fs::read_to_string(app.join("a.txt")).unwrap(), "one");

        // A commit is kept by its branch, and comes back.
        run(&copy.root, &["add", "."]).await;
        run(&copy.root, &["commit", "-qm", "second"]).await;
        assert!(remove(&copy, false, true).await.unwrap());
        assert!(!copy.root.exists());
        bring_back(&mut copy).await.unwrap();
        assert_eq!(std::fs::read_to_string(work.join("a.txt")).unwrap(), "two");
        assert!(work.join(".env").exists());

        // A commit on no branch would be lost.
        run(&copy.root, &["checkout", "-q", "--detach"]).await;
        run(&copy.root, &["commit", "-qm", "lost", "--allow-empty"]).await;
        assert!(unsaved(&copy).await.unwrap().commits);
        assert!(!remove(&copy, false, true).await.unwrap());
        assert!(remove(&copy, true, true).await.unwrap());
        assert_eq!(
            run(&project, &["worktree", "list"]).await.lines().count(),
            1
        );
        run(&project, &["rev-parse", "--verify", "semper/7"]).await;

        // The name is taken by that branch. Nothing done leaves no branch.
        let mut copy = create(
            &root,
            &[project.to_str().unwrap().into()],
            7,
            &Default::default(),
        )
        .await
        .unwrap();
        assert_eq!(copy.worktrees[0].branch, "semper/7-1");
        assert!(remove(&copy, false, true).await.unwrap());
        assert_eq!(run(&project, &["branch", "--list", "semper/7-1"]).await, "");
        bring_back(&mut copy).await.unwrap();
        assert!(copy.root.join("app/a.txt").exists());
        remove(&copy, true, true).await.unwrap();
        std::fs::remove_dir_all(base).unwrap();
    }

    #[tokio::test]
    async fn a_lost_branch_begins_again_where_its_work_is() {
        let (base, project) = project("lost").await;
        let folders = [project.to_str().unwrap().to_string()];
        let make = async |id| {
            create(&base.join("copies"), &folders, id, &Default::default())
                .await
                .unwrap()
        };
        let commit = async |copy: &mut SeparateCopy| {
            write(copy.root.join("done.txt"), "done");
            run(&copy.root, &["add", "."]).await;
            run(&copy.root, &["commit", "-qm", "done"]).await;
            assert!(see(copy).await && !see(copy).await);
        };
        let lose = async |copy: &SeparateCopy| {
            let root = copy.root.to_str().unwrap();
            run(&project, &["worktree", "remove", "--force", root]).await;
            run(&project, &["branch", "-qD", &copy.worktrees[0].branch]).await;
        };
        let head = async |folder: &Path| run(folder, &["rev-parse", "HEAD"]).await;

        // Nowhere else: from the last commit seen there.
        let mut copy = make(1).await;
        commit(&mut copy).await;
        let last = copy.worktrees[0].last.clone().unwrap();
        lose(&copy).await;
        assert!(is_lost(&copy) && bring_back(&mut copy).await.unwrap());
        assert_eq!(copy.again, [short(&last)]);
        assert_eq!(head(&copy.root).await, last);
        // Its branch is all that holds this work: archiving keeps it.
        assert!(remove(&copy, false, true).await.unwrap());
        assert!(!bring_back(&mut copy).await.unwrap());
        assert_eq!(head(&copy.root).await, last);

        // Merged: from the project, which went on. An empty folder was left there.
        run(&project, &["merge", "-q", &copy.worktrees[0].branch]).await;
        run(&project, &["commit", "-qm", "more", "--allow-empty"]).await;
        lose(&copy).await;
        std::fs::create_dir_all(&copy.root).unwrap();
        copy.again.clear();
        assert!(is_lost(&copy) && bring_back(&mut copy).await.unwrap());
        assert_eq!(copy.again, ["main"]);
        assert_eq!(copy.worktrees[0].base, head(&project).await);
        assert_eq!(head(&copy.root).await, head(&project).await);

        // Nothing was done there and nothing changed: nothing to tell. Nor if only its
        // folder went, even without Git.
        copy.again.clear();
        lose(&copy).await;
        assert!(!bring_back(&mut copy).await.unwrap());
        std::fs::remove_dir_all(&copy.root).unwrap();
        let error = git(&copy.root, &["status"], b"").await.unwrap_err();
        assert_eq!(error.to_string(), "folder_gone");
        assert!(!bring_back(&mut copy).await.unwrap());
        assert!(!is_lost(&copy) && copy.again.is_empty());

        // Git forgot its last commit, and a file was left in the folder: it stays next to it.
        lose(&copy).await;
        write(copy.root.join("left.txt"), "left");
        copy.worktrees[0].last = Some("1".repeat(40));
        assert!(bring_back(&mut copy).await.unwrap());
        assert_eq!(copy.again, ["main"]);
        assert_eq!(head(&copy.root).await, head(&project).await);
        assert!(aside(&copy.root).display().to_string().ends_with(".old2"));
        std::fs::remove_dir_all(base).unwrap();
    }

    #[tokio::test]
    async fn removing_never_follows_links_nor_leaves_half() {
        let (base, project) = project("links").await;
        let root = base.join("copies");
        let copy = create(
            &root,
            &[project.to_str().unwrap().into()],
            1,
            &Default::default(),
        )
        .await
        .unwrap();
        let made = std::process::Command::new("cmd")
            .args(["/c", "mklink", "/J", "link"])
            .arg(project.join("out"))
            .current_dir(&copy.root)
            .output()
            .unwrap();
        assert!(made.status.success());

        let mut user = std::process::Command::new("ping")
            .args(["-n", "60", "127.0.0.1"])
            .current_dir(copy.root.join("app"))
            .stdout(Stdio::null())
            .spawn()
            .unwrap();
        assert!(remove(&copy, false, true).await.is_err());
        assert!(copy.root.join("app/a.txt").exists());
        user.kill().unwrap();
        user.wait().unwrap();

        assert!(remove(&copy, false, true).await.unwrap());
        assert!(!copy.root.exists());
        assert!(project.join("out/b.txt").exists());
        std::fs::remove_dir_all(base).unwrap();
    }

    #[tokio::test]
    async fn copies_every_repository_as_they_are_laid_out() {
        let (base, project) = project("several").await;
        let make = async |path: &str| {
            let folder = base.join(path);
            write(folder.join("a.txt"), "one");
            run(&folder, &["init", "-q", "-b", "dev"]).await;
            for (name, value) in [("user.name", "t"), ("user.email", "t@example.com")] {
                run(&folder, &["config", name, value]).await;
            }
            run(&folder, &["add", "."]).await;
            run(&folder, &["commit", "-qm", "first"]).await;
            folder
        };
        // Beside, inside, in the same repository, and without Git.
        let api = make("api").await;
        let inner = make("project/inner").await;
        write(project.join("lib/l.txt"), "lib");
        run(&project, &["add", "lib"]).await;
        run(&project, &["commit", "-qm", "lib"]).await;
        let docs = base.join("docs");
        write(docs.join("d.txt"), "plain");
        let folders: Vec<String> = [
            &project.join("app"),
            &api,
            &inner,
            &project.join("lib"),
            &docs,
        ]
        .iter()
        .map(|path| path.to_string_lossy().into_owned())
        .collect();
        run(&api, &["branch", "semper/3"]).await;

        let root = base.join("copies");
        let mut copy = create(&root, &folders, 3, &Default::default())
            .await
            .unwrap();
        let home = root.join("app-3");
        assert_eq!(copy.root, home);
        let to: Vec<PathBuf> = copy.folders.iter().map(|one| (&one.to).into()).collect();
        assert_eq!(
            to,
            [
                home.join("project\\app"),
                home.join("api"),
                home.join("project\\inner"),
                home.join("project\\lib"),
                docs.clone()
            ]
        );
        let branches: Vec<_> = copy
            .folders
            .iter()
            .map(|one| one.branch.as_deref())
            .collect();
        let main = Some("semper/3");
        assert_eq!(branches, [main, Some("semper/3-1"), main, main, None]);
        assert_eq!(copy.worktrees.len(), 3);
        assert!(to[0].join("../../api/a.txt").exists());
        assert_eq!(unsaved(&copy).await.unwrap(), Unsaved::default());

        // Work in one keeps them all.
        write(to[2].join("new.txt"), "work");
        assert_eq!(unsaved(&copy).await.unwrap().files, 1);
        assert!(!remove(&copy, false, true).await.unwrap());
        assert!(to[1].exists());
        std::fs::remove_file(to[2].join("new.txt")).unwrap();
        // So does a file beside them.
        write(home.join("notes.md"), "work");
        assert_eq!(unsaved(&copy).await.unwrap().files, 1);
        assert!(!remove(&copy, false, true).await.unwrap());
        std::fs::remove_file(home.join("notes.md")).unwrap();
        assert!(remove(&copy, false, true).await.unwrap());
        assert!(!home.exists() && docs.join("d.txt").exists());
        for folder in [&project, &api, &inner] {
            assert_eq!(run(folder, &["worktree", "list"]).await.lines().count(), 1);
        }
        bring_back(&mut copy).await.unwrap();
        assert!(to[..4].iter().all(|folder| folder.exists()));
        remove(&copy, true, true).await.unwrap();

        // One that cannot be made leaves nothing.
        write(inner.join(".git/refs/heads/semper"), "in the way");
        assert!(
            create(&root, &folders, 4, &Default::default())
                .await
                .is_err()
        );
        assert!(!root.join("app-4").exists());
        assert_eq!(run(&project, &["branch", "--list", "semper/4"]).await, "");
        assert!(
            create(&root, &folders[4..], 5, &Default::default())
                .await
                .is_err()
        );
        std::fs::remove_dir_all(base).unwrap();
    }

    #[test]
    fn repositories_keep_their_places() {
        let above = |tops: &[&str]| {
            let tops: Vec<Vec<&str>> = tops.iter().map(|top| top.split('/').collect()).collect();
            shared(&tops)
        };
        assert_eq!(above(&["D/x/shop", "d/X/api"]), 2);
        assert_eq!(above(&["D/x/shop", "D/x/shop/inner"]), 2);
        assert_eq!(above(&["D/x/shop"]), 2);
        assert_eq!(above(&["D/shop", "C/shop"]), 0);
    }
}
