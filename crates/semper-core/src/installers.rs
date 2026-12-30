//! What brings a program to this computer, and the programs that came since SEMPER began: Windows only tells the new
//! places to what starts after.

use std::{
    ffi::{OsStr, OsString},
    os::windows::ffi::OsStringExt,
    path::PathBuf,
};

use serde::Serialize;
use windows::{
    Win32::{
        Foundation::ERROR_SUCCESS,
        System::Registry::{
            HKEY, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, RRF_RT_REG_EXPAND_SZ, RRF_RT_REG_SZ,
            RegGetValueW,
        },
    },
    core::{PCWSTR, w},
};

use crate::connectors::program;

/// What installs the others is there.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct Installers {
    /// Node.js, with its npm.
    pub node: bool,
    /// The one of Windows.
    pub winget: bool,
}

impl Installers {
    /// Also makes SEMPER, and what it starts, see the programs installed since it began.
    pub fn look() -> Self {
        renew_path();
        // An app of the Store is a link that cannot be followed: it is only looked at.
        let store = std::env::var_os("LOCALAPPDATA").map(PathBuf::from);
        let winget = store.map(|folder| folder.join(r"Microsoft\WindowsApps\winget.exe"));
        Self {
            node: program("node").is_ok() && program("npm").is_ok(),
            winget: winget.is_some_and(|path| path.symlink_metadata().is_ok()),
        }
    }
}

fn renew_path() {
    let system = w!(r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment");
    let places = [
        (HKEY_LOCAL_MACHINE, system),
        (HKEY_CURRENT_USER, w!("Environment")),
    ];
    let current = std::env::var_os("PATH").unwrap_or_default();
    let told = places
        .iter()
        .filter_map(|(root, key)| read_path(*root, *key));
    if let Some(path) = with_new(&current, told) {
        // SAFETY: only another thread that reads the variables without the lock of Windows could be harmed, and Windows
        // has no such way to read them.
        unsafe { std::env::set_var("PATH", path) };
    }
}

/// `current` with the folders that it lacks at the end, or nothing if it has them all.
fn with_new(current: &OsStr, told: impl Iterator<Item = OsString>) -> Option<OsString> {
    let plain = |folder: &PathBuf| {
        let text = folder.to_string_lossy().to_lowercase();
        text.trim_end_matches('\\').to_owned()
    };
    let mut all: Vec<PathBuf> = std::env::split_paths(current).collect();
    let count = all.len();
    let mut seen: Vec<String> = all.iter().map(plain).collect();
    for folder in told.flat_map(|path| std::env::split_paths(&path).collect::<Vec<_>>()) {
        let name = plain(&folder);
        // A place that depends on the current folder could be the one of a project.
        if folder.is_absolute() && !seen.contains(&name) {
            seen.push(name);
            all.push(folder);
        }
    }
    if all.len() == count {
        return None;
    }
    std::env::join_paths(all).ok()
}

/// With its variables replaced by their values.
fn read_path(root: HKEY, key: PCWSTR) -> Option<OsString> {
    let kinds = RRF_RT_REG_SZ | RRF_RT_REG_EXPAND_SZ;
    // The longest that Windows allows for a variable.
    let mut text = vec![0u16; 32 << 10];
    let mut size = u32::try_from(text.len() * 2).ok()?;
    // SAFETY: `size` is the one of `text`, in bytes, and both live until the call ends.
    let result = unsafe {
        RegGetValueW(
            root,
            key,
            w!("Path"),
            kinds,
            None,
            Some(text.as_mut_ptr().cast()),
            Some(&raw mut size),
        )
    };
    if result != ERROR_SUCCESS {
        return None;
    }
    let end = text.iter().position(|unit| *unit == 0)?;
    Some(OsString::from_wide(&text[..end]))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_what_is_new_is_added_and_nothing_goes() {
        let told = |path: &str| std::iter::once(OsString::from(path));
        let current = OsStr::new(r"C:\Own;C:\Windows");
        assert_eq!(with_new(current, told(r"c:\windows\;C:\Own")), None);
        assert_eq!(
            with_new(current, told(r"C:\Node;relative;C:\Windows")),
            Some(r"C:\Own;C:\Windows;C:\Node".into())
        );
    }

    #[test]
    fn windows_tells_its_places() {
        let system = w!(r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment");
        let path = read_path(HKEY_LOCAL_MACHINE, system).unwrap();
        let path = path.to_string_lossy().to_lowercase();
        assert!(path.contains(r"\windows\system32") && !path.contains("%systemroot%"));
    }
}
