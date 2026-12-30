//! The web pages shown next to a conversation. Each lives in a webview of its
//! own, with cookies apart from the user's browser, and has no access to the
//! commands of the application.

use std::{
    collections::{HashMap, VecDeque},
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex, MutexGuard,
        atomic::{AtomicU64, Ordering},
    },
    time::Duration,
};

use anyhow::{Context, Result, anyhow, bail};
use semper_core::{Access, Engine, ServerConfig, Servers, server_configs};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Rect, Url, Webview, WebviewUrl,
    webview::{NewWindowResponse, PageLoadEvent, WebviewBuilder},
};
use tokio::{
    sync::oneshot,
    time::{Instant, sleep, timeout},
};
use webview2_com::{
    CallDevToolsProtocolMethodCompletedHandler, CoTaskMemPWSTR,
    DevToolsProtocolEventReceivedEventHandler, SourceChangedEventHandler, take_pwstr,
};

const ANSWER_TIMEOUT: Duration = Duration::from_secs(20);
const LOAD_TIMEOUT: Duration = Duration::from_secs(20);
const MAX_MESSAGES: usize = 200;
/// By conversation. Pages can open tabs by themselves.
const MAX_TABS: usize = 10;
/// Out of sight, but still drawn: a hidden page cannot be captured.
pub const AWAY: f64 = -20_000.0;
const DEFAULT_SIZE: (f64, f64) = (1024.0, 720.0);

/// In pixels of the interface.
#[derive(Debug, Clone, Copy, Deserialize)]
pub struct Place {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

#[derive(Default)]
struct Info {
    url: String,
    title: String,
    loading: bool,
    /// The page is opening another tab.
    opening: bool,
    /// An address the page wanted to open, which is not a web page.
    blocked: Option<String>,
    /// Console messages and errors.
    messages: VecDeque<(bool, String)>,
}

/// One page. It may go to another site at any time: whoever acts for the agent
/// says which site was allowed, and nothing happens on another one.
#[derive(Clone)]
pub struct Tab {
    pub id: u64,
    webview: Webview,
    info: Arc<Mutex<Info>>,
}

#[derive(Default)]
struct Tabs {
    list: Vec<Tab>,
    /// The one the user sees.
    shown: u64,
    /// The one the agent works in, when it opened or chose one.
    agent: Option<u64>,
}

#[derive(Serialize)]
pub struct TabView {
    pub id: u64,
    pub title: String,
    pub url: String,
    pub shown: bool,
    pub agent: bool,
}

#[derive(Serialize)]
pub struct ServerView {
    name: String,
    /// What will run. `None` when only its address is known.
    command: Option<String>,
    running: bool,
}

#[derive(Serialize)]
pub struct PreviewView {
    tabs: Vec<TabView>,
    /// About the tab that is shown.
    url: Option<String>,
    loading: bool,
    /// Its site, when it is not on this computer, and what the agent may do.
    site: Option<String>,
    access: Option<Access>,
    blocked: Option<String>,
    servers: Vec<ServerView>,
    /// Why the servers of the project cannot be read.
    problem: Option<String>,
}

pub struct Previews {
    app: AppHandle,
    /// Where the pages keep their cookies.
    data: PathBuf,
    pub servers: Servers,
    pages: Mutex<HashMap<i64, Tabs>>,
    next: AtomicU64,
    /// Where the interface shows a page now.
    placed: Mutex<Option<(i64, Place)>>,
    /// Held while pages move, so that the latest arrangement is the one that stays.
    moving: Mutex<()>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

fn is_local(url: &Url) -> bool {
    let host = url.host_str().unwrap_or_default();
    matches!(host, "localhost" | "127.0.0.1" | "[::1]") || host.ends_with(".localhost")
}

/// Whether an address is a web page, and not a part of the application.
fn is_web(url: &Url) -> bool {
    let own = [
        "tauri.localhost",
        "ipc.localhost",
        "asset.localhost",
        "artifact.localhost",
    ];
    url.as_str() == "about:blank"
        || matches!(url.scheme(), "http" | "https")
            && !own.contains(&url.host_str().unwrap_or_default())
}

/// The site the user has to allow, or `None` on this computer.
pub fn site(url: &Url) -> Option<String> {
    if !matches!(url.scheme(), "http" | "https") || is_local(url) {
        return None;
    }
    let host = url.host_str()?;
    let host = host.strip_prefix("www.").unwrap_or(host);
    let port = url.port().map(|port| format!(":{port}"));
    // Without encryption, anyone on the way can change the page.
    let scheme = if url.scheme() == "http" {
        "http://"
    } else {
        ""
    };
    Some(format!("{scheme}{host}{}", port.unwrap_or_default()))
}

/// Reads what a person or an agent writes: `3000`, `localhost:3000/a`, `/a`,
/// `example.com`.
pub fn address(text: &str, current: Option<&str>) -> Result<Url> {
    let text = text.trim();
    let url = if text.starts_with('/') {
        let current = current.filter(|url| url.starts_with("http"));
        Url::parse(current.context("no page is open yet")?)?.join(text)?
    } else if !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit()) {
        Url::parse(&format!("http://localhost:{text}"))?
    } else if text.contains("://") {
        Url::parse(text)?
    } else {
        let url = Url::parse(&format!("http://{text}"))?;
        match is_local(&url) {
            true => url,
            false => Url::parse(&format!("https://{text}"))?,
        }
    };
    if !is_web(&url) || url.host().is_none() {
        bail!("the preview only opens web pages");
    }
    // `https://bank.com@evil.com` is a trap, and passwords do not belong here.
    if !url.username().is_empty() || url.password().is_some() {
        bail!("the preview does not open addresses with a user name");
    }
    Ok(url)
}

impl Previews {
    pub fn new(app: &AppHandle, data: PathBuf) -> Self {
        let changed = app.clone();
        Self {
            app: app.clone(),
            data,
            servers: Servers::new(move |id| tell(&changed, "preview-changed", id)),
            pages: Default::default(),
            next: AtomicU64::new(1),
            placed: Default::default(),
            moving: Default::default(),
        }
    }

