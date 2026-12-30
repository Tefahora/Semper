//! The fonts of this computer, for the user to choose.

use serde::Serialize;
use windows::{
    Win32::Graphics::DirectWrite::{
        DWRITE_FACTORY_TYPE_SHARED, DWriteCreateFactory, IDWriteFactory, IDWriteFont1,
        IDWriteFontCollection,
    },
    core::{Interface, Result},
};

#[derive(Serialize)]
pub struct Font {
    name: String,
    /// All its characters have the same width.
    mono: bool,
}

pub fn installed() -> Result<Vec<Font>> {
    let mut collection = None;
    // SAFETY: plain calls, whose results are owned by the values they return.
    let collection: IDWriteFontCollection = unsafe {
        let factory: IDWriteFactory = DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED)?;
        factory.GetSystemFontCollection(&mut collection, false)?;
        collection.ok_or_else(windows::core::Error::empty)?
    };
    // SAFETY: as above.
    let count = unsafe { collection.GetFontFamilyCount() };
    // One that cannot be read does not hide the others.
    let mut fonts: Vec<_> = (0..count)
        .filter_map(|index| read(&collection, index).ok().flatten())
        .collect();
    fonts.sort_by_key(|font| font.name.to_lowercase());
    Ok(fonts)
}

/// Nothing for one that only has symbols.
fn read(collection: &IDWriteFontCollection, index: u32) -> Result<Option<Font>> {
    // SAFETY: as above, and the text has the room that it asked for, with its final zero.
    unsafe {
        let family = collection.GetFontFamily(index)?;
        let font = family.GetFont(0)?;
        if font.IsSymbolFont().as_bool() {
            return Ok(None);
        }
        let names = family.GetFamilyNames()?;
        let mut name = vec![0; names.GetStringLength(0)? as usize + 1];
        names.GetString(0, &mut name)?;
        name.pop();
        Ok(Some(Font {
            name: String::from_utf16_lossy(&name),
            mono: font.cast::<IDWriteFont1>()?.IsMonospacedFont().as_bool(),
        }))
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn fonts_of_windows_are_found() {
        let fonts = super::installed().unwrap();
        let is_mono = |name| {
            fonts
                .iter()
                .find(|font| font.name == name)
                .map(|font| font.mono)
        };
        assert_eq!(is_mono("Consolas"), Some(true));
        assert_eq!(is_mono("Segoe UI"), Some(false));
    }
}
