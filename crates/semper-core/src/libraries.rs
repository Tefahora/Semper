//! What the pages of agents may load from the Internet: libraries, styles, fonts
//! and data files, from a few public sites that only give away published files.
//! SEMPER downloads them itself and keeps them, so that a page never reaches the
//! network, and works again without it.

use std::{
    ffi::c_void,
    path::PathBuf,
    sync::{Arc, Mutex, MutexGuard},
};

use anyhow::{Context, Result, bail};
use rusqlite::{OptionalExtension, params};
use windows::{
    Win32::Networking::WinHttp::*,
    core::{HSTRING, PCWSTR, w},
};

use crate::store::{Store, now};

/// Each host, and what its addresses must begin with.
const SITES: &[(&str, &str)] = &[
    ("cdn.jsdelivr.net", "/npm/"),
    ("cdnjs.cloudflare.com", "/ajax/libs/"),
    ("unpkg.com", "/"),
    ("esm.sh", "/"),
    ("cdn.plot.ly", "/"),
    ("cdn.tailwindcss.com", "/"),
    ("code.jquery.com", "/"),
    ("fonts.googleapis.com", "/"),
    ("fonts.gstatic.com", "/"),
];
/// The web view gives us every address that begins with this.
const OURS: &str = "http://artifact.";
const LONGEST: usize = 2000;
const LARGEST: usize = 20 * 1024 * 1024;
/// All of them together. Those that were not used for the longest time go first.
const KEPT: i64 = 300 * 1024 * 1024;
const REDIRECTIONS: usize = 5;
const WAIT_MS: i32 = 15_000;
/// Some of these sites choose a file by the browser.
const BROWSER: PCWSTR = w!(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36"
);

pub(crate) struct Library {
    pub mime: String,
    pub bytes: Vec<u8>,
}

pub(crate) struct Libraries {
    folder: PathBuf,
    store: Arc<Mutex<Store>>,
}

/// The sites, as sources of a content security policy: their real addresses, or
/// those that come to us.
pub(crate) fn sources(ours: bool) -> String {
    let start = if ours { OURS } else { "https://" };
    let sites: Vec<String> = SITES
        .iter()
        .map(|(host, _)| format!("{start}{host}"))
        .collect();
    sites.join(" ")
}

pub(crate) fn names() -> String {
    let names: Vec<String> = SITES
        .iter()
        .map(|(host, start)| format!("{host}{}", start.trim_end_matches('/')))
        .collect();
    names.join(", ")
}

/// The same text, asking us instead of the sites.
pub(crate) fn redirected(text: &str) -> String {
    // An address may be the host alone.
    let ends = ['/', '"', '\'', '`'];
    let pairs = SITES
        .iter()
        .flat_map(|(host, _)| ends.map(|end| (host, end)));
    pairs.fold(text.to_string(), |text, (host, end)| {
        text.replace(
            &format!("https://{host}{end}"),
            &format!("{OURS}{host}{end}"),
        )
    })
}

/// The host and the rest of an address that a page may use.
fn allowed(address: &str) -> Option<(&str, &str)> {
    let (host, _) = address.strip_prefix("https://")?.split_once('/')?;
    let path = &address["https://".len() + host.len()..];
    let site = SITES.iter().find(|(name, _)| *name == host)?;
    let plain = path
        .bytes()
        .all(|byte| byte.is_ascii_graphic() && byte != b'\\');
    // `/gh/` gives any file of any repository, and `..` could lead there.
    let elsewhere = path.starts_with("/gh/") || path.contains("/..");
    (path.starts_with(site.1) && plain && !elsewhere && address.len() <= LONGEST)
        .then_some((host, path))
}

/// Every web address in a page that loads something, in its order.
pub(crate) fn addresses(page: &str) -> Vec<&str> {
    let mut found = Vec::new();
    for (at, _) in page.match_indices("http") {
        let before = page[..at].trim_end_matches(['"', '\'', '`', ' ']);
        let loads = ["src=", "url(", "from", "import", "import(", "fetch(", "json(", "csv("]
            .iter()
            .any(|start| before.ends_with(start))
            // An import map, or a style sheet.
            || before.ends_with(':') && page[..at].contains("importmap")
            || before.ends_with("href=")
                && before.rfind('<').is_some_and(|tag| before[tag..].starts_with("<link"));
        let end = page[at..]
            .find(['"', '\'', '`', ')', '<', '>', ' ', '\n'])
            .map_or(page.len(), |size| at + size);
        let address = &page[at..end];
        if loads && address.contains("://") && !found.contains(&address) {
            found.push(address);
        }
    }
    found
}

/// Whether the page can get it. The start of others, in an import map, is one.
pub(crate) fn is_allowed(address: &str) -> bool {
    let bare = SITES
        .iter()
        .any(|(host, _)| address.strip_prefix("https://") == Some(host));
    bare || allowed(address).is_some()
}

impl Libraries {
    pub(crate) fn new(folder: PathBuf, store: Arc<Mutex<Store>>) -> Self {
        Self { folder, store }
    }