    pub fn folder(&self, id: i64) -> Result<PathBuf> {
        let engine = self.app.state::<Arc<Engine>>();
        let folder = engine.store().conversation(id)?.folder;
        Ok(folder.into())
    }

    pub fn configs(&self, id: i64) -> Result<(PathBuf, Vec<ServerConfig>)> {
        let folder = self.folder(id)?;
        let configs = server_configs(&folder)?;
        Ok((folder, configs))
    }

    pub fn view(&self, id: i64) -> Result<PreviewView> {
        let folder = self.folder(id)?;
        let (configs, problem) = match server_configs(&folder) {
            Ok(configs) => (configs, None),
            Err(error) => (Vec::new(), Some(format!("{error:#}"))),
        };
        let running = self.servers.running(&folder);
        let servers = configs
            .iter()
            .map(|config| ServerView {
                name: config.name.clone(),
                command: config.shown(),
                running: running.contains(&config.name),
            })
            .collect();
        let shown = self.shown(id).ok();
        let mut view = PreviewView {
            tabs: self.tabs(id),
            url: None,
            loading: false,
            site: None,
            access: None,
            blocked: None,
            servers,
            problem,
        };
        if let Some(tab) = shown {
            let info = lock(&tab.info);
            view.site = Url::parse(&info.url).ok().as_ref().and_then(site);
            view.url = Some(info.url.clone());
            view.loading = info.loading;
            view.blocked.clone_from(&info.blocked);
        }
        if let Some(site) = &view.site {
            view.access = self.app.state::<Arc<Engine>>().site_access(id, site)?;
        }
        Ok(view)
    }

    pub fn tabs(&self, id: i64) -> Vec<TabView> {
        let pages = lock(&self.pages);
        let Some(tabs) = pages.get(&id) else {
            return Vec::new();
        };
        let view = |tab: &Tab| {
            let info = lock(&tab.info);
            TabView {
                id: tab.id,
                title: info.title.clone(),
                url: info.url.clone(),
                shown: tab.id == tabs.shown,
                agent: Some(tab.id) == tabs.agent,
            }
        };
        tabs.list.iter().map(view).collect()
    }

