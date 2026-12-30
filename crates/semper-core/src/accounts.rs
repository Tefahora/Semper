//! Signing in to a service that offers its tools at an address (OAuth, as MCP
//! asks for). The user does it in their browser. What it gives stays in the
//! vault of Windows and in SEMPER: agents never get it, see `tools::relay`.

use std::{collections::HashMap, time::Duration};

use anyhow::{Context, Result, anyhow, bail};
use async_trait::async_trait;
use reqwest::{
    Url,
    header::{HeaderMap, HeaderName, HeaderValue},
};
use rmcp::transport::{
    StreamableHttpClientTransport,
    auth::{
        AuthClient, AuthError, AuthorizationManager, CredentialStore, OAuthClientConfig,
        StoredCredentials,
    },
    streamable_http_client::StreamableHttpClientTransportConfig,
};
use serde::{Deserialize, Serialize};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
    sync::{Mutex, mpsc, oneshot},
    task::JoinSet,
    time::timeout,
};

use crate::vault;

/// To find a password, and a second factor.
const SIGN_IN: Duration = Duration::from_secs(10 * 60);
const REACH: Duration = Duration::from_secs(20);
const READ: Duration = Duration::from_secs(10);
const LONGEST_REQUEST: usize = 16 << 10;
/// What the browser comes back to.
const CALLBACK: &str = "/callback";

pub(crate) type Client = AuthClient<reqwest::Client>;
/// A session with a server, that takes and gives its messages.
pub(crate) type Link<C> = StreamableHttpClientTransport<C>;

/// What the browser shows once the user is back from the service.
#[derive(Debug, Clone, Deserialize)]
pub struct SignInPages {
    pub done: String,
    pub failed: String,
}

#[derive(Serialize, Deserialize)]
struct Kept {
    /// The access is for this address only.
    url: String,
    redirect: String,
    /// Some services give one to the app, on top of its name.
    secret: Option<String>,
    credentials: StoredCredentials,
}

fn kept(name: &str) -> Option<Kept> {
    serde_json::from_str(&vault::read_long(name).ok()?).ok()
}

/// Where the library keeps what it gets, for one address.
struct Store {
    name: String,
    url: String,
    redirect: String,
    secret: Option<String>,
}

#[async_trait]
impl CredentialStore for Store {
    async fn load(&self) -> Result<Option<StoredCredentials>, AuthError> {
        let kept = kept(&self.name).filter(|kept| kept.url == self.url);
        Ok(kept.map(|kept| kept.credentials))
    }

    async fn save(&self, credentials: StoredCredentials) -> Result<(), AuthError> {
        let kept = Kept {
            url: self.url.clone(),
            redirect: self.redirect.clone(),
            secret: self.secret.clone(),
            credentials,
        };
        let failed = |error: String| AuthError::CredentialStoreError(error);
        let text = serde_json::to_string(&kept).map_err(|error| failed(error.to_string()))?;
        vault::keep_long(&self.name, &text).map_err(|error| failed(format!("{error:#}")))
    }

    async fn clear(&self) -> Result<(), AuthError> {
        vault::forget_long(&self.name);
        Ok(())
    }

    async fn on_refresh_token_rejected(&self, _: &StoredCredentials) -> Result<(), AuthError> {
        // The service took the access back: the user has to sign in again.
        self.clear().await
    }
}

#[derive(Default)]
pub(crate) struct Accounts {
    /// One for all the conversations: a service may give a new key each time, and
    /// refuse the one before.
    clients: Mutex<HashMap<String, (String, Client)>>,
    /// Dropped to give up the one in progress.
    signing: std::sync::Mutex<Option<oneshot::Sender<()>>>,
}

fn http() -> Result<reqwest::Client> {
    // The secrets of the user are for the address they wrote.
    Ok(reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(REACH)
        .build()?)
}

/// What a service answers can be a whole page.
fn short(error: &impl std::fmt::Display) -> String {
    error.to_string().chars().take(300).collect()
}

