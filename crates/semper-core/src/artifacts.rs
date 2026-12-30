//! What agents make for the user to look at: a page, a text or an image. Each
//! version is a plain file in a folder of SEMPER, never in the project.

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, MutexGuard},
};

use anyhow::{Context, Result, bail};
use base64::{Engine as _, prelude::BASE64_STANDARD};
use rusqlite::{OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::{
    files::{self, is_inside, local_path},
    libraries::{self, Libraries, Library},
    parts::{self, Found},
    store::{Store, folder_key, now},
    tools::{Answer, Content, Toolbox},
};

const SHOW: &str = "artifact_show";
const EDIT: &str = "artifact_edit";
const READ: &str = "artifact_read";
const LOOK: &str = "artifact_look";
const TITLE: usize = 80;
const MAX_TEXT: usize = 2 * 1024 * 1024;
const MAX_IMAGE: u64 = 10 * 1024 * 1024;
const MOST_VERSIONS: usize = 50;
const MOST_ADDRESSES: usize = 20;
/// Time for the conversation to tell one that was just made.
const UNSEEN_MS: i64 = 60_000;
/// What a page in the conversation begins with, to look like the rest of it.
const DRESS: &str = "<style>:root{color-scheme:light dark;--ink:#1f2328;--muted:#59636e;\
--line:#d8dee4;--fill:#eff2f5;--accent:#0969da;--paper:#fbfcfd}\
@media(prefers-color-scheme:dark){:root{--ink:#c6cfd9;--muted:#a9b4bf;--line:#393e47;\
--fill:#32373f;--accent:#69a8fe;--paper:#252a32}}\
html{background:var(--paper);color:var(--ink);\
font:15px/1.45 'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif}\
body{margin:16px}</style>\n";
/// Only while it is in the conversation: it says how high it is, and scrolls
/// only above the height that `Visual` gives at most. A scroll bar before that
/// would change its width, so its height. It gets the colours that the user chose:
/// those of `DRESS` are for a page on its own.
const FITTED: &str = "<style>html{background:none!important;overflow:hidden}\
html>body{margin:0}</style><script>(()=>{const root=document.documentElement;\
const tell=()=>{const height=Math.ceil(root.getBoundingClientRect().height);\
root.style.overflowY=height>900?'auto':'';parent.postMessage({height},'*')};\
new ResizeObserver(tell).observe(root);addEventListener('load',tell);\
addEventListener('message',({source,data})=>{if(source===parent||source===parent.opener)\
for(const [name,value] of Object.entries(data.colours??{}))\
root.style.setProperty(name,value)})})()</script>";

/// In its panel, it tells what the user cannot see there: that something failed, and the wheel with Ctrl.
/// It also lets them point at a part of it. On one line: those of the page keep their numbers in errors.
const POINTED: &str = concat!("<script>", include_str!("pointed.js"), "</script>");

/// A page has itself and libraries: nothing else of the Internet, no files, no
/// application.
fn rules(ours: bool) -> String {
    let sites = libraries::sources(ours);
    format!(
        "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: {sites}; \
         style-src 'unsafe-inline' {sites}; img-src data: blob: {sites}; font-src data: {sites}; \
         connect-src data: blob: {sites}; worker-src blob:; media-src data: blob:; \
         form-action 'none'; base-uri 'none'"
    )
}

/// A web page of a project as it looks, and what it is made of. It has the limits
/// of the page of an agent, and may only take its own parts from the project: a
/// page that could read any file could also tell it to the site of a library.
/// `own`: where the project is served.
pub fn project_page(folder: &Path, path: &str, own: &str) -> Result<Served> {
    let path = local_path(folder, path)?;
    if !is_inside(folder, &path) {
        bail!("not in the project");
    }
    let extension = path.extension().unwrap_or_default().to_ascii_lowercase();
    let (kind, page) = match extension.to_str().unwrap_or_default() {
        "html" | "htm" => ("text/html; charset=utf-8", true),
        "css" => ("text/css; charset=utf-8", false),
        "js" | "mjs" => ("text/javascript; charset=utf-8", false),
        "svg" => ("image/svg+xml", false),
        "woff" => ("font/woff", false),
        "woff2" => ("font/woff2", false),
        "ttf" => ("font/ttf", false),
        "jpeg" => ("image/jpeg", false),
        other => (mime(other).context("not a part of a page")?, false),
    };
    if path.metadata()?.len() > files::MAX_IMAGE {
        bail!("too large");
    }
    let bytes = std::fs::read(&path)?;
    if !page {
        return Ok(Served {
            mime: kind.into(),
            rules: "default-src 'none'; style-src 'unsafe-inline'; sandbox".into(),
            bytes,
        });
    }
    let mut limits = rules(true);
    for part in [
        "script-src",
        "style-src",
        "img-src",
        "font-src",
        "media-src",
    ] {
        limits = limits.replace(part, &format!("{part} {own}"));
    }
    Ok(Served {
        mime: kind.into(),
        rules: format!("{limits}; sandbox allow-scripts allow-forms"),
        bytes: libraries::redirected(&String::from_utf8_lossy(&bytes)).into_bytes(),
    })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ArtifactKind {
    Page,
    Text,
    Image,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Artifact {
    pub id: i64,
    pub title: String,
    pub kind: ArtifactKind,
    /// The one that made it.
    pub agent: String,
    /// False for a visual of a conversation.
    pub kept: bool,
    pub updated_at: i64,
    /// From the first to the latest. The oldest ones may be gone.
    pub versions: Vec<ArtifactVersion>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct ArtifactVersion {
    /// Its address, never given twice: what shows it can keep it.
    pub number: i64,
    /// Its number for the user.
    pub label: i64,
    pub created_at: i64,
    /// The extension of its file.
    pub format: String,
}

/// One among those of all the projects.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Filed {
    #[serde(flatten)]
    pub artifact: Artifact,
    /// The folder of its project, in lower case.
    pub project: String,
    /// The last conversation that showed it, if it is still there.
    pub conversation: Option<i64>,
}

/// What the conversation keeps of it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Shown {
    pub artifact: i64,
    pub version: i64,
    /// Its number for the user. Not there: the same.
    #[serde(default)]
    pub label: Option<i64>,
    pub title: String,
    pub kind: ArtifactKind,
    /// Drawn in the conversation itself.
    #[serde(default)]
    pub inline: bool,
}

/// A version, ready for a web view.
pub struct Served {
    pub mime: String,
    /// What it may do, as a content security policy.
    pub rules: String,
    pub bytes: Vec<u8>,
}

/// How a version of a page looks, for the agent that made it. Without `Closer`, as each version is shown to it.
pub type Look = Arc<dyn Fn(i64, i64, Option<Closer>) -> Answer + Send + Sync>;

/// What an agent wants to see of its page, that a still picture of its top does not show.
#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct Closer {
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub dark: Option<bool>,
    /// JavaScript, run in the page before the pictures.
    pub run: Option<String>,
    /// Where to look, in percent of the way down.
    #[serde(default)]
    pub scroll: Vec<f64>,
    /// When, in milliseconds after `run`.
    #[serde(default)]
    pub times: Vec<f64>,
}

/// Every artifact, of every project.
pub struct Artifacts {
    /// Without it, the agent does not see its pages.
    look: Option<Look>,
    folder: PathBuf,
    libraries: Libraries,
    store: Arc<Mutex<Store>>,
}

struct Made<'a> {
    title: &'a str,
    format: &'a str,
    bytes: &'a [u8],
    images: &'a Found,
}