    fn find(&self, id: i64, wanted: impl Fn(&Tabs) -> u64) -> Result<Tab> {
        let pages = lock(&self.pages);
        pages
            .get(&id)
            .and_then(|tabs| {
                let wanted = wanted(tabs);
                tabs.list.iter().find(|tab| tab.id == wanted).cloned()
            })
            .context("no page is open: use preview_start first")
    }

    /// The tab the user sees.
    pub fn shown(&self, id: i64) -> Result<Tab> {
        self.find(id, |tabs| tabs.shown)
    }

    /// The tab the agent works in: its own, or else the one the user sees.
    pub fn agent(&self, id: i64) -> Result<Tab> {
        self.find(id, |tabs| tabs.agent.unwrap_or(tabs.shown))
    }

    /// Starts a server of the project, and opens it. The caller has the user's
    /// approval.
    pub async fn start(
        &self,
        id: i64,
        folder: &Path,
        config: &ServerConfig,
        agent: bool,
    ) -> Result<()> {
        let started = self.servers.start(id, folder, config).await;
        tell(&self.app, "preview-changed", id);
        let url = address(&started?, None)?;
        let tab = if agent {
            self.agent(id)
        } else {
            self.shown(id)
        };
        self.open(id, tab.ok(), url, agent).await
    }

    /// Opens an address in a tab, or in a new one.
    pub async fn open(&self, id: i64, tab: Option<Tab>, url: Url, agent: bool) -> Result<()> {
        match tab {
            Some(tab) => {
                self.show(id, tab.id, agent)?;
                {
                    let mut info = lock(&tab.info);
                    info.loading = true;
                    info.blocked = None;
                    info.url = url.to_string();
                }
                tab.webview.navigate(url)?;
            }
            None => self.create(id, url, agent).await?,
        }
        tell(&self.app, "preview-changed", id);
        Ok(())
    }

    /// Shows a tab. `agent` tells that the agent now works in it.
    pub fn show(&self, id: i64, tab: u64, agent: bool) -> Result<()> {
        {
            let mut pages = lock(&self.pages);
            let tabs = pages
                .get_mut(&id)
                .filter(|tabs| tabs.list.iter().any(|known| known.id == tab))
                .context("this tab is not open any more")?;
            tabs.shown = tab;
            if agent {
                tabs.agent = Some(tab);
            }
        }
        self.arrange()?;
        tell(&self.app, "preview-changed", id);
        Ok(())
    }

    pub fn close_tab(&self, id: i64, tab: u64) -> Result<()> {
        let closed = {
            let mut pages = lock(&self.pages);
            let tabs = pages.get_mut(&id).context("no page is open")?;
            let index = tabs.list.iter().position(|known| known.id == tab);
            let index = index.context("this tab is not open any more")?;
            let closed = tabs.list.remove(index);
            if tabs.agent == Some(tab) {
                tabs.agent = None;
            }
            if tabs.shown == tab {
                let next = tabs.list.get(index).or(tabs.list.last());
                tabs.shown = next.map_or(0, |next| next.id);
            }
            closed
        };
        closed.webview.close()?;
        self.arrange()?;
        tell(&self.app, "preview-changed", id);
        Ok(())
    }

