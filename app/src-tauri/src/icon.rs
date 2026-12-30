//! The icon of a window. Tauri gives it the largest picture, which Windows shrinks until it is blurred:
//! here it gets those that are drawn for its size.

use anyhow::Result;
use windows::{
    Win32::{
        Foundation::{HWND, LPARAM, WPARAM},
        System::LibraryLoader::GetModuleHandleW,
        UI::WindowsAndMessaging::{
            ICON_BIG, ICON_SMALL, IMAGE_ICON, LR_DEFAULTCOLOR, LoadImageW, SendMessageW, WM_SETICON,
        },
    },
    core::PCWSTR,
};

/// Where `tauri-build` puts the icon in the program.
const OWN: usize = 32512;

/// For the title and the task bar. The pictures live as long as the window: nothing has to give them back.
pub fn sharpen(window: HWND, scale: f64) -> Result<()> {
    // SAFETY: the resource is in this program, and a window that is gone only ignores the message.
    unsafe {
        let program = GetModuleHandleW(None)?;
        for (kind, side) in [(ICON_SMALL, 16.0), (ICON_BIG, 32.0)] {
            let side = (side * scale).round() as i32;
            let picture = LoadImageW(
                Some(program.into()),
                PCWSTR(OWN as *const u16),
                IMAGE_ICON,
                side,
                side,
                LR_DEFAULTCOLOR,
            )?;
            SendMessageW(
                window,
                WM_SETICON,
                Some(WPARAM(kind as usize)),
                Some(LPARAM(picture.0 as isize)),
            );
        }
    }
    Ok(())
}
