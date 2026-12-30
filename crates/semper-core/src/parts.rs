//! The images of a project that a page of an agent shows. The page names them by their path, as any page does. Each
//! version keeps its own copies: it stays whole when the project changes, and nothing else of the project is served.

use std::{
    collections::{BTreeMap, BTreeSet},
    hash::{DefaultHasher, Hash, Hasher},
    ops::Range,
    path::{Path, PathBuf},
};

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};

use crate::files::{is_inside, local_path};

const EXTENSIONS: [&str; 6] = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"];
const MOST: usize = 60;
const MOST_BYTES: u64 = 40 * 1024 * 1024;
const LONGEST: usize = 400;

/// By the path that the page writes: the name of the copy.
pub(crate) type Parts = BTreeMap<String, String>;

/// The images of a version. Its list keeps what the next one needs.
#[derive(Default, Serialize, Deserialize)]
pub(crate) struct Found {
    pub parts: Parts,
    /// The folder of the file that the page came from: its paths begin there.
    pub beside: Option<PathBuf>,
    /// Copies to write, by their name.
    #[serde(skip)]
    pub fresh: BTreeMap<String, Vec<u8>>,
    /// What the page loads and will not get, with the reason.
    #[serde(skip)]
    pub missing: Vec<String>,
}

/// Where a page may write the path of an image.
struct Place {
    /// All that is between the quotes, and only its last word: `srcset` has several.
    whole: Range<usize>,
    word: Range<usize>,
    /// It is surely loaded, and not just named.
    loads: bool,
}

/// The words that the reader of a page sees: a path there is only named.
fn words(page: &str, lower: &str) -> Vec<Range<usize>> {
    let bytes = page.as_bytes();
    let from = |at: usize, end: &str| lower[at..].find(end).map_or(page.len(), |found| at + found);
    let (mut found, mut at) = (Vec::new(), 0);
    while at < page.len() {
        let mut open = from(at, "<");
        while matches!(bytes.get(open + 1), Some(next) if !next.is_ascii_alphabetic() && !b"/!".contains(next))
        {
            open = from(open + 1, "<");
        }
        found.push(at..open);
        let rest = &lower[open..];
        if rest.starts_with("<!--") {
            at = from(open, "-->");
            continue;
        }
        at = open;
        let mut value = false;
        while at < page.len() && bytes[at] != b'>' {
            let quote = bytes[at];
            if value && (quote == b'"' || quote == b'\'') {
                let end = bytes[at + 1..].iter().position(|byte| *byte == quote);
                at = end.map_or(page.len(), |end| at + 1 + end);
            }
            value = bytes
                .get(at)
                .is_some_and(|byte| *byte == b'=' || value && *byte == b' ');
            at += 1;
        }
        at = (at + 1).min(page.len());
        for (tag, end) in [("<script", "</script"), ("<style", "</style")] {
            if rest.starts_with(tag) {
                at = from(at, end);
            }
        }
    }
    found
}

fn places(page: &str) -> Vec<Place> {
    let ends = ['"', '\'', '`', '(', ')', '<', '>', '=', '\n', '\r', '\\'];
    let lower = page.to_ascii_lowercase();
    let words = words(page, &lower);
    let mut found = Vec::new();
    for extension in EXTENSIONS {
        for (at, _) in lower.match_indices(extension) {
            let mut end = at + extension.len();
            let next = page[end..].chars().next();
            if next.is_some_and(|next| {
                !ends.contains(&next) && !matches!(next, ' ' | ',' | '&' | '?' | '#')
            }) {
                continue;
            }
            let start = page[..at].rfind(ends).map_or(0, |at| at + 1);
            let word = page[start..at]
                .rfind([' ', ','])
                .map_or(start, |at| start + at + 1);
            let before = page[..start].trim_end_matches(['"', '\'', '`']);
            let read = words.partition_point(|words| words.end <= start);
            let read = words.get(read).is_some_and(|words| words.contains(&start));
            // What an address asks for, as in `/get?file=a.png`.
            let asked = page[..start].ends_with('=')
                && before
                    .rsplit([' ', '"', '\'', '`', '(', ')', '<', '>', '\n'])
                    .next()
                    .is_some_and(|name| name.contains(['?', '&']));
            let named = ["alt=", "title=", "aria-label="];
            if read || asked || named.iter().any(|name| before.ends_with(name)) {
                continue;
            }
            // `a.png?v=2` is the same image.
            if next == Some('?') {
                let stops = [
                    '"', '\'', '`', '(', ')', '<', '>', '\n', '\r', '\\', ' ', ',', '#',
                ];
                end = page[end..].find(stops).map_or(page.len(), |at| end + at);
            }
            found.push(Place {
                whole: start..end,
                word: word..end,
                loads: before.ends_with("src=") || before.ends_with("url("),
            });
        }
    }
    found.sort_by_key(|place| place.whole.start);
    found
}

