//! A page of an agent as a PDF or a picture, to show it to others or to the agent itself: it is opened out of sight, as in the application, then
//! taken.

use std::{
    path::Path,
    sync::{
        Mutex,
        atomic::{AtomicU64, Ordering},
    },
    time::Duration,
};

use anyhow::{Context, Result, bail};
use base64::prelude::{BASE64_STANDARD, Engine as _};
use semper_core::{Closer, Content, Served};
use serde::Deserialize;
use serde_json::{Value, json};
use tauri::{
    AppHandle, LogicalPosition, LogicalSize, Manager, Url, Webview, WebviewUrl,
    webview::{PageLoadEvent, WebviewBuilder},
};
use tokio::{
    sync::mpsc,
    time::{Instant, sleep, sleep_until, timeout},
};

use crate::preview::{AWAY, devtools, value};

/// The only web views, with the main one, that see what agents made.
pub const LABEL: &str = "export-";
const LOADS: Duration = Duration::from_secs(20);
/// For what a page draws by itself once it is loaded.
const DRAWS: Duration = Duration::from_millis(1500);
/// The most that a picture of the engine has on a side, in its own pixels.
const MOST: f64 = 16_000.0;
/// The longest sheet of a PDF, in pixels of a page: 200 inches.
const SHEET: f64 = 19_000.0;
const INCH: f64 = 96.0;
/// How high the window of a page is, in its pixels: some fill it.
const WINDOW: f64 = 800.0;
/// How wide the pictures of a closer look are, at most: enough to read, and light for the model.
const PICTURE: f64 = 768.0;
const MOST_PICTURES: usize = 9;
/// For what a page does when it is scrolled or used.
const MOVES: Duration = Duration::from_millis(700);

#[derive(Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Format {
    Pdf,
    Png,
}

/// What to take, and how it is shown.
#[derive(Deserialize)]
pub struct Wanted {
    format: Format,
    width: f64,
    dark: bool,
    /// A document or a diagram as the interface drew it. Else it is the page of the artifact.
    pub document: Option<String>,
}

/// The document being taken. One at a time.
#[derive(Default)]
pub struct Exports {
    turn: tokio::sync::Mutex<()>,
    document: Mutex<Option<String>>,
    number: AtomicU64,
}

impl Exports {
    /// It runs nothing and asks for nothing.
    pub fn document(&self) -> Option<Served> {
        let document = self.document.lock().ok()?.clone()?;
        Some(Served {
            mime: "text/html; charset=utf-8".into(),
            rules: "default-src 'none'; style-src 'unsafe-inline'; img-src data: http://artifact.localhost; sandbox".into(),
            bytes: document.into_bytes(),
        })
    }

    fn label(&self) -> String {
        format!("{LABEL}{}", self.number.fetch_add(1, Ordering::Relaxed))
    }

    fn hold(&self, document: Option<String>) {
        if let Ok(mut held) = self.document.lock() {
            *held = document;
        }
    }
}

pub async fn export(app: &AppHandle, page: &str, wanted: Wanted, path: &Path) -> Result<()> {
    let exports = app.state::<Exports>();
    let _turn = exports.turn.lock().await;
    let address = match &wanted.document {
        Some(_) => "http://artifact.localhost/document",
        None => page,
    };
    exports.hold(wanted.document.clone());
    let taken = match open(app, &exports.label(), address).await {
        Ok(webview) => take(&webview.0, &wanted).await,
        Err(error) => Err(error),
    };
    exports.hold(None);
    std::fs::write(path, taken?).with_context(|| format!("cannot write {}", path.display()))
}

/// Closed with the work it was for, also when that is stopped.
struct Hidden(Webview);

impl Drop for Hidden {
    fn drop(&mut self) {
        let _ = self.0.close();
    }
}

