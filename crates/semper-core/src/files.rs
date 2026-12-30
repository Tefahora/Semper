//! The files of a project, and those where an agent is set up: reading and saving one.

use std::{
    borrow::Cow,
    io::{Read, Seek, SeekFrom},
    path::{Component, Path, PathBuf, Prefix},
};

use anyhow::{Context, Result, bail};
use base64::{Engine as _, prelude::BASE64_STANDARD};
use ignore::WalkBuilder;
use serde::Serialize;

use crate::store::folder_key;

pub(crate) const LIMIT: usize = 20_000;

/// Files of a project, relative to it, without those Git ignores.
pub fn project_files(folder: &Path) -> Vec<String> {
    WalkBuilder::new(folder)
        .hidden(false)
        .require_git(false)
        .filter_entry(|entry| entry.file_name() != ".git")
        .build()
        .flatten()
        .filter(|entry| entry.file_type().is_some_and(|kind| kind.is_file()))
        .filter_map(|entry| {
            let path = entry.path().strip_prefix(folder).ok()?;
            Some(path.to_string_lossy().replace('\\', "/"))
        })
        .take(LIMIT)
        .collect()
}

/// A folder can hold tens of thousands of things: nobody reads that many.
const MOST_ENTRIES: usize = 2_000;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct FolderEntry {
    pub name: String,
    pub folder: bool,
}

/// All that a folder of the project holds, also what Git ignores.
pub fn list_folder(folder: &Path, path: &str) -> Result<Vec<FolderEntry>> {
    let path = local_path(folder, path)?;
    if !is_inside(folder, &path) {
        bail!("not in the project");
    }
    let entries = std::fs::read_dir(&path)
        .with_context(|| format!("cannot read {}", path.display()))?
        .flatten()
        .filter(|entry| entry.file_name() != ".git")
        .take(MOST_ENTRIES)
        // A link is not followed: it may lead out of the project, or to its own parent.
        .map(|entry| FolderEntry {
            name: entry.file_name().to_string_lossy().into_owned(),
            folder: entry.file_type().is_ok_and(|kind| kind.is_dir()),
        });
    Ok(entries.collect())
}

pub(crate) const MAX_TEXT: u64 = 2 << 20;
pub(crate) const MAX_IMAGE: u64 = 20 << 20;