fn told(error: AuthError) -> anyhow::Error {
    match &error {
        AuthError::NoAuthorizationSupport
        | AuthError::MetadataError(_)
        | AuthError::AuthorizationServersUnavailable { .. }
        | AuthError::ProtectedResourceMetadataInvalid { .. } => {
            anyhow!("sign_in_none\n{}", short(&error))
        }
        AuthError::HttpError(_) | AuthError::DiscoveryRequestFailed { .. } => {
            anyhow!("server_unreachable\n{}", short(&error))
        }
        AuthError::AuthorizationRequired => anyhow!("account_missing"),
        _ => anyhow!("sign_in_failed\n{}", short(&error)),
    }
}

impl Accounts {
    /// Whether the user signed in, without asking the service.
    pub fn has(name: &str, url: &str) -> bool {
        kept(name).is_some_and(|kept| kept.url == url)
    }

    /// `name` is the one of the secret.
    pub async fn client(&self, name: &str, url: &str) -> Result<Client> {
        let mut clients = self.clients.lock().await;
        if let Some((known, client)) = clients.get(name)
            && known == url
            && Self::has(name, url)
        {
            return Ok(client.clone());
        }
        let kept = kept(name).filter(|kept| kept.url == url);
        let kept = kept.context("account_missing")?;
        let mut manager = AuthorizationManager::new(url).await.map_err(told)?;
        manager.set_credential_store(Store {
            name: name.into(),
            url: url.into(),
            redirect: kept.redirect.clone(),
            secret: kept.secret.clone(),
        });
        let opening = timeout(REACH, manager.initialize_from_store());
        let opened = opening.await.ok().context("server_unreachable")?;
        if !opened.map_err(told)? {
            bail!("account_missing");
        }
        // The library does not keep the secret.
        if let Some(secret) = kept.secret {
            let id = kept.credentials.client_id;
            let config = OAuthClientConfig::new(id, kept.redirect).with_client_secret(secret);
            manager.configure_client(config).map_err(told)?;
        }
        let client = AuthClient::new(http()?, manager);
        clients.insert(name.into(), (url.into(), client.clone()));
        Ok(client)
    }

    pub fn forget(&self, name: &str) {
        vault::forget_long(name);
    }

    /// Whoever waits for the sign-in in progress is told `sign_in_stopped`.
    pub fn stop(&self) {
        self.signing().take();
    }

    fn signing(&self) -> std::sync::MutexGuard<'_, Option<oneshot::Sender<()>>> {
        let signing = self.signing.lock();
        signing.unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// `app` is the name the service shows. `open` shows an address in the browser
    /// of the user.
    pub async fn sign_in(
        &self,
        name: &str,
        url: &str,
        app: &str,
        pages: &SignInPages,
        open: impl FnOnce(&str) -> Result<()>,
    ) -> Result<()> {
        let (stop, stopped) = oneshot::channel();
        // Only one at a time: this gives up the one before.
        *self.signing() = Some(stop);
        let manager = tokio::select! {
            result = timeout(SIGN_IN, ask(name, url, app, pages, open)) => {
                result.ok().context("sign_in_late")??
            }
            _ = stopped => bail!("sign_in_stopped"),
        };
        let client = AuthClient::new(http()?, manager);
        let mut clients = self.clients.lock().await;
        clients.insert(name.into(), (url.into(), client));
        Ok(())
    }
}

/// Https, or a server of this computer. A name before the host would hide where it leads.
pub(crate) fn is_page(address: &str) -> bool {
    let Ok(url) = Url::parse(address) else {
        return false;
    };
    if !url.username().is_empty() || url.password().is_some() {
        return false;
    }
    let local = ["localhost", "127.0.0.1", "[::1]"];
    url.scheme() == "https"
        || url.scheme() == "http" && url.host_str().is_some_and(|host| local.contains(&host))
}