    async fn create(&self, id: i64, url: Url, agent: bool) -> Result<()> {
        if self.tabs(id).len() >= MAX_TABS {
            bail!("too many tabs are open: close one first");
        }
        let number = self.next.fetch_add(1, Ordering::Relaxed);
        let info = Arc::new(Mutex::new(Info {
            url: url.to_string(),
            loading: true,
            ..Info::default()
        }));
        let refuse = {
            let (app, info) = (self.app.clone(), info.clone());
            move |url: &Url| {
                {
                    let mut info = lock(&info);
                    info.blocked = Some(url.to_string());
                    info.loading = false;
                }
                tell(&app, "preview-changed", id);
            }
        };
        let refuse_window = refuse.clone();
        let (app, loads) = (self.app.clone(), info.clone());
        let (titled, titles) = (self.app.clone(), info.clone());
        let (opener, openings) = (self.app.clone(), info.clone());
        // Starts empty, to see the console of the page from its first line.
        let blank = WebviewUrl::External(Url::parse("about:blank")?);
        let builder = WebviewBuilder::new(format!("preview-{number}"), blank)
            .data_directory(self.data.clone())
            .on_navigation(move |url| {
                let web = is_web(url);
                if !web {
                    refuse(url);
                }
                web
            })
            .on_new_window(move |url, _| {
                if !is_web(&url) || opener.state::<Previews>().tabs(id).len() >= MAX_TABS {
                    refuse_window(&url);
                    return NewWindowResponse::Deny;
                }
                lock(&openings).opening = true;
                follow(opener.clone(), openings.clone(), (id, number), url);
                NewWindowResponse::Deny
            })
            .on_download(|_, _| false)
            .on_document_title_changed(move |_, title| {
                lock(&titles).title = title;
                tell(&titled, "preview-changed", id);
            })
            .on_page_load(move |_, load| {
                if load.url().as_str() == "about:blank" {
                    return;
                }
                {
                    let mut info = lock(&loads);
                    info.url = load.url().to_string();
                    info.loading = load.event() == PageLoadEvent::Started;
                    if info.loading {
                        info.messages.clear();
                        info.blocked = None;
                    }
                }
                tell(&app, "preview-changed", id);
            });
        let window = self.app.get_window("main").context("no window")?;
        let (width, height) = DEFAULT_SIZE;
        let webview = window.add_child(
            builder,
            LogicalPosition::new(AWAY, 0.0),
            LogicalSize::new(width, height),
        )?;
        listen(&webview, info.clone())?;
        let (app, moved) = (self.app.clone(), info.clone());
        follow_inside(&webview, move |url| {
            {
                let mut info = lock(&moved);
                info.url = url;
                info.loading = false;
            }
            tell(&app, "preview-changed", id);
        })?;
        let tab = Tab {
            id: number,
            webview,
            info,
        };
        {
            let mut pages = lock(&self.pages);
            let tabs = pages.entry(id).or_default();
            tabs.list.push(tab.clone());
            tabs.shown = number;
            if agent {
                tabs.agent = Some(number);
            }
        }
        self.arrange()?;
        for method in ["Runtime.enable", "Log.enable"] {
            tab.devtools(method, json!({})).await?;
        }
        tab.webview.navigate(url)?;
        Ok(())
    }

    /// Shows the page of one conversation, if any, and only that one.
    pub fn place(&self, shown: Option<(i64, Place)>) -> Result<()> {
        *lock(&self.placed) = shown;
        self.arrange()
    }

    fn arrange(&self) -> Result<()> {
        let _moving = lock(&self.moving);
        let placed = *lock(&self.placed);
        let mut moves = Vec::new();
        for (id, tabs) in lock(&self.pages).iter() {
            for tab in &tabs.list {
                let place = placed
                    .filter(|(wanted, _)| wanted == id)
                    .map(|(_, place)| place);
                let size = place.map_or(DEFAULT_SIZE, |place| {
                    (place.width.max(1.0), place.height.max(1.0))
                });
                let position = place
                    .filter(|_| tab.id == tabs.shown)
                    .map_or((AWAY, 0.0), |place| (place.x, place.y));
                moves.push((tab.webview.clone(), position, size));
            }
        }
        for (webview, (x, y), (width, height)) in moves {
            webview.set_bounds(Rect {
                position: LogicalPosition::new(x, y).into(),
                size: LogicalSize::new(width, height).into(),
            })?;
        }
        Ok(())
    }

    /// Closes the pages of a conversation and the servers it started.
    pub async fn close(&self, id: i64) -> Result<()> {
        let tabs = lock(&self.pages).remove(&id).unwrap_or_default();
        for tab in tabs.list {
            tab.webview.close()?;
        }
        self.servers.stop_conversation(id).await
    }

    /// Asks the interface to show the preview, as the agent is using it.
    pub fn reveal(&self, id: i64) {
        tell(&self.app, "preview-shown", id);
    }

    /// Signs out of every site, in every conversation.
    pub fn clear_cookies(&self, id: i64) -> Result<()> {
        Ok(self.shown(id)?.webview.clear_all_browsing_data()?)
    }
}

impl Tab {
    /// Waits for the page to be there.
    pub async fn loaded(&self) {
        let end = Instant::now() + LOAD_TIMEOUT;
        let busy = || {
            let info = lock(&self.info);
            info.loading || info.opening
        };
        while busy() && Instant::now() < end {
            sleep(Duration::from_millis(50)).await;
        }
        // Its first scripts, and its title.
        sleep(Duration::from_millis(250)).await;
    }

