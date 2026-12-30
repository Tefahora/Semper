//! The forms that an agent asks the user to fill in.

use std::collections::BTreeMap;

use agent_client_protocol::v1::schema::{ElicitationContentValue, ElicitationSchema};
use serde::Serialize;
use serde_json::{Map, Value};

/// Answers by field id. A missing field was left empty.
pub type Answers = Map<String, Value>;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum FieldKind {
    One,
    Many,
    Text,
    Number,
    Boolean,
}

/// One input of a form the agent wants filled in.
#[derive(Debug, Clone, Serialize)]
pub struct Field {
    pub id: String,
    pub kind: FieldKind,
    pub label: Option<String>,
    pub description: Option<String>,
    pub required: bool,
    pub options: Vec<FieldOption>,
    /// What the agent would answer.
    pub default: Option<Value>,
    /// Of the number, of the letters of a text, or of the choices.
    pub least: Option<f64>,
    pub most: Option<f64>,
    /// Without decimals.
    pub whole: bool,
    /// A regular expression that the whole text follows.
    pub pattern: Option<String>,
    /// `email`, `uri`, `date` or `date-time`.
    pub format: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct FieldOption {
    pub value: String,
    pub label: String,
    pub description: Option<String>,
}

/// The schema is plain JSON Schema, so it is simpler to read as JSON.
pub(crate) fn fields(schema: &ElicitationSchema) -> Vec<Field> {
    let schema = serde_json::to_value(schema).unwrap_or_default();
    let required: Vec<&str> = schema["required"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .collect();
    let Some(properties) = schema["properties"].as_object() else {
        return Vec::new();
    };
    properties
        .iter()
        .map(|(id, property)| {
            let many = property["type"] == "array";
            let options = options(if many { &property["items"] } else { property });
            Field {
                id: id.clone(),
                kind: match property["type"].as_str() {
                    _ if many => FieldKind::Many,
                    _ if !options.is_empty() => FieldKind::One,
                    Some("number" | "integer") => FieldKind::Number,
                    Some("boolean") => FieldKind::Boolean,
                    _ => FieldKind::Text,
                },
                label: string(&property["title"]),
                description: string(&property["description"]),
                required: required.contains(&id.as_str()),
                options,
                default: property.get("default").filter(|it| !it.is_null()).cloned(),
                least: limit(property, ["minimum", "minLength", "minItems"]),
                most: limit(property, ["maximum", "maxLength", "maxItems"]),
                whole: property["type"] == "integer",
                pattern: string(&property["pattern"]),
                format: string(&property["format"]),
            }
        })
        .collect()
}

fn limit(property: &Value, names: [&str; 3]) -> Option<f64> {
    names.iter().find_map(|name| property.get(name)?.as_f64())
}

/// What a browser opens.
pub(crate) fn is_page(url: &str) -> bool {
    url.starts_with("https://") || url.starts_with("http://")
}

/// What the form is about, when the agent says it.
pub(crate) fn title(schema: &ElicitationSchema) -> Option<String> {
    let said = [&schema.title, &schema.description];
    let said: Vec<&str> = said.into_iter().flatten().map(String::as_str).collect();
    (!said.is_empty()).then(|| said.join("\n"))
}

fn options(property: &Value) -> Vec<FieldOption> {
    if let Some(values) = property["enum"].as_array() {
        return values
            .iter()
            .filter_map(string)
            .map(|value| FieldOption {
                label: value.clone(),
                value,
                description: None,
            })
            .collect();
    }
    let titled = property["oneOf"]
        .as_array()
        .or_else(|| property["anyOf"].as_array());
    titled
        .into_iter()
        .flatten()
        .filter_map(|option| {
            let value = string(&option["const"])?;
            Some(FieldOption {
                label: string(&option["title"]).unwrap_or_else(|| value.clone()),
                value,
                description: string(&option["description"]),
            })
        })
        .collect()
}

fn string(value: &Value) -> Option<String> {
    value.as_str().map(Into::into)
}

pub(crate) fn content(answers: Answers) -> BTreeMap<String, ElicitationContentValue> {
    answers
        .into_iter()
        .filter_map(|(id, value)| Some((id, serde_json::from_value(value).ok()?)))
        .collect()
}