async fn ask(
    name: &str,
    url: &str,
    app: &str,
    pages: &SignInPages,
    open: impl FnOnce(&str) -> Result<()>,
) -> Result<AuthorizationManager> {
    let door = TcpListener::bind("127.0.0.1:0").await?;
    let redirect = format!("http://{}{CALLBACK}", door.local_addr()?);
    let mut manager = AuthorizationManager::new(url).await.map_err(told)?;
    let found = manager.resolve_metadata().await.map_err(told)?;
    let described = found.source.is_discovered();
    manager.set_metadata(found.metadata);
    let scopes = manager.select_initial_scopes(&[]).await;
    let scopes: Vec<&str> = scopes.iter().map(String::as_str).collect();
    // The app has no name of its own there: it asks for one each time.
    let registered = manager.register_client(app, &redirect, &scopes).await;
    let config = registered.map_err(|error| match described {
        true => anyhow!("sign_in_closed\n{}", short(&error)),
        false => anyhow!("sign_in_none"),
    })?;
    manager.set_credential_store(Store {
        name: name.into(),
        url: url.into(),
        redirect,
        secret: config.client_secret,
    });
    let address = manager.get_authorization_url(&scopes).await;
    let address = address.map_err(told)?;
    if !is_page(&address) {
        bail!("sign_in_failed\n{}", short(&address));
    }
    let asked = Url::parse(&address)?;
    let expected = parameter(&asked, "state").context("sign_in_failed")?;
    open(&address)?;

    let (back, mut browser) = answer(&door, &expected).await?;
    let result = finish(&manager, &back).await;
    let page = match result {
        Ok(()) => &pages.done,
        Err(_) => &pages.failed,
    };
    reply(&mut browser, "200 OK", page).await;
    result.map(|()| manager)
}

async fn finish(manager: &AuthorizationManager, back: &Url) -> Result<()> {
    if let Some(error) = parameter(back, "error") {
        if error == "access_denied" {
            bail!("sign_in_refused");
        }
        let more = parameter(back, "error_description").unwrap_or_default();
        bail!("sign_in_failed\n{}", short(&format!("{error} {more}")));
    }
    let code = parameter(back, "code").context("sign_in_failed")?;
    let state = parameter(back, "state").context("sign_in_failed")?;
    let issuer = parameter(back, "iss");
    let exchange = manager.exchange_code_for_token_with_issuer(&code, &state, issuer.as_deref());
    let exchange = timeout(REACH, exchange).await;
    let exchange = exchange.ok().context("server_unreachable")?;
    exchange.map(|_| ()).map_err(told)
}

fn parameter(url: &Url, name: &str) -> Option<String> {
    let mut pairs = url.query_pairs();
    pairs.find_map(|(key, value)| (key == name).then(|| value.into_owned()))
}

/// Waits for the browser to come back. Anything on the computer can knock at
/// the door: only who knows `state` is heard.
async fn answer(door: &TcpListener, state: &str) -> Result<(Url, TcpStream)> {
    let (heard, mut waiting) = mpsc::channel(1);
    let mut visitors = JoinSet::new();
    loop {
        tokio::select! {
            visitor = door.accept() => {
                let (mut stream, _) = visitor?;
                let (heard, state) = (heard.clone(), state.to_string());
                // Browsers open some connections and leave them silent.
                visitors.spawn(async move {
                    let asked = timeout(READ, asked(&mut stream)).await.ok().flatten();
                    let known = asked.filter(|url| {
                        url.path() == CALLBACK && parameter(url, "state") == Some(state)
                    });
                    match known {
                        Some(url) => _ = heard.send((url, stream)).await,
                        None => reply(&mut stream, "404 Not Found", "").await,
                    }
                });
            }
            Some(answer) = waiting.recv() => return Ok(answer),
        }
    }
}