impl Artifacts {
    pub(crate) fn new(folder: PathBuf, store: Arc<Mutex<Store>>, look: Option<Look>) -> Self {
        let libraries = Libraries::new(folder.join("libraries"), store.clone());
        Self {
            look,
            folder,
            libraries,
            store,
        }
    }

    fn store(&self) -> MutexGuard<'_, Store> {
        self.store
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    fn home(&self, id: i64) -> PathBuf {
        self.folder.join(id.to_string())
    }

    fn file(&self, id: i64, number: i64, format: &str) -> PathBuf {
        self.home(id).join(format!("{number}.{format}"))
    }

    fn images(&self, id: i64, number: i64) -> Found {
        parts::read(&self.home(id), number)
    }

    /// Those of a project, the latest first.
    pub fn list(&self, project: &str) -> Result<Vec<Artifact>> {
        let store = self.store();
        let ids: Vec<i64> = store
            .db
            .prepare_cached(
                "SELECT id FROM artifact WHERE project = ?1 AND kept ORDER BY updated_at DESC, id DESC",
            )?
            .query_map([folder_key(project)], |row| row.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        ids.into_iter().map(|id| get(&store, id)).collect()
    }

    /// Those of every project, the latest first.
    pub fn all(&self) -> Result<Vec<Filed>> {
        let store = self.store();
        let found: Vec<(i64, String, Option<i64>)> = store
            .db
            .prepare_cached(
                "SELECT id, project, conversation FROM artifact LEFT JOIN
                 (SELECT json_extract(text, '$.artifact') AS shown, conversation, max(created_at)
                  FROM entry WHERE kind = 'artifact' GROUP BY shown) ON shown = id
                 WHERE kept ORDER BY updated_at DESC, id DESC",
            )?
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
            .collect::<rusqlite::Result<_>>()?;
        let filed = |(id, project, conversation)| {
            Ok(Filed {
                artifact: get(&store, id)?,
                project,
                conversation,
            })
        };
        found.into_iter().map(filed).collect()
    }

    /// One that an agent of this project may see.
    fn of(&self, id: i64, project: &str) -> Result<Artifact> {
        let store = self.store();
        let mine = store
            .db
            .prepare_cached("SELECT 1 FROM artifact WHERE id = ?1 AND project = ?2")?
            .exists(params![id, folder_key(project)])?;
        if !mine {
            bail!("no artifact {id} in this project");
        }
        get(&store, id)
    }

    fn add(
        &self,
        project: &str,
        agent: &str,
        kind: ArtifactKind,
        kept: bool,
        made: &Made,
    ) -> Result<Shown> {
        let mut store = self.store();
        let transaction = store.db.transaction()?;
        transaction.execute(
            "INSERT INTO artifact (project, title, kind, agent, updated_at, kept) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![folder_key(project), made.title, name(kind), agent, now(), kept],
        )?;
        let id = transaction.last_insert_rowid();
        let shown = self.write(&transaction, id, kind, made)?;
        transaction.commit()?;
        Ok(shown)
    }

    fn update(&self, id: i64, kind: ArtifactKind, made: &Made) -> Result<Shown> {
        Ok(self.replace(id, kind, made, None)?.0)
    }

    /// `own`: the version that this one takes the place of, if it is still the latest.
    /// Also tells the one that it replaced.
    fn replace(
        &self,
        id: i64,
        kind: ArtifactKind,
        made: &Made,
        own: Option<i64>,
    ) -> Result<(Shown, Option<i64>)> {
        let mut store = self.store();
        let versions = get(&store, id)?.versions;
        let replaced = versions.last().filter(|last| Some(last.number) == own);
        let transaction = store.db.transaction()?;
        let mut shown = self.write(&transaction, id, kind, made)?;
        if let Some(old) = replaced {
            transaction.execute(
                "UPDATE artifact_version SET label = ?3 WHERE artifact = ?1 AND number = ?2",
                [id, shown.version, old.label],
            )?;
            shown.label = Some(old.label);
        }
        transaction.commit()?;
        if let Some(old) = replaced {
            self.forget(&store.db, id, old)?;
        }
        self.forget_oldest(&store, id)?;
        Ok((shown, replaced.map(|old| old.number)))
    }

    fn forget(&self, db: &rusqlite::Connection, id: i64, old: &ArtifactVersion) -> Result<()> {
        db.execute(
            "DELETE FROM artifact_version WHERE artifact = ?1 AND number = ?2",
            [id, old.number],
        )?;
        for file in [&*old.format, "light", "dark"] {
            let _ = std::fs::remove_file(self.file(id, old.number, file));
        }
        parts::forget(&self.home(id), old.number);
        Ok(())
    }

    fn write(
        &self,
        db: &rusqlite::Connection,
        id: i64,
        kind: ArtifactKind,
        made: &Made,
    ) -> Result<Shown> {
        let kept: bool = db.query_row(
            "UPDATE artifact SET title = ?2, updated_at = ?3 WHERE id = ?1 RETURNING kept",
            params![id, made.title, now()],
            |row| row.get(0),
        )?;
        let (version, label) = db.query_row(
            "INSERT INTO artifact_version (artifact, number, format, created_at, label)
             SELECT ?1, coalesce(max(number), 0) + 1, ?2, ?3, coalesce(max(coalesce(label, number)), 0) + 1
             FROM artifact_version WHERE artifact = ?1
             RETURNING number, label",
            params![id, made.format, now()],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )?;
        let file = self.file(id, version, made.format);
        std::fs::create_dir_all(file.parent().context("no folder")?)?;
        std::fs::write(&file, made.bytes)
            .with_context(|| format!("cannot write {}", file.display()))?;
        parts::write(&self.home(id), version, made.images)?;
        Ok(Shown {
            artifact: id,
            version,
            label,
            title: made.title.into(),
            kind,
            inline: !kept,
        })
    }

    fn forget_oldest(&self, store: &Store, id: i64) -> Result<()> {
        let versions = get(store, id)?.versions;
        let more = versions.len().saturating_sub(MOST_VERSIONS);
        let mut oldest = versions[..more].iter();
        oldest.try_for_each(|old| self.forget(&store.db, id, old))
    }

    fn version(&self, id: i64, number: i64) -> Result<(Artifact, String, Vec<u8>)> {
        let artifact = get(&self.store(), id)?;
        let version = artifact.versions.iter().find(|it| it.number == number);
        let format = version.context("no such version")?.format.clone();
        let bytes = std::fs::read(self.file(id, number, &format)).context("the file is gone")?;
        Ok((artifact, format, bytes))
    }

    /// What a page looks like in the light or in the dark: `picture` is a WebP image,
    /// in Base64. Showing it costs nothing, where the page would run its scripts.
    pub fn picture(&self, id: i64, number: i64, dark: bool, picture: &str) -> Result<()> {
        self.version(id, number)?;
        let bytes = BASE64_STANDARD.decode(picture)?;
        let mode = if dark { "dark" } else { "light" };
        std::fs::write(self.file(id, number, mode), bytes)?;
        Ok(())
    }

    pub fn text(&self, id: i64, number: i64) -> Result<String> {
        let (artifact, _, bytes) = self.version(id, number)?;
        if artifact.kind == ArtifactKind::Image {
            bail!("an image has no text");
        }
        Ok(String::from_utf8_lossy(&bytes).into_owned())
    }

    /// Answers the web view: `localhost` is ours, with `/<artifact>/<version>`, and
    /// `/chat` after it in the conversation, `/shown` in its panel, `/light` or `/dark` for its
    /// picture. `/<artifact>/part/<name>` is an image that it shows. Another host has a library.
    pub fn answer(&self, host: &str, path: &str) -> Result<Served> {
        if host != "localhost" {
            let Library { mime, bytes } = self.libraries.get(&format!("https://{host}{path}"))?;
            // They may ask for more, by the whole address.
            let text = ["javascript", "css"].iter().any(|kind| mime.contains(kind));
            let bytes = match String::from_utf8(bytes) {
                Ok(text_of) if text => libraries::redirected(&text_of).into_bytes(),
                Ok(other) => other.into_bytes(),
                Err(error) => error.into_bytes(),
            };
            let rules = "default-src 'none'; sandbox".into();
            return Ok(Served { mime, rules, bytes });
        }
        let path = path.split('?').next().unwrap_or_default();
        let mut parts = path.trim_matches('/').split('/');
        let id = parts.next().context("no number")?.parse()?;
        let version = match parts.next().context("no version")? {
            "part" => {
                let name = parts.next().context("no name")?;
                let format = name.rsplit('.').next().and_then(mime);
                return Ok(Served {
                    mime: format.context("not an image")?.into(),
                    rules: "default-src 'none'; style-src 'unsafe-inline'; sandbox".into(),
                    bytes: parts::copy(&self.home(id), name)?,
                });
            }
            number => number.parse()?,
        };
        let head = match parts.next() {
            Some("chat") => FITTED.into(),
            Some("shown") => POINTED.replace(['\r', '\n'], ""),
            Some(mode @ ("light" | "dark")) => {
                return Ok(Served {
                    mime: "image/webp".into(),
                    rules: "default-src 'none'; sandbox".into(),
                    bytes: std::fs::read(self.file(id, version, mode))?,
                });
            }
            _ => String::new(),
        };
        self.serve(id, version, &head)
    }

    fn serve(&self, id: i64, number: i64, head: &str) -> Result<Served> {
        let (artifact, format, mut bytes) = self.version(id, number)?;
        let (mime, rules) = match artifact.kind {
            ArtifactKind::Page => {
                let page = libraries::redirected(&String::from_utf8_lossy(&bytes));
                let own = format!("http://artifact.localhost/{id}/part/");
                let images = self.images(id, number).parts;
                let page =
                    parts::replaced(&page, |path| Some(format!("{own}{}", images.get(path)?)));
                bytes = match head {
                    "" => page,
                    _ => begin(&page, head),
                }
                .into_bytes();
                let rules = rules(true).replace("img-src", &format!("img-src {own}"));
                let rules = format!("{rules}; sandbox allow-scripts allow-forms");
                ("text/html; charset=utf-8", rules)
            }
            ArtifactKind::Text => bail!("not a page"),
            ArtifactKind::Image => (
                mime(&format).context("not an image")?,
                "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox".into(),
            ),
        };
        Ok(Served {
            mime: mime.into(),
            rules,
            bytes,
        })
    }

    /// Brings an older version back, as a new one.
    pub fn restore(&self, id: i64, number: i64) -> Result<Shown> {
        let (artifact, format, bytes) = self.version(id, number)?;
        let made = Made {
            title: &artifact.title,
            format: &format,
            bytes: &bytes,
            images: &self.images(id, number),
        };
        self.update(id, artifact.kind, &made)
    }

    /// The text of the user, as a new version.
    pub fn rewrite(&self, id: i64, text: &str) -> Result<Shown> {
        let artifact = get(&self.store(), id)?;
        if artifact.kind == ArtifactKind::Image {
            bail!("an image has no text");
        }
        let last = artifact.versions.last().context("no version")?;
        let made = Made {
            title: &artifact.title,
            format: &last.format,
            bytes: text.as_bytes(),
            images: &self.images(id, last.number),
        };
        self.update(id, artifact.kind, &made)
    }

    /// A file for another application, which may read it later: the folder of temporary files forgets it.
    pub fn copy(&self, id: i64, number: i64) -> Result<PathBuf> {
        let (_, format, bytes) = self.version(id, number)?;
        let folder = std::env::temp_dir().join("semper-artifacts");
        std::fs::create_dir_all(&folder)?;
        if format == "svg" {
            // On its own in a browser, it could run a script. As the picture of a page, it is only looked at.
            let file = folder.join(format!("{id}-{number}.html"));
            let picture = BASE64_STANDARD.encode(bytes);
            let page = format!(
                "<!doctype html><meta charset=\"utf-8\"><img src=\"data:image/svg+xml;base64,{picture}\">"
            );
            std::fs::write(&file, page)?;
            return Ok(file);
        }
        let file = folder.join(format!("{id}-{number}.{format}"));
        self.save(id, number, &file)?;
        Ok(file)
    }

    /// Where the user wants it. A page keeps its limits in any browser, and has its images inside.
    pub fn save(&self, id: i64, number: i64, path: &Path) -> Result<()> {
        let (artifact, _, bytes) = self.version(id, number)?;
        let bytes = match artifact.kind {
            ArtifactKind::Page => {
                let limits = format!(
                    "<meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"{}\">",
                    rules(false)
                );
                let images = self.images(id, number).parts;
                let inside = |path: &str| {
                    let name = images.get(path)?;
                    let bytes = parts::copy(&self.home(id), name).ok()?;
                    let mime = mime(name.rsplit('.').next()?)?;
                    Some(format!(
                        "data:{mime};base64,{}",
                        BASE64_STANDARD.encode(bytes)
                    ))
                };
                let page = parts::replaced(&String::from_utf8_lossy(&bytes), inside);
                begin(&page, &limits).into_bytes()
            }
            _ => bytes,
        };
        std::fs::write(path, bytes).with_context(|| format!("cannot write {}", path.display()))
    }

    /// Puts a visual of a conversation in the list of its project.
    pub fn keep(&self, id: i64) -> Result<()> {
        let keep = "UPDATE artifact SET kept = 1 WHERE id = ?1";
        self.store().db.execute(keep, [id])?;
        Ok(())
    }

    /// Deletes the visuals that no conversation shows any more.
    pub(crate) fn forget_unseen(&self) -> Result<()> {
        let unseen: Vec<i64> = self
            .store()
            .db
            .prepare(
                "SELECT id FROM artifact WHERE NOT kept AND updated_at < ?1 AND id NOT IN
                 (SELECT json_extract(text, '$.artifact') FROM entry WHERE kind = 'artifact')",
            )?
            .query_map([now() - UNSEEN_MS], |row| row.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        unseen.into_iter().try_for_each(|id| self.delete(id))
    }

    pub fn delete(&self, id: i64) -> Result<()> {
        self.store()
            .db
            .execute("DELETE FROM artifact WHERE id = ?1", [id])?;
        match std::fs::remove_dir_all(self.home(id)) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.into()),
            _ => Ok(()),
        }
    }
}