async fn open(app: &AppHandle, label: &str, address: &str) -> Result<Hidden> {
    let (loaded, mut done) = mpsc::unbounded_channel();
    let window = app.get_window("main").context("no window")?;
    let address = Url::parse(address)?;
    let mut builder = WebviewBuilder::new(label, WebviewUrl::External(address.clone()))
        // Else it takes the keyboard from the user, who writes meanwhile.
        .focused(false)
        // A page stays itself: another address may be the page of another project.
        .on_navigation(move |url| {
            let mut url = url.clone();
            url.set_fragment(None);
            url == address
        })
        .on_download(|_, _| false)
        .on_page_load(move |_, load| {
            if load.event() == PageLoadEvent::Finished {
                let _ = loaded.send(());
            }
        });
    // It shares the engine of the main one, so also its arguments: without a network.
    let main = app.config().app.windows.first();
    if let Some(arguments) = main.and_then(|main| main.additional_browser_args.as_ref()) {
        builder = builder.additional_browser_args(arguments);
    }
    let webview = window.add_child(
        builder,
        LogicalPosition::new(AWAY, 0.0),
        LogicalSize::new(1024.0, 768.0),
    )?;
    let webview = Hidden(webview);
    if timeout(LOADS, done.recv()).await.is_err() {
        bail!("the page does not open");
    }
    Ok(webview)
}

async fn take(webview: &Webview, wanted: &Wanted) -> Result<Vec<u8>> {
    let width = wanted.width.clamp(200.0, 4000.0).round();
    let scheme = if wanted.dark { "dark" } else { "light" };
    let paper = wanted.document.is_some();
    let size = |scale: f64| json!({ "width": width, "height": WINDOW, "deviceScaleFactor": scale, "mobile": false });
    devtools(webview, "Emulation.setDeviceMetricsOverride", size(2.0)).await?;
    let media = json!({ "media": if paper && wanted.format == Format::Pdf { "print" } else { "screen" },
        "features": [{ "name": "prefers-color-scheme", "value": scheme },
                     { "name": "prefers-reduced-motion", "value": "reduce" }] });
    devtools(webview, "Emulation.setEmulatedMedia", media).await?;
    sleep(DRAWS).await;
    let metrics = devtools(webview, "Page.getLayoutMetrics", json!({})).await?;
    let side = |name: &str| metrics["cssContentSize"][name].as_f64().context("no size");
    let (wide, high) = (side("width")?.max(width), side("height")?.max(1.0));
    // Less high than the window that it was given, it ends where its content does.
    let ends = "document.documentElement.getBoundingClientRect().height";
    let ends = devtools(webview, "Runtime.evaluate", json!({ "expression": ends })).await?;
    let ends = ends["result"]["value"].as_f64().unwrap_or(0.0).ceil();
    let high = if high <= WINDOW && ends >= 120.0 {
        ends.min(high)
    } else {
        high
    };
    let answer = match wanted.format {
        Format::Png => {
            let scale = (MOST / high.max(wide)).min(2.0);
            if scale < 2.0 {
                devtools(webview, "Emulation.setDeviceMetricsOverride", size(scale)).await?;
            }
            let params = json!({ "format": "png", "captureBeyondViewport": true,
                "clip": { "x": 0, "y": 0, "width": wide, "height": high, "scale": 1 } });
            devtools(webview, "Page.captureScreenshot", params).await?
        }
        Format::Pdf => devtools(webview, "Page.printToPDF", sheets(paper, wide, high)).await?,
    };
    let data = answer["data"].as_str().context("nothing was taken")?;
    Ok(BASE64_STANDARD.decode(data)?)
}

/// A document goes on A4 sheets. A page is made for a screen: one sheet of its size
/// keeps it as it is seen, where a cut would go through its blocks. One that says its own
/// sheets gets them.
fn sheets(paper: bool, wide: f64, high: f64) -> Value {
    let mut params = json!({ "printBackground": true, "preferCSSPageSize": true });
    let one = !paper && high <= SHEET;
    let (width, height, margin) = match (paper, one) {
        (false, true) => (wide / INCH, (high + 1.0) / INCH, 0.0),
        (false, false) => (wide / INCH, wide / INCH * 1.414, 0.0),
        _ => (8.27, 11.69, 0.7),
    };
    params["paperWidth"] = json!(width);
    params["paperHeight"] = json!(height);
    for side in ["marginTop", "marginBottom", "marginLeft", "marginRight"] {
        params[side] = json!(margin);
    }
    params
}