/// The address a browser asks for.
async fn asked(stream: &mut TcpStream) -> Option<Url> {
    let mut head = Vec::new();
    let mut some = [0; 2048];
    while !head.windows(4).any(|end| end == b"\r\n\r\n") {
        let count = stream.read(&mut some).await.ok()?;
        if count == 0 || head.len() > LONGEST_REQUEST {
            return None;
        }
        head.extend_from_slice(&some[..count]);
    }
    let head = String::from_utf8(head).ok()?;
    let path = head.strip_prefix("GET ")?.split(' ').next()?;
    let path = path.starts_with('/').then_some(path)?;
    Url::parse(&format!("http://127.0.0.1{path}")).ok()
}

async fn reply(stream: &mut TcpStream, status: &str, text: &str) {
    let text = text.replace('&', "&amp;").replace('<', "&lt;");
    let page = format!(
        "<!doctype html><meta charset=\"utf-8\"><meta name=\"color-scheme\" content=\"light dark\">\
         <style>body{{font:18px system-ui;display:grid;place-items:center;min-height:90vh}}</style>\
         <p>{text}</p>"
    );
    let head = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\n\
         Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'\r\n\
         Referrer-Policy: no-referrer\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
        page.len()
    );
    let _ = stream.write_all(format!("{head}{page}").as_bytes()).await;
    let _ = stream.shutdown().await;
}

fn headers(given: &[(String, String)]) -> Result<HashMap<HeaderName, HeaderValue>> {
    let mut headers = HeaderMap::new();
    for (name, value) in given {
        let name = HeaderName::from_bytes(name.as_bytes()).context("bad_secret")?;
        let mut value = HeaderValue::from_str(value).context("bad_secret")?;
        value.set_sensitive(true);
        headers.insert(name, value);
    }
    let named = |(name, value): (Option<HeaderName>, HeaderValue)| Some((name?, value));
    Ok(headers.into_iter().filter_map(named).collect())
}

/// With an account.
pub(crate) fn link(url: &str, given: &[(String, String)], client: Client) -> Result<Link<Client>> {
    let config = StreamableHttpClientTransportConfig::with_uri(url);
    let config = config.custom_headers(headers(given)?);
    Ok(Link::with_client(client, config))
}