    /// The page that is really there, whatever is loading.
    pub async fn current(&self) -> Result<Url> {
        let tree = self.devtools("Page.getFrameTree", json!({})).await?;
        let url = tree["frameTree"]["frame"]["url"].as_str();
        Ok(Url::parse(url.context("the page has no address")?)?)
    }

    /// Fails if the page has left the site the caller was allowed on.
    pub async fn check(&self, allowed: &Option<String>) -> Result<()> {
        if site(&self.current().await?) != *allowed {
            bail!("the page has just moved to another site: look at it again");
        }
        Ok(())
    }

    pub fn title(&self) -> String {
        lock(&self.info).title.clone()
    }

    pub fn messages(&self, errors: bool) -> Vec<String> {
        let info = lock(&self.info);
        let kept = info.messages.iter().filter(|(error, _)| *error || !errors);
        kept.map(|(_, text)| text.clone()).collect()
    }

    /// An address that the page tried to open, and that is not a web page.
    pub fn blocked(&self) -> Option<String> {
        lock(&self.info).blocked.clone()
    }

    /// `way` is back, forward or reload. Does nothing at the end of the history.
    pub async fn go(&self, way: &str) -> Result<()> {
        let step = match way {
            "back" => -1,
            "forward" => 1,
            _ => {
                self.devtools("Page.reload", json!({})).await?;
                return Ok(());
            }
        };
        let history = self
            .devtools("Page.getNavigationHistory", json!({}))
            .await?;
        let index = history["currentIndex"].as_i64().unwrap_or(0) + step;
        let entry = usize::try_from(index)
            .ok()
            .and_then(|index| history["entries"].get(index))
            // The empty page every tab starts with.
            .filter(|entry| entry["url"] != "about:blank");
        if let Some(entry) = entry {
            let params = json!({ "entryId": entry["id"] });
            self.devtools("Page.navigateToHistoryEntry", params).await?;
        }
        Ok(())
    }

    /// Calls a method of the DevTools protocol on the page.
    pub async fn devtools(&self, method: &'static str, params: Value) -> Result<Value> {
        devtools(&self.webview, method, params).await
    }

