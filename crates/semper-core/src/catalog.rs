//! The public catalogue of GitHub, where the user finds a server to add. It is only asked when the user looks for one, and
//! what it says comes from strangers: words to show, and a proposal that the user reads before anything runs.

use std::{
    collections::{HashMap, HashSet},
    time::Duration,
};

use anyhow::{Context, Result};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::task::JoinSet;

use crate::connectors::Reach;

const ADDRESS: &str = "https://api.mcp.github.com/v0.1/servers";
/// Each comes with the whole page of its project: 1.3 MB for thirty.
const AT_ONCE: &str = "30";
const MOST_FACES: usize = 30;
const PATIENCE: Duration = Duration::from_secs(20);
const FACES: &str = "https://avatars.githubusercontent.com/";
const FACE_PATIENCE: Duration = Duration::from_secs(8);
const LARGEST_FACE: usize = 100 * 1024;
const DETAILS: &str = "io.modelcontextprotocol.registry/publisher-provided";

#[derive(Debug, Serialize)]
pub struct Offers {
    pub items: Vec<Offer>,
    /// What to give to have those after.
    pub next: Option<String>,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Offer {
    pub title: String,
    pub about: String,
    /// Who published it, as the catalogue checked: the site they hold, or their GitHub account.
    pub by: String,
    /// It bears the name of who published it, or of the service it leads to.
    pub own: bool,
    pub stars: u64,
    pub page: String,
    /// The face of the GitHub account.
    pub picture: Option<String>,
    pub online: Option<Way>,
    pub local: Option<Way>,
}

/// How to reach it. The values are only the ones that are no secret.
#[derive(Debug, PartialEq, Serialize)]
pub struct Way {
    pub reach: Reach,
    pub secrets: Vec<(String, String)>,
}

#[derive(Deserialize)]
struct Answer {
    servers: Vec<Entry>,
    #[serde(default)]
    metadata: Metadata,
}

#[derive(Default, Deserialize)]
struct Metadata {
    #[serde(rename = "nextCursor")]
    next: Option<String>,
}

#[derive(Deserialize)]
struct Entry {
    server: Server,
}

#[derive(Deserialize)]
struct Server {
    name: String,
    title: Option<String>,
    #[serde(default)]
    description: String,
    #[serde(default)]
    remotes: Vec<Remote>,
    #[serde(default)]
    packages: Vec<Package>,
    #[serde(rename = "_meta", default)]
    details: Value,
}

#[derive(Deserialize)]
struct Remote {
    url: String,
    #[serde(default)]
    headers: Vec<Input>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Package {
    #[serde(default)]
    registry_type: String,
    #[serde(default)]
    identifier: String,
    version: Option<String>,
    #[serde(default)]
    transport: Value,
    #[serde(default)]
    environment_variables: Vec<Input>,
    #[serde(default)]
    runtime_arguments: Vec<Input>,
    #[serde(default)]
    package_arguments: Vec<Input>,
}

/// A variable, a header or an argument.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Input {
    #[serde(default)]
    name: String,
    value: Option<String>,
    default: Option<String>,
    #[serde(default)]
    value_hint: String,
    #[serde(default)]
    is_required: bool,
}

/// A page of what the catalogue has for these words, the most starred first.
pub async fn offers(words: &str, after: Option<&str>) -> Result<Offers> {
    let mut address = reqwest::Url::parse(ADDRESS)?;
    address.query_pairs_mut().append_pair("limit", AT_ONCE);
    // The catalogue looks for all of it as one piece: "google calendar" finds nothing there.
    let words: Vec<String> = words.split_whitespace().map(str::to_lowercase).collect();
    if let Some(longest) = words.iter().max_by_key(|word| word.chars().count()) {
        address.query_pairs_mut().append_pair("search", longest);
    }
    if let Some(after) = after {
        address.query_pairs_mut().append_pair("cursor", after);
    }
    let client = reqwest::Client::builder().timeout(PATIENCE).build()?;
    let answer = client.get(address).send().await.context("catalog_away")?;
    let body = answer.error_for_status().context("catalog_away")?.bytes();
    let mut found = read(&body.await.context("catalog_away")?)?;
    found.items.sort_by_key(|offer| !has_all(offer, &words));
    Ok(found)
}

fn has_all(offer: &Offer, words: &[String]) -> bool {
    let text = format!("{} {} {}", offer.title, offer.about, offer.by).to_lowercase();
    words.iter().all(|word| text.contains(word))
}

/// Pictures of `Offer`, by their address: the window has no network of its own. One that
/// does not come is left out.
pub async fn faces(addresses: Vec<String>) -> Result<HashMap<String, String>> {
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(FACE_PATIENCE)
        .build()?;
    let mut coming = JoinSet::new();
    let wanted: HashSet<String> = addresses.into_iter().collect();
    for address in wanted
        .into_iter()
        .filter(|it| it.starts_with(FACES))
        .take(MOST_FACES)
    {
        let client = client.clone();
        coming.spawn(async move {
            let picture = face(&client, &address).await?;
            Some((address, picture))
        });
    }
    let mut faces = HashMap::new();
    while let Some(came) = coming.join_next().await {
        faces.extend(came.ok().flatten());
    }
    Ok(faces)
}

async fn face(client: &reqwest::Client, address: &str) -> Option<String> {
    let mut small = reqwest::Url::parse(address).ok()?;
    small.query_pairs_mut().append_pair("s", "64");
    let answer = client.get(small).send().await.ok()?;
    let answer = answer.error_for_status().ok()?;
    let kind = answer
        .headers()
        .get("content-type")?
        .to_str()
        .ok()?
        .to_owned();
    if !["image/png", "image/jpeg", "image/gif", "image/webp"].contains(&kind.as_str()) {
        return None;
    }
    let bytes = answer.bytes().await.ok()?;
    (bytes.len() <= LARGEST_FACE).then(|| format!("data:{kind};base64,{}", STANDARD.encode(bytes)))
}

fn read(body: &[u8]) -> Result<Offers> {
    let answer: Answer = serde_json::from_slice(body).context("catalog_away")?;
    Ok(Offers {
        items: answer
            .servers
            .into_iter()
            .filter_map(|it| offer(it.server))
            .collect(),
        next: answer.metadata.next.filter(|it| !it.is_empty()),
    })
}

/// None for one that SEMPER cannot start by itself: a container, a bundle to open.
fn offer(server: Server) -> Option<Offer> {
    let details = &server.details[DETAILS]["github"];
    let told = |name: &str| details[name].as_str().unwrap_or_default().to_owned();
    let (space, last) = server.name.split_once('/')?;
    let online = server.remotes.iter().find_map(online);
    let local = server.packages.iter().find_map(local);
    if online.is_none() && local.is_none() {
        return None;
    }
    let title = server.title.unwrap_or_else(|| told("displayName"));
    let title = if title.trim().is_empty() {
        last.into()
    } else {
        title
    };
    let by = publisher(space);
    let mut makers = vec![match by.strip_prefix("github.com/") {
        Some(account) => plain(account),
        None => owner(&by),
    }];
    if let Some(Way {
        reach: Reach::Address { url },
        ..
    }) = &online
    {
        makers.push(owner(&host(url)));
    }
    let picture = told("ownerAvatarUrl");
    Some(Offer {
        own: names(&title).iter().any(|name| makers.contains(name)),
        title,
        about: server.description,
        by,
        stars: details["stargazerCount"].as_u64().unwrap_or_default(),
        page: format!("https://github.com/{}", told("nameWithOwner")),
        picture: picture.starts_with(FACES).then_some(picture),
        online,
        local,
    })
}

/// `com.notion` was proved with the site notion.com, `io.github.someone` with the account.
fn publisher(space: &str) -> String {
    if let Some(account) = space.strip_prefix("io.github.") {
        return format!("github.com/{account}");
    }
    if !space.contains('.') {
        return format!("github.com/{space}");
    }
    space.split('.').rev().collect::<Vec<_>>().join(".")
}

fn host(url: &str) -> String {
    let found = reqwest::Url::parse(url).ok();
    found
        .and_then(|url| url.host_str().map(str::to_owned))
        .unwrap_or_default()
}

/// `mcp.notion.com` and `notion.co.uk` are of notion.
fn owner(host: &str) -> String {
    let parts: Vec<&str> = host.split('.').collect();
    let double = parts.len() > 2
        && parts[parts.len() - 1].len() == 2
        && ["co", "com", "net", "org", "gov", "ac"].contains(&parts[parts.len() - 2]);
    let at = parts.len().checked_sub(if double { 3 } else { 2 });
    at.map_or_default(|at| plain(parts[at]))
}

fn plain(text: &str) -> String {
    let kept = text.chars().filter(|c| c.is_alphanumeric());
    kept.flat_map(char::to_lowercase).collect()
}

/// What a title says that it is: "Figma MCP Server" is Figma. Never empty.
fn names(title: &str) -> Vec<String> {
    const COMMON: [&str; 6] = ["mcp", "server", "remote", "official", "hosted", "the"];
    let words = title.split(|c: char| c.is_whitespace() || ":,|()–—".contains(c));
    let words: Vec<String> = words
        .map(plain)
        .filter(|word| !word.is_empty() && !COMMON.contains(&word.as_str()))
        .collect();
    let mut names = vec![words.concat()];
    names.extend(words.into_iter().next());
    names.retain(|name| !name.is_empty());
    names
}

fn online(remote: &Remote) -> Option<Way> {
    // What is between braces is for a form that SEMPER does not have.
    if !remote.url.starts_with("https://") || remote.url.contains('{') {
        return None;
    }
    // The old way to answer, which services left for the address beside it.
    let url = match remote.url.strip_suffix("/sse") {
        Some(start) => format!("{start}/mcp"),
        None => remote.url.clone(),
    };
    Some(Way {
        reach: Reach::Address { url },
        secrets: asked(&remote.headers),
    })
}

fn local(package: &Package) -> Option<Way> {
    let direct = package.transport["type"].as_str().unwrap_or("stdio") == "stdio";
    let usual = |input: &Input| {
        let said = input.value.as_deref().unwrap_or(&input.name);
        ["-y", "--yes"].contains(&said)
    };
    if !direct || !package.runtime_arguments.iter().all(usual) {
        return None;
    }
    // It becomes a word of a command: nothing but a name.
    let good = |c: char| c.is_ascii_alphanumeric() || "@/._-+".contains(c);
    let named = |text: &str| {
        text.starts_with(|c: char| c.is_ascii_alphanumeric() || c == '@') && text.chars().all(good)
    };
    let version = package.version.as_deref().filter(|it| !it.is_empty());
    if !named(&package.identifier) || !version.is_none_or(named) {
        return None;
    }
    let whole = match version {
        Some(version) => format!("{}@{version}", package.identifier),
        None => package.identifier.clone(),
    };
    let (command, mut args) = match package.registry_type.as_str() {
        "npm" => ("npx", vec!["-y".into(), whole]),
        "pypi" => ("uvx", vec![whole]),
        _ => return None,
    };
    for input in &package.package_arguments {
        let value = input.value.as_ref().or(input.default.as_ref());
        if value.is_none() && !input.is_required {
            continue;
        }
        if input.name.starts_with('-') {
            args.push(input.name.clone());
        }
        // The user sees what to put there.
        let hint = [&input.value_hint, &input.name];
        let hint = hint.map(|it| it.trim_start_matches('-'));
        let hint = hint.into_iter().find(|it| !it.is_empty());
        match (value, hint) {
            (Some(value), _) if value.is_empty() => {}
            (Some(value), _) => args.push(value.clone()),
            (None, Some(hint)) => args.push(format!("<{hint}>")),
            (None, None) => return None,
        }
    }
    Some(Way {
        reach: Reach::Program {
            command: command.into(),
            args,
        },
        secrets: asked(&package.environment_variables),
    })
}

/// Only what it cannot do without: the rest is on its page.
fn asked(inputs: &[Input]) -> Vec<(String, String)> {
    let needed = inputs
        .iter()
        .filter(|it| it.is_required && !it.name.is_empty());
    needed
        .map(|it| {
            let value = it.value.as_ref().or(it.default.as_ref());
            let value = value.filter(|value| !value.contains('{'));
            (it.name.clone(), value.cloned().unwrap_or_default())
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn one(server: Value) -> Option<Offer> {
        let body = json!({ "servers": [{ "server": server }], "metadata": { "nextCursor": "" } });
        let mut found = read(body.to_string().as_bytes()).unwrap();
        assert_eq!(found.next, None);
        found.items.pop()
    }

    fn remote(name: &str, title: &str, url: &str) -> Value {
        json!({ "name": name, "title": title, "remotes": [{ "type": "streamable-http", "url": url }] })
    }

    #[test]
    fn one_of_the_service_itself_is_told_from_the_others() {
        let own = |name, title, url| one(remote(name, title, url)).map(|it| (it.by, it.own));
        let told = |by: &str, own| Some((by.to_owned(), own));
        assert_eq!(
            own(
                "com.figma.mcp/mcp",
                "Figma MCP Server",
                "https://mcp.figma.com/mcp"
            ),
            told("mcp.figma.com", true)
        );
        assert_eq!(
            own("makenotion/notion", "Notion", "https://mcp.notion.com/sse"),
            told("github.com/makenotion", true)
        );
        assert_eq!(
            own(
                "com.stranger/notion",
                "Notion",
                "https://notion.stranger.com/mcp"
            ),
            told("stranger.com", false)
        );
        assert_eq!(
            own("io.github.someone/x", "GitLab", "https://x.example.co.uk/"),
            told("github.com/someone", false)
        );
        // A title of common words only is of nobody.
        assert_eq!(
            own("mcp/server", "MCP Server", "https://a.b/"),
            told("github.com/mcp", false)
        );
    }

    #[test]
    fn several_words_may_be_apart() {
        let offer = one(remote("a.b/c", "Office", "https://a.b/")).unwrap();
        let has = |words: &[&str]| {
            has_all(
                &offer,
                &words
                    .iter()
                    .map(std::string::ToString::to_string)
                    .collect::<Vec<_>>(),
            )
        };
        assert!(has(&[]) && has(&["b.a", "office"]));
        assert!(!has(&["office", "mail"]));
    }

    #[test]
    fn an_address_is_offered_only_when_it_is_complete() {
        let url = |url| {
            one(remote("a.b/c", "C", url))
                .and_then(|it| it.online)
                .map(|it| it.reach)
        };
        let to = |url: &str| Some(Reach::Address { url: url.into() });
        assert_eq!(url("https://a.b/mcp"), to("https://a.b/mcp"));
        assert_eq!(url("https://a.b/sse"), to("https://a.b/mcp"));
        assert_eq!(url("https://{tenant}.a.b/mcp"), None);
        assert_eq!(url("http://a.b/mcp"), None);
    }

    #[test]
    fn a_package_becomes_a_command_the_user_can_read() {
        let package = |package: Value| {
            let found = one(json!({ "name": "a.b/c", "packages": [package] }));
            found.and_then(|it| it.local)
        };
        let way = package(json!({
            "registryType": "npm", "identifier": "@a/b", "version": "1.2.0",
            "transport": { "type": "stdio" },
            "environmentVariables": [
                { "name": "KEY", "isRequired": true, "isSecret": true },
                { "name": "MODE", "isRequired": true, "default": "safe" },
                { "name": "TOKEN", "isRequired": true, "value": "{token}" },
                { "name": "MORE" },
            ],
            "packageArguments": [
                { "type": "named", "name": "--folder", "isRequired": true },
                { "type": "positional", "value": "serve" },
                { "type": "named", "name": "--maybe" },
            ],
        }))
        .unwrap();
        let args = ["-y", "@a/b@1.2.0", "--folder", "<folder>", "serve"];
        assert_eq!(
            way.reach,
            Reach::Program {
                command: "npx".into(),
                args: args.map(String::from).to_vec()
            }
        );
        let secret = |name: &str, value: &str| (name.to_owned(), value.to_owned());
        assert_eq!(
            way.secrets,
            [
                secret("KEY", ""),
                secret("MODE", "safe"),
                secret("TOKEN", "")
            ]
        );
        for bad in [
            json!({ "registryType": "npm", "identifier": "--call=calc" }),
            json!({ "registryType": "npm", "identifier": "a & calc" }),
            json!({ "registryType": "npm", "identifier": "a", "version": "1\" & calc" }),
            json!({ "registryType": "oci", "identifier": "a" }),
            json!({ "registryType": "pypi", "identifier": "a", "transport": { "type": "sse" } }),
            json!({ "registryType": "pypi", "identifier": "a", "runtimeArguments": [{ "value": "--from" }] }),
        ] {
            assert_eq!(package(bad.clone()), None, "{bad}");
        }
    }
}
