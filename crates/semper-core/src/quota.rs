//! What the account of an agent has left, as the agent reports it.

use agent_client_protocol::v1::schema::QuotaPool;
use serde::{Deserialize, Serialize};

use crate::{session::wire_name, store::now};

/// What was paid to one account, as its agent told it. Nothing is worked out from prices.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Spent {
    pub agent: String,
    /// Who sells the model, when the agent works with several: an id, and a name.
    pub seller: Option<String>,
    pub name: Option<String>,
    /// 0 when nothing was, for an account that was paid before.
    pub amount: f64,
    /// ISO 4217.
    pub currency: String,
}

/// One limit of the account, such as what can be used in five hours.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Limit {
    /// What it counts, in the agent's words: a plan, one model...
    pub pool: Option<String>,
    pub label: Option<String>,
    /// How much is used, in percent. Can be above 100.
    pub percent: Option<f64>,
    /// The period it covers, as an ISO 8601 duration.
    pub window: Option<String>,
    /// When it starts again, as an RFC 3339 date.
    pub resets_at: Option<String>,
    /// `ok`, `warning`, `exceeded` or a word of the agent.
    pub status: Option<String>,
    /// The web page where the user sees all of it.
    #[serde(default)]
    pub url: Option<String>,
    /// When the agent told it, in milliseconds.
    pub told_at: i64,
}

/// The limits worth showing: those with a figure, or that are reached.
pub(crate) fn limits(pools: Vec<QuotaPool>) -> Vec<Limit> {
    let told_at = now();
    let mut limits = Vec::new();
    for pool in pools {
        for meter in pool.meters {
            let status = meter.status.as_ref().map(wire_name);
            let percent = meter.used_percent.or_else(|| {
                let limit = meter.limit.filter(|limit| *limit > 0.0)?;
                let used = meter.used.or_else(|| Some(limit - meter.remaining?))?;
                Some(used / limit * 100.0)
            });
            if percent.is_none() && status.as_deref() != Some("exceeded") {
                continue;
            }
            limits.push(Limit {
                pool: pool.label.clone(),
                label: meter.label,
                percent,
                window: meter.window,
                resets_at: meter.resets_at,
                status,
                url: pool.url.clone().filter(|url| url.starts_with("https://")),
                told_at,
            });
        }
    }
    limits
}