    /// Runs JavaScript in the page, and returns the value it gives. Does nothing
    /// if the page has left the allowed site.
    pub async fn evaluate(&self, allowed: &Option<String>, code: &str) -> Result<Value> {
        let current = self.current().await?;
        if site(&current) != *allowed {
            bail!("the page has just moved to another site: look at it again");
        }
        let origin = json!(current.origin().ascii_serialization());
        // Checked again inside: the page may move before the script runs.
        let guarded =
            format!("if (location.origin !== {origin}) throw new Error('the page moved');\n{code}");
        let params = json!({
            "expression": guarded, "awaitPromise": true, "replMode": true, "userGesture": true,
        });
        // A page acts as if the user were in it: else a field that gets the focus tells nobody.
        self.devtools(
            "Emulation.setFocusEmulationEnabled",
            json!({ "enabled": true }),
        )
        .await?;
        let mut answer = value(self.devtools("Runtime.evaluate", params).await?)?;
        // With `replMode`, only what the code itself awaits is waited for, not a promise
        // that it gives, such as the one of an async function.
        if let Some(object) = answer["objectId"].as_str() {
            let params = json!({
                "objectId": object, "functionDeclaration": "function () { return this }",
                "awaitPromise": true, "returnByValue": true,
            });
            answer = value(self.devtools("Runtime.callFunctionOn", params).await?)?;
        }
        Ok(answer["value"].take())
    }
}

/// What a script gave, or why it failed.
pub fn value(mut answer: Value) -> Result<Value> {
    let problem = &answer["exceptionDetails"];
    if !problem.is_null() {
        let text = problem["exception"]["description"]
            .as_str()
            .or(problem["text"].as_str());
        bail!("{}", text.unwrap_or("the script failed"));
    }
    Ok(answer["result"].take())
}

/// Opens, in a new tab, the address that a page asked a window for.
fn follow(app: AppHandle, info: Arc<Mutex<Info>>, (id, from): (i64, u64), url: Url) {
    tauri::async_runtime::spawn(async move {
        let previews = app.state::<Previews>();
        // The agent follows the links it clicks.
        let agent = previews.agent(id).is_ok_and(|tab| tab.id == from);
        let opened = previews.open(id, None, url.clone(), agent).await;
        let mut info = lock(&info);
        info.opening = false;
        if opened.is_err() {
            info.blocked = Some(url.to_string());
        }
    });
}

fn tell(app: &AppHandle, event: &str, id: i64) {
    let _ = app.emit_to("main", event, id);
}

pub async fn devtools(webview: &Webview, method: &'static str, params: Value) -> Result<Value> {
    let (sender, answer) = oneshot::channel::<Result<String>>();
    webview.with_webview(move |webview| {
        let shared = Arc::new(Mutex::new(Some(sender)));
        let give = {
            let shared = shared;
            move |result| {
                if let Some(sender) = lock(&shared).take() {
                    let _ = sender.send(result);
                }
            }
        };
        let done = give.clone();
        let handler = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(
            move |result, answer: String| {
                // The answer of a failed call explains why.
                done(result.map(|()| answer.clone()).map_err(|error| {
                    anyhow!(
                        "{}",
                        if answer.is_empty() {
                            error.to_string()
                        } else {
                            answer
                        }
                    )
                }));
                Ok(())
            },
        ));
        let name = CoTaskMemPWSTR::from(method);
        let params = CoTaskMemPWSTR::from(params.to_string().as_str());
        // SAFETY: called on the thread of the webview, with strings that live
        // until the call returns.
        let called = unsafe {
            webview.controller().CoreWebView2().and_then(|core| {
                core.CallDevToolsProtocolMethod(
                    *name.as_ref().as_pcwstr(),
                    *params.as_ref().as_pcwstr(),
                    &handler,
                )
            })
        };
        if let Err(error) = called {
            give(Err(error.into()));
        }
    })?;
    let answer = timeout(ANSWER_TIMEOUT, answer)
        .await
        .context("the page does not answer: it may be busy, or showing a dialog")?
        .context("the page was closed")??;
    Ok(serde_json::from_str(&answer)?)
}

/// Collects what the page writes to its console.
fn listen(webview: &Webview, info: Arc<Mutex<Info>>) -> Result<()> {
    webview.with_webview(move |webview| {
        for event in [
            "Runtime.consoleAPICalled",
            "Runtime.exceptionThrown",
            "Log.entryAdded",
        ] {
            let info = info.clone();
            let handler =
                DevToolsProtocolEventReceivedEventHandler::create(Box::new(move |_, args| {
                    let Some(args) = args else { return Ok(()) };
                    let mut text = Default::default();
                    // SAFETY: the pointer is valid during the call, and
                    // `take_pwstr` frees what it receives.
                    let text = unsafe {
                        args.ParameterObjectAsJson(&mut text)?;
                        take_pwstr(text)
                    };
                    if let Some(message) = message(event, &text) {
                        let messages = &mut lock(&info).messages;
                        if messages.len() == MAX_MESSAGES {
                            messages.pop_front();
                        }
                        messages.push_back(message);
                    }
                    Ok(())
                }));
            let name = CoTaskMemPWSTR::from(event);
            let mut token = 0;
            // SAFETY: called on the thread of the webview.
            let _ = unsafe {
                webview.controller().CoreWebView2().and_then(|core| {
                    core.GetDevToolsProtocolEventReceiver(*name.as_ref().as_pcwstr())?
                        .add_DevToolsProtocolEventReceived(&handler, &mut token)
                })
            };
        }
    })?;
    Ok(())
}

/// Tells when the page changes its address without loading another one, as most
/// applications do: no load begins nor ends.
fn follow_inside(webview: &Webview, moved: impl Fn(String) + Send + 'static) -> Result<()> {
    webview.with_webview(move |webview| {
        let handler = SourceChangedEventHandler::create(Box::new(move |core, args| {
            let (Some(core), Some(args)) = (core, args) else {
                return Ok(());
            };
            let (mut other, mut url) = (Default::default(), Default::default());
            // SAFETY: the pointers are valid during the call, and `take_pwstr`
            // frees what it receives.
            let url = unsafe {
                args.IsNewDocument(&mut other)?;
                if other.as_bool() {
                    return Ok(());
                }
                core.Source(&mut url)?;
                take_pwstr(url)
            };
            moved(url);
            Ok(())
        }));
        let mut token = 0;
        // SAFETY: called on the thread of the webview.
        let _ = unsafe {
            let core = webview.controller().CoreWebView2();
            core.and_then(|core| core.add_SourceChanged(&handler, &mut token))
        };
    })?;
    Ok(())
}