fn get(store: &Store, id: i64) -> Result<Artifact> {
    let versions = store
        .db
        .prepare_cached(
            "SELECT number, created_at, format, coalesce(label, number) FROM artifact_version WHERE artifact = ?1 ORDER BY number",
        )?
        .query_map([id], |row| {
            Ok(ArtifactVersion {
                number: row.get(0)?,
                created_at: row.get(1)?,
                format: row.get(2)?,
                label: row.get(3)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    let read = |row: &Row| {
        let kind: String = row.get(1)?;
        Ok((row.get(0)?, kind, row.get(2)?, row.get(3)?, row.get(4)?))
    };
    let (title, kind, agent, updated_at, kept) = store
        .db
        .prepare_cached("SELECT title, kind, agent, updated_at, kept FROM artifact WHERE id = ?1")?
        .query_row([id], read)
        .optional()?
        .context("no such artifact")?;
    Ok(Artifact {
        id,
        title,
        kind: serde_json::from_value(Value::String(kind))?,
        agent,
        kept,
        updated_at,
        versions,
    })
}

fn name(kind: ArtifactKind) -> &'static str {
    match kind {
        ArtifactKind::Page => "page",
        ArtifactKind::Text => "text",
        ArtifactKind::Image => "image",
    }
}

fn mime(format: &str) -> Option<&'static str> {
    Some(match format {
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        _ => return None,
    })
}

/// By what it holds: a name says nothing sure.
pub(crate) fn image_format(bytes: &[u8]) -> Option<&'static str> {
    match bytes {
        [0x89, b'P', b'N', b'G', ..] => Some("png"),
        [0xFF, 0xD8, 0xFF, ..] => Some("jpg"),
        [b'G', b'I', b'F', b'8', ..] => Some("gif"),
        [
            b'R',
            b'I',
            b'F',
            b'F',
            _,
            _,
            _,
            _,
            b'W',
            b'E',
            b'B',
            b'P',
            ..,
        ] => Some("webp"),
        _ => std::str::from_utf8(bytes)
            .is_ok_and(|text| text.contains("<svg"))
            .then_some("svg"),
    }
}

/// The page with something before all that it holds, but after its doctype.
fn begin(page: &str, first: &str) -> String {
    // Only what HTML itself skips: after any other character, a doctype is text.
    let start = page.len()
        - page
            .trim_start_matches([' ', '\t', '\n', '\r', '\x0c'])
            .len();
    let doctype = page[start..]
        .get(..9)
        .is_some_and(|text| text.eq_ignore_ascii_case("<!doctype"));
    let at = match doctype {
        true => page.find('>').map_or(0, |end| end + 1),
        false => 0,
    };
    let doctype = if doctype { "" } else { "<!DOCTYPE html>" };
    format!("{doctype}{}{first}{}", &page[..at], &page[at..])
}

/// A page for the conversation, with its font and its colours.
fn dressed(page: Vec<u8>) -> Result<Vec<u8>> {
    let page = String::from_utf8(page)?;
    Ok(match page.contains(DRESS) {
        true => page,
        false => begin(&page, DRESS),
    }
    .into_bytes())
}

/// Tells the conversation, with the version that it no longer has. False if it is over.
type Tell = Arc<dyn Fn(Shown, Option<i64>) -> bool + Send + Sync>;

/// The versions that an agent made since the last message, by artifact. It corrects what it just
/// made: for the user, this is still the same version.
pub(crate) type Own = Arc<Mutex<HashMap<i64, i64>>>;

/// Who makes artifacts, and for which project.
pub(crate) struct Maker {
    pub artifacts: Arc<Artifacts>,
    pub agent: String,
    /// Those of the project, the main one first.
    pub folders: Vec<PathBuf>,
    /// The project itself, even from a separate copy.
    pub project: String,
    pub tell: Tell,
    pub own: Own,
}

pub(crate) struct WithArtifacts {
    others: Arc<dyn Toolbox>,
    instructions: String,
    maker: Arc<Maker>,
}

const INSTRUCTIONS: &str = "Your answers here can hold small visuals: a chart, a curve, a drawing, a \
     value to play with. When you explain how a thing works or grows, or speak of figures that \
     evolve or compare, show one with your words, without being asked: artifact_show with where: \
     \"chat\", even if you must load it first. Not for a fact, a short answer or code.\n\nWhen the user asks for something to look at or to use, like a page, a \
     dashboard, a small tool, a report or an image, show it with artifact_show, even if you must \
     load it first, unless they want it as a file of the project. What they only read, \
     you write in your answer. Give it all at once, without a file in the project and \
     without a try in the preview: the user looks, and asks for changes, which you make with \
     artifact_edit.";

impl WithArtifacts {
    pub(crate) fn new(others: Arc<dyn Toolbox>, maker: Maker) -> Self {
        Self {
            instructions: format!("{}\n\n{INSTRUCTIONS}", others.instructions())
                .trim_start()
                .into(),
            others,
            maker: Arc::new(maker),
        }
    }
}

impl Toolbox for WithArtifacts {
    fn name(&self) -> &str {
        self.others.name()
    }

    fn instructions(&self) -> &str {
        &self.instructions
    }

    fn list(&self) -> Value {
        let mut tools = self.others.list();
        if let Some(tools) = tools.as_array_mut() {
            tools.extend(descriptions());
            if self.maker.artifacts.look.is_some() {
                tools.push(closer());
            }
        }
        tools
    }

    fn call(&self, conversation: i64, tool: String, arguments: Value) -> Answer {
        if ![SHOW, EDIT, READ, LOOK].contains(&tool.as_str()) {
            return self.others.call(conversation, tool, arguments);
        }
        let maker = self.maker.clone();
        let artifacts = maker.artifacts.clone();
        if tool == LOOK {
            return Box::pin(async move {
                let look = artifacts.look.clone().context("there is no screen")?;
                let work = tokio::task::spawn_blocking(move || maker.closer(arguments));
                let (id, version, closer) = work.await??;
                look(id, version, Some(closer)).await
            });
        }
        Box::pin(async move {
            let work = tokio::task::spawn_blocking(move || match tool.as_str() {
                SHOW => maker.show(arguments),
                EDIT => maker.edit(arguments),
                _ => maker.read(arguments).map(|text| (text, None)),
            });
            let (text, seen) = work.await??;
            let mut answer = vec![Content::Text(text)];
            if let (Some(look), Some((id, version))) = (&artifacts.look, seen) {
                // The user has the page: without its picture, the tool did its work.
                answer.extend(look(id, version, None).await.unwrap_or_else(|error| {
                    vec![Content::Text(format!(
                        "There is no picture of it: {error:#}"
                    ))]
                }));
            }
            Ok(answer)
        })
    }
}

fn descriptions() -> [Value; 3] {
    let sites = libraries::names();
    let text = |description: &str| json!({ "type": "string", "description": description });
    let id = json!({ "type": "integer", "description": "Its number." });
    [
        json!({
            "name": SHOW,
            "description": format!("Shows the user a new page, text or image, beside the \
                conversation or in it, and keeps its versions. Use it for a result to look at, to \
                use or to keep: a web page, a chart, a small tool, a document, a drawing. What is \
                already a file of the project is shown by its path, not written again. page: one \
                HTML document with its styles and scripts inside. It can load libraries, styles, \
                fonts and data files from {sites}, with a version in their address. \
                It shows images of the project by their path, relative to it, such as \
                <img src=\"docs/logo.png\">. No other Internet, no storage and no other file. It must work \
                in a panel 400 pixels wide as well as in a whole window. Keep it as simple as the \
                request: the user sees it soon, and asks for more. text: a document in Markdown. \
                image: SVG as content, or the path of an image of the project. Not for a video or \
                a sound: the user plays it with a click on its path in your answer."),
            "inputSchema": {
                "type": "object",
                "required": ["title", "kind"],
                "properties": {
                    "title": text("What it is, in a few words, in the language of the user."),
                    "kind": { "type": "string", "enum": ["page", "text", "image"] },
                    "where": {
                        "type": "string",
                        "enum": ["beside", "chat"],
                        "description": "beside, unless told: the user keeps it and works with it. \
                            chat: a page or an image inside your answer, to explain. 720 pixels \
                            wide at most, and as high as what it holds, so no vh. It begins with the font of the application, \
                            no margin, no background, and its colours for light and dark: --ink, \
                            --muted, --line, --fill, --accent.",
                    },
                    "content": text("All of it. Not needed with a path."),
                    "path": text("Instead of content: a file of the project, relative to it. HTML for a page, Markdown for a text."),
                },
            },
        }),
        json!({
            "name": EDIT,
            "description": "Changes an artifact, and the user sees it at once. This makes a new version, unless \
                you made the latest since their last message: then it takes its place. \
                Prefer edits to sending everything again. Read it first if you do not know what \
                it holds now.",
            "inputSchema": {
                "type": "object",
                "required": ["artifact"],
                "properties": {
                    "artifact": id,
                    "title": text("Its name in the list. Send it when the title inside changes."),
                    "edits": {
                        "type": "array",
                        "description": "Applied in order, all or none.",
                        "items": {
                            "type": "object",
                            "required": ["old", "new"],
                            "properties": {
                                "old": text("What is there, found exactly once."),
                                "new": text("What takes its place."),
                            },
                        },
                    },
                    "content": text("Instead of edits: all of it."),
                    "path": text("Instead of content: a file of the project."),
                },
            },
        }),
        json!({
            "name": READ,
            "description": "The latest version of an artifact. Without a number: the list of those \
                of this project, also made by other agents.",
            "inputSchema": { "type": "object", "properties": { "artifact": id } },
        }),
    ]
}

/// Only where there is a screen.
fn closer() -> Value {
    let number = |description: &str| json!({ "type": "number", "description": description });
    let numbers = |description: &str| json!({ "type": "array", "items": { "type": "number" }, "maxItems": 9, "description": description });
    json!({
        "name": LOOK,
        "description": "Pictures of your page that the user does not see: further down, after a click, \
            in the dark or while it moves. For what the pictures that came with it cannot show, once \
            it is written: a long page, an animation, a control. Not after each small change.",
        "inputSchema": {
            "type": "object",
            "required": ["artifact"],
            "properties": {
                "artifact": { "type": "integer", "description": "Its number." },
                "scroll": numbers("One picture at each of these places, in percent of the way down: [0, 50, 100]."),
                "run": { "type": "string", "description": "JavaScript run in the page first, to click \
                    or to fill a control. The value of its last statement comes back." },
                "times": numbers("One picture at each of these moments, in milliseconds after run, to \
                    see a movement. Then scroll has one place at most."),
                "width": number("Of the window, 1280 by default."),
                "height": number("Of the window, 800 by default."),
                "dark": { "type": "boolean", "description": "In the dark or in the light. As the user has it by default." },
            },
        },
    })
}

/// What the agent is told, and the version of a page that it is to see.
type Told = (String, Option<(i64, i64)>);

#[derive(Deserialize)]
struct ToShow {
    title: String,
    kind: ArtifactKind,
    #[serde(default)]
    r#where: Place,
    content: Option<String>,
    path: Option<String>,
}

#[derive(Default, Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Place {
    #[default]
    Beside,
    Chat,
}