fn may_be_a_path(text: &str) -> bool {
    let elsewhere = ["://", "${", "data:"]
        .iter()
        .any(|part| text.contains(part));
    let only_an_end = text.starts_with('.') && !text.starts_with("./") && !text.starts_with("../");
    !elsewhere && !only_an_end && !text.starts_with("//") && text.len() <= LONGEST
}

/// The page with other words in place of the paths that `other` knows.
pub(crate) fn replaced(page: &str, other: impl Fn(&str) -> Option<String>) -> String {
    let mut made = String::with_capacity(page.len());
    let mut done = 0;
    for place in places(page) {
        for range in [place.whole, place.word] {
            if range.start < done {
                continue;
            }
            if let Some(words) = other(&page[range.clone()]) {
                made += &page[done..range.start];
                made += &words;
                done = range.end;
                break;
            }
        }
    }
    made + &page[done..]
}

/// The images that a page shows: from `beside`, where its file is, else from the folders of the project, else as
/// `before` had them.
pub(crate) fn find(
    page: &str,
    beside: Option<PathBuf>,
    project: &[PathBuf],
    before: &Parts,
) -> Found {
    let mut found = Found {
        beside,
        ..Found::default()
    };
    let mut bytes = 0;
    for place in places(page) {
        let words = [&page[place.whole], &page[place.word]];
        if words.iter().any(|path| found.parts.contains_key(*path)) {
            continue;
        }
        let mut known = false;
        for path in words {
            if !may_be_a_path(path) || found.parts.len() >= MOST {
                continue;
            }
            let file = found
                .beside
                .iter()
                .chain(project)
                .find_map(|folder| file(folder, project, path));
            if let Some(file) = file
                && let Ok(size) = file.metadata().map(|file| file.len())
                && bytes + size <= MOST_BYTES
                && let Ok(image) = std::fs::read(&file)
                && let Some(format) = crate::artifacts::image_format(&image)
            {
                bytes += size;
                let mut hash = DefaultHasher::new();
                image.hash(&mut hash);
                let name = format!("{:016x}.{format}", hash.finish());
                found.parts.insert(path.into(), name.clone());
                found.fresh.insert(name, image);
                known = true;
            } else if let Some(name) = before.get(path) {
                found.parts.insert(path.into(), name.clone());
                known = true;
            }
            if known {
                break;
            }
        }
        let path = words[0];
        let problem = if found.parts.len() >= MOST {
            format!("{path}: a page has {MOST} images at most")
        } else {
            format!("{path}: not an image of the project, or too large")
        };
        if !known && place.loads && may_be_a_path(path) && !found.missing.contains(&problem) {
            found.missing.push(problem);
        }
    }
    found
}

fn file(folder: &Path, project: &[PathBuf], path: &str) -> Option<PathBuf> {
    let path = path.split('?').next()?.trim_start_matches('/');
    let plain = percent_encoding::percent_decode_str(path).decode_utf8_lossy();
    [path, &plain].into_iter().find_map(|path| {
        let file = local_path(folder, path).ok()?;
        let inside = project.iter().any(|folder| is_inside(folder, &file));
        (inside && file.is_file()).then_some(file)
    })
}

/// What a version has. An older one may have none.
pub(crate) fn read(folder: &Path, number: i64) -> Found {
    std::fs::read(list(folder, number))
        .ok()
        .and_then(|text| serde_json::from_slice(&text).ok())
        .unwrap_or_default()
}

pub(crate) fn write(folder: &Path, number: i64, found: &Found) -> Result<()> {
    if found.parts.is_empty() && found.beside.is_none() {
        return Ok(());
    }
    std::fs::create_dir_all(folder.join("parts"))?;
    for (name, bytes) in &found.fresh {
        let path = folder.join("parts").join(name);
        if !path.exists() {
            std::fs::write(&path, bytes).with_context(|| format!("cannot write {name}"))?;
        }
    }
    std::fs::write(list(folder, number), serde_json::to_vec(found)?)?;
    Ok(())
}

