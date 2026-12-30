//! Whether the user is signed in to an agent, and how they sign in. The agent tells it over ACP, and does it
//! itself: SEMPER keeps nothing of this on the disk. An agent that works with several providers of models can take
//! their keys from the page of SEMPER: they only go through, see `Ask::Give`.

use std::{collections::BTreeMap, path::Path, time::Duration};

use agent_client_protocol::{
    Agent, Client, UntypedMessage,
    v1::{
        ConnectionTo,
        schema::{
            AuthAccount, AuthMethod, AuthState, AuthStatusRequest, AuthenticateRequest,
            InitializeResponse, LogoutRequest, SessionNotification, SessionOptionsRequest,
        },
    },
};
use anyhow::{Result, anyhow};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::time::timeout;

use crate::{
    AgentConfig,
    connectors::program,
    session::{capabilities_alone, greet, spawn},
    setup::{self, Setting},
};

/// To start, and to answer.
const ANSWER: Duration = Duration::from_secs(60);
/// Extensions of ACP, announced as `providers` in the `_meta` of the agent: it lists the providers of models of
/// the user, takes a key and forgets it. The `providers/set` that ACP prepares is for the address of a gateway,
/// and knows neither a name nor whether a key is there.
const PROVIDERS: &str = "_providers/list";
const GIVE: &str = "_providers/set";
const REMOVE: &str = "_providers/remove";

/// The user may have to find a password.
const SIGN_IN: Duration = Duration::from_secs(10 * 60);

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Login {
    pub state: LoginState,
    pub accounts: Vec<LoginAccount>,
    /// The ways to sign in.
    pub ways: Vec<LoginWay>,
    /// The agent can forget the account.
    pub leaves: bool,
    /// It can erase a conversation that the user deletes.
    pub erases: bool,
    /// Where its models come from. None: it does not say.
    pub providers: Option<Providers>,
}

