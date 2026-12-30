//! The folders of a project seen as one. A file of the first folder is named
//! from there. One of another folder has its whole path, with `/`, as agents and
//! the interface name it too.

use std::path::{Path, PathBuf};

use anyhow::Result;

use crate::{
    files::{is_inside, local_path, text_inside},
    store::{folder_key, is_within},
};

#[derive(Debug, Clone)]
pub(crate) struct Places {
    main: PathBuf,
    /// With `/`, and none at the end.
    others: Vec<String>,
}

impl Places {
    pub(crate) fn new(main: impl Into<PathBuf>, others: &[String]) -> Self {
        let clean = |folder: &String| folder.replace('\\', "/").trim_end_matches('/').into();
        Self {
            main: main.into(),
            others: others.iter().map(clean).collect(),
        }
    }

    pub(crate) fn main(&self) -> &Path {
        &self.main
    }

    pub(crate) fn others(&self) -> &[String] {
        &self.others
    }

    /// The name of a file or of a folder, however an agent wrote it. Empty for
    /// the first folder itself.
    pub(crate) fn name(&self, written: &str) -> String {
        let path = written.trim().replace('\\', "/");
        let path = path.trim_start_matches("./").trim_end_matches('/');
        if path == "." {
            return String::new();
        }
        let main = self.main.to_string_lossy().replace('\\', "/");
        if let Some(rest) = below(path, &main) {
            return rest.into();
        }
        for root in &self.others {
            if let Some(rest) = below(path, root) {
                return join(root, rest);
            }
        }
        // By the name of its folder, as the user sees it, unless it is a real one.
        let (first, rest) = path.split_once('/').unwrap_or((path, ""));
        if !self.others.is_empty() && !first.is_empty() && !self.main.join(first).exists() {
            let named = |root: &str| {
                let last = root.rsplit('/').next().unwrap_or_default();
                last.eq_ignore_ascii_case(first)
            };
            let mut same = self.others.iter().filter(|root| named(root));
            match (named(&main), same.next(), same.next()) {
                (true, None, _) => return rest.into(),
                (false, Some(root), None) => return join(root, rest),
                _ => {}
            }
        }
        path.into()
    }

    /// The folder of the project that holds this name. Empty for the first one.
    pub(crate) fn root<'a>(&'a self, name: &str) -> &'a str {
        let mut others = self.others.iter();
        let root = others.find(|root| below(name, root).is_some());
        root.map_or("", String::as_str)
    }

    /// Where a root is.
    pub(crate) fn folder<'a>(&'a self, root: &'a str) -> &'a Path {
        match root {
            "" => &self.main,
            root => Path::new(root),
        }
    }

    /// The folder that holds this name, and what it is called there.
    pub(crate) fn split<'a>(&'a self, name: &'a str) -> (&'a Path, &'a str) {
        let root = self.root(name);
        let path = match root {
            "" => name,
            root => below(name, root).unwrap_or_default(),
        };
        (self.folder(root), path)
    }

    pub(crate) fn text(&self, name: &str) -> Result<String> {
        let (folder, path) = self.split(name);
        text_inside(folder, path)
    }

    pub(crate) fn has_folder(&self, name: &str) -> bool {
        let (folder, path) = self.split(name);
        local_path(folder, path).is_ok_and(|path| path.is_dir() && is_inside(folder, &path))
    }
}

/// What follows `root` in `path`, whatever their case: Windows does not mind.
fn below<'a>(path: &'a str, root: &str) -> Option<&'a str> {
    let inside = is_within(&folder_key(path), &folder_key(root));
    let rest = || path.get(root.trim_end_matches('/').len()..);
    inside
        .then(rest)
        .flatten()
        .map(|rest| rest.trim_start_matches('/'))
}

/// Of a part or a file, seen from the project.
pub(crate) fn join(root: &str, path: &str) -> String {
    match (root, path) {
        ("", path) => path.into(),
        (root, "") => root.into(),
        (root, path) => format!("{root}/{path}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_has_one_name_however_it_is_written() {
        let base = std::env::temp_dir().join(format!("semper-places-{}", std::process::id()));
        for (path, text) in [
            ("shop/page.js", "a"),
            ("api/main.js", "b"),
            ("api2/x.js", "c"),
        ] {
            let path = base.join(path);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }
        let api = base.join("api").to_string_lossy().into_owned();
        let places = Places::new(base.join("shop"), std::slice::from_ref(&api));
        let whole = format!("{}/main.js", api.replace('\\', "/"));
        for written in [
            &*whole,
            &whole.replace('/', "\\"),
            "api/main.js",
            "API\\main.js",
        ] {
            assert_eq!(places.name(written), whole, "{written}");
        }
        assert_eq!(places.text(&whole).unwrap(), "b");
        let page = base.join("shop").join("page.js");
        for written in [
            "page.js",
            ".\\page.js",
            "shop/page.js",
            page.to_str().unwrap(),
        ] {
            assert_eq!(places.name(written), "page.js", "{written}");
        }
        assert_eq!(
            (places.name("."), places.name("shop")),
            ("".into(), "".into())
        );
        assert!(places.has_folder("") && places.has_folder(&places.name("api")));

        // Neither a folder with a longer name, nor one that was not given.
        let near = whole.replace("/api/main", "/api2/x");
        assert!(places.text(&places.name(&near)).is_err());
        assert!(places.text(&places.name("api/../api2/x.js")).is_err());
        assert!(Places::new(base.join("shop"), &[]).text(&whole).is_err());
        // A real folder keeps its name.
        std::fs::create_dir_all(base.join("shop/api")).unwrap();
        assert_eq!(places.name("api/main.js"), "api/main.js");
        std::fs::remove_dir_all(&base).unwrap();
    }
}