/// A console line, and whether it is an error.
fn message(event: &str, params: &str) -> Option<(bool, String)> {
    let params: Value = serde_json::from_str(params).ok()?;
    let (level, text) = match event {
        "Runtime.consoleAPICalled" => {
            let parts: Vec<String> = params["args"]
                .as_array()?
                .iter()
                .map(|arg| match (&arg["value"], arg["description"].as_str()) {
                    (Value::String(text), _) => text.clone(),
                    (Value::Null, Some(text)) => text.into(),
                    (value, _) => value.to_string(),
                })
                .collect();
            (params["type"].as_str()?.to_string(), parts.join(" "))
        }
        "Runtime.exceptionThrown" => {
            let details = &params["exceptionDetails"];
            let text = details["exception"]["description"]
                .as_str()
                .or(details["text"].as_str())?;
            ("error".into(), text.into())
        }
        _ => {
            let entry = &params["entry"];
            let place = entry["url"].as_str().unwrap_or_default();
            // The browser asks for it by itself: a page without one has nothing to fix.
            if Url::parse(place).is_ok_and(|url| url.path() == "/favicon.ico") {
                return None;
            }
            let text = format!("{} {place}", entry["text"].as_str()?);
            (entry["level"].as_str()?.into(), text)
        }
    };
    Some((level == "error", format!("[{level}] {text}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_without_an_icon_is_no_error() {
        let failed = |url: &str| {
            let entry = json!({ "level": "error", "text": "Failed to load: 404", "url": url });
            message("Log.entryAdded", &json!({ "entry": entry }).to_string())
        };
        assert!(failed("http://localhost:8765/favicon.ico").is_none());
        assert!(failed("http://localhost:8765/app.js").unwrap().0);
    }

    #[test]
    fn reads_addresses() {
        let open = |text: &str| address(text, Some("http://localhost:3000/a/b")).map(String::from);
        assert_eq!(open("5173").unwrap(), "http://localhost:5173/");
        assert_eq!(open("localhost:80/x").unwrap(), "http://localhost/x");
        assert_eq!(open("/c?d=1").unwrap(), "http://localhost:3000/c?d=1");
        assert_eq!(open("https://[::1]:1/").unwrap(), "https://[::1]:1/");
        assert_eq!(open("example.com/a").unwrap(), "https://example.com/a");
        for text in [
            "http://localhost@example.com",
            "https://example.com:x@evil.com",
            "http://tauri.localhost",
            "http://ipc.localhost/x",
            "file:///C:/a.html",
            "javascript:alert(1)",
            "about:blank",
            "data://text/html,a",
            "two words",
            "",
        ] {
            assert!(open(text).is_err(), "{text}");
        }
        assert!(address("/a", None).is_err());
    }

    #[test]
    fn names_the_site_to_allow() {
        let site = |text: &str| site(&Url::parse(text).unwrap());
        for local in [
            "http://localhost:3000/a",
            "http://app.localhost",
            "http://127.0.0.1",
            "about:blank",
            "chrome-error://chromewebdata/",
        ] {
            assert_eq!(site(local), None, "{local}");
        }
        for (url, name) in [
            ("https://www.example.com/a?b", "example.com"),
            ("https://EXAMPLE.com", "example.com"),
            ("https://mail.example.com", "mail.example.com"),
            ("https://localhost.example.com", "localhost.example.com"),
            ("https://example.com:8443", "example.com:8443"),
            ("http://example.com", "http://example.com"),
            ("http://192.168.0.1", "http://192.168.0.1"),
            // A letter that only looks like the real one.
            ("https://ex\u{430}mple.com", "xn--exmple-4nf.com"),
        ] {
            assert_eq!(site(url).as_deref(), Some(name));
        }
    }
}