    fn store(&self) -> MutexGuard<'_, Store> {
        self.store
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// From this computer if it is there, else from the Internet.
    pub(crate) fn get(&self, address: &str) -> Result<Library> {
        if allowed(address).is_none() {
            bail!("not a site for libraries");
        }
        if let Some(kept) = self.kept(address)? {
            return Ok(kept);
        }
        let library = download(address)?;
        self.keep(address, &library)?;
        Ok(library)
    }

    fn kept(&self, address: &str) -> Result<Option<Library>> {
        let found: Option<(i64, String)> = self
            .store()
            .db
            .prepare_cached(
                "UPDATE library SET used_at = ?2 WHERE address = ?1 RETURNING id, mime",
            )?
            .query_row(params![address, now()], |row| {
                Ok((row.get(0)?, row.get(1)?))
            })
            .optional()?;
        // A file that is gone is downloaded again.
        Ok(found.and_then(|(id, mime)| {
            let bytes = std::fs::read(self.folder.join(id.to_string())).ok()?;
            Some(Library { mime, bytes })
        }))
    }

    fn keep(&self, address: &str, library: &Library) -> Result<()> {
        std::fs::create_dir_all(&self.folder)?;
        let mut store = self.store();
        let transaction = store.db.transaction()?;
        let id: i64 = transaction.query_row(
            "INSERT INTO library (address, mime, size, used_at) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT (address) DO UPDATE SET mime = ?2, size = ?3, used_at = ?4
             RETURNING id",
            params![address, library.mime, library.bytes.len() as i64, now()],
            |row| row.get(0),
        )?;
        std::fs::write(self.folder.join(id.to_string()), &library.bytes)?;
        let old: Vec<i64> = transaction
            .prepare(
                "SELECT id FROM (SELECT id, sum(size) OVER (ORDER BY used_at DESC, id DESC) AS total
                 FROM library) WHERE total > ?1",
            )?
            .query_map([KEPT], |row| row.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        for id in &old {
            transaction.execute("DELETE FROM library WHERE id = ?1", [id])?;
        }
        transaction.commit()?;
        for id in old {
            let _ = std::fs::remove_file(self.folder.join(id.to_string()));
        }
        Ok(())
    }
}

fn download(address: &str) -> Result<Library> {
    let mut address = address.to_string();
    for _ in 0..=REDIRECTIONS {
        let (host, path) = allowed(&address).context("it leads to another site")?;
        match request(host, path)? {
            Reply::File(library) => return Ok(library),
            Reply::Elsewhere(place) if place.starts_with('/') && !place.starts_with("//") => {
                address = format!("https://{host}{place}");
            }
            Reply::Elsewhere(place) => address = place,
        }
    }
    bail!("too many redirections")
}

enum Reply {
    File(Library),
    Elsewhere(String),
}

/// Closed when dropped.
struct Handle(*mut c_void);

impl Handle {
    fn new(raw: *mut c_void) -> Result<Self> {
        if raw.is_null() {
            return Err(windows::core::Error::from_thread().into());
        }
        Ok(Self(raw))
    }

    fn set(&self, option: u32, value: u32) -> Result<()> {
        // SAFETY: the handle is open, and Windows copies the value.
        Ok(unsafe { WinHttpSetOption(Some(self.0), option, Some(&value.to_ne_bytes())) }?)
    }

    fn header(&self, which: u32) -> Option<String> {
        let mut text = vec![0u16; LONGEST + 1];
        let mut size = (text.len() * 2) as u32;
        // SAFETY: Windows writes `size` bytes at most, then says how many it wrote.
        unsafe {
            WinHttpQueryHeaders(
                self.0,
                which,
                PCWSTR::null(),
                Some(text.as_mut_ptr().cast()),
                &mut size,
                std::ptr::null_mut(),
            )
        }
        .ok()?;
        String::from_utf16(&text[..size as usize / 2]).ok()
    }
}

impl Drop for Handle {
    fn drop(&mut self) {
        // SAFETY: opened by us, closed once.
        let _ = unsafe { WinHttpCloseHandle(self.0) };
    }
}