/// The providers of models of an agent, as it tells them. No key is ever in it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Providers {
    pub providers: Vec<Provider>,
    /// What it asks to add one that it does not know. Empty: it cannot.
    pub other: Vec<ProviderField>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Provider {
    pub id: String,
    pub name: String,
    /// Why it can be used: `vault`, `variable`, `address` or `local`. None: it is still to be added.
    pub from: Option<String>,
    /// The variable of Windows that has its key.
    pub variable: Option<String>,
    pub models: usize,
    /// Its place among those that most people look for.
    pub common: Option<usize>,
    pub removable: bool,
    pub fields: Vec<ProviderField>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct ProviderField {
    pub id: String,
    pub name: String,
    pub secret: bool,
    pub required: bool,
}

/// What the user wrote for a provider. It may hold a key: never shown, never kept.
#[derive(Deserialize)]
pub struct Gift {
    /// None: one that the agent does not know.
    pub id: Option<String>,
    pub values: BTreeMap<String, String>,
    /// The user saw what the agent said of it, and wants it.
    #[serde(default)]
    pub anyway: bool,
}

/// What the agent did with it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Given {
    /// `kept`, or what the user must look at.
    pub outcome: String,
    /// The provider took the key.
    pub checked: bool,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum LoginState {
    SignedIn,
    SignedOut,
    /// As with a model of this computer.
    NotNeeded,
    /// The agent does not say.
    #[default]
    Unknown,
}

/// Only to be shown.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct LoginAccount {
    pub label: String,
    pub description: Option<String>,
    pub active: bool,
    pub name: Option<String>,
    pub email: Option<String>,
    pub organization: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct LoginWay {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    /// The agent asks in a terminal. Otherwise it does it alone, most often in the browser.
    pub terminal: bool,
}

/// A program to run in sight of the user.
#[derive(Debug, Clone)]
pub struct InSight {
    pub program: std::path::PathBuf,
    pub args: Vec<String>,
    pub env: Vec<(String, String)>,
    /// Variables of SEMPER that it does not get.
    pub hidden: Vec<String>,
}

pub(crate) enum Ask {
    Look,
    /// With one of the ways that need no terminal.
    SignIn(String),
    SignOut,
    Give(Gift),
    Remove(String),
}

/// What an agent tells without a conversation.
pub(crate) struct Told {
    pub login: Login,
    /// How a conversation would begin. `None` when it only says it in one.
    pub settings: Option<Vec<Setting>>,
    pub given: Option<Given>,
}

impl Login {
    /// What the agent tells later: the ways stay.
    pub(crate) fn learn(&mut self, state: &AuthState, accounts: Vec<AuthAccount>) {
        self.state = match state {
            AuthState::Authenticated => LoginState::SignedIn,
            AuthState::Unauthenticated => LoginState::SignedOut,
            AuthState::NotRequired => LoginState::NotNeeded,
            _ => LoginState::Unknown,
        };
        self.accounts = accounts
            .into_iter()
            .map(|account| LoginAccount {
                label: account.label,
                description: account.description,
                active: account.active == Some(true),
                name: account.name,
                email: account.email,
                organization: account.organization,
            })
            .collect();
    }
}

pub(crate) fn ways(hello: &InitializeResponse) -> Vec<LoginWay> {
    let methods = hello.auth_methods.iter();
    methods
        .filter_map(|method| match method {
            AuthMethod::Terminal(way) => Some(LoginWay {
                id: way.id.to_string(),
                name: way.name.clone(),
                description: way.description.clone(),
                terminal: true,
            }),
            AuthMethod::Agent(way) => Some(LoginWay {
                id: way.id.to_string(),
                name: way.name.clone(),
                description: way.description.clone(),
                terminal: false,
            }),
            _ => None,
        })
        .collect()
}

/// Asks a process of its own, stopped afterwards.
pub(crate) async fn consult(config: &AgentConfig, folder: &Path, ask: Ask) -> Result<Told> {
    let limit = match ask {
        Ask::SignIn(_) => SIGN_IN,
        _ => ANSWER,
    };
    let limit = (limit, "sign_in_late");
    with_agent(
        config,
        folder,
        limit,
        |_| {},
        async |connection, hello| {
            let mut given = None;
            match ask {
                Ask::Look => {}
                Ask::Give(gift) => {
                    let Gift { id, values, anyway } = gift;
                    let gift = json!({ "id": id, "values": values, "anyway": anyway });
                    given = Some(serde_json::from_value(
                        extra(&connection, GIVE, gift).await?,
                    )?);
                }
                Ask::Remove(id) => {
                    extra(&connection, REMOVE, json!({ "id": id })).await?;
                }
                Ask::SignIn(way) => {
                    let request = connection.send_request(AuthenticateRequest::new(way));
                    request
                        .block_task()
                        .await
                        .map_err(|error| anyhow!("{error}"))?;
                }
                Ask::SignOut => {
                    let request = connection.send_request(LogoutRequest::new());
                    request
                        .block_task()
                        .await
                        .map_err(|error| anyhow!("{error}"))?;
                }
            }
            let offered = &hello.agent_capabilities;
            let mut login = Login {
                ways: ways(&hello),
                leaves: offered.auth.logout.is_some(),
                erases: offered.session_capabilities.delete.is_some(),
                ..Login::default()
            };
            if offered.auth.status.is_some() {
                let request = connection.send_request(AuthStatusRequest::new());
                if let Ok(status) = request.block_task().await {
                    login.learn(&status.state, status.accounts);
                }
            }
            let meta = hello.meta.as_ref();
            if meta.is_some_and(|meta| meta.get("providers").is_some_and(Value::is_object)) {
                let told = extra(&connection, PROVIDERS, json!({})).await?;
                login.providers = Some(serde_json::from_value(told)?);
            }
            let mut settings = None;
            if offered.session_capabilities.options.is_some()
                && login.state != LoginState::SignedOut
            {
                let request = connection.send_request(SessionOptionsRequest::new(folder));
                if let Ok(options) = request.block_task().await {
                    let modes = options.modes.as_ref();
                    settings = Some(setup::settings(
                        options.config_options.unwrap_or_default(),
                        modes,
                    ));
                }
            }
            Ok(Told {
                login,
                settings,
                given,
            })
        },
    )
    .await
}

/// What is not in ACP. An error has the words of the agent, which says no key in them.
async fn extra(connection: &ConnectionTo<Agent>, method: &str, params: Value) -> Result<Value> {
    let request = UntypedMessage::new(method, params).map_err(|error| anyhow!("{error}"))?;
    let answer = connection.send_request(request).block_task().await;
    answer.map_err(|error| anyhow!("{}", error.message))
}

/// What signs in to the agent in a terminal: its own program, as SEMPER starts it.
pub(crate) async fn in_sight(config: &AgentConfig, folder: &Path, way: &str) -> Result<InSight> {
    let found = with_agent(
        config,
        folder,
        (ANSWER, "sign_in_late"),
        |_| {},
        async |_, hello| {
            let mut methods = hello.auth_methods.into_iter();
            Ok(methods.find_map(|method| match method {
                AuthMethod::Terminal(it) if it.id.to_string() == way => Some(it),
                _ => None,
            }))
        },
    );
    let method = found.await?.ok_or_else(|| anyhow!("sign_in_none"))?;
    let mut env = config.env.clone();
    env.extend(method.env);
    let ours = std::env::vars_os().map(|(name, _)| name.to_string_lossy().into_owned());
    Ok(InSight {
        program: program(&config.command)?,
        args: [config.args.clone(), method.args].concat(),
        env: env.into_iter().collect(),
        hidden: ours.filter(|name| config.hides(name)).collect(),
    })
}

/// A process of its own, stopped afterwards. `limit`: how long, and the error then. `hear` gets what
/// the agent tells meanwhile.
pub(crate) async fn with_agent<T>(
    config: &AgentConfig,
    folder: &Path,
    (limit, late): (Duration, &str),
    mut hear: impl FnMut(SessionNotification) + Send + 'static,
    work: impl AsyncFnOnce(ConnectionTo<Agent>, InitializeResponse) -> Result<T>,
) -> Result<T> {
    let (mut child, transport) = spawn(config, folder).await?;
    if let Some(mut stderr) = child.stderr().take() {
        tokio::spawn(async move { tokio::io::copy(&mut stderr, &mut tokio::io::sink()).await });
    }
    let talk = Client
        .v1()
        .on_receive_notification(
            async move |notification: SessionNotification, _cx| {
                hear(notification);
                Ok(())
            },
            agent_client_protocol::on_receive_notification!(),
        )
        .connect_with(transport, async move |connection: ConnectionTo<Agent>| {
            let hello = match greet(&connection, capabilities_alone()).await {
                Ok(hello) => hello,
                Err(error) => return Ok(Err(error)),
            };
            Ok(work(connection, hello).await)
        });
    let result = timeout(limit, talk).await;
    let _ = child.start_kill();
    let _ = timeout(Duration::from_secs(5), child.wait()).await;
    result
        .map_err(|_| anyhow!("{late}"))?
        .map_err(|error| anyhow!("the agent stopped: {error}"))?
}