/// Takes off the list of a version, and the copies that no other one shows.
pub(crate) fn forget(folder: &Path, number: i64) {
    if std::fs::remove_file(list(folder, number)).is_err() {
        return;
    }
    let files = |folder: &Path| std::fs::read_dir(folder).into_iter().flatten().flatten();
    let shown: BTreeSet<String> = files(folder)
        .filter_map(|file| {
            file.file_name()
                .to_str()?
                .strip_suffix(".parts")?
                .parse()
                .ok()
        })
        .flat_map(|number| read(folder, number).parts.into_values())
        .collect();
    for file in files(&folder.join("parts")) {
        if !shown.contains(&*file.file_name().to_string_lossy()) {
            let _ = std::fs::remove_file(file.path());
        }
    }
}

fn list(folder: &Path, number: i64) -> PathBuf {
    folder.join(format!("{number}.parts"))
}

/// A copy, from its name in an address.
pub(crate) fn copy(folder: &Path, name: &str) -> Result<Vec<u8>> {
    let plain = name
        .bytes()
        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'.');
    anyhow::ensure!(plain && !name.starts_with('.'), "not a copy");
    Ok(std::fs::read(folder.join("parts").join(name))?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_gets_the_images_that_it_names() {
        let base = std::env::temp_dir().join(format!("semper-parts-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let project = base.join("project");
        std::fs::create_dir_all(project.join("site/img")).unwrap();
        let png =
            |name: &str| std::fs::write(project.join(name), [0x89, b'P', b'N', b'G', 1]).unwrap();
        png("a b.png");
        png("site/img/one.png");
        png("site/two.PNG");
        std::fs::write(project.join("secret.png"), "KEY=1").unwrap();
        std::fs::write(base.join("out.png"), [0x89, b'P', b'N', b'G']).unwrap();
        let page = r#"<img src="a b.png"><img srcset="img/one.png 1x, ./two.PNG 2x"><i style="background:url(img/one.png)">
            <img src="secret.png"><img src="../out.png"><img src="https://a.b/c.png"><script>x=`${y}.png`;z=".png"</script> see gone.png
            <img src="gone.png">"#;
        let site = Some(project.join("site"));
        let project = [project];
        let found = find(page, site, &project, &Parts::new());
        let names: Vec<_> = found.parts.keys().map(String::as_str).collect();
        assert_eq!(names, ["./two.PNG", "a b.png", "img/one.png"]);
        // The same bytes are kept once.
        assert_eq!(found.fresh.len(), 1);
        let missing: Vec<_> = found
            .missing
            .iter()
            .map(|it| it.split(':').next().unwrap())
            .collect();
        assert_eq!(missing, ["secret.png", "../out.png", "gone.png"]);

        let made = replaced(page, |path| found.parts.get(path).map(|_| "X".into()));
        assert!(
            made.starts_with(
                r#"<img src="X"><img srcset="X 1x, X 2x"><i style="background:url(X)">"#
            ),
            "{made}"
        );
        assert!(made.contains("https://a.b/c.png") && made.contains("${y}.png"));

        // The project no longer has it: the page still does.
        std::fs::remove_file(project[0].join("a b.png")).unwrap();
        let later = find(r#"<img src="a b.png">"#, None, &project, &found.parts);
        assert!(later.parts.len() == 1 && later.fresh.is_empty() && later.missing.is_empty());

        // Words, and what an address asks for, are not images. The same one may be written in several ways.
        let page = r#"<p title='1 > 0' id=x>one.png <img alt="one.png" src="one.png?v=2"><a href="https://a.b/get?f=one.png">1 < 2 one.png</a>
            <img src=o%6ee.png><script>if (1 > 0) x = "one.png"</script>one.png"#;
        let project = [project[0].clone(), project[0].join("site/img")];
        let found = find(page, None, &project, &Parts::new());
        let names: Vec<_> = found.parts.keys().map(String::as_str).collect();
        assert_eq!(names, ["o%6ee.png", "one.png", "one.png?v=2"]);
        let made = replaced(page, |path| found.parts.get(path).map(|_| "X".into()));
        assert_eq!(
            made,
            r#"<p title='1 > 0' id=x>one.png <img alt="one.png" src="X"><a href="https://a.b/get?f=one.png">1 < 2 one.png</a>
            <img src=X><script>if (1 > 0) x = "X"</script>one.png"#
        );

        let kept = base.join("kept");
        write(&kept, 1, &found).unwrap();
        write(&kept, 2, &later).unwrap();
        let name = later.parts["a b.png"].clone();
        forget(&kept, 1);
        assert!(copy(&kept, &name).is_ok() && copy(&kept, "../2.parts").is_err());
        forget(&kept, 2);
        assert!(copy(&kept, &name).is_err());
        std::fs::remove_dir_all(&base).unwrap();
    }
}