#[derive(Deserialize)]
struct ToEdit {
    artifact: i64,
    title: Option<String>,
    #[serde(default)]
    edits: Vec<Replace>,
    content: Option<String>,
    path: Option<String>,
}

#[derive(Deserialize)]
struct Replace {
    old: String,
    new: String,
}

#[derive(Deserialize)]
struct ToLook {
    artifact: i64,
    #[serde(flatten)]
    closer: Closer,
}

/// A content, and what its images are.
struct Kept {
    bytes: Vec<u8>,
    format: &'static str,
    images: Found,
}

#[derive(Deserialize)]
struct ToRead {
    artifact: Option<i64>,
}

fn title(text: &str) -> Result<String> {
    let title = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let size = title.chars().count();
    if size == 0 || size > TITLE {
        bail!("title: 1 to {TITLE} characters, not {size}");
    }
    Ok(title)
}

impl Maker {
    /// What to keep. `before`: the images of the version that it follows.
    fn content(
        &self,
        kind: ArtifactKind,
        content: Option<String>,
        path: Option<String>,
        before: &Found,
    ) -> Result<Kept> {
        // Changed later, a page still names its images from where its file is.
        let mut beside = before.beside.clone();
        let mut bytes = match (content, path) {
            (Some(content), None) => content.into_bytes(),
            (None, Some(path)) => {
                let path = local_path(self.folders.first().context("no folder")?, &path)?;
                // Other files have their own rules on who may read them.
                let wanted: &[&str] = match kind {
                    ArtifactKind::Image => &[],
                    ArtifactKind::Page => &["html", "htm"],
                    ArtifactKind::Text => &["md", "markdown"],
                };
                let extension = path.extension().unwrap_or_default().to_ascii_lowercase();
                if !wanted.is_empty() && !wanted.iter().any(|one| extension == *one) {
                    bail!("a {} is a file in .{}", name(kind), wanted[0]);
                }
                let inside = self.folders.iter().any(|folder| is_inside(folder, &path));
                if !inside || !path.is_file() {
                    bail!("no such file in the project");
                }
                if path.metadata()?.len() > MAX_IMAGE {
                    bail!("too large");
                }
                beside = path.parent().map(Path::to_path_buf);
                std::fs::read(path)?
            }
            _ => bail!("give either content or a path"),
        };
        if kind == ArtifactKind::Image {
            let format = image_format(&bytes);
            return Ok(Kept {
                bytes,
                format: format.context("not an image: PNG, JPEG, GIF, WebP or SVG")?,
                images: Found::default(),
            });
        }
        // Some programs begin a file with this mark, that would come before the doctype.
        if bytes.starts_with("\u{feff}".as_bytes()) {
            bytes.drain(..3);
        }
        if bytes.len() > MAX_TEXT || bytes.contains(&0) || std::str::from_utf8(&bytes).is_err() {
            bail!("a text in UTF-8 of 2 MB at most");
        }
        if bytes.trim_ascii().is_empty() {
            bail!("it is empty");
        }
        let page = kind == ArtifactKind::Page;
        let images = match std::str::from_utf8(&bytes) {
            Ok(text) if page => parts::find(text, beside, &self.folders, &before.parts),
            _ => Found::default(),
        };
        Ok(Kept {
            bytes,
            format: if page { "html" } else { "md" },
            images,
        })
    }

