//! Where the files given to the window are. A page only gets their name and
//! what they hold: the path of a file comes from WebView2, when the page sends
//! it the file that the user dropped, pasted or chose.

use anyhow::Result;
use tauri::{AppHandle, Emitter, Manager};
use webview2_com::{
    Microsoft::Web::WebView2::Win32::{
        ICoreWebView2File, ICoreWebView2WebMessageReceivedEventArgs,
        ICoreWebView2WebMessageReceivedEventArgs2,
    },
    WebMessageReceivedEventHandler, take_pwstr,
};
use windows_core::Interface;

/// Answers each message that comes with files by the event `dropped`.
pub fn listen(app: &AppHandle) -> Result<()> {
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };
    let app = app.clone();
    window.with_webview(move |webview| {
        let handler = WebMessageReceivedEventHandler::create(Box::new(move |_, args| {
            if let Some(paths) = args.and_then(|args| paths(&args).ok())
                && !paths.is_empty()
            {
                let _ = app.emit_to("main", "dropped", paths);
            }
            Ok(())
        }));
        let mut token = 0;
        // SAFETY: called on the thread of the webview.
        let added = unsafe {
            let core = webview.controller().CoreWebView2();
            core.and_then(|core| core.add_WebMessageReceived(&handler, &mut token))
        };
        if let Err(error) = added {
            eprintln!("cannot tell where dropped files are: {error}");
        }
    })?;
    Ok(())
}

/// One for each file, empty for what is not on the disk. None for the other messages.
fn paths(args: &ICoreWebView2WebMessageReceivedEventArgs) -> windows_core::Result<Vec<String>> {
    // SAFETY: the pointers are valid during the call, and `take_pwstr` frees
    // what it receives.
    unsafe {
        let args: ICoreWebView2WebMessageReceivedEventArgs2 = args.cast()?;
        let objects = args.AdditionalObjects()?;
        let mut count = 0;
        objects.Count(&mut count)?;
        (0..count)
            .map(|index| {
                let file: ICoreWebView2File = objects.GetValueAtIndex(index)?.cast()?;
                let mut path = Default::default();
                file.Path(&mut path)?;
                Ok(take_pwstr(path))
            })
            .collect()
    }
}