#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum FileContent {
    Text {
        /// Lines end with `\n`, whatever the file holds.
        text: String,
        /// Changes with the file.
        version: String,
        /// Why it cannot be edited here.
        locked: Option<Lock>,
    },
    Image {
        mime: String,
        /// Base64.
        data: String,
    },
    /// A video or a sound: it is played from the disk, part by part (`media_part`).
    Media {
        mime: String,
        /// Changes with the file.
        version: String,
    },
    /// Too large, or not something to read.
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Lock {
    /// It is not in the folder of the conversation.
    Outside,
    /// Saving would damage it: not UTF-8, or lines that end in several ways.
    Format,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct FileView {
    pub path: PathBuf,
    pub content: FileContent,
}

/// The file or folder that `path` names. It may come from the agent, and be
/// relative to the folder.
pub fn local_path(folder: &Path, path: &str) -> Result<PathBuf> {
    // One way to write the separators.
    let path: PathBuf = folder.join(path).components().collect();
    // Merely opening a network path sends the user's credentials to it.
    let local = matches!(
        path.components().next(),
        Some(Component::Prefix(prefix)) if matches!(prefix.kind(), Prefix::Disk(_))
    );
    if !local && !path.starts_with(folder) {
        bail!("{} is not on this computer", path.display());
    }
    // From the root when it is not plainly in the folder: it may be the same, in other capitals.
    let (from, inside) = match path.strip_prefix(folder) {
        Ok(inside) => (folder, inside),
        Err(_) => (Path::new(""), path.as_path()),
    };
    if leads_away(from, inside, 0) {
        bail!("{} leads out of this computer", path.display());
    }
    Ok(path)
}

/// Whether a link on the way goes to the network. Read without being followed.
fn leads_away(from: &Path, path: &Path, links: usize) -> bool {
    let mut at = from.to_path_buf();
    path.components().any(|part| {
        at.push(part);
        let Ok(target) = std::fs::read_link(&at) else {
            return false;
        };
        let target: PathBuf = at.parent().unwrap_or(from).join(target);
        let away = match target.components().next() {
            Some(Component::Prefix(prefix)) => {
                !matches!(prefix.kind(), Prefix::Disk(_) | Prefix::VerbatimDisk(_))
            }
            _ => false,
        };
        // Windows itself gives up after as many.
        away || links > 60 || leads_away(Path::new(""), &target, links + 1)
    })
}

/// Follows links: a file is inside only if it really is.
pub(crate) fn is_inside(folder: &Path, path: &Path) -> bool {
    match (folder.canonicalize(), path.canonicalize()) {
        (Ok(folder), Ok(path)) => path.starts_with(folder),
        _ => false,
    }
}

/// Whole or not at all, even if the computer stops.
pub(crate) fn write_whole(path: &Path, text: &[u8]) -> std::io::Result<()> {
    let mut draft = path.as_os_str().to_owned();
    draft.push(".new");
    let mut file = std::fs::File::create(&draft)?;
    std::io::Write::write_all(&mut file, text)?;
    file.sync_all()?;
    drop(file);
    std::fs::rename(&draft, path)
}

const BOM: &str = "\u{feff}";

/// How the lines of a text end, or `None` if they do not all end the same way.
pub(crate) fn line_end(text: &str) -> Option<&'static str> {
    let all = text.matches('\n').count();
    let windows = text.matches("\r\n").count();
    match text.matches('\r').count() {
        0 => Some("\n"),
        returns if returns == windows && all == windows => Some("\r\n"),
        _ => None,
    }
}

/// Saves what the user wrote, keeping the way the file ends its lines and marks
/// its encoding. Fails with `changed`, writing nothing, if the file is not the
/// `version` they started from. `None`: the file must not exist.
pub fn write_file(folder: &Path, path: &str, text: &str, version: Option<&str>) -> Result<String> {
    write_with(folder, path, text, version, |path, text| {
        std::fs::write(path, text)
    })
}

fn write_with(
    folder: &Path,
    path: &str,
    text: &str,
    version: Option<&str>,
    write: impl Fn(&Path, &[u8]) -> std::io::Result<()>,
) -> Result<String> {
    let path = local_path(folder, path)?;
    let bytes = match std::fs::read(&path) {
        Ok(bytes) => Some(bytes),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => None,
        Err(error) => return Err(error).with_context(|| path.display().to_string()),
    };
    let place = match bytes {
        Some(_) => path.as_path(),
        None => path.parent().context("no folder")?,
    };
    if !is_inside(folder, place) {
        bail!("{} is not in the folder", path.display());
    }
    if bytes.as_deref().map(fingerprint).as_deref() != version {
        bail!("changed");
    }
    let before = String::from_utf8(bytes.unwrap_or_default()).context("not UTF-8")?;
    let end = line_end(&before).context("lines end in several ways")?;
    let mut after = text.replace("\r\n", "\n").replace('\n', end);
    if before.starts_with(BOM) {
        after.insert_str(0, BOM);
    }
    write(&path, after.as_bytes()).with_context(|| path.display().to_string())?;
    Ok(fingerprint(after.as_bytes()))
}

/// The text of a file that may not exist yet, then without a version. It can be anywhere on
/// this computer: only for the few that SEMPER names itself.
pub fn read_own(path: &Path) -> Result<OwnFile> {
    let (folder, name) = real(path)?;
    if !folder.join(&name).exists() {
        return Ok(OwnFile::default());
    }
    match read_file(&folder, &name)?.content {
        FileContent::Text {
            text,
            version,
            locked,
        } => Ok(OwnFile {
            text,
            version: Some(version),
            locked: locked.is_some(),
        }),
        _ => bail!("{} is not a text", path.display()),
    }
}