/// With the client of Windows: its certificates, and the proxy of the user.
fn request(host: &str, path: &str) -> Result<Reply> {
    // SAFETY: every text lives until its call returns, and a handle is dropped
    // before the one it comes from.
    let session = Handle::new(unsafe {
        WinHttpOpen(
            BROWSER,
            WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
            PCWSTR::null(),
            PCWSTR::null(),
            0,
        )
    })?;
    // SAFETY: as above.
    unsafe { WinHttpSetTimeouts(session.0, WAIT_MS, WAIT_MS, WAIT_MS, WAIT_MS) }?;
    // SAFETY: as above.
    let connection =
        Handle::new(unsafe { WinHttpConnect(session.0, &HSTRING::from(host), 443, 0) })?;
    // SAFETY: as above.
    let request = Handle::new(unsafe {
        WinHttpOpenRequest(
            connection.0,
            w!("GET"),
            &HSTRING::from(path),
            PCWSTR::null(),
            PCWSTR::null(),
            std::ptr::null(),
            WINHTTP_FLAG_SECURE,
        )
    })?;
    // We follow redirections ourselves, to know where they lead.
    request.set(
        WINHTTP_OPTION_DISABLE_FEATURE,
        WINHTTP_DISABLE_REDIRECTS | WINHTTP_DISABLE_COOKIES | WINHTTP_DISABLE_AUTHENTICATION,
    )?;
    request.set(
        WINHTTP_OPTION_DECOMPRESSION,
        WINHTTP_DECOMPRESSION_FLAG_GZIP | WINHTTP_DECOMPRESSION_FLAG_DEFLATE,
    )?;
    // SAFETY: as above, and nothing is sent with the request.
    unsafe {
        WinHttpSendRequest(request.0, None, None, 0, 0, 0)?;
        WinHttpReceiveResponse(request.0, std::ptr::null_mut())?;
    }
    let status = request
        .header(WINHTTP_QUERY_STATUS_CODE)
        .unwrap_or_default();
    match status.as_str() {
        "200" => {}
        "301" | "302" | "303" | "307" | "308" => {
            let place = request.header(WINHTTP_QUERY_LOCATION);
            return Ok(Reply::Elsewhere(place.context("a redirection to nowhere")?));
        }
        _ => bail!("the site answers {status}"),
    }
    let mime = request
        .header(WINHTTP_QUERY_CONTENT_TYPE)
        .unwrap_or_default();
    let mut bytes = Vec::new();
    let mut part = vec![0u8; 64 * 1024];
    loop {
        let mut read = 0;
        // SAFETY: Windows writes `part.len()` bytes at most.
        unsafe {
            WinHttpReadData(
                request.0,
                part.as_mut_ptr().cast(),
                part.len() as u32,
                &mut read,
            )
        }?;
        if read == 0 {
            return Ok(Reply::File(Library { mime, bytes }));
        }
        bytes.extend_from_slice(&part[..read as usize]);
        if bytes.len() > LARGEST {
            bail!("too large");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_published_files_of_known_sites() {
        for good in [
            "https://cdn.jsdelivr.net/npm/chart.js@4",
            "https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap",
            "https://esm.sh/react@19",
        ] {
            assert!(is_allowed(good), "{good}");
        }
        for bad in [
            "http://unpkg.com/a",
            "https://unpkg.com.evil.example/a",
            "https://evil.example/https://unpkg.com/a",
            "https://user@unpkg.com/a",
            "https://unpkg.com:8443/a",
            "https://cdn.jsdelivr.net/gh/a/b",
            "https://cdn.jsdelivr.net/npm/../gh/a/b",
            "https://esm.sh/gh/a/b",
            "https://unpkg.com/a b",
            "https://unpkg.com/\r\nHost: a",
        ] {
            assert!(!is_allowed(bad), "{bad}");
        }
        let page = r#"<script src="https://unpkg.com/a"></script><a href="https://b.c/">b</a>
            <link rel=stylesheet href='https://b.c/d.css'><script>import x from "https://esm.sh/x";
            fetch(`https://b.c/e`)</script>"#;
        let found = addresses(page);
        assert_eq!(
            found,
            [
                "https://unpkg.com/a",
                "https://b.c/d.css",
                "https://esm.sh/x",
                "https://b.c/e"
            ]
        );
        let page = redirected(page);
        assert!(page.contains("\"http://artifact.unpkg.com/a\"") && page.contains("https://b.c/e"));
        assert_eq!(redirected("'https://esm.sh'"), "'http://artifact.esm.sh'");
    }

    #[test]
    fn a_library_is_kept_until_others_need_the_room() {
        let folder = std::env::temp_dir().join(format!("semper-libraries-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        std::fs::create_dir_all(&folder).unwrap();
        let store = Arc::new(Mutex::new(Store::open(&folder.join("db")).unwrap()));
        let libraries = Libraries::new(folder.join("kept"), store.clone());
        let library = |text: &str| Library {
            mime: "text/javascript".into(),
            bytes: text.into(),
        };
        let (a, b) = ("https://unpkg.com/a", "https://unpkg.com/b");
        libraries.keep(a, &library("1")).unwrap();
        libraries.keep(a, &library("2")).unwrap();
        assert_eq!(libraries.get(a).unwrap().bytes, b"2");
        let db = |change: &str| store.lock().unwrap().db.execute(change, []).unwrap();
        db("UPDATE library SET size = 400000000, used_at = 1");
        libraries.keep(b, &library("3")).unwrap();
        assert!(libraries.kept(a).unwrap().is_none());
        assert_eq!(libraries.get(b).unwrap().bytes, b"3");
        assert_eq!(std::fs::read_dir(folder.join("kept")).unwrap().count(), 1);
        drop((libraries, store));
        let _ = std::fs::remove_dir_all(&folder);
    }
}