/// How a page looks, for the agent that made it: in a window and in a narrow panel,
/// each with what failed.
pub async fn see(app: &AppHandle, id: i64, version: i64) -> Result<Vec<Content>> {
    let exports = app.state::<Exports>();
    let _turn = exports.turn.lock().await;
    let page = format!("http://artifact.localhost/{id}/{version}/shown");
    let webview = open(app, &exports.label(), &page).await?;
    let mut seen = Vec::new();
    // Wide, how much of its height, and how much smaller its picture is.
    for (wide, most, scale) in [(1280.0, 2000.0, 0.6), (400.0, 1600.0, 0.75)] {
        // A page can keep its web view busy for ever.
        let look = timeout(LOADS, picture(&webview.0, wide, most, scale)).await;
        seen.extend(look.context("the page does not answer")??);
    }
    Ok(seen)
}

/// What an agent asks to see: further down, after a click, in the dark, or while it moves.
pub async fn closer(
    app: &AppHandle,
    id: i64,
    version: i64,
    wanted: Closer,
) -> Result<Vec<Content>> {
    let exports = app.state::<Exports>();
    let _turn = exports.turn.lock().await;
    let page = format!("http://artifact.localhost/{id}/{version}/shown");
    let webview = open(app, &exports.label(), &page).await?;
    let webview = &webview.0;
    let side = |size: Option<f64>, usual: f64| size.unwrap_or(usual).clamp(200.0, 2560.0).round();
    let (width, height) = (side(wanted.width, 1280.0), side(wanted.height, WINDOW));
    // A page can keep its web view busy for ever.
    let ask = async |method, params| {
        let answer = timeout(LOADS, devtools(webview, method, params)).await;
        answer.context("the page does not answer")?
    };
    let evaluate = async |code: &str| {
        let params = json!({ "expression": code, "awaitPromise": true, "replMode": true,
                             "returnByValue": true, "userGesture": true });
        value(ask("Runtime.evaluate", params).await?)
    };
    let size = json!({ "width": width, "height": height, "deviceScaleFactor": 1, "mobile": false });
    ask("Emulation.setDeviceMetricsOverride", size).await?;
    if let Some(dark) = wanted.dark {
        let scheme = if dark { "dark" } else { "light" };
        let media = json!({ "features": [{ "name": "prefers-color-scheme", "value": scheme }] });
        ask("Emulation.setEmulatedMedia", media).await?;
    }
    ask(
        "Emulation.setFocusEmulationEnabled",
        json!({ "enabled": true }),
    )
    .await?;
    sleep(DRAWS).await;

    let mut seen = Vec::new();
    // Where it is on its way down, and how high the page is.
    let go = async |percent: f64| -> Result<()> {
        let part = percent.clamp(0.0, 100.0) / 100.0;
        let code = format!(
            "scrollTo({{ top: (document.documentElement.scrollHeight - innerHeight) * {part}, behavior: 'instant' }})"
        );
        evaluate(&code).await.map(|_| ())
    };
    let moments = !wanted.times.is_empty();
    if moments && let Some(first) = wanted.scroll.first() {
        go(*first).await?;
        sleep(MOVES).await;
    }
    let mut begun = Instant::now();
    if let Some(code) = &wanted.run {
        let told = match evaluate(code).await {
            Ok(answer) => match answer.get("value") {
                Some(given) => format!("Your code gave {}", brief(&given.to_string())),
                None => "Your code ran".into(),
            },
            Err(error) => format!("Your code failed: {}", brief(&format!("{error:#}"))),
        };
        seen.push(Content::Text(told));
        // What waits in the code is not part of the movement.
        begun = Instant::now();
        if !moments {
            sleep(MOVES).await;
        }
    }
    let mut stops = match moments {
        true => wanted.times.clone(),
        false => wanted.scroll.clone(),
    };
    stops.truncate(MOST_PICTURES);
    if moments {
        stops.sort_by(f64::total_cmp);
    }
    // Without a place, it stays where the code left it.
    let here = stops.is_empty();
    if here {
        stops.push(0.0);
    }
    for stop in stops {
        if moments {
            sleep_until(begun + Duration::from_millis(stop.clamp(0.0, 10_000.0) as u64)).await;
        } else if !here {
            go(stop).await?;
            sleep(MOVES).await;
        }
        let after = begun.elapsed().as_millis();
        let at = evaluate("[Math.round(scrollY), document.documentElement.scrollHeight]").await?;
        let at: (f64, f64) = serde_json::from_value(at["value"].clone())?;
        let when = if moments {
            format!("After {after} ms, a")
        } else {
            "A".into()
        };
        seen.push(Content::Text(format!(
            "{when}t {} of {} pixels down",
            at.0, at.1
        )));
        let params = json!({ "format": "jpeg", "quality": 80,
            "clip": { "x": 0, "y": at.0, "width": width, "height": height,
                      "scale": (PICTURE / width).min(1.0) } });
        seen.push(image(&ask("Page.captureScreenshot", params).await?)?);
    }
    let failures = evaluate("(self.__semperFailed ?? []).slice(0, 5)").await?;
    let failures: Vec<String> = serde_json::from_value(failures["value"].clone())?;
    if !failures.is_empty() {
        seen.push(Content::Text(format!("Errors: {}", failures.join("; "))));
    }
    Ok(seen)
}