/// Same as `write_file`, all or nothing: an agent does not start with half of its settings.
/// Makes the folder if needed.
pub fn write_own(path: &Path, text: &str, version: Option<&str>) -> Result<String> {
    let (folder, name) = real(path)?;
    std::fs::create_dir_all(&folder).with_context(|| folder.display().to_string())?;
    write_with(&folder, &name, text, version, write_whole)
}

/// A folder that is kept without its capitals, as the disk writes it. Another one behind a link stays as it is.
pub fn as_on_disk(folder: String) -> String {
    let found = on_disk(Path::new(&folder));
    found
        .filter(|found| folder_key(found) == folder_key(&folder))
        .unwrap_or(folder)
}

fn on_disk(path: &Path) -> Option<String> {
    let found = path.canonicalize().ok()?;
    Some(
        found
            .to_string_lossy()
            .trim_start_matches(r"\\?\")
            .to_string(),
    )
}

/// Its folder and its name. A link is followed: some keep these files elsewhere.
fn real(path: &Path) -> Result<(PathBuf, String)> {
    let path = on_disk(path).map_or_else(|| path.to_path_buf(), PathBuf::from);
    let folder = path.parent().context("no folder")?.to_path_buf();
    let name = path.file_name().context("no name")?;
    Ok((folder, name.to_string_lossy().into_owned()))
}

#[derive(Debug, Default, PartialEq, Serialize)]
pub struct OwnFile {
    pub text: String,
    /// None when there is no file.
    pub version: Option<String>,
    /// Saving would damage it.
    pub locked: bool,
}

/// FNV-1a: stays the same from one version of the app to the next.
pub(crate) fn fingerprint(bytes: &[u8]) -> String {
    let hash = bytes.iter().fold(0xcbf2_9ce4_8422_2325_u64, |hash, byte| {
        (hash ^ u64::from(*byte)).wrapping_mul(0x0100_0000_01b3)
    });
    format!("{hash:016x}")
}

/// The text of a file that is really in the folder.
pub(crate) fn text_inside(folder: &Path, path: &str) -> Result<String> {
    let path = local_path(folder, path)?;
    if !is_inside(folder, &path) {
        bail!("no such file in the project");
    }
    if path.metadata()?.len() > MAX_TEXT {
        bail!("too large");
    }
    let bytes = std::fs::read(&path)?;
    if bytes.contains(&0) {
        bail!("not a text");
    }
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

/// The kind of a video or a sound. The engine of the interface cannot play them all.
pub fn media_kind(path: &Path) -> Option<&'static str> {
    Some(match &*path.extension()?.to_string_lossy().to_lowercase() {
        "mp4" | "m4v" => "video/mp4",
        "webm" => "video/webm",
        "ogv" => "video/ogg",
        "mov" => "video/quicktime",
        "mkv" => "video/x-matroska",
        "avi" => "video/x-msvideo",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "m4a" => "audio/mp4",
        "ogg" | "oga" | "opus" => "audio/ogg",
        "flac" => "audio/flac",
        "aac" => "audio/aac",
        _ => return None,
    })
}

/// The most that is read at once: the player asks for what follows.
const MEDIA_PART: u64 = 2 << 20;

/// Some bytes of a video or a sound.
#[derive(Debug, PartialEq)]
pub struct MediaPart {
    pub mime: &'static str,
    pub start: u64,
    /// Of the whole file.
    pub total: u64,
    /// None when the file has nothing there.
    pub bytes: Option<Vec<u8>>,
}

/// What a player asks of a video or a sound, as the `Range` of its request says.
/// `inside`: only a file that is really in the folder.
pub fn media_part(folder: &Path, path: &str, range: &str, inside: bool) -> Result<MediaPart> {
    let path = local_path(folder, path)?;
    if inside && !is_inside(folder, &path) {
        bail!("not in the project");
    }
    let mime = media_kind(&path).context("not a video nor a sound")?;
    let mut file = std::fs::File::open(&path)?;
    let total = file.metadata()?.len();
    let Some((start, end)) = asked(range, total) else {
        return Ok(MediaPart {
            mime,
            start: 0,
            total,
            bytes: None,
        });
    };
    file.seek(SeekFrom::Start(start))?;
    let mut bytes = Vec::new();
    file.take((end - start).min(MEDIA_PART))
        .read_to_end(&mut bytes)?;
    Ok(MediaPart {
        mime,
        start,
        total,
        // The file may have been cut meanwhile.
        bytes: (!bytes.is_empty()).then_some(bytes),
    })
}

/// From where to where, without the last: `bytes=0-99`, `bytes=100-` or `bytes=-50`.
fn asked(range: &str, total: u64) -> Option<(u64, u64)> {
    let (from, to) = range.trim().strip_prefix("bytes=")?.split_once('-')?;
    let (start, end) = if from.is_empty() {
        (total.saturating_sub(to.parse().ok()?), total)
    } else {
        let last = if to.is_empty() {
            u64::MAX
        } else {
            to.parse().ok()?
        };
        (from.parse().ok()?, last.saturating_add(1).min(total))
    };
    (start < end).then_some((start, end))
}

/// Reads a file the user wants to see.
pub fn read_file(folder: &Path, path: &str) -> Result<FileView> {
    let path = local_path(folder, path)?;
    let known = path
        .metadata()
        .ok()
        .filter(std::fs::Metadata::is_file)
        .with_context(|| format!("{} is not a file", path.display()))?;
    let size = known.len();
    if let Some(mime) = media_kind(&path) {
        let content = FileContent::Media {
            mime: mime.into(),
            version: fingerprint(format!("{size} {:?}", known.modified().ok()).as_bytes()),
        };
        return Ok(FileView { path, content });
    }
    let extension = path.extension().unwrap_or_default().to_ascii_lowercase();
    let mime = match extension.to_str().unwrap_or_default() {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        "ico" => Some("image/x-icon"),
        "bmp" => Some("image/bmp"),
        _ => None,
    };
    let content = match mime {
        Some(mime) if size <= MAX_IMAGE => FileContent::Image {
            mime: mime.into(),
            data: BASE64_STANDARD.encode(std::fs::read(&path)?),
        },
        None if size <= MAX_TEXT => {
            let bytes = std::fs::read(&path)?;
            if bytes.contains(&0) {
                FileContent::Other
            } else {
                let text = String::from_utf8_lossy(&bytes);
                let exact = matches!(text, Cow::Borrowed(_)) && line_end(&text).is_some();
                let locked = if !is_inside(folder, &path) {
                    Some(Lock::Outside)
                } else {
                    (!exact).then_some(Lock::Format)
                };
                FileContent::Text {
                    text: text
                        .strip_prefix(BOM)
                        .unwrap_or(&text)
                        .replace("\r\n", "\n"),
                    version: fingerprint(&bytes),
                    locked,
                }
            }
        }
        _ => FileContent::Other,
    };
    Ok(FileView { path, content })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_video_is_read_part_by_part() {
        assert_eq!(asked("bytes=0-", 10), Some((0, 10)));
        assert_eq!(asked("bytes=2-4", 10), Some((2, 5)));
        assert_eq!(asked("bytes=2-99", 10), Some((2, 10)));
        assert_eq!(asked("bytes=-3", 10), Some((7, 10)));
        for nothing in [
            "bytes=10-",
            "bytes=4-2",
            "bytes=-0",
            "bytes=a-",
            "",
            "bytes=0-1,4-5",
        ] {
            assert_eq!(asked(nothing, 10), None, "{nothing}");
        }

        let base = std::env::temp_dir().join(format!("semper-media-{}", std::process::id()));
        let folder = base.join("project");
        std::fs::create_dir_all(&folder).unwrap();
        let long = usize::try_from(MEDIA_PART).unwrap() + 5;
        std::fs::write(folder.join("a.MP4"), vec![7; long]).unwrap();
        std::fs::write(folder.join("a.exe"), "x").unwrap();
        std::fs::write(base.join("b.mp3"), "sound").unwrap();
        let part = |path: &str, range: &str, inside| media_part(&folder, path, range, inside);
        let length = |range: &str| {
            let part = part("a.MP4", range, true).unwrap();
            (part.start, part.bytes.map(|bytes| bytes.len()))
        };
        assert_eq!(length("bytes=0-"), (0, Some(long - 5)));
        assert_eq!(length("bytes=-5"), (long as u64 - 5, Some(5)));
        assert_eq!(length("bytes=99999999-"), (0, None));
        assert!(part("a.exe", "bytes=0-", false).is_err());
        assert!(part("../b.mp3", "bytes=0-", true).is_err());
        assert_eq!(
            part("../b.mp3", "bytes=1-2", false).unwrap().bytes,
            Some(b"ou".to_vec())
        );
        assert!(matches!(
            read_file(&folder, "a.MP4").unwrap().content,
            FileContent::Media { mime, .. } if mime == "video/mp4"
        ));
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn lists_files_without_the_ignored_ones() {
        let folder = std::env::temp_dir().join(format!("semper-files-{}", std::process::id()));
        for name in [".git/config", "out/a.txt", "src/a.txt", ".env"] {
            let path = folder.join(name);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, "").unwrap();
        }
        std::fs::write(folder.join(".gitignore"), "out/").unwrap();
        let mut files = project_files(&folder);
        files.sort();
        std::fs::remove_dir_all(&folder).unwrap();
        assert_eq!(files, [".env", ".gitignore", "src/a.txt"]);
    }

    #[test]
    fn a_link_to_the_network_is_never_followed() {
        use std::os::windows::fs::symlink_file;
        let folder = std::env::temp_dir().join(format!("semper-away-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("a.txt"), "a").unwrap();
        // Windows asks for the developer mode, or an administrator.
        let made = symlink_file(r"\\semper.invalid\share\a.txt", folder.join("away"))
            .and_then(|()| symlink_file("away", folder.join("twice")))
            .and_then(|()| symlink_file("a.txt", folder.join("near")));
        let found =
            ["a.txt", "near", "away", "twice"].map(|name| local_path(&folder, name).is_ok());
        std::fs::remove_dir_all(&folder).unwrap();
        if made.is_ok() {
            assert_eq!(found, [true, true, false, false]);
        }
    }

    #[test]
    fn a_folder_shows_what_git_ignores_and_nothing_outside() {
        let base = std::env::temp_dir().join(format!("semper-folder-{}", std::process::id()));
        let folder = base.join("project");
        for name in ["project/.git/config", "project/out/a.txt", "other/b.txt"] {
            let path = base.join(name);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, "").unwrap();
        }
        std::fs::write(folder.join(".gitignore"), "out/").unwrap();
        let names = |path: &str| {
            let mut entries = list_folder(&folder, path)?;
            entries.sort_by(|a, b| a.name.cmp(&b.name));
            anyhow::Ok(
                entries
                    .into_iter()
                    .map(|entry| (entry.name, entry.folder))
                    .collect::<Vec<_>>(),
            )
        };
        assert_eq!(
            names("").unwrap(),
            [(".gitignore".to_string(), false), ("out".into(), true)]
        );
        assert_eq!(names("out").unwrap(), [("a.txt".to_string(), false)]);
        assert!(names("../other").is_err());
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn reads_local_files_only() {
        let folder = std::env::temp_dir().join(format!("semper-read-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("a.txt"), "\u{feff}é").unwrap();
        std::fs::write(folder.join("b.bin"), [1, 0, 2]).unwrap();
        let content = |path: &str| read_file(&folder, path).map(|file| file.content);
        assert!(matches!(content("a.txt").unwrap(), FileContent::Text { text, .. } if text == "é"));
        assert_eq!(content("b.bin").unwrap(), FileContent::Other);
        assert!(content(".").is_err());
        for path in [
            "//server/share/a.txt",
            r"\\?\UNC\server\share\a",
            r"\\.\pipe\x",
        ] {
            let error = content(path).unwrap_err().to_string();
            assert!(error.ends_with("is not on this computer"), "{error}");
        }
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn a_file_of_the_user_is_made_with_its_folder() {
        let base = std::env::temp_dir().join(format!("semper-own-file-{}", std::process::id()));
        let file = base.join("agent").join("settings.json");
        assert_eq!(read_own(&file).unwrap(), OwnFile::default());
        assert!(!base.exists());
        let version = write_own(&file, "{}\n", None).unwrap();
        let read = read_own(&file).unwrap();
        assert_eq!((&*read.text, read.version), ("{}\n", Some(version.clone())));
        // Another program wrote it since.
        std::fs::write(&file, "{ }").unwrap();
        assert!(write_own(&file, "x", Some(&version)).is_err());
        assert!(write_own(&file, "x", None).is_err());
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "{ }");
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn saving_keeps_the_format_and_never_overwrites_a_change() {
        let base = std::env::temp_dir().join(format!("semper-write-{}", std::process::id()));
        let folder = base.join("project");
        std::fs::create_dir_all(&folder).unwrap();
        let file = folder.join("a.cs");
        std::fs::write(&file, "\u{feff}one\r\ntwo\r\n").unwrap();
        let read = |path: &str| match read_file(&folder, path).unwrap().content {
            FileContent::Text {
                text,
                version,
                locked,
            } => (text, version, locked),
            other => panic!("{other:?}"),
        };
        let (text, version, locked) = read("a.cs");
        assert_eq!((text.as_str(), locked), ("one\ntwo\n", None));
        // Nothing changed: the same bytes.
        assert_eq!(
            write_file(&folder, "a.cs", &text, Some(&version)).unwrap(),
            version
        );
        let next = write_file(&folder, "a.cs", "one\n2\n", Some(&version)).unwrap();
        assert_eq!(
            std::fs::read(&file).unwrap(),
            "\u{feff}one\r\n2\r\n".as_bytes()
        );
        assert_eq!(read("a.cs").1, next);

        // Changed, removed or created meanwhile.
        let refused = |path: &str, version: Option<&str>| {
            let error = write_file(&folder, path, "x", version).unwrap_err();
            error.to_string()
        };
        assert_eq!(refused("a.cs", Some(&version)), "changed");
        assert_eq!(refused("a.cs", None), "changed");
        assert_eq!(refused("gone.cs", Some(&version)), "changed");
        write_file(&folder, "new.cs", "x\n", None).unwrap();
        assert_eq!(read("new.cs").0, "x\n");

        // What cannot be saved as it was is only shown.
        std::fs::write(folder.join("mixed.txt"), "a\r\nb\n").unwrap();
        std::fs::write(folder.join("latin.txt"), [b'a', 0xe9]).unwrap();
        std::fs::write(base.join("out.txt"), "out").unwrap();
        for (path, lock) in [
            ("mixed.txt", Lock::Format),
            ("latin.txt", Lock::Format),
            ("../out.txt", Lock::Outside),
        ] {
            let (_, version, locked) = read(path);
            assert_eq!(locked, Some(lock));
            assert!(write_file(&folder, path, "x", Some(&version)).is_err());
        }
        assert_eq!(
            std::fs::read_to_string(base.join("out.txt")).unwrap(),
            "out"
        );
        assert!(write_file(&folder, "../new.txt", "x", None).is_err());
        std::fs::remove_dir_all(&base).unwrap();
    }
}