/// With only what the user wrote.
pub(crate) fn plain_link(url: &str, given: &[(String, String)]) -> Result<Link<reqwest::Client>> {
    let config = StreamableHttpClientTransportConfig::with_uri(url);
    let config = config.custom_headers(headers(given)?);
    Ok(Link::with_client(http()?, config))
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};

    use serde_json::{Value, json};
    use tokio::{
        io::{AsyncBufReadExt, BufReader},
        net::windows::named_pipe::ClientOptions,
    };

    use super::*;
    use crate::{Brain, ConnectorDraft, Reach};

    /// What the service knows: how many keys it gave, and those it takes.
    #[derive(Default)]
    struct Service {
        given: usize,
        access: String,
        refresh: String,
        refuses: bool,
    }

    /// A service with accounts and tools, as MCP describes them.
    async fn service() -> (String, Arc<Mutex<Service>>) {
        let door = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", door.local_addr().unwrap());
        let state = Arc::new(Mutex::new(Service::default()));
        let (address, known) = (base.clone(), state.clone());
        tokio::spawn(async move {
            while let Ok((stream, _)) = door.accept().await {
                let (base, known) = (address.clone(), known.clone());
                tokio::spawn(async move {
                    let (head, body, mut stream) = read(stream).await;
                    let answer = respond(&base, &known, &head, &body);
                    let _ = stream.write_all(answer.as_bytes()).await;
                    let _ = stream.shutdown().await;
                });
            }
        });
        (base, state)
    }

    async fn read(mut stream: TcpStream) -> (String, String, TcpStream) {
        let mut reader = BufReader::new(&mut stream);
        let (mut head, mut length) = (String::new(), 0);
        loop {
            let mut line = String::new();
            if reader.read_line(&mut line).await.unwrap_or(0) == 0 || line == "\r\n" {
                break;
            }
            let lower = line.to_lowercase();
            if let Some(count) = lower.strip_prefix("content-length:") {
                length = count.trim().parse().unwrap();
            }
            head.push_str(&line);
        }
        let mut body = vec![0; length];
        reader.read_exact(&mut body).await.unwrap();
        (head, String::from_utf8(body).unwrap(), stream)
    }

    fn respond(base: &str, state: &Mutex<Service>, head: &str, body: &str) -> String {
        let send = |status: &str, more: &str, body: String| {
            let size = body.len();
            format!(
                "HTTP/1.1 {status}\r\nContent-Length: {size}\r\nConnection: close\r\n{more}\r\n{body}"
            )
        };
        let good = |body: Value| {
            send(
                "200 OK",
                "Content-Type: application/json\r\n",
                body.to_string(),
            )
        };
        let mut state = state.lock().unwrap();
        let mut words = head.split(' ');
        let (method, path) = (words.next().unwrap(), words.next().unwrap());
        let url = Url::parse(&format!("{base}{path}")).unwrap();
        match (method, url.path()) {
            ("GET", "/.well-known/oauth-protected-resource/mcp") => good(json!({
                "resource": format!("{base}/mcp"), "authorization_servers": [base],
            })),
            ("GET", "/.well-known/oauth-authorization-server") => good(json!({
                "issuer": base,
                "authorization_endpoint": format!("{base}/authorize"),
                "token_endpoint": format!("{base}/token"),
                "registration_endpoint": format!("{base}/register"),
                "response_types_supported": ["code"],
                "code_challenge_methods_supported": ["S256"],
                "token_endpoint_auth_methods_supported": ["client_secret_post"],
            })),
            ("POST", "/register") => good(json!({
                "client_id": "app", "client_secret": "hush", "redirect_uris": [],
            })),
            ("GET", "/authorize") => {
                let get = |name| parameter(&url, name).unwrap();
                assert_eq!(get("code_challenge_method"), "S256");
                let mut back = Url::parse(&get("redirect_uri")).unwrap();
                let answer = match state.refuses {
                    true => ("error", "access_denied"),
                    false => ("code", "once"),
                };
                back.query_pairs_mut()
                    .append_pair(answer.0, answer.1)
                    .append_pair("state", &get("state"));
                send("302 Found", &format!("Location: {back}\r\n"), String::new())
            }
            ("POST", "/token") => {
                let form = Url::parse(&format!("{base}/?{body}")).unwrap();
                let get = |name| parameter(&form, name).unwrap_or_default();
                let known = match get("grant_type").as_str() {
                    "authorization_code" => {
                        get("code") == "once" && !get("code_verifier").is_empty()
                    }
                    // Each one is good only once.
                    _ => !state.refresh.is_empty() && get("refresh_token") == state.refresh,
                };
                if !known || get("client_secret") != "hush" {
                    let why = json!({ "error": "invalid_grant" }).to_string();
                    return send("400 Bad Request", "Content-Type: application/json\r\n", why);
                }
                state.given += 1;
                // Longer than what Windows keeps in one piece.
                state.access = format!("the-access-{}{}", state.given, "x".repeat(4000));
                state.refresh = format!("r{}", state.given);
                good(json!({
                    "access_token": state.access, "refresh_token": state.refresh,
                    "token_type": "Bearer", "expires_in": 3600,
                }))
            }
            ("POST", "/mcp") => {
                let key = format!("bearer {}\r\n", state.access.to_lowercase());
                if state.access.is_empty() || !head.to_lowercase().contains(&key) {
                    let more = format!(
                        "WWW-Authenticate: Bearer resource_metadata=\"{base}/.well-known/oauth-protected-resource/mcp\"\r\n"
                    );
                    return send("401 Unauthorized", &more, String::new());
                }
                let message: Value = serde_json::from_str(body).unwrap();
                let result = match message["method"].as_str().unwrap_or_default() {
                    "initialize" => json!({
                        "protocolVersion": "2025-06-18", "capabilities": { "tools": {} },
                        "serverInfo": { "name": "service", "version": "1" },
                    }),
                    "tools/list" => json!({ "tools": [
                        { "name": "search", "inputSchema": { "type": "object" } },
                    ] }),
                    "tools/call" => json!({ "content": [{ "type": "text", "text": "found" }] }),
                    _ => return send("202 Accepted", "", String::new()),
                };
                let answer = json!({ "jsonrpc": "2.0", "id": message["id"], "result": result });
                match message["method"] == "tools/call" {
                    true => send(
                        "200 OK",
                        "Content-Type: text/event-stream\r\n",
                        format!("event: message\ndata: {answer}\n\n"),
                    ),
                    false => good(answer),
                }
            }
            _ => send("404 Not Found", "", String::new()),
        }
    }

    /// What the browser of the user does, as they accept.
    fn browse(address: &str) -> Result<()> {
        let address = address.to_string();
        tokio::spawn(async move {
            let client = http().unwrap();
            let asked = client.get(address).send().await.unwrap();
            let back = asked.headers()["location"].to_str().unwrap().to_string();
            // A curious one is not heard.
            let wrong = back.replace("state=", "state=x");
            let answer = client.get(wrong).send().await.unwrap();
            assert_eq!(answer.status(), 404);
            client.get(back).send().await.unwrap();
        });
        Ok(())
    }

    fn pages() -> SignInPages {
        SignInPages {
            done: "done".into(),
            failed: "failed".into(),
        }
    }

    fn brain(name: &str) -> Arc<Brain> {
        let folder = std::env::temp_dir().join(format!("semper-account-{name}"));
        let _ = std::fs::remove_dir_all(&folder);
        Arc::new(Brain::new(folder))
    }

    fn draft(base: &str, account: bool) -> ConnectorDraft {
        ConnectorDraft {
            name: "service".into(),
            reach: Reach::Address {
                url: format!("{base}/mcp"),
            },
            secrets: Default::default(),
            account,
        }
    }

    #[tokio::test]
    async fn an_agent_uses_an_account_without_its_key() {
        let (base, service) = service().await;
        let brain = brain("relay");
        let refused = brain.try_connector(&draft(&base, false)).await;
        assert_eq!(refused.unwrap_err().to_string(), "server_refuses");
        brain.save_connector(&draft(&base, false), false).unwrap();
        brain
            .sign_in("service", "App", &pages(), browse)
            .await
            .unwrap();
        assert!(brain.connectors().unwrap()[0].account);
        let tools = brain.try_connector(&draft(&base, true)).await.unwrap();
        assert_eq!(tools[0].name, "search");

        // SEMPER starts again, and the service wants a new key.
        let again = Arc::new(Brain::new(brain.folder().unwrap().clone()));
        service.lock().unwrap().access = "other".into();
        let given = again.given_connectors(Some("bridge.exe".as_ref()));
        assert!(given.missing.is_empty() && given.hosts.len() == 1);
        let text = format!("{:?}", given.servers);
        assert!(
            !text.contains("the-access") && !text.contains("http"),
            "{text}"
        );
        let agent_client_protocol::v1::schema::McpServer::Stdio(server) = &given.servers[0] else {
            panic!("{text}");
        };
        let pipe = ClientOptions::new().open(&server.args[1]).unwrap();
        let (reader, mut writer) = tokio::io::split(pipe);
        let mut lines = BufReader::new(reader).lines();
        writer
            .write_all(format!("{}\n", server.env[0].value).as_bytes())
            .await
            .unwrap();
        let mut ask = async |messages: &[Value]| -> Value {
            for message in messages {
                writer
                    .write_all(format!("{message}\n").as_bytes())
                    .await
                    .unwrap();
            }
            let line = timeout(REACH, lines.next_line()).await.unwrap();
            serde_json::from_str(&line.unwrap().unwrap()).unwrap()
        };
        let hello = json!({ "jsonrpc": "2.0", "id": "h", "method": "initialize", "params": {
            "protocolVersion": "2025-06-18", "capabilities": {},
            "clientInfo": { "name": "agent", "version": "1" },
        } });
        // A newer question than this service knows: it answers nothing to it.
        let probe = json!({ "jsonrpc": "2.0", "id": "p", "method": "server/discover" });
        let answer = ask(&[probe]).await;
        assert!(
            answer["id"] == "p" && answer.get("error").is_some(),
            "{answer}"
        );
        assert_eq!(
            ask(&[hello]).await["result"]["serverInfo"]["name"],
            "service"
        );
        assert_eq!(service.lock().unwrap().given, 2);
        let ready = json!({ "jsonrpc": "2.0", "method": "notifications/initialized" });
        let list = json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/list" });
        assert_eq!(
            ask(&[ready, list]).await["result"]["tools"][0]["name"],
            "search"
        );
        let call = json!({ "jsonrpc": "2.0", "id": 2, "method": "tools/call",
            "params": { "name": "search", "arguments": {} } });
        let answer = ask(std::slice::from_ref(&call)).await;
        assert_eq!(answer["result"]["content"][0]["text"], "found");

        // The user takes the access back, there.
        let refused = Service::default();
        *service.lock().unwrap() = refused;
        let answer = ask(&[call]).await.to_string();
        assert!(
            answer.contains("\"id\":2") && answer.contains("error"),
            "{answer}"
        );
        let given = again.given_connectors(Some("bridge.exe".as_ref()));
        assert_eq!(given.missing, ["service"]);
        again.delete_connector("service").unwrap();
    }

    #[tokio::test]
    async fn an_access_is_only_for_its_address() {
        let (base, service) = service().await;
        let brain = brain("address");
        brain.save_connector(&draft(&base, false), false).unwrap();
        service.lock().unwrap().refuses = true;
        let refused = brain.sign_in("service", "App", &pages(), browse).await;
        assert_eq!(refused.unwrap_err().to_string(), "sign_in_refused");
        assert!(!brain.connectors().unwrap()[0].account);

        // Given up by the user, who closed the page.
        let shown = pages();
        let waiting = brain.sign_in("service", "App", &shown, |_| Ok(()));
        let stop = async {
            tokio::time::sleep(Duration::from_millis(300)).await;
            brain.stop_sign_in();
        };
        let (stopped, ()) = tokio::join!(waiting, stop);
        assert_eq!(stopped.unwrap_err().to_string(), "sign_in_stopped");

        service.lock().unwrap().refuses = false;
        brain
            .sign_in("service", "App", &pages(), browse)
            .await
            .unwrap();
        let file = std::fs::read_to_string(brain.folder().unwrap().join("servers.json")).unwrap();
        assert!(!file.contains("the-access") && !file.contains("hush"));
        // The same name elsewhere gets nothing.
        let elsewhere = draft("https://other.example", true);
        let refused = brain.try_connector(&elsewhere).await;
        assert_eq!(refused.unwrap_err().to_string(), "account_missing");
        brain.save_connector(&elsewhere, true).unwrap();
        assert!(!brain.connectors().unwrap()[0].account);
        brain.save_connector(&draft(&base, true), true).unwrap();
        let refused = brain.try_connector(&draft(&base, true)).await;
        assert_eq!(refused.unwrap_err().to_string(), "account_missing");
    }

    #[test]
    fn only_a_page_is_opened() {
        for good in [
            "https://a.b/c?d=e",
            "http://127.0.0.1:8/x",
            "http://localhost/x",
        ] {
            assert!(is_page(good), "{good}");
        }
        for bad in [
            "http://a.b",
            "file:///C:/x.exe",
            "ms-settings:x",
            r"C:\x.exe",
            "",
        ] {
            assert!(!is_page(bad), "{bad}");
        }
    }
}