    fn show(&self, arguments: Value) -> Result<Told> {
        let told: ToShow = serde_json::from_value(arguments).context("not understood")?;
        let title = title(&told.title)?;
        let inline = told.r#where == Place::Chat;
        if inline && told.kind == ArtifactKind::Text {
            bail!("a text in the chat is your answer itself: write it there");
        }
        let Kept {
            mut bytes,
            format,
            images,
        } = self.content(told.kind, told.content, told.path, &Found::default())?;
        if inline && told.kind == ArtifactKind::Page {
            bytes = dressed(bytes)?;
        }
        let made = Made {
            title: &title,
            format,
            bytes: &bytes,
            images: &images,
        };
        let shown = self
            .artifacts
            .add(&self.project, &self.agent, told.kind, !inline, &made)?;
        self.tell(shown, None, &bytes, images.missing)
    }

    fn own(&self) -> MutexGuard<'_, HashMap<i64, i64>> {
        self.own
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    fn edit(&self, arguments: Value) -> Result<Told> {
        let told: ToEdit = serde_json::from_value(arguments).context("not understood")?;
        let artifact = self.artifacts.of(told.artifact, &self.project)?;
        let title = match &told.title {
            Some(text) => title(text)?,
            None => artifact.title.clone(),
        };
        let last = artifact.versions.last().context("no version")?;
        let before = self.artifacts.images(artifact.id, last.number);
        let Kept {
            bytes,
            format,
            images,
        } = if told.content.is_some() || told.path.is_some() {
            if !told.edits.is_empty() {
                bail!("give either edits or everything");
            }
            self.content(artifact.kind, told.content, told.path, &before)?
        } else {
            let (_, format, bytes) = self.artifacts.version(artifact.id, last.number)?;
            let mut text = match format.as_str() {
                "html" | "md" | "svg" => String::from_utf8(bytes)?,
                _ => bail!("this image has no text to edit: send another one"),
            };
            if told.edits.is_empty() && told.title.is_none() {
                bail!("nothing to change");
            }
            for (index, Replace { old, new }) in told.edits.iter().enumerate() {
                let count = match old.is_empty() {
                    true => 0,
                    false => text.matches(old.as_str()).count(),
                };
                if count != 1 {
                    bail!(
                        "nothing was changed. Edit {}: old is found {count} times, not once",
                        index + 1
                    );
                }
                text = text.replacen(old.as_str(), new, 1);
            }
            self.content(artifact.kind, Some(text), None, &before)?
        };
        let bytes = match artifact.kind {
            ArtifactKind::Page if !artifact.kept => dressed(bytes)?,
            _ => bytes,
        };
        let made = Made {
            title: &title,
            format,
            bytes: &bytes,
            images: &images,
        };
        let own = self.own().get(&artifact.id).copied();
        let (shown, replaced) = self
            .artifacts
            .replace(artifact.id, artifact.kind, &made, own)?;
        self.tell(shown, replaced, &bytes, images.missing)
    }

