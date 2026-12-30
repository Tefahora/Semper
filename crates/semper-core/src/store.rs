//! What is kept of the conversations, in SQLite.

use std::{
    collections::{BTreeMap, HashMap, HashSet},
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use anyhow::{Context, Result};
use rusqlite::{Connection, OpenFlags, OptionalExtension, Row, params, types::Type};
use serde::{Deserialize, Serialize};

use crate::{
    Cost, Elsewhere, Explanation, FileDiff, Image, Later, Limit, Outgoing, Progress, SeparateCopy,
    Setting, Setup, elsewhere::Past, engine::TurnChanges, quota::Spent,
};

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Conversation {
    pub id: i64,
    pub folder: String,
    pub agent: String,
    pub title: String,
    pub updated_at: i64,
    pub archived: bool,
    pub pinned: bool,
    /// The group the user put it in, or nothing.
    pub group: String,
    /// It has no project: its folder was only made for it.
    pub loose: bool,
    /// The other folders of the project, that agents may use as well.
    pub folders: Vec<String>,
    /// The conversation it was made from.
    pub origin: Option<i64>,
    /// Questions about `origin`, that leave it alone, in its folders.
    pub aside: bool,
    /// An aside that is not about `origin`: it explains its project, on the page of the project.
    pub explains: bool,
    /// An aside that is not about `origin` either: it compares its project with the one of this
    /// folder. Only its agent gets both.
    pub beside: Option<String>,
    /// Opened from `origin` for a task of its own, which its agent reports there.
    pub child: bool,
    /// Its own copy of the project. `folder` is then inside.
    pub copy: Option<SeparateCopy>,
    /// The one last used, in the words of the agent.
    pub model: Option<String>,
    /// Nothing was ever said in it. One put back at its beginning keeps its title.
    pub empty: bool,
    /// The Git branch the project was on when it last worked, unless it has a copy.
    pub branch: Option<String>,
    /// The agent's own session id, used to resume it.
    #[serde(skip)]
    pub session: Option<String>,
}

impl Conversation {
    /// The folder of the project, even when it works in a separate copy.
    pub(crate) fn project(&self) -> &str {
        match &self.copy {
            Some(copy) => &copy.project,
            None => &self.folder,
        }
    }

    /// The other folders of a separate copy: the original, then its copy, with `/`.
    pub(crate) fn moved(&self) -> Vec<(String, String)> {
        let copied = self
            .copy
            .iter()
            .flat_map(|copy| copy.folders.iter().skip(1));
        copied
            .filter(|folder| folder.from != folder.to)
            .map(|folder| (folder.from.replace('\\', "/"), folder.to.replace('\\', "/")))
            .collect()
    }

    /// Every folder the agent may use, the one where it starts first.
    pub(crate) fn all_folders(&self) -> impl Iterator<Item = &str> {
        let others = self.folders.iter().map(String::as_str);
        std::iter::once(self.folder.as_str()).chain(others)
    }

    /// The folder of the project that holds this file: the first one if none does.
    pub fn folder_of(&self, path: &str) -> &str {
        let key = folder_key(&path.replace('/', "\\"));
        let holds = |folder: &&str| is_within(&key, &folder_key(&folder.replace('/', "\\")));
        self.all_folders().find(holds).unwrap_or(&self.folder)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EntryKind {
    User,
    Assistant,
    Thought,
    Tool,
    /// What the agent drew. `text` is a `Diagram`, as JSON.
    Diagram,
    /// What the agent made. `text` is a `Shown`, as JSON.
    Artifact,
    /// Another conversation opened or written to from this one, or what came out of it. `text` is a `Child`,
    /// as JSON. `code` is `turn` when the agent went on with it, as with a message.
    Child,
    /// The files that changed while the agent answered. `text` is a `TurnChanges`, as JSON.
    Changes,
    /// Something SEMPER reports itself. `code` says what, `text` holds details.
    Notice,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Tool {
    pub title: String,
    pub status: String,
    #[serde(default)]
    pub diffs: Vec<FileDiff>,
    #[serde(default)]
    pub output: String,
    /// What it made or saw, that is not words.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub images: Vec<Image>,
    #[serde(flatten)]
    pub deed: Deed,
}

impl Tool {
    /// The agent only tells what changed.
    pub(crate) fn learn(
        &mut self,
        title: Option<String>,
        status: Option<String>,
        diffs: Vec<FileDiff>,
        output: String,
        images: Vec<Image>,
        deed: Deed,
    ) {
        if let Some(title) = title {
            self.title = title;
        }
        if let Some(status) = status {
            self.status = status;
        }
        if !diffs.is_empty() {
            self.diffs = diffs;
        }
        if !output.is_empty() {
            self.output = output;
        }
        if !images.is_empty() {
            self.images = images;
        }
        self.deed.learn(deed);
    }
}

/// What an action is about, as far as the agent says it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Deed {
    /// The word of the protocol: `read`, `edit`, `execute`…
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    /// The name of the only file.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub file: Option<String>,
    /// Why, in the words of the agent, or what it looks for.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub about: Option<String>,
    /// What it runs, word for word.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub command: Option<String>,
    /// Where it is, to go there.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub place: Option<Place>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Place {
    pub path: PathBuf,
    /// From 1.
    pub line: Option<u32>,
}

impl Deed {
    /// What is not said again stays as it was.
    pub fn learn(&mut self, now: Deed) {
        self.kind = now.kind.or(self.kind.take());
        self.file = now.file.or(self.file.take());
        self.about = now.about.or(self.about.take());
        self.command = now.command.or(self.command.take());
        self.place = now.place.or(self.place.take());
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Entry {
    pub seq: i64,
    /// When it began, in milliseconds since 1970. Not told again when a tool goes on.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub at: Option<i64>,
    pub kind: EntryKind,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub code: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tool: Option<Tool>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub images: Vec<Image>,
}

/// How the last answer of an agent ended, for the home page.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Outcome {
    /// The beginning of what the agent said last.
    pub said: String,
    /// When its last step began.
    pub at: Option<i64>,
    /// The code and the text of the notice, when it stopped before its end.
    pub halt: Option<(String, String)>,
    pub files: usize,
    /// Zero for both when there are too many files to tell.
    pub added: usize,
    pub removed: usize,
}
/// More than what is shown of it.
const SAID: usize = 1000;

/// Setting values picked by the user, by setting id.
pub type Choices = BTreeMap<String, String>;

/// Every conversation, in SEMPER's own format, whatever agent produced it.
pub struct Store {
    pub(crate) db: Connection,
    /// What the agents offer, when they told it in this run.
    fresh: HashMap<String, Vec<Setting>>,
}

/// The numbers go on from the versions that were never public.
const FIRST: i64 = 31;
const SCHEMA: &str = "
CREATE TABLE trusted_folder (path TEXT PRIMARY KEY);
-- Web sites that agents may always read.
CREATE TABLE readable_site (site TEXT PRIMARY KEY);
-- The folders made for conversations without a project.
CREATE TABLE loose_folder (path TEXT PRIMARY KEY);
-- The other folders of a project, by name.
CREATE TABLE project_folder (
    project TEXT NOT NULL,
    folder TEXT NOT NULL,
    path TEXT NOT NULL,
    added_at INTEGER NOT NULL,
    PRIMARY KEY (project, folder)
) WITHOUT ROWID;
CREATE TABLE conversation (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    folder TEXT NOT NULL,
    agent TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    session TEXT,
    updated_at INTEGER NOT NULL,
    -- What the agent last offered, and what the user picked.
    setup TEXT,
    choices TEXT,
    progress TEXT,
    -- Protects a title the user wrote from the agent's own.
    renamed INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0,
    -- The copy of the project made for the conversation.
    copy TEXT,
    pinned INTEGER NOT NULL DEFAULT 0,
    label TEXT NOT NULL DEFAULT '',
    -- The rules of the user, and the titles of the memory, that the agent was last told. Null when it may have forgotten them.
    told TEXT DEFAULT '',
    told_titles TEXT DEFAULT '',
    -- Made from another one. `told_origin` says up to where an aside knows it, see `handover::of_origin`.
    origin INTEGER REFERENCES conversation(id) ON DELETE SET NULL,
    aside INTEGER NOT NULL DEFAULT 0,
    told_origin TEXT NOT NULL DEFAULT '',
    -- The one it worked on last.
    branch TEXT,
    -- Opened from another one for a task. `report` says whether its last answer has to go back: 0 for nothing new, 1 to go
    -- on with it at once, 2 with the next message there. `told_origin` is then the last entry that went back.
    child INTEGER NOT NULL DEFAULT 0,
    report INTEGER NOT NULL DEFAULT 0,
    -- It fills the page of a project, and maybe compares it with another one.
    explains INTEGER NOT NULL DEFAULT 0,
    beside TEXT
);
CREATE TABLE entry (
    conversation INTEGER NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    kind TEXT NOT NULL,
    text TEXT NOT NULL DEFAULT '',
    code TEXT,
    tool TEXT,
    created_at INTEGER NOT NULL,
    images TEXT,
    PRIMARY KEY (conversation, seq)
) WITHOUT ROWID;
-- The state of each folder when each message was sent. The first one, where agents start, has an empty name.
CREATE TABLE snapshot (
    conversation INTEGER NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    folder TEXT NOT NULL,
    tree TEXT NOT NULL,
    PRIMARY KEY (conversation, seq, folder)
) WITHOUT ROWID;
-- Messages to send later: once the agent has finished, or at a time.
CREATE TABLE later (
    id INTEGER PRIMARY KEY,
    conversation INTEGER NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    at INTEGER
);
-- What the user sent and that is in no conversation yet: its agent starts, or a state of the project is being kept.
CREATE TABLE unsent (
    id INTEGER PRIMARY KEY,
    conversation INTEGER NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
    message TEXT NOT NULL
);
-- The sessions that the agents still keep and that no conversation goes on with. Without a conversation: the user deleted
-- it, and the agent is still to be told. Kept by the database, so that no way to leave a session is forgotten.
CREATE TABLE left_session (
    agent TEXT NOT NULL,
    session TEXT NOT NULL,
    conversation INTEGER,
    PRIMARY KEY (agent, session)
);
CREATE TRIGGER session_left AFTER UPDATE OF session, agent ON conversation
WHEN OLD.session IS NOT NULL AND OLD.session IS NOT NEW.session BEGIN
  INSERT OR REPLACE INTO left_session VALUES (OLD.agent, OLD.session, OLD.id);
END;
CREATE TRIGGER conversation_deleted AFTER DELETE ON conversation BEGIN
  UPDATE left_session SET conversation = NULL WHERE conversation = OLD.id;
  INSERT OR REPLACE INTO left_session SELECT OLD.agent, OLD.session, NULL WHERE OLD.session IS NOT NULL;
END;
-- What an agent explained of each project.
CREATE TABLE explanation (folder TEXT PRIMARY KEY, value TEXT NOT NULL);
-- They outlive the conversation that made them. The files are elsewhere. A visual of the conversation goes with it,
-- unless the user keeps it.
CREATE TABLE artifact (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project TEXT NOT NULL,
    title TEXT NOT NULL,
    kind TEXT NOT NULL,
    agent TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    kept INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX artifact_project ON artifact (project);
-- What an agent corrects in the same answer keeps its number for the user (`label`), not its address.
CREATE TABLE artifact_version (
    artifact INTEGER NOT NULL REFERENCES artifact(id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    format TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    label INTEGER,
    PRIMARY KEY (artifact, number)
) WITHOUT ROWID;
-- The files of the libraries that pages use are elsewhere.
CREATE TABLE library (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    address TEXT NOT NULL UNIQUE,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    used_at INTEGER NOT NULL
);
-- What agents told of accounts. `at` begins a quarter of an hour: a day begins on one, whatever the time zone.
CREATE TABLE spent (
    agent TEXT NOT NULL,
    seller TEXT NOT NULL,
    name TEXT NOT NULL,
    currency TEXT NOT NULL,
    at INTEGER NOT NULL,
    amount REAL NOT NULL,
    PRIMARY KEY (agent, seller, currency, at)
) WITHOUT ROWID;
CREATE TABLE quota (agent TEXT PRIMARY KEY, value TEXT NOT NULL);
-- What an agent offers when no conversation tells it.
CREATE TABLE offered (agent TEXT PRIMARY KEY, setup TEXT NOT NULL);
PRAGMA user_version = 31;
";

/// The actions that are not over: without it, each start would read all those that were ever made.
const VERSION_32: &str = "
CREATE INDEX entry_open ON entry (conversation)
WHERE kind = 'tool' AND json_extract(tool, '$.status') NOT IN ('completed', 'failed', 'interrupted');
PRAGMA user_version = 32;
";

/// What agents write to conversations that were not opened from theirs, once the user allowed it. `state`: 1 for a message
/// that has no answer yet, 2 for an answer to go on with at once, 3 with the next message, 0 once it is known.
/// `agents`: those that the user allowed. `sent`: how many times since the user last wrote in `origin`, and `at` the last one.
const VERSION_33: &str = "
CREATE TABLE exchange (
    origin INTEGER NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
    conversation INTEGER NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
    agents TEXT NOT NULL,
    state INTEGER NOT NULL,
    answer TEXT,
    sent INTEGER NOT NULL,
    at INTEGER NOT NULL,
    PRIMARY KEY (origin, conversation)
) WITHOUT ROWID;
PRAGMA user_version = 33;
";

const QUARTER: i64 = 15 * 60 * 1000;

const CONVERSATION: &str =
    "SELECT id, folder, agent, title, updated_at, session, archived, copy, pinned, label,
       (SELECT json_extract(value, '$.value')
        FROM json_each(iif(json_valid(setup), setup, '{}'), '$.settings')
        WHERE json_extract(value, '$.category') = 'model' LIMIT 1),
       origin, aside,
       title = '' AND NOT EXISTS
         (SELECT 1 FROM entry WHERE conversation = conversation.id AND kind <> 'notice'),
       branch, child, explains, beside
     FROM conversation";

/// See `VERSION_33`.
pub(crate) struct Exchange {
    pub agents: String,
    pub state: i64,
    /// A `Report`, as JSON.
    pub answer: Option<String>,
    pub sent: i64,
    pub at: i64,
}

/// A conversation that matches a search.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Found {
    pub conversation: i64,
    /// The last message that says it. `None` when the title matches.
    pub seq: Option<i64>,
    /// The words around the match, empty when the title matches.
    pub excerpt: String,
}

impl Store {
    pub fn open(path: &Path) -> Result<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let mut db =
            Connection::open(path).with_context(|| format!("cannot open {}", path.display()))?;
        db.pragma_update(None, "journal_mode", "WAL")?;
        db.pragma_update(None, "synchronous", "NORMAL")?;
        db.pragma_update(None, "foreign_keys", true)?;
        let version: i64 = db.pragma_query_value(None, "user_version", |row| row.get(0))?;
        let steps = [SCHEMA, VERSION_32, VERSION_33];
        let done = match version {
            0 => 0,
            1..FIRST => {
                anyhow::bail!("the database is from a version of the app that was never public")
            }
            _ => (version - FIRST + 1) as usize,
        };
        let Some(missing) = steps.get(done..) else {
            anyhow::bail!("the database was written by a newer version of the app");
        };
        let transaction = db.transaction()?;
        for step in missing {
            transaction.execute_batch(step)?;
        }
        transaction.commit()?;
        let store = Self {
            db,
            fresh: HashMap::new(),
        };
        // Nothing runs yet: whatever was open belongs to a previous run.
        store.close_tools(None)?;
        // Closed too early: they wait with the others.
        store.db.execute_batch(
            "INSERT INTO later (conversation, message) SELECT conversation, message FROM unsent ORDER BY id;
             DELETE FROM unsent;",
        )?;
        // Opening the app never makes an agent work: the user sends it.
        store
            .db
            .execute("UPDATE later SET at = NULL WHERE at <= ?1", [now()])?;
        store
            .db
            .execute("UPDATE conversation SET report = 2 WHERE report = 1", [])?;
        // The same for answers. One that was being written will never come.
        store.db.execute_batch(
            r#"UPDATE exchange SET state = 3 WHERE state = 2;
               UPDATE exchange SET state = 3, answer = '{"text":"","ended":"ended"}'
               WHERE state = 1 AND NOT EXISTS (
                 SELECT 1 FROM later WHERE later.conversation = exchange.conversation
                 AND json_extract(message, '$.from') = exchange.origin);"#,
        )?;
        Ok(store)
    }

    pub(crate) fn path(&self) -> Result<PathBuf> {
        Ok(self.db.path().context("no file")?.into())
    }

    /// Beside the one that writes, only to read.
    pub(crate) fn reader(path: &Path) -> Result<Self> {
        let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        Ok(Self {
            db,
            fresh: HashMap::new(),
        })
    }

    pub fn trust(&self, folder: &str) -> Result<()> {
        let key = folder_key(folder);
        self.db
            .execute("INSERT OR IGNORE INTO trusted_folder VALUES (?1)", [&key])?;
        Ok(())
    }

    pub fn is_trusted(&self, folder: &str) -> Result<bool> {
        Ok(self
            .db
            .prepare_cached("SELECT 1 FROM trusted_folder WHERE path = ?1")?
            .exists([folder_key(folder)])?)
    }

    /// For a conversation without a project. Agents may work there: it begins empty.
    pub(crate) fn add_loose(&self, folder: &str) -> Result<()> {
        self.trust(folder)?;
        self.db.execute(
            "INSERT OR IGNORE INTO loose_folder VALUES (?1)",
            [folder_key(folder)],
        )?;
        Ok(())
    }

    pub(crate) fn is_loose(&self, folder: &str) -> Result<bool> {
        Ok(self
            .db
            .prepare_cached("SELECT 1 FROM loose_folder WHERE path = ?1")?
            .exists([folder_key(folder)])?)
    }

    /// It is a project like any other from now on.
    pub(crate) fn settle(&self, folder: &str) -> Result<()> {
        self.db.execute(
            "DELETE FROM loose_folder WHERE path = ?1",
            [folder_key(folder)],
        )?;
        Ok(())
    }

    /// Those that the user trusted, without the ones the app made for a conversation.
    pub fn trusted_folders(&self) -> Result<Vec<String>> {
        self.list(
            "SELECT path FROM trusted_folder
             WHERE path NOT IN (SELECT path FROM loose_folder) ORDER BY path",
        )
    }

    /// The other folders of a project, in the order they were added. One that is
    /// not trusted is left out, whatever happened.
    pub fn folders(&self, project: &str) -> Result<Vec<String>> {
        let mut query = self.db.prepare_cached(
            "SELECT project_folder.path FROM project_folder
             JOIN trusted_folder ON trusted_folder.path = project_folder.folder
             WHERE project = ?1 ORDER BY added_at, folder",
        )?;
        let rows = query.query_map([folder_key(project)], |row| row.get(0))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub(crate) fn add_folder(&self, project: &str, folder: &str) -> Result<()> {
        self.db.execute(
            "INSERT OR IGNORE INTO project_folder VALUES (?1, ?2, ?3, ?4)",
            params![folder_key(project), folder_key(folder), folder, now()],
        )?;
        Ok(())
    }

    pub(crate) fn remove_folder(&self, project: &str, folder: &str) -> Result<()> {
        self.db.execute(
            "DELETE FROM project_folder WHERE project = ?1 AND folder = ?2",
            [folder_key(project), folder_key(folder)],
        )?;
        Ok(())
    }

    /// The next conversation in that folder will need the user's trust again. It
    /// leaves the projects it was added to.
    pub fn distrust(&self, folder: &str) -> Result<()> {
        self.db.execute(
            "DELETE FROM project_folder WHERE folder = ?1",
            [folder_key(folder)],
        )?;
        self.db.execute(
            "DELETE FROM trusted_folder WHERE path = ?1",
            [folder_key(folder)],
        )?;
        Ok(())
    }

    pub(crate) fn explanation(&self, project: &str) -> Result<Option<Explanation>> {
        let value: Option<String> = self
            .db
            .prepare_cached("SELECT value FROM explanation WHERE folder = ?1")?
            .query_row([folder_key(project)], |row| row.get(0))
            .optional()?;
        // One that cannot be read is only to be asked again.
        Ok(value.and_then(|value| serde_json::from_str(&value).ok()))
    }

    pub(crate) fn set_explanation(&self, project: &str, value: &Explanation) -> Result<()> {
        self.db.execute(
            "INSERT OR REPLACE INTO explanation VALUES (?1, ?2)",
            params![folder_key(project), serde_json::to_string(value)?],
        )?;
        Ok(())
    }

    /// Web sites that agents may always read.
    pub fn readable_sites(&self) -> Result<Vec<String>> {
        self.list("SELECT site FROM readable_site ORDER BY site")
    }

    fn list(&self, query: &str) -> Result<Vec<String>> {
        let mut query = self.db.prepare_cached(query)?;
        let rows = query.query_map([], |row| row.get(0))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub(crate) fn allow_reading(&self, site: &str) -> Result<()> {
        self.db
            .execute("INSERT OR IGNORE INTO readable_site VALUES (?1)", [site])?;
        Ok(())
    }

    pub(crate) fn can_read(&self, site: &str) -> Result<bool> {
        Ok(self
            .db
            .prepare_cached("SELECT 1 FROM readable_site WHERE site = ?1")?
            .exists([site])?)
    }

    pub(crate) fn forget_site(&self, site: &str) -> Result<()> {
        self.db
            .execute("DELETE FROM readable_site WHERE site = ?1", [site])?;
        Ok(())
    }

    pub fn create(&self, folder: &str, agent: &str) -> Result<Conversation> {
        self.db.execute(
            "INSERT INTO conversation (folder, agent, updated_at) VALUES (?1, ?2, ?3)",
            params![folder, agent, now()],
        )?;
        self.conversation(self.db.last_insert_rowid())
    }

    /// One that began outside SEMPER, last used `at`, as its agent tells it.
    pub(crate) fn create_from(
        &self,
        folder: &str,
        agent: &str,
        from: &Elsewhere,
        past: Vec<Past>,
    ) -> Result<Conversation> {
        let transaction = self.db.unchecked_transaction()?;
        transaction.execute(
            "INSERT INTO conversation (folder, agent, title, session, updated_at)
             VALUES (?1, ?2, ?3, ?4, coalesce(unixepoch(?5) * 1000, ?6))",
            params![folder, agent, from.title, from.session, from.at, now()],
        )?;
        let id = transaction.last_insert_rowid();
        for one in past {
            let Some(kind) = one.kind else { continue };
            self.add(id, kind, &one.text, one.code, one.tool, one.images)?;
        }
        // The agent does not tell when.
        transaction.execute(
            "UPDATE entry SET created_at = 0 WHERE conversation = ?1",
            [id],
        )?;
        self.close_tools(Some(id))?;
        transaction.commit()?;
        self.conversation(id)
    }

    /// What the agents are still to erase, by agent. Two agents of the user may be one program with the same
    /// sessions: one that any conversation goes on with stays.
    pub(crate) fn to_erase(&self) -> Result<HashMap<String, Vec<String>>> {
        let query = "SELECT agent, session FROM left_session
                     WHERE conversation IS NULL AND NOT EXISTS
                       (SELECT 1 FROM conversation WHERE session = left_session.session)";
        let mut query = self.db.prepare(query)?;
        let rows = query.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?;
        let mut all: HashMap<String, Vec<String>> = HashMap::new();
        for row in rows {
            let (agent, session) = row?;
            all.entry(agent).or_default().push(session);
        }
        Ok(all)
    }

    pub(crate) fn erased(&self, agent: &str, session: &str) -> Result<()> {
        self.db.execute(
            "DELETE FROM left_session WHERE agent = ?1 AND session = ?2",
            [agent, session],
        )?;
        Ok(())
    }

    /// A session that nothing here goes on with.
    pub(crate) fn leave(&self, agent: &str, session: &str) -> Result<()> {
        self.db.execute(
            "INSERT OR REPLACE INTO left_session VALUES (?1, ?2, NULL)",
            [agent, session],
        )?;
        Ok(())
    }

    /// The sessions that have, or had, a conversation here, with any agent.
    pub(crate) fn sessions(&self) -> Result<HashSet<String>> {
        let query = "SELECT session FROM conversation WHERE session IS NOT NULL
                     UNION SELECT session FROM left_session";
        let mut query = self.db.prepare(query)?;
        let rows = query.query_map([], |row| row.get(0))?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    /// One of this project that nobody wrote in.
    pub(crate) fn blank(&self, folder: &str) -> Result<Option<Conversation>> {
        let key = folder_key(folder);
        let mut all = self.conversations()?.into_iter();
        Ok(all.find(|item| {
            let plain = item.copy.is_none() && !item.aside && !item.archived;
            item.empty && plain && folder_key(&item.folder) == key
        }))
    }

    pub(crate) fn create_aside(&self, origin: i64) -> Result<Conversation> {
        self.db.execute(
            "INSERT INTO conversation (folder, agent, updated_at, origin, aside)
             SELECT folder, agent, ?2, id, 1 FROM conversation WHERE id = ?1",
            params![origin, now()],
        )?;
        self.conversation(self.db.last_insert_rowid())
    }

    /// An aside that explains the project, with this agent.
    pub(crate) fn create_explaining(
        &self,
        origin: i64,
        agent: &str,
        title: &str,
    ) -> Result<Conversation> {
        let value = self.create_aside(origin)?;
        self.db.execute(
            "UPDATE conversation SET explains = 1, agent = ?2, title = ?3, renamed = 1 WHERE id = ?1",
            params![value.id, agent, title],
        )?;
        self.conversation(value.id)
    }

    /// An aside that compares the project with the one of the folder `beside`.
    pub(crate) fn create_comparing(
        &self,
        origin: i64,
        beside: &str,
        agent: &str,
        title: &str,
    ) -> Result<Conversation> {
        let value = self.create_aside(origin)?;
        self.db.execute(
            "UPDATE conversation SET beside = ?2, agent = ?3, title = ?4, renamed = 1 WHERE id = ?1",
            params![value.id, beside, agent, title],
        )?;
        self.conversation(value.id)
    }

    pub(crate) fn asides(&self, origin: i64) -> Result<Vec<i64>> {
        let mut query = self
            .db
            .prepare_cached("SELECT id FROM conversation WHERE origin = ?1 AND aside")?;
        let rows = query.query_map([origin], |row| row.get(0))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    /// Opened from `origin` for a task, which its title names.
    pub(crate) fn set_child(&self, id: i64, origin: i64, title: &str) -> Result<Conversation> {
        self.db.execute(
            "UPDATE conversation SET origin = ?2, child = 1, title = ?3, renamed = 1 WHERE id = ?1",
            params![id, origin, title],
        )?;
        self.conversation(id)
    }

    /// See `report` in `SCHEMA`.
    pub(crate) fn set_report(&self, id: i64, report: i64) -> Result<()> {
        self.db.execute(
            "UPDATE conversation SET report = ?2 WHERE id = ?1 AND child",
            [id, report],
        )?;
        Ok(())
    }

    /// What came out of it is known in `origin`.
    pub(crate) fn set_reported(&self, origin: i64, id: i64) -> Result<()> {
        if self.exchange(origin, id)?.is_some() {
            return self.set_exchange_state(origin, id, 0);
        }
        self.set_report(id, 0)?;
        self.set_told_origin(id, "told")
    }

    /// It goes with the next message in `origin`.
    pub(crate) fn postpone_report(&self, origin: i64, id: i64) -> Result<()> {
        match self.exchange(origin, id)? {
            Some(_) => self.set_exchange_state(origin, id, 3),
            None => self.set_report(id, 2),
        }
    }

    fn set_exchange_state(&self, origin: i64, id: i64, state: i64) -> Result<()> {
        self.db.execute(
            "UPDATE exchange SET state = ?3 WHERE origin = ?1 AND conversation = ?2",
            [origin, id, state],
        )?;
        Ok(())
    }

    /// What the agent of `origin` wrote to this conversation, if the user ever allowed it.
    pub(crate) fn exchange(&self, origin: i64, id: i64) -> Result<Option<Exchange>> {
        let mut query = self.db.prepare_cached(
            "SELECT agents, state, answer, sent, at FROM exchange WHERE origin = ?1 AND conversation = ?2",
        )?;
        let found = query.query_row([origin, id], |row| {
            Ok(Exchange {
                agents: row.get(0)?,
                state: row.get(1)?,
                answer: row.get(2)?,
                sent: row.get(3)?,
                at: row.get(4)?,
            })
        });
        Ok(found.optional()?)
    }

    /// The conversations that the agent of this one wrote to.
    pub(crate) fn exchanges(&self, origin: i64) -> Result<Vec<Conversation>> {
        let mut query = self.db.prepare_cached(
            "SELECT conversation FROM exchange WHERE origin = ?1 ORDER BY conversation",
        )?;
        let rows = query.query_map([origin], |row| row.get(0))?;
        let ids: Vec<i64> = rows.collect::<Result<_, _>>()?;
        ids.into_iter().map(|id| self.conversation(id)).collect()
    }

    /// The agent of `origin` writes there, for the time `sent` since the user spoke.
    pub(crate) fn begin_exchange(
        &self,
        origin: i64,
        id: i64,
        agents: &str,
        sent: i64,
    ) -> Result<()> {
        self.db.execute(
            "INSERT OR REPLACE INTO exchange VALUES (?1, ?2, ?3, 1, NULL, ?4, ?5)",
            params![origin, id, agents, sent, now()],
        )?;
        Ok(())
    }

    /// `state`: see `VERSION_33`.
    pub(crate) fn answer_exchange(
        &self,
        origin: i64,
        id: i64,
        answer: &str,
        state: i64,
    ) -> Result<()> {
        self.db.execute(
            "UPDATE exchange SET answer = ?3, state = ?4 WHERE origin = ?1 AND conversation = ?2",
            params![origin, id, answer, state],
        )?;
        Ok(())
    }

    /// The conversations opened from this one for a task.
    pub(crate) fn children(&self, origin: i64) -> Result<Vec<Conversation>> {
        let mut query = self.db.prepare_cached(
            "SELECT id FROM conversation WHERE origin = ?1 AND child ORDER BY id",
        )?;
        let rows = query.query_map([origin], |row| row.get(0))?;
        let ids: Vec<i64> = rows.collect::<Result<_, _>>()?;
        ids.into_iter().map(|id| self.conversation(id)).collect()
    }

    /// The conversations that have something to tell this one: opened from it, or that its agent wrote to.
    pub(crate) fn reporting(&self, origin: i64) -> Result<Vec<i64>> {
        let mut query = self.db.prepare_cached(
            "SELECT id FROM conversation WHERE origin = ?1 AND child AND report > 0
             UNION SELECT conversation FROM exchange WHERE origin = ?1 AND state > 1 ORDER BY 1",
        )?;
        let rows = query.query_map([origin], |row| row.get(0))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    /// The ones that ended their task or answered: who waits for it, then their own.
    pub(crate) fn ended(&self) -> Result<Vec<(i64, i64)>> {
        let mut query = self.db.prepare_cached(
            "SELECT origin, id FROM conversation
             WHERE origin IS NOT NULL AND child AND report = 1
             UNION SELECT origin, conversation FROM exchange WHERE state = 2 ORDER BY 2",
        )?;
        let rows = query.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub(crate) fn told_origin(&self, id: i64) -> Result<String> {
        Ok(self
            .db
            .prepare_cached("SELECT told_origin FROM conversation WHERE id = ?1")?
            .query_row([id], |row| row.get(0))?)
    }

    pub(crate) fn set_told_origin(&self, id: i64, mark: &str) -> Result<()> {
        self.db.execute(
            "UPDATE conversation SET told_origin = ?2 WHERE id = ?1",
            params![id, mark],
        )?;
        Ok(())
    }

    /// A copy of the conversation, or of what comes before the entry `before`,
    /// that continues the agent session `session`.
    pub(crate) fn duplicate(
        &self,
        id: i64,
        before: Option<i64>,
        title: &str,
        session: Option<&str>,
    ) -> Result<Conversation> {
        let transaction = self.db.unchecked_transaction()?;
        transaction.execute(
            "INSERT INTO conversation
                 (folder, agent, title, renamed, session, updated_at, setup, choices, label, told,
                  told_titles, origin)
             SELECT folder, agent, ?2, 1, ?3, ?4, setup, choices, label,
                 iif(?5 AND told <> '', NULL, told),
                 iif(?5 AND told_titles <> '', NULL, told_titles),
                 coalesce(origin, id)
             FROM conversation WHERE id = ?1",
            params![id, title, session, now(), before.is_some()],
        )?;
        let copy = transaction.last_insert_rowid();
        let before = before.unwrap_or(i64::MAX);
        transaction.execute(
            "INSERT INTO entry (conversation, seq, kind, text, code, tool, created_at, images)
             SELECT ?2, seq, kind, text, code, tool, created_at, images
             FROM entry WHERE conversation = ?1 AND seq < ?3",
            [id, copy, before],
        )?;
        transaction.execute(
            "INSERT INTO snapshot (conversation, seq, folder, tree)
             SELECT ?2, seq, folder, tree FROM snapshot WHERE conversation = ?1 AND seq < ?3",
            [id, copy, before],
        )?;
        transaction.commit()?;
        self.conversation(copy)
    }

    /// Removes the entry `seq` and what follows. The conversation continues the
    /// agent session `session`.
    pub(crate) fn rewind(&self, id: i64, seq: i64, session: Option<&str>) -> Result<()> {
        let transaction = self.db.unchecked_transaction()?;
        for table in ["entry", "snapshot"] {
            transaction.execute(
                &format!("DELETE FROM {table} WHERE conversation = ?1 AND seq >= ?2"),
                [id, seq],
            )?;
        }
        transaction.execute(
            // An agent may name the copy of its session after the original.
            "UPDATE conversation SET session = ?2, progress = NULL,
                 told = iif(told <> '', NULL, told),
                 told_titles = iif(told_titles <> '', NULL, told_titles),
                 renamed = max(renamed, ?2 IS NOT NULL)
             WHERE id = ?1",
            params![id, session],
        )?;
        transaction.commit()?;
        Ok(())
    }

    /// Gives the conversation to another agent, which knows nothing of it yet.
    /// It keeps its title: the new agent would name it after its own beginning.
    pub(crate) fn hand_over(&self, id: i64, agent: &str) -> Result<Conversation> {
        self.db.execute(
            "UPDATE conversation SET agent = ?2, session = NULL, setup = NULL, choices = NULL,
                 told = NULL, told_titles = NULL,
                 renamed = max(renamed, title <> '')
             WHERE id = ?1",
            params![id, agent],
        )?;
        self.conversation(id)
    }

    /// What the most recent conversation with this agent offered and chose.
    pub fn latest_setup(&self, agent: &str) -> Result<(Setup, Choices)> {
        let latest = self
            .db
            .query_row(
                "SELECT id FROM conversation WHERE agent = ?1 AND setup IS NOT NULL AND NOT aside
                 ORDER BY updated_at DESC, id DESC LIMIT 1",
                [agent],
                |row| row.get(0),
            )
            .optional()?;
        let (mut setup, choices) = match latest {
            Some(id) => self.setup(id)?,
            None => Default::default(),
        };
        // It may never have started in a conversation.
        if setup.settings.is_empty() {
            setup = self.offered(agent)?;
        }
        // The models do not depend on the other settings, and there may be new ones since.
        if let Some(now) = self.fresh.get(agent) {
            for setting in setup.settings.iter_mut().filter(|it| it.is_model()) {
                let known = now.iter().find(|it| it.id == setting.id);
                if let Some(known) = known.filter(|it| it.offers(&setting.value)) {
                    setting.options = known.options.clone();
                }
            }
        }
        Ok((setup, choices))
    }

    /// What it offers now, for as long as SEMPER runs.
    pub(crate) fn learn(&mut self, agent: &str, settings: Vec<Setting>) {
        self.fresh.insert(agent.into(), settings);
    }

    /// What it told when it was asked, without a conversation.
    pub(crate) fn offered(&self, agent: &str) -> Result<Setup> {
        let setup: Option<String> = self
            .db
            .query_row(
                "SELECT setup FROM offered WHERE agent = ?1",
                [agent],
                |row| row.get(0),
            )
            .optional()?;
        Ok(serde_json::from_str(&setup.unwrap_or_default()).unwrap_or_default())
    }

    pub fn set_offered(&self, agent: &str, setup: &Setup) -> Result<()> {
        self.db.execute(
            "INSERT OR REPLACE INTO offered VALUES (?1, ?2)",
            params![agent, serde_json::to_string(setup)?],
        )?;
        Ok(())
    }

    /// The mode an agent begins in when nobody chose one, as it told last.
    pub(crate) fn own_mode(&self, agent: &str) -> Result<Option<String>> {
        let settings = self.offered(agent)?.settings;
        let mode = settings.into_iter().find(crate::Setting::is_mode);
        Ok(mode.map(|mode| mode.value))
    }

    pub(crate) fn set_own_mode(&self, agent: &str, value: &str) -> Result<()> {
        let mut setup = self.offered(agent)?;
        match setup.settings.iter_mut().find(|setting| setting.is_mode()) {
            Some(mode) if mode.value != value => mode.value = value.into(),
            _ => return Ok(()),
        }
        self.set_offered(agent, &setup)
    }

    pub fn set_branch(&self, id: i64, branch: Option<&str>) -> Result<()> {
        self.db.execute(
            "UPDATE conversation SET branch = ?2 WHERE id = ?1",
            params![id, branch],
        )?;
        Ok(())
    }

    pub fn setup(&self, id: i64) -> Result<(Setup, Choices)> {
        let (setup, choices): (Option<String>, Option<String>) = self.db.query_row(
            "SELECT setup, choices FROM conversation WHERE id = ?1",
            [id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )?;
        // Only a cache and preferences: an unreadable one is not worth an error.
        let read = |text: Option<String>| text.unwrap_or_default();
        Ok((
            serde_json::from_str(&read(setup)).unwrap_or_default(),
            serde_json::from_str(&read(choices)).unwrap_or_default(),
        ))
    }

    pub fn set_setup(&self, id: i64, setup: &Setup, choices: &Choices) -> Result<()> {
        self.db.execute(
            "UPDATE conversation SET setup = ?2, choices = ?3 WHERE id = ?1",
            params![
                id,
                serde_json::to_string(setup)?,
                serde_json::to_string(choices)?
            ],
        )?;
        Ok(())
    }

    /// Gives the conversations of an agent the models that it has now. What was chosen stays.
    pub(crate) fn renew_models(&self, agent: &str, now: &Setup) -> Result<Vec<(i64, Setup)>> {
        let is_model = |setting: &&crate::Setting| setting.is_model();
        let Some(model) = now.settings.iter().find(is_model) else {
            return Ok(Vec::new());
        };
        let mut changed = Vec::new();
        for conversation in self.conversations()? {
            let id = conversation.id;
            let (mut setup, choices) = self.setup(id)?;
            let mut settings = setup.settings.iter_mut();
            let Some(old) = settings.find(|setting| setting.id == model.id) else {
                continue;
            };
            if conversation.agent != agent || old.options == model.options {
                continue;
            }
            old.options.clone_from(&model.options);
            self.set_setup(id, &setup, &choices)?;
            changed.push((id, setup));
        }
        Ok(changed)
    }

    pub(crate) fn set_copy(
        &self,
        id: i64,
        copy: &SeparateCopy,
        folder: &str,
    ) -> Result<Conversation> {
        self.db.execute(
            "UPDATE conversation SET copy = ?2, folder = ?3 WHERE id = ?1",
            params![id, serde_json::to_string(copy)?, folder],
        )?;
        self.conversation(id)
    }

    pub fn conversation(&self, id: i64) -> Result<Conversation> {
        let mut found = self
            .db
            .prepare_cached(&format!("{CONVERSATION} WHERE id = ?1"))?
            .query_row([id], conversation)
            .optional()?
            .context("this conversation does not exist")?;
        self.complete(&mut found)?;
        Ok(found)
    }

    /// Most recent first.
    pub fn conversations(&self) -> Result<Vec<Conversation>> {
        let query = format!("{CONVERSATION} ORDER BY updated_at DESC, id DESC");
        let mut query = self.db.prepare_cached(&query)?;
        let rows = query.query_map([], conversation)?;
        let mut all = rows.collect::<Result<Vec<_>, _>>()?;
        for found in &mut all {
            self.complete(found)?;
        }
        Ok(all)
    }

    /// What is known by its project, or by the conversation an aside is about.
    fn complete(&self, found: &mut Conversation) -> Result<()> {
        if let Some(origin) = found.origin.filter(|_| found.aside) {
            let origin = self.conversation(origin)?;
            found.folder = origin.folder;
            found.folders = origin.folders;
            found.copy = origin.copy;
            found.loose = origin.loose;
            found.archived = origin.archived;
            // The user may have taken their trust back.
            if let Some(beside) = found
                .beside
                .as_ref()
                .filter(|it| self.is_trusted(it).unwrap_or(false))
            {
                found.folders.push(beside.clone());
                found.folders.extend(self.folders(beside)?);
            }
            return Ok(());
        }
        found.loose = self.is_loose(found.project())?;
        let folders = self.folders(found.project())?;
        found.folders = match &found.copy {
            None => folders,
            // Those it was made with, as long as the project keeps them.
            Some(copy) => {
                let others = copy.folders.iter().skip(1);
                let kept = |from: &str| {
                    let mut folders = folders.iter();
                    folders.any(|folder| folder_key(folder) == folder_key(from))
                };
                let others = others.filter(|folder| kept(&folder.from));
                others.map(|folder| folder.to.clone()).collect()
            }
        };
        Ok(())
    }

    pub fn set_session(&self, id: i64, session: &str) -> Result<()> {
        self.db.execute(
            "UPDATE conversation SET session = ?2 WHERE id = ?1",
            params![id, session],
        )?;
        Ok(())
    }

    pub(crate) fn told(&self, id: i64) -> Result<Option<String>> {
        Ok(self
            .db
            .prepare_cached("SELECT told FROM conversation WHERE id = ?1")?
            .query_row([id], |row| row.get(0))?)
    }

    pub(crate) fn set_told(&self, id: i64, rules: &str) -> Result<()> {
        self.db.execute(
            "UPDATE conversation SET told = ?2 WHERE id = ?1",
            params![id, rules],
        )?;
        Ok(())
    }

    pub(crate) fn told_titles(&self, id: i64) -> Result<Option<String>> {
        Ok(self
            .db
            .prepare_cached("SELECT told_titles FROM conversation WHERE id = ?1")?
            .query_row([id], |row| row.get(0))?)
    }

    pub(crate) fn set_told_titles(&self, id: i64, titles: &str) -> Result<()> {
        self.db.execute(
            "UPDATE conversation SET told_titles = ?2 WHERE id = ?1",
            params![id, titles],
        )?;
        Ok(())
    }

    /// Marks the conversation as just used, naming it if it has no title yet.
    pub fn touch(&self, id: i64, title: &str) -> Result<Conversation> {
        self.db.execute(
            "UPDATE conversation SET updated_at = ?2, archived = 0, title = iif(title = '', ?3, title)
             WHERE id = ?1",
            params![id, now(), title],
        )?;
        let mut used = self.conversation(id)?;
        // What the user wrote is kept just after.
        used.empty = false;
        Ok(used)
    }

    /// Keeps the title the user wrote, if any.
    pub fn set_title(&self, id: i64, title: &str) -> Result<Conversation> {
        self.db.execute(
            "UPDATE conversation SET title = ?2 WHERE id = ?1 AND renamed = 0",
            params![id, title],
        )?;
        self.conversation(id)
    }

    /// The title, if the user or SEMPER wrote it.
    pub(crate) fn own_title(&self, id: i64) -> Result<Option<String>> {
        let query = "SELECT title FROM conversation WHERE id = ?1 AND renamed = 1";
        let title = self.db.query_row(query, [id], |row| row.get(0));
        Ok(title.optional()?)
    }

    pub fn rename(&self, id: i64, title: &str) -> Result<Conversation> {
        self.db.execute(
            "UPDATE conversation SET title = ?2, renamed = 1 WHERE id = ?1",
            params![id, title],
        )?;
        self.conversation(id)
    }

    pub fn archive(&self, id: i64, archived: bool) -> Result<Conversation> {
        self.db.execute(
            "UPDATE conversation SET archived = ?2 WHERE id = ?1",
            params![id, archived],
        )?;
        self.conversation(id)
    }

    pub(crate) fn arrange(&self, id: i64, pinned: bool, group: &str) -> Result<Conversation> {
        self.db.execute(
            "UPDATE conversation SET pinned = ?2, label = ?3 WHERE id = ?1",
            params![id, pinned, group],
        )?;
        self.conversation(id)
    }

    pub fn delete(&self, id: i64) -> Result<()> {
        self.db
            .execute("DELETE FROM conversation WHERE id = ?1", [id])?;
        Ok(())
    }

    /// The messages to send later in a conversation, in their order.
    pub fn later(&self, conversation: i64) -> Result<Vec<Later>> {
        self.read_later("conversation = ?1 ORDER BY at IS NULL, id", conversation)
    }

    /// Those whose time has come, with their conversation.
    pub(crate) fn due(&self, now: i64) -> Result<Vec<Later>> {
        self.read_later("at <= ?1 ORDER BY id", now)
    }

    fn read_later(&self, which: &str, value: i64) -> Result<Vec<Later>> {
        let sql = format!("SELECT id, conversation, message, at FROM later WHERE {which}");
        let rows = self
            .db
            .prepare(&sql)?
            .query_map([value], |row| {
                let message: String = row.get(2)?;
                Ok((row.get(0)?, row.get(1)?, message, row.get(3)?))
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        rows.into_iter()
            .map(|(id, conversation, message, at)| {
                Ok(Later {
                    id,
                    conversation,
                    message: serde_json::from_str(&message)?,
                    at,
                })
            })
            .collect()
    }

    pub(crate) fn add_later(
        &self,
        conversation: i64,
        message: &Outgoing,
        at: Option<i64>,
    ) -> Result<()> {
        self.db.execute(
            "INSERT INTO later (conversation, message, at) VALUES (?1, ?2, ?3)",
            params![conversation, serde_json::to_string(message)?, at],
        )?;
        Ok(())
    }

    /// Keeps what the user sent until it is in the conversation.
    pub(crate) fn keep_unsent(&self, conversation: i64, message: &Outgoing) -> Result<()> {
        self.db.execute(
            "INSERT INTO unsent (conversation, message) VALUES (?1, ?2)",
            params![conversation, serde_json::to_string(message)?],
        )?;
        Ok(())
    }

    /// It is in the conversation now.
    pub(crate) fn forget_unsent(&self, conversation: i64, message: &Outgoing) -> Result<()> {
        self.db.execute(
            "DELETE FROM unsent WHERE id =
               (SELECT id FROM unsent WHERE conversation = ?1 AND message = ?2 ORDER BY id LIMIT 1)",
            params![conversation, serde_json::to_string(message)?],
        )?;
        Ok(())
    }

    /// False when it was no longer there.
    pub(crate) fn remove_later(&self, conversation: i64, id: i64) -> Result<bool> {
        let remove = "DELETE FROM later WHERE conversation = ?1 AND id = ?2";
        Ok(self.db.execute(remove, [conversation, id])? > 0)
    }

    /// Those that wait for a time. False when there was none.
    pub(crate) fn remove_timed(&self, conversation: i64) -> Result<bool> {
        let remove = "DELETE FROM later WHERE conversation = ?1 AND at IS NOT NULL";
        Ok(self.db.execute(remove, [conversation])? > 0)
    }

    /// It stays, until the user sends it.
    pub(crate) fn forget_time(&self, id: i64) -> Result<()> {
        self.db
            .execute("UPDATE later SET at = NULL WHERE id = ?1", [id])?;
        Ok(())
    }

    pub fn progress(&self, id: i64) -> Result<Progress> {
        let progress: Option<String> = self.db.query_row(
            "SELECT progress FROM conversation WHERE id = ?1",
            [id],
            |row| row.get(0),
        )?;
        Ok(serde_json::from_str(&progress.unwrap_or_default()).unwrap_or_default())
    }

    pub fn set_progress(&self, id: i64, progress: &Progress) -> Result<()> {
        self.db.execute(
            "UPDATE conversation SET progress = ?2 WHERE id = ?1",
            params![id, serde_json::to_string(progress)?],
        )?;
        Ok(())
    }

    /// `seller` is its id and its name.
    pub fn spend(
        &self,
        agent: &str,
        seller: Option<(&str, &str)>,
        cost: &Cost,
        at: i64,
    ) -> Result<()> {
        let (seller, name) = seller.unwrap_or_default();
        self.db.execute(
            "INSERT INTO spent VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT DO UPDATE SET amount = amount + excluded.amount, name = excluded.name",
            params![
                agent,
                seller,
                name,
                cost.currency,
                at - at % QUARTER,
                cost.amount
            ],
        )?;
        Ok(())
    }

    /// What was paid since then to each account that was ever paid, under its last name: SQLite reads `name` in the row of `max(at)`.
    pub fn spent(&self, since: i64) -> Result<Vec<Spent>> {
        let mut rows = self.db.prepare(
            "SELECT agent, nullif(seller, ''), nullif(name, ''),
               sum(iif(at >= ?1, amount, 0.0)), currency, max(at)
             FROM spent GROUP BY agent, seller, currency ORDER BY agent, seller, currency",
        )?;
        let spent = rows.query_map([since], |row| {
            Ok(Spent {
                agent: row.get(0)?,
                seller: row.get(1)?,
                name: row.get(2)?,
                amount: row.get(3)?,
                currency: row.get(4)?,
            })
        })?;
        Ok(spent.collect::<rusqlite::Result<_>>()?)
    }

    pub fn set_limits(&self, agent: &str, limits: &[Limit]) -> Result<()> {
        self.db.execute(
            "INSERT OR REPLACE INTO quota VALUES (?1, ?2)",
            params![agent, serde_json::to_string(limits)?],
        )?;
        Ok(())
    }

    pub fn limits(&self) -> Result<BTreeMap<String, Vec<Limit>>> {
        let mut rows = self.db.prepare("SELECT agent, value FROM quota")?;
        let limits = rows.query_map([], |row| {
            let value: String = row.get(1)?;
            Ok((
                row.get(0)?,
                serde_json::from_str(&value).unwrap_or_default(),
            ))
        })?;
        Ok(limits.collect::<rusqlite::Result<_>>()?)
    }

    /// Conversations whose title or messages contain `words`, most recent
    /// first, whatever the case and the accents.
    pub fn search(&self, words: &str) -> Result<Vec<Found>> {
        let words: Vec<char> = words.trim().chars().map(fold).collect();
        if words.is_empty() {
            return Ok(Vec::new());
        }
        let mut messages = self.db.prepare_cached(
            "SELECT text, seq FROM entry WHERE conversation = ?1 AND kind IN ('user', 'assistant')
             ORDER BY seq DESC",
        )?;
        let mut found = Vec::new();
        for Conversation { id, title, .. } in self.conversations()? {
            if excerpt(&title, &words).is_some() {
                found.push(Found {
                    conversation: id,
                    seq: None,
                    excerpt: String::new(),
                });
                continue;
            }
            let mut rows = messages.query([id])?;
            while let Some(row) = rows.next()? {
                if let Some(excerpt) = excerpt(row.get_ref(0)?.as_str()?, &words) {
                    found.push(Found {
                        conversation: id,
                        seq: Some(row.get(1)?),
                        excerpt,
                    });
                    break;
                }
            }
        }
        Ok(found)
    }

    /// `folder` is empty for the one where the agent starts.
    pub fn add_snapshot(&self, id: i64, seq: i64, folder: &str, tree: &str) -> Result<()> {
        self.db.execute(
            "INSERT OR REPLACE INTO snapshot VALUES (?1, ?2, ?3, ?4)",
            params![id, seq, folder_key(folder), tree],
        )?;
        Ok(())
    }

    /// The latest message with a saved state.
    pub(crate) fn latest_state(&self, id: i64) -> Result<Option<i64>> {
        let query = "SELECT max(seq) FROM snapshot WHERE conversation = ?1";
        Ok(self.db.query_row(query, [id], |row| row.get(0))?)
    }

    /// The first state of each folder since the message `seq`, by `folder_key`:
    /// the message, and the tree. A folder may have been added later than it.
    pub(crate) fn states(&self, id: i64, seq: i64) -> Result<HashMap<String, (i64, String)>> {
        let mut query = self.db.prepare_cached(
            "SELECT folder, min(seq), tree FROM snapshot
             WHERE conversation = ?1 AND seq >= ?2 GROUP BY folder",
        )?;
        let rows = query.query_map([id, seq], |row| {
            Ok((row.get(0)?, (row.get(1)?, row.get(2)?)))
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn entries(&self, id: i64) -> Result<Vec<Entry>> {
        let mut query = self.db.prepare_cached(
            "SELECT seq, kind, text, code, tool, images, created_at FROM entry WHERE conversation = ?1 ORDER BY seq",
        )?;
        let rows = query.query_map([id], |row| {
            Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, Option<String>>(3)?,
                row.get::<_, Option<String>>(4)?,
                row.get::<_, Option<String>>(5)?,
                row.get::<_, i64>(6)?,
            ))
        })?;
        rows.map(|row| {
            let (seq, kind, text, code, tool, images, at) = row?;
            Ok(Entry {
                seq,
                at: (at > 0).then_some(at),
                kind: serde_json::from_value(kind.into())?,
                text,
                code,
                tool: tool.map(|tool| serde_json::from_str(&tool)).transpose()?,
                images: match images {
                    Some(images) => serde_json::from_str(&images)?,
                    None => Vec::new(),
                },
            })
        })
        .collect()
    }

    /// How the last answer ended. Reads only what was said since the last message.
    pub fn outcome(&self, id: i64) -> Result<Outcome> {
        let mut query = self.db.prepare_cached(
            "SELECT kind, text, code, created_at FROM entry WHERE conversation = ?1 ORDER BY seq DESC",
        )?;
        let mut rows = query.query([id])?;
        let mut outcome = Outcome::default();
        while let Some(row) = rows.next()? {
            let kind: String = row.get(0)?;
            if kind == "user" {
                break;
            }
            outcome.at.get_or_insert(row.get(3)?);
            match kind.as_str() {
                "assistant" if outcome.said.is_empty() => {
                    outcome.said = row.get_ref(1)?.as_str()?.chars().take(SAID).collect();
                }
                "changes" if outcome.files == 0 => {
                    let changes: TurnChanges = serde_json::from_str(row.get_ref(1)?.as_str()?)?;
                    outcome.files = changes.files.len() + changes.more;
                    if changes.more == 0 {
                        outcome.added = changes.files.iter().map(|file| file.added).sum();
                        outcome.removed = changes.files.iter().map(|file| file.removed).sum();
                    }
                }
                "notice" if outcome.said.is_empty() && outcome.halt.is_none() => {
                    let code: Option<String> = row.get(2)?;
                    let ends = ["failed", "quota", "ended", "stopped"];
                    if let Some(code) = code.filter(|code| ends.contains(&code.as_str())) {
                        outcome.halt = Some((code, row.get(1)?));
                    }
                }
                _ => {}
            }
        }
        Ok(outcome)
    }

    pub(crate) fn diagram(&self, id: i64, seq: i64) -> Result<String> {
        Ok(self
            .db
            .prepare_cached(
                "SELECT text FROM entry WHERE conversation = ?1 AND seq = ?2 AND kind = 'diagram'",
            )?
            .query_row([id, seq], |row| row.get(0))?)
    }

    pub fn add(
        &self,
        id: i64,
        kind: EntryKind,
        text: &str,
        code: Option<&str>,
        tool: Option<Tool>,
        images: Vec<Image>,
    ) -> Result<Entry> {
        let kind_name = serde_json::to_value(kind)?;
        let at = now();
        let seq = self
            .db
            .prepare_cached(
                "INSERT INTO entry (conversation, seq, kind, text, code, tool, created_at, images)
                 SELECT ?1, coalesce(max(seq), 0) + 1, ?2, ?3, ?4, ?5, ?6, ?7
                 FROM entry WHERE conversation = ?1
                 RETURNING seq",
            )?
            .query_row(
                params![
                    id,
                    kind_name.as_str(),
                    text,
                    code,
                    tool.as_ref().map(serde_json::to_string).transpose()?,
                    at,
                    (!images.is_empty())
                        .then(|| serde_json::to_string(&images))
                        .transpose()?
                ],
                |row| row.get(0),
            )?;
        Ok(Entry {
            seq,
            at: Some(at),
            kind,
            text: text.into(),
            code: code.map(Into::into),
            tool,
            images,
        })
    }

    pub fn append(&self, id: i64, seq: i64, text: &str) -> Result<()> {
        self.db
            .prepare_cached(
                "UPDATE entry SET text = text || ?3 WHERE conversation = ?1 AND seq = ?2",
            )?
            .execute(params![id, seq, text])?;
        Ok(())
    }

    /// The entry that shows this version of an artifact shows another one. None: there is none.
    pub fn show_instead(
        &self,
        id: i64,
        artifact: i64,
        old: i64,
        text: &str,
    ) -> Result<Option<i64>> {
        Ok(self
            .db
            .prepare_cached(
                "UPDATE entry SET text = ?4 WHERE conversation = ?1 AND seq =
                 (SELECT max(seq) FROM entry WHERE conversation = ?1 AND kind = 'artifact'
                  AND json_extract(text, '$.artifact') = ?2 AND json_extract(text, '$.version') = ?3)
                 RETURNING seq",
            )?
            .query_row(params![id, artifact, old, text], |row| row.get(0))
            .optional()?)
    }

    pub fn set_tool(&self, id: i64, seq: i64, tool: &Tool) -> Result<()> {
        self.db
            .prepare_cached("UPDATE entry SET tool = ?3 WHERE conversation = ?1 AND seq = ?2")?
            .execute(params![id, seq, serde_json::to_string(tool)?])?;
        Ok(())
    }

    /// Marks unfinished actions as interrupted, in one conversation or in all.
    pub fn close_tools(&self, id: Option<i64>) -> Result<()> {
        match id {
            Some(id) => self
                .db
                .execute(&format!("{CLOSE_ALL} AND conversation = ?1"), [id])?,
            None => self.db.execute(CLOSE_ALL, [])?,
        };
        Ok(())
    }
}

/// With the words of the index `entry_open`, or it is not used.
const CLOSE_ALL: &str = "UPDATE entry SET tool = json_set(tool, '$.status', 'interrupted')
WHERE kind = 'tool' AND json_extract(tool, '$.status') NOT IN ('completed', 'failed', 'interrupted')";

fn conversation(row: &Row) -> rusqlite::Result<Conversation> {
    Ok(Conversation {
        id: row.get(0)?,
        folder: row.get(1)?,
        agent: row.get(2)?,
        title: row.get(3)?,
        updated_at: row.get(4)?,
        session: row.get(5)?,
        archived: row.get(6)?,
        // Known by the project: see `Store::complete`.
        loose: false,
        folders: Vec::new(),
        copy: match row.get::<_, Option<String>>(7)? {
            Some(copy) => Some(serde_json::from_str(&copy).map_err(|error| {
                rusqlite::Error::FromSqlConversionFailure(7, Type::Text, error.into())
            })?),
            None => None,
        },
        pinned: row.get(8)?,
        group: row.get(9)?,
        model: row.get(10)?,
        origin: row.get(11)?,
        aside: row.get(12)?,
        empty: row.get(13)?,
        branch: row.get(14)?,
        child: row.get(15)?,
        explains: row.get(16)?,
        beside: row.get(17)?,
    })
}

fn fold(letter: char) -> char {
    match letter.to_lowercase().next().unwrap_or(letter) {
        'à' | 'á' | 'â' | 'ã' | 'ä' | 'å' => 'a',
        'ç' => 'c',
        'è' | 'é' | 'ê' | 'ë' => 'e',
        'ì' | 'í' | 'î' | 'ï' => 'i',
        'ñ' => 'n',
        'ò' | 'ó' | 'ô' | 'õ' | 'ö' => 'o',
        'ù' | 'ú' | 'û' | 'ü' => 'u',
        'ý' | 'ÿ' => 'y',
        '’' => '\'',
        other => other,
    }
}

/// The words around the first match, on one line. `words` must be folded.
fn excerpt(text: &str, words: &[char]) -> Option<String> {
    const BEFORE: usize = 24;
    const LENGTH: usize = 120;
    let folded: Vec<char> = text.chars().map(fold).collect();
    let at = folded.windows(words.len()).position(|part| part == words)?;
    // Starts on a whole word when there is one before the match.
    let near = at.saturating_sub(BEFORE);
    let start = match folded[near..at].iter().position(|c| c.is_whitespace()) {
        Some(space) if near > 0 => near + space + 1,
        _ => near,
    };
    let piece: String = text.chars().skip(start).take(LENGTH).collect();
    let line = piece.split_whitespace().collect::<Vec<_>>().join(" ");
    Some(if start > 0 {
        format!("…{line}")
    } else {
        line
    })
}

/// Windows paths are case-insensitive.
pub(crate) fn folder_key(folder: &str) -> String {
    folder.trim_end_matches(['\\', '/']).to_lowercase()
}

/// Whether `path` is `folder`, or inside. Both as `folder_key` gives them.
pub(crate) fn is_within(path: &str, folder: &str) -> bool {
    let rest = path.strip_prefix(folder);
    rest.is_some_and(|rest| rest.is_empty() || rest.starts_with(['\\', '/']))
}

pub(crate) fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_millis() as i64)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_outcome_is_of_the_last_answer_only() {
        let store = Store::open(Path::new(":memory:")).unwrap();
        let id = store.create("C:/a", "x").unwrap().id;
        let add = |kind, text: &str, code| {
            store.add(id, kind, text, code, None, Vec::new()).unwrap();
        };
        let changes = r#"{"message":1,"more":0,"files":[
            {"path":"a","kind":"modified","added":3,"removed":1},
            {"path":"b","kind":"added","added":2,"removed":0}]}"#;
        assert_eq!(store.outcome(id).unwrap(), Outcome::default());
        add(EntryKind::User, "one", None);
        add(EntryKind::Assistant, "first", None);
        add(EntryKind::Assistant, "done", None);
        add(EntryKind::Changes, changes, None);
        let outcome = store.outcome(id).unwrap();
        assert_eq!((outcome.said.as_str(), outcome.halt), ("done", None));
        assert_eq!((outcome.files, outcome.added, outcome.removed), (2, 5, 1));
        add(EntryKind::User, "two", None);
        add(EntryKind::Assistant, "I begin", None);
        add(EntryKind::Notice, "no", Some("failed"));
        let outcome = store.outcome(id).unwrap();
        assert_eq!(outcome.halt, Some(("failed".into(), "no".into())));
        assert_eq!(outcome.files, 0);
    }

    #[test]
    fn what_was_paid_is_told_by_account_and_by_day() {
        let store = Store::open(Path::new(":memory:")).unwrap();
        let day = 96 * QUARTER;
        let pay = |seller, amount, at| {
            let currency = "USD".into();
            let cost = Cost { amount, currency };
            store.spend("a", seller, &cost, at).unwrap();
        };
        pay(None, 1.0, day - 1);
        pay(None, 0.25, day);
        pay(None, 0.5, day + 9);
        pay(Some(("x", "X Shop")), 2.0, day);
        let since = |at| {
            let spent = store.spent(at).unwrap();
            assert_eq!(
                (&spent[0].seller, spent[1].name.as_deref()),
                (&None, Some("X Shop"))
            );
            (spent[0].amount, spent[1].amount)
        };
        assert_eq!(since(0), (1.75, 2.0));
        assert_eq!(since(day), (0.75, 2.0));
        assert_eq!(since(2 * day), (0.0, 0.0));
        // The seller took another name, sooner in the alphabet.
        pay(Some(("x", "New")), 1.0, 2 * day);
        let spent = store.spent(0).unwrap();
        assert_eq!(
            (spent[1].name.as_deref(), spent[1].amount),
            (Some("New"), 3.0)
        );
    }

    #[test]
    fn an_older_database_keeps_its_conversations() {
        let path = std::env::temp_dir().join(format!("semper-older-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let db = Connection::open(&path).unwrap();
        db.execute_batch(SCHEMA).unwrap();
        db.execute_batch(
            "INSERT INTO conversation (folder, agent, updated_at) VALUES ('C:/x', 'a', 1);
             INSERT INTO entry (conversation, seq, kind, text, created_at)
             VALUES (1, 1, 'user', 'hello', 1);
             INSERT INTO entry (conversation, seq, kind, tool, created_at)
             VALUES (1, 2, 'tool', '{\"title\":\"t\",\"status\":\"pending\"}', 1);",
        )
        .unwrap();
        drop(db);
        let store = Store::open(&path).unwrap();
        let status = "SELECT json_extract(tool, '$.status') FROM entry WHERE seq = 2";
        let status: String = store.db.query_row(status, [], |row| row.get(0)).unwrap();
        assert_eq!(status, "interrupted");
        assert_eq!(
            store
                .db
                .query_row("SELECT text FROM entry", [], |row| row.get::<_, String>(0)),
            Ok("hello".into())
        );
        let plan = format!("EXPLAIN QUERY PLAN {CLOSE_ALL}");
        let plan: String = store.db.query_row(&plan, [], |row| row.get(3)).unwrap();
        assert!(plan.contains("entry_open"), "{plan}");
        assert_eq!(store.setup(1).unwrap(), Default::default());
        let model = |store: &Store| store.conversation(1).unwrap().model;
        assert_eq!(model(&store), None);
        let set = "UPDATE conversation SET setup = ?1 WHERE id = 1";
        let known =
            r#"{"settings":[{"category":"mode","value":"a"},{"category":"model","value":"m/x"}]}"#;
        store.db.execute(set, [known]).unwrap();
        assert_eq!(model(&store).as_deref(), Some("m/x"));
        store.db.execute(set, ["not JSON"]).unwrap();
        assert_eq!(model(&store), None);
        // One that was never public, and one from later.
        for version in [30, 99] {
            store
                .db
                .pragma_update(None, "user_version", version)
                .unwrap();
            assert!(Store::open(&path).is_err(), "{version}");
        }
        drop(store);
        std::fs::remove_file(&path).unwrap();
    }

    #[test]
    fn a_search_tells_which_message_said_it_last() {
        let store = Store::open(Path::new(":memory:")).unwrap();
        let id = store.create("a", "one").unwrap().id;
        let say = |text| {
            let said = store.add(id, EntryKind::Assistant, text, None, None, Vec::new());
            said.unwrap().seq
        };
        say("un modèle");
        let last = say("un autre modèle");
        say("rien");
        let found = store.search("MODELE").unwrap();
        assert_eq!((found.len(), found[0].seq), (1, Some(last)));
    }

    #[test]
    fn search_ignores_case_and_accents() {
        let words: Vec<char> = "MODELE".chars().map(fold).collect();
        let text = "Avant de continuer, choisis un autre\nmodèle pour cette tâche";
        assert_eq!(
            excerpt(text, &words).unwrap(),
            "…choisis un autre modèle pour cette tâche"
        );
        assert_eq!(excerpt("Le Modèle", &words).unwrap(), "Le Modèle");
        assert_eq!(excerpt("mode", &words), None);
    }

    #[test]
    fn what_was_sent_and_not_said_waits_after_a_crash() {
        let path = std::env::temp_dir().join(format!("semper-unsent-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let store = Store::open(&path).unwrap();
        let id = store.create("C:/a", "x").unwrap().id;
        for text in ["one", "two", "one"] {
            store.keep_unsent(id, &text.into()).unwrap();
        }
        store.forget_unsent(id, &"one".into()).unwrap();
        assert!(store.later(id).unwrap().is_empty());
        drop(store);
        for _ in 0..2 {
            let store = Store::open(&path).unwrap();
            let later = store.later(id).unwrap().into_iter();
            let later: Vec<_> = later.map(|one| (one.message.text, one.at)).collect();
            assert_eq!(later, [("two".into(), None), ("one".into(), None)]);
        }
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn a_session_that_another_agent_uses_is_not_erased() {
        let store = Store::open(Path::new(":memory:")).unwrap();
        // One program connected twice has the same sessions.
        let one = store.create("C:/a", "x").unwrap().id;
        let two = store.create("C:/a", "y").unwrap().id;
        for id in [one, two] {
            store.set_session(id, "s").unwrap();
        }
        store.delete(two).unwrap();
        assert!(store.to_erase().unwrap().is_empty());
        store.delete(one).unwrap();
        assert_eq!(store.to_erase().unwrap().len(), 2);
    }
}