fn brief(text: &str) -> String {
    text.chars().take(2000).collect()
}

fn image(answer: &Value) -> Result<Content> {
    Ok(Content::Image {
        mime: "image/jpeg".into(),
        data: answer["data"].as_str().context("nothing was taken")?.into(),
    })
}

/// What a page tells of itself: its errors (`pointed.js`), its width and its height.
const ITSELF: &str = "JSON.stringify([(self.__semperFailed ?? []).slice(0, 5), \
    document.documentElement.scrollWidth, document.documentElement.scrollHeight])";

async fn picture(webview: &Webview, wide: f64, most: f64, scale: f64) -> Result<[Content; 2]> {
    let size = json!({ "width": wide, "height": WINDOW, "deviceScaleFactor": 1, "mobile": false });
    devtools(webview, "Emulation.setDeviceMetricsOverride", size).await?;
    sleep(DRAWS).await;
    let itself = devtools(webview, "Runtime.evaluate", json!({ "expression": ITSELF })).await?;
    let itself = itself["result"]["value"].as_str().context("no answer")?;
    let (failures, width, height): (Vec<String>, f64, f64) = serde_json::from_str(itself)?;
    let mut text = format!("In a window {wide} pixels wide");
    if height > most {
        text += &format!(", the first {most} pixels of {height}");
    }
    if width > wide {
        text += &format!(". It is {} pixels too wide", width - wide);
    }
    if !failures.is_empty() {
        text += &format!(". Errors: {}", failures.join("; "));
    }
    let params = json!({ "format": "jpeg", "quality": 80, "captureBeyondViewport": true,
        "clip": { "x": 0, "y": 0, "width": wide, "height": height.clamp(1.0, most), "scale": scale } });
    let answer = devtools(webview, "Page.captureScreenshot", params).await?;
    Ok([Content::Text(text), image(&answer)?])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_is_one_sheet_and_a_document_several() {
        let page = sheets(false, 960.0, 1919.0);
        assert_eq!(
            (&page["paperWidth"], &page["paperHeight"]),
            (&json!(10.0), &json!(20.0))
        );
        assert_eq!(sheets(true, 960.0, 5000.0)["paperHeight"], json!(11.69));
        let long = sheets(false, 960.0, 90_000.0);
        assert!(long["paperHeight"].as_f64().unwrap() < 20.0);
    }
}