    /// The latest version of a page, and what to see of it.
    fn closer(&self, arguments: Value) -> Result<(i64, i64, Closer)> {
        let ToLook { artifact, closer } =
            serde_json::from_value(arguments).context("not understood")?;
        let artifact = self.artifacts.of(artifact, &self.project)?;
        if artifact.kind != ArtifactKind::Page {
            bail!("only a page is looked at");
        }
        let last = artifact.versions.last().context("no version")?;
        Ok((artifact.id, last.number, closer))
    }

    /// `without`: the images that it will not get.
    fn tell(
        &self,
        shown: Shown,
        replaced: Option<i64>,
        bytes: &[u8],
        without: Vec<String>,
    ) -> Result<Told> {
        self.own().insert(shown.artifact, shown.version);
        let page = shown.kind == ArtifactKind::Page;
        // A visual of the chat is small, and the answer waits for it.
        let seen = (page && !shown.inline && self.artifacts.look.is_some())
            .then_some((shown.artifact, shown.version));
        let mut answer = format!(
            "The user sees it now {}: artifact {}, version {}. Do not repeat \
             what it holds. {}",
            if shown.inline {
                "in the conversation"
            } else {
                "beside the conversation"
            },
            shown.artifact,
            shown.label.unwrap_or(shown.version),
            if seen.is_some() {
                "How it looks comes with this answer: correct with artifact_edit what is wrong \
                 there. What it does not show, such as the rest of a long page, a movement or what \
                 a control does, you see with artifact_look. The preview cannot open it."
            } else {
                "The preview cannot open it, and there is nothing to check: they will say what \
                 to change."
            }
        );
        if !(self.tell)(shown, replaced) {
            bail!("the conversation is closed");
        }
        if page {
            let mut missing = self.missing(std::str::from_utf8(bytes)?);
            missing.extend(without);
            if !missing.is_empty() {
                answer += "\nThe page cannot get these. Replace them:\n";
                answer += &missing.join("\n");
            }
        }
        Ok((answer, seen))
    }

    /// What the page asks for and will not get, with the reason. The rest is on
    /// this computer from now on.
    fn missing(&self, page: &str) -> Vec<String> {
        let mut found = libraries::addresses(page);
        found.truncate(MOST_ADDRESSES);
        std::thread::scope(|scope| {
            let tries: Vec<_> = found
                .into_iter()
                .map(|address| {
                    let get = move || {
                        if !libraries::is_allowed(address) {
                            return Some(format!("{address}: not one of the sites it may use"));
                        }
                        // Made by a script, or only the start of others.
                        if address.contains("${") || address.ends_with('/') {
                            return None;
                        }
                        let (_, path) = address.strip_prefix("https://")?.split_once('/')?;
                        if path.is_empty() {
                            return None;
                        }
                        let error = self.artifacts.libraries.get(address).err()?;
                        Some(format!("{address}: {error:#}"))
                    };
                    scope.spawn(get)
                })
                .collect();
            tries
                .into_iter()
                .filter_map(|it| it.join().ok().flatten())
                .collect()
        })
    }

