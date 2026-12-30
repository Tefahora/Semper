//! Secrets of the user, in the vault that Windows locks with their session.

use std::sync::{Mutex, MutexGuard, PoisonError};

use anyhow::{Context, Result, bail};
use windows::{
    Win32::Security::Credentials::{
        CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC, CREDENTIALW, CredDeleteW, CredFree,
        CredReadW, CredWriteW,
    },
    core::{HSTRING, PWSTR},
};

/// What Windows accepts, in bytes.
const LONGEST: usize = 2560;

/// Windows can lose what one thread writes while another one uses the vault.
fn alone() -> MutexGuard<'static, ()> {
    static USED: Mutex<()> = Mutex::new(());
    USED.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Replaces the one of this name.
pub(crate) fn keep(name: &str, secret: &str) -> Result<()> {
    if secret.len() > LONGEST {
        bail!("secret_long");
    }
    let name = HSTRING::from(name);
    let mut bytes = secret.as_bytes().to_vec();
    let credential = CREDENTIALW {
        Type: CRED_TYPE_GENERIC,
        TargetName: PWSTR(name.as_ptr().cast_mut()),
        CredentialBlobSize: bytes.len() as u32,
        CredentialBlob: bytes.as_mut_ptr(),
        Persist: CRED_PERSIST_LOCAL_MACHINE,
        ..Default::default()
    };
    let _alone = alone();
    // SAFETY: the pointers live until the call returns, and Windows only reads them.
    unsafe { CredWriteW(&credential, 0) }.context("cannot keep the secret")
}

pub(crate) fn read(name: &str) -> Result<String> {
    let _alone = alone();
    let mut found = std::ptr::null_mut();
    // SAFETY: on success, Windows gives a structure that stays until `CredFree`,
    // with as many bytes as it says.
    let bytes = unsafe {
        CredReadW(&HSTRING::from(name), CRED_TYPE_GENERIC, None, &mut found)
            .context("secret_missing")?;
        let credential = &*found;
        let size = credential.CredentialBlobSize as usize;
        let bytes = match size {
            0 => Vec::new(),
            _ => std::slice::from_raw_parts(credential.CredentialBlob, size).to_vec(),
        };
        CredFree(found.cast());
        bytes
    };
    String::from_utf8(bytes).ok().context("secret_missing")
}

/// Nothing happens if there is none.
pub(crate) fn forget(name: &str) {
    forgotten(name);
}

/// Whether there was one.
fn forgotten(name: &str) -> bool {
    let _alone = alone();
    // SAFETY: the name lives until the call returns.
    unsafe { CredDeleteW(&HSTRING::from(name), CRED_TYPE_GENERIC, None) }.is_ok()
}

/// In several parts, each with the name of the first and its number: a key of a
/// service can be longer than what Windows accepts. The first has how many there are, and
/// which of the two `SETS`: a new one is written beside the one it replaces.
pub(crate) fn keep_long(name: &str, secret: &str) -> Result<()> {
    let mut parts = Vec::new();
    let mut rest = secret;
    while !rest.is_empty() {
        let end = (0..=LONGEST.min(rest.len())).rev();
        let end = end.into_iter().find(|at| rest.is_char_boundary(*at));
        let (part, after) = rest.split_at(end.unwrap_or(rest.len()));
        parts.push(part);
        rest = after;
    }
    let (old, new) = match read(name) {
        Ok(known) if known.ends_with(SETS[1]) => (SETS[1], SETS[0]),
        _ => (SETS[0], SETS[1]),
    };
    forget_set(name, new);
    for (at, part) in parts.iter().enumerate() {
        keep(&format!("{name} {at}{new}"), part)?;
    }
    keep(name, &format!("{}{new}", parts.len()))?;
    forget_set(name, old);
    Ok(())
}

const SETS: [&str; 2] = ["", "b"];

pub(crate) fn read_long(name: &str) -> Result<String> {
    let known = read(name)?;
    let count = known.trim_end_matches(SETS[1]);
    let set = &known[count.len()..];
    let count: usize = count.parse().ok().context("secret_missing")?;
    (0..count)
        .map(|at| read(&format!("{name} {at}{set}")))
        .collect()
}

pub(crate) fn forget_long(name: &str) {
    forget(name);
    for set in SETS {
        forget_set(name, set);
    }
}

fn forget_set(name: &str, set: &str) {
    let mut at = 0;
    while forgotten(&format!("{name} {at}{set}")) {
        at += 1;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_secret_is_kept_replaced_and_forgotten() {
        let name = format!("Semper test {}", std::process::id());
        assert!(read(&name).is_err());
        keep(&name, "clé").unwrap();
        keep(&name, "clé 2").unwrap();
        assert_eq!(read(&name).unwrap(), "clé 2");
        assert!(keep(&name, &"x".repeat(LONGEST + 1)).is_err());
        forget(&name);
        forget(&name);
        assert!(read(&name).is_err());

        let long = "clé ".repeat(2000);
        keep_long(&name, &long).unwrap();
        assert_eq!(read_long(&name).unwrap(), long);
        keep_long(&name, "short").unwrap();
        assert_eq!(read_long(&name).unwrap(), "short");
        assert!(read(&format!("{name} 1")).is_err() && read(&format!("{name} 1b")).is_err());
        forget_long(&name);
        assert!(read_long(&name).is_err() && read(&format!("{name} 0")).is_err());
    }
}