    fn read(&self, arguments: Value) -> Result<String> {
        let told: ToRead = serde_json::from_value(arguments).context("not understood")?;
        let Some(id) = told.artifact else {
            let list: Vec<Value> = self
                .artifacts
                .list(&self.project)?
                .into_iter()
                .map(|it| json!({ "artifact": it.id, "title": it.title, "kind": it.kind, "agent": it.agent, "version": it.versions.last().map(|last| last.label) }))
                .collect();
            return Ok(serde_json::to_string_pretty(&list)?);
        };
        let artifact = self.artifacts.of(id, &self.project)?;
        let last = artifact.versions.last().context("no version")?;
        match last.format.as_str() {
            "html" | "md" | "svg" => {
                let (_, _, bytes) = self.artifacts.version(id, last.number)?;
                Ok(String::from_utf8(bytes)?)
            }
            format => Ok(format!("\"{}\", an image in {format}", artifact.title)),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_begins_a_page_is_never_after_its_text() {
        assert_eq!(begin(" <!doctype html><p>", "X"), " <!doctype html>X<p>");
        // For a browser, this space is a text: the page has begun.
        let page = "\u{a0}<!doctype html><p>";
        assert_eq!(begin(page, "X"), format!("<!DOCTYPE html>X{page}"));
    }

    #[test]
    fn a_page_of_the_project_only_takes_its_own_parts() {
        let base = std::env::temp_dir().join(format!("semper-page-{}", std::process::id()));
        let folder = base.join("project");
        std::fs::create_dir_all(&folder).unwrap();
        for name in ["project/a.html", "project/a.css", "project/.env", "b.html"] {
            std::fs::write(base.join(name), "x").unwrap();
        }
        let page = |path: &str| project_page(&folder, path, "http://own/");
        let rules = page("a.html").unwrap().rules;
        assert!(rules.contains("script-src http://own/ "), "{rules}");
        assert!(rules.contains("connect-src data:"), "{rules}");
        assert!(rules.ends_with("; sandbox allow-scripts allow-forms"));
        assert!(page("a.css").is_ok());
        for refused in [".env", "../b.html", "missing.html"] {
            assert!(page(refused).is_err(), "{refused}");
        }
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn what_an_agent_corrects_at_once_is_the_same_version() {
        let folder = std::env::temp_dir().join(format!("semper-corrects-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        let store = Arc::new(Mutex::new(Store::open(Path::new(":memory:")).unwrap()));
        let artifacts = Arc::new(Artifacts::new(folder.join("kept"), store, None));
        let told = Arc::new(Mutex::new(Vec::new()));
        let tell = told.clone();
        let mine = Maker {
            artifacts: artifacts.clone(),
            agent: "fake".into(),
            folders: vec![folder.clone()],
            project: "a".into(),
            tell: Arc::new(move |shown, replaced| {
                tell.lock()
                    .unwrap()
                    .push((shown.version, shown.label, replaced));
                true
            }),
            own: Own::default(),
        };
        let numbers = || -> Vec<_> {
            let versions = artifacts.list("a").unwrap().remove(0).versions;
            versions.iter().map(|it| (it.number, it.label)).collect()
        };
        let again = |content: &str| {
            let edit = json!({ "artifact": 1, "content": content });
            mine.edit(edit).unwrap().0
        };
        mine.show(json!({ "title": "A", "kind": "page", "content": "<p>1" }))
            .unwrap();
        assert!(again("<p>2").contains("version 1."));
        assert_eq!(numbers(), [(2, 1)]);
        assert_eq!(told.lock().unwrap()[1], (2, Some(1), Some(1)));
        assert!(!folder.join(r"kept\1\1.html").exists());
        // After a message of the user, a new one.
        mine.own().clear();
        assert!(again("<p>3").contains("version 2."));
        assert!(again("<p>4").contains("version 2."));
        assert_eq!(numbers(), [(2, 1), (4, 2)]);
        // What the user wrote is never replaced.
        artifacts.rewrite(1, "hand").unwrap();
        assert!(again("<p>5").contains("version 4."));
        assert_eq!(numbers(), [(2, 1), (4, 2), (5, 3), (6, 4)]);
        assert_eq!(artifacts.text(1, 5).unwrap(), "hand");
        let _ = std::fs::remove_dir_all(&folder);
    }

    #[test]
    fn a_page_comes_from_a_file_with_the_images_beside_it() {
        let base = std::env::temp_dir().join(format!("semper-from-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let project = base.join("project");
        std::fs::create_dir_all(project.join("docs")).unwrap();
        let page = "<!doctype html><img src=\"a.png\">";
        std::fs::write(project.join("docs/page.html"), page).unwrap();
        std::fs::write(project.join("docs/a.png"), [0x89, b'P', b'N', b'G']).unwrap();
        std::fs::write(project.join(".env"), "KEY=1").unwrap();
        let store = Arc::new(Mutex::new(Store::open(Path::new(":memory:")).unwrap()));
        let artifacts = Arc::new(Artifacts::new(base.join("kept"), store, None));
        let mine = Maker {
            artifacts: artifacts.clone(),
            agent: "fake".into(),
            folders: vec![project.clone(), base.join("second")],
            project: "a".into(),
            tell: Arc::new(|_, _| true),
            own: Own::default(),
        };
        for wrong in [".env", "docs/a.png", "missing.html", "../page.html"] {
            let wrong = json!({ "title": "A", "kind": "page", "path": wrong });
            assert!(mine.show(wrong).is_err());
        }
        mine.show(json!({ "title": "A", "kind": "page", "path": "docs/page.html" }))
            .unwrap();
        // The agent and the user find it as it was written.
        assert_eq!(artifacts.text(1, 1).unwrap(), page);
        let served = |path: &str| artifacts.answer("localhost", path).unwrap();
        let words = |path: &str| String::from_utf8(served(path).bytes).unwrap();
        let address = |text: &str| {
            let at = text.find("/1/part/").unwrap();
            text[at..].split('"').next().unwrap().to_string()
        };
        assert_eq!(served(&address(&words("/1/1/shown"))).mime, "image/png");
        assert!(
            served("/1/1")
                .rules
                .contains("img-src http://artifact.localhost/1/part/ data:")
        );

        // It is changed, by hand too, once the image has left the project.
        std::fs::remove_file(project.join("docs/a.png")).unwrap();
        mine.own().clear();
        let edits = json!([{ "old": "<img", "new": "<p>b</p><img" }]);
        let told = mine
            .edit(json!({ "artifact": 1, "edits": edits }))
            .unwrap()
            .0;
        assert!(!told.contains("cannot get"), "{told}");
        artifacts.rewrite(1, "<img src=\"a.png\"> by hand").unwrap();
        artifacts.restore(1, 1).unwrap();
        for version in 2..=4 {
            served(&address(&words(&format!("/1/{version}"))));
        }
        let saved = base.join("saved.html");
        artifacts.save(1, 4, &saved).unwrap();
        let saved = std::fs::read_to_string(saved).unwrap();
        assert!(
            saved.contains("src=\"data:image/png;base64,iVBORw==\""),
            "{saved}"
        );
        for wrong in ["/1/part/../1.html", "/1/part/1.parts", "/1/part/"] {
            assert!(artifacts.answer("localhost", wrong).is_err());
        }

        let (_, version, closer) = mine
            .closer(json!({ "artifact": 1, "scroll": [0, 50], "dark": true }))
            .unwrap();
        assert_eq!(
            (version, closer.scroll.len(), closer.dark),
            (4, 2, Some(true))
        );
        assert!(mine.closer(json!({ "artifact": 2 })).is_err());

        // Changed later, its images still come from beside its file, as they are now, and not from the root.
        // Another folder of the project gives its own too.
        let png = |path: PathBuf, last: u8| {
            std::fs::write(path, [0x89, b'P', b'N', b'G', last]).unwrap();
        };
        std::fs::create_dir_all(base.join("second")).unwrap();
        png(base.join("second/c.png"), 3);
        png(project.join("a.png"), 9);
        png(project.join("docs/a.png"), 1);
        std::fs::write(project.join("docs/b.html"), format!("\u{feff}{page}")).unwrap();
        mine.show(json!({ "title": "B", "kind": "page", "path": "docs/b.html" }))
            .unwrap();
        assert_eq!(artifacts.text(2, 1).unwrap(), page);
        png(project.join("docs/a.png"), 2);
        let other = base
            .join("second/c.png")
            .display()
            .to_string()
            .replace('\\', "/");
        let edits = json!([{ "old": "<img", "new": format!("<img src='{other}'><img") }]);
        let told = mine
            .edit(json!({ "artifact": 2, "edits": edits }))
            .unwrap()
            .0;
        assert!(!told.contains("cannot get"), "{told}");
        artifacts.save(2, 2, &base.join("saved.html")).unwrap();
        let saved = std::fs::read_to_string(base.join("saved.html")).unwrap();
        for last in [2, 3] {
            let image = BASE64_STANDARD.encode([0x89, b'P', b'N', b'G', last]);
            assert!(saved.contains(&image), "{last}: {saved}");
        }
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn an_artifact_keeps_its_versions_and_its_project() {
        let folder = std::env::temp_dir().join(format!("semper-artifacts-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        std::fs::create_dir_all(folder.join("project")).unwrap();
        let store = Arc::new(Mutex::new(Store::open(&folder.join("db")).unwrap()));
        let artifacts = Arc::new(Artifacts::new(folder.join("kept"), store, None));
        let told = Arc::new(Mutex::new(Vec::new()));
        let maker = |project: &str| {
            let told = told.clone();
            Maker {
                artifacts: artifacts.clone(),
                agent: "fake".into(),
                folders: vec![folder.join("project")],
                project: project.into(),
                tell: Arc::new(move |shown, _| {
                    told.lock().unwrap().push(shown);
                    true
                }),
                own: Own::default(),
            }
        };
        let mine = maker(r"C:\a");
        let page = "<!DOCTYPE html>\n<p>one</p>";
        let answer = mine
            .show(json!({ "title": " A  page ", "kind": "page", "content": page }))
            .unwrap();
        assert!(answer.0.contains("artifact 1, version 1") && !answer.0.contains("cannot get"));
        let edit = |old: &str| json!({ "artifact": 1, "edits": [{ "old": old, "new": "<script src=\"https://a.b/c.js\">" }] });
        assert!(mine.edit(edit("two")).is_err());
        assert!(mine.edit(edit("")).is_err());
        mine.own().clear();
        assert!(
            mine.edit(edit("one"))
                .unwrap()
                .0
                .contains("https://a.b/c.js: not one")
        );
        assert_eq!(told.lock().unwrap()[1].title, "A page");
        assert!(mine.read(json!({ "artifact": 1 })).unwrap().contains("a.b"));

        // Another project does not see it.
        let other = maker(r"C:\b");
        assert_eq!(other.read(json!({})).unwrap(), "[]");
        assert!(other.read(json!({ "artifact": 1 })).is_err());
        assert!(other.edit(edit("one")).is_err());

        assert_eq!(artifacts.restore(1, 1).unwrap().version, 3);
        assert_eq!(artifacts.text(1, 3).unwrap(), page);
        for _ in 0..MOST_VERSIONS {
            artifacts
                .restore(1, 3)
                .unwrap_or_else(|_| artifacts.restore(1, 10).unwrap());
        }
        let versions = artifacts.list(r"c:\A").unwrap().remove(0).versions;
        assert_eq!(versions.len(), MOST_VERSIONS);
        assert!(!folder.join(r"kept\1\1.html").exists());

        let served = artifacts.answer("localhost", "/1/53").unwrap();
        assert!(served.rules.contains("default-src 'none'") && served.rules.contains("sandbox"));
        let saved = folder.join("saved.html");
        artifacts.save(1, 53, &saved).unwrap();
        let saved = std::fs::read_to_string(saved).unwrap();
        assert!(saved.starts_with("<!DOCTYPE html><meta") && saved.contains("Security-Policy"));

        // In its panel it can be pointed at, on the lines that it has. By hand, it gets a version.
        let shown = artifacts.answer("localhost", "/1/53/shown").unwrap();
        let shown = String::from_utf8(shown.bytes).unwrap();
        let own = artifacts.text(1, 53).unwrap();
        assert!(shown.contains("pointed") && shown.lines().count() == own.lines().count());
        assert_eq!(artifacts.rewrite(1, "mine").unwrap().version, 54);
        assert_eq!(artifacts.text(1, 54).unwrap(), "mine");

        for wrong in [
            json!({ "title": "a", "kind": "image", "content": "text" }),
            json!({ "title": "a", "kind": "image", "path": "../db" }),
            json!({ "title": "a", "kind": "page" }),
            json!({ "title": "a", "kind": "text", "path": "../saved.html" }),
            json!({ "title": "", "kind": "text", "content": "a" }),
            json!({ "title": "a", "kind": "text", "content": " " }),
        ] {
            assert!(mine.show(wrong).is_err());
        }
        let svg = json!({ "title": "a", "kind": "image", "content": "<svg xmlns='a'/>" });
        mine.show(svg).unwrap();
        assert_eq!(
            artifacts.answer("localhost", "/2/1").unwrap().mime,
            "image/svg+xml"
        );

        // A visual of the conversation.
        let visual = json!({ "title": "v", "kind": "page", "where": "chat", "content": "<p>v" });
        assert!(mine.show(visual).unwrap().0.contains("in the conversation"));
        assert!(told.lock().unwrap().last().unwrap().inline);
        let page = |path: &str| {
            let served = artifacts.answer("localhost", path).unwrap();
            String::from_utf8(served.bytes).unwrap()
        };
        assert!(
            page("/3/1").starts_with("<!DOCTYPE html><style>") && !page("/3/1").contains("tell")
        );
        assert!(page("/3/1/chat").contains("tell"));
        assert!(artifacts.answer("localhost", "/3/1/dark").is_err());
        artifacts.picture(3, 1, true, "d2VicA==").unwrap();
        assert_eq!(page("/3/1/dark"), "webp");
        assert!(artifacts.answer("localhost", "/3/1/light").is_err());
        assert!(artifacts.picture(3, 9, true, "d2VicA==").is_err());
        let all = json!({ "artifact": 3, "content": "<p>w" });
        mine.own().clear();
        mine.edit(all).unwrap();
        assert_eq!(page("/3/2").matches("--ink:").count(), 2);
        assert_eq!(artifacts.list(r"C:\a").unwrap().len(), 2);
        // Too recent to be forgotten, then not.
        artifacts.forget_unseen().unwrap();
        page("/3/1");
        artifacts.keep(3).unwrap();
        assert_eq!(artifacts.list(r"C:\a").unwrap().len(), 3);
        let change = "UPDATE artifact SET kept = 0, updated_at = 1 WHERE id = 3";
        artifacts.store().db.execute(change, []).unwrap();
        artifacts.forget_unseen().unwrap();
        assert!(artifacts.answer("localhost", "/3/1").is_err());
        for (host, path) in [("localhost", "/"), ("a.b", "/c.js"), ("unpkg.com", "/gh/a")] {
            assert!(artifacts.answer(host, path).is_err());
        }

        artifacts.delete(1).unwrap();
        assert!(
            !folder.join(r"kept\1").exists() && artifacts.answer("localhost", "/1/53").is_err()
        );
        drop((mine, other, artifacts));
        let _ = std::fs::remove_dir_all(&folder);
    }
}
