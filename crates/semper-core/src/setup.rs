//! What an agent offers to choose: its settings, its modes and its commands.

use std::collections::HashSet;

use agent_client_protocol::v1::schema::{
    AvailableCommand, AvailableCommandInput, SessionConfigKind, SessionConfigOption,
    SessionConfigOptionCategory, SessionConfigSelectOption, SessionConfigSelectOptions,
    SessionModeState,
};
use serde::{Deserialize, Serialize};

use crate::skills::GIVEN;

/// Stands for the session mode when an agent offers modes but no setting for them.
pub(crate) const PLAIN_MODE: &str = "$mode";

/// The values of a setting that is on or off.
pub(crate) const ON: &str = "true";
pub(crate) const OFF: &str = "false";

/// How much an agent thinks when nobody chose, where it offers this level.
const USUAL_LEVEL: &str = "medium";
/// The line that agents add for "no level chosen": it does not say which one runs.
const NO_LEVEL: &str = "default";

/// What the user can choose in a conversation. Kept between runs, so that it
/// shows before the agent has started.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Setup {
    pub settings: Vec<Setting>,
    pub commands: Vec<SlashCommand>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Setting {
    pub id: String,
    pub label: String,
    #[serde(default)]
    pub description: Option<String>,
    /// On or off: the two options have no name.
    #[serde(default)]
    pub switch: bool,
    /// ACP category: `model`, `thought_level`, `mode`...
    pub category: Option<String>,
    pub value: String,
    pub options: Vec<SettingOption>,
}

impl Setup {
    /// The model, as the agent shows it.
    pub(crate) fn model(&self) -> Option<&str> {
        let mut settings = self.settings.iter();
        let model = settings.find(|setting| setting.is_model())?;
        let mut options = model.options.iter();
        let shown = options.find(|option| option.value == model.value);
        Some(shown.map_or(&model.value, |option| &option.label))
    }

    /// The id and the name of who sells the model, for an agent that writes the id before a `/`. The name is the one
    /// of the group of the model, or before a `/` too.
    pub(crate) fn seller(&self) -> Option<(&str, &str)> {
        let mut settings = self.settings.iter();
        let model = settings.find(|setting| setting.is_model())?;
        let (id, _) = model.value.split_once('/')?;
        let chosen = model
            .options
            .iter()
            .find(|option| option.value == model.value);
        let name = chosen.and_then(|option| match &option.group {
            Some(group) => Some(group.as_str()),
            None => Some(option.label.split_once('/')?.0),
        });
        Some((id, name.map_or(id, str::trim)))
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SettingOption {
    pub value: String,
    pub label: String,
    pub description: Option<String>,
    /// The agent put it with others under this name.
    #[serde(default)]
    pub group: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SlashCommand {
    pub name: String,
    pub description: String,
    pub hint: Option<String>,
}

impl Setting {
    pub(crate) fn is_model(&self) -> bool {
        self.category.as_deref() == Some("model")
    }

    pub(crate) fn is_mode(&self) -> bool {
        self.category.as_deref() == Some("mode")
    }

    /// The level to ask for, when the one that is on names none. An agent without the
    /// usual level keeps its own line.
    pub(crate) fn missing_level(&self) -> Option<&'static str> {
        (self.is_level() && self.value == NO_LEVEL).then_some(USUAL_LEVEL)
    }

    /// Shows it as it is with a level that has a name.
    pub(crate) fn name_level(&mut self) {
        if let Some(level) = self.missing_level() {
            self.value = level.into();
        }
        if self.is_level() {
            self.options.retain(|option| option.value != NO_LEVEL);
        }
    }

    fn is_level(&self) -> bool {
        self.category.as_deref() == Some("thought_level") && self.offers(USUAL_LEVEL)
    }

    pub(crate) fn offers(&self, value: &str) -> bool {
        self.options.iter().any(|option| option.value == value)
    }
}

pub(crate) fn settings(
    options: Vec<SessionConfigOption>,
    modes: Option<&SessionModeState>,
) -> Vec<Setting> {
    let mut settings: Vec<Setting> = options.into_iter().filter_map(setting).collect();
    if let Some(modes) = modes
        && !settings.iter().any(Setting::is_mode)
    {
        settings.push(Setting {
            id: PLAIN_MODE.into(),
            label: "Mode".into(),
            description: None,
            switch: false,
            category: Some("mode".into()),
            value: modes.current_mode_id.to_string(),
            options: modes
                .available_modes
                .iter()
                .map(|mode| SettingOption {
                    value: mode.id.to_string(),
                    label: mode.name.clone(),
                    description: mode.description.clone(),
                    group: None,
                })
                .collect(),
        });
    }
    settings
}

/// Takes a new list from the agent, which knows nothing of `PLAIN_MODE`.
pub(crate) fn replace(settings: &mut Vec<Setting>, new: Vec<Setting>) {
    let mode = settings
        .iter()
        .position(|setting| setting.id == PLAIN_MODE)
        .map(|index| settings.remove(index));
    *settings = new;
    settings.extend(mode);
}

fn setting(option: SessionConfigOption) -> Option<Setting> {
    let named = |group: Option<String>| {
        move |option: SessionConfigSelectOption| SettingOption {
            value: option.value.to_string(),
            label: option.name,
            description: option.description,
            group: group.clone(),
        }
    };
    let mut switch = false;
    let (value, options) = match option.kind {
        SessionConfigKind::Select(select) => {
            let options = match select.options {
                SessionConfigSelectOptions::Ungrouped(options) => {
                    options.into_iter().map(named(None)).collect()
                }
                SessionConfigSelectOptions::Grouped(groups) => groups
                    .into_iter()
                    .flat_map(|group| group.options.into_iter().map(named(Some(group.name))))
                    .collect(),
                _ => return None,
            };
            (select.current_value.to_string(), options)
        }
        SessionConfigKind::Boolean(it) => {
            switch = true;
            let options = [ON, OFF].map(|value| SettingOption {
                value: value.into(),
                label: String::new(),
                description: None,
                group: None,
            });
            let value = if it.current_value { ON } else { OFF };
            (value.into(), options.into())
        }
        _ => return None,
    };
    let mut setting = Setting {
        id: option.id.to_string(),
        label: option.name,
        description: option.description,
        switch,
        category: option.category.as_ref().and_then(category),
        value,
        options,
    };
    if setting.missing_level().is_none() {
        setting.name_level();
    }
    Some(setting)
}

fn category(category: &SessionConfigOptionCategory) -> Option<String> {
    match serde_json::to_value(category) {
        Ok(serde_json::Value::String(name)) => Some(name),
        _ => None,
    }
}

/// A skill that the agent has for itself and also gets from SEMPER is told once.
pub(crate) fn commands(commands: Vec<AvailableCommand>) -> Vec<SlashCommand> {
    let names: HashSet<String> = commands.iter().map(|it| it.name.clone()).collect();
    let again = |name: &str| {
        let given = name.strip_prefix(GIVEN).and_then(|it| it.strip_prefix(':'));
        given.is_some_and(|name| names.contains(name))
    };
    commands
        .into_iter()
        .filter(|command| !again(&command.name))
        .map(|command| SlashCommand {
            name: command.name,
            description: command.description,
            hint: match command.input {
                Some(AvailableCommandInput::Unstructured(input)) => Some(input.hint),
                _ => None,
            },
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_skill_of_the_agent_and_of_the_app_is_told_once() {
        let named = ["tidy", "semper:tidy", "semper:notes", "other:tidy"];
        let all = named.map(|name| AvailableCommand::new(name, ""));
        let told = commands(all.into()).into_iter().map(|command| command.name);
        assert!(told.eq(["tidy", "semper:notes", "other:tidy"]));
    }

    #[test]
    fn who_sells_a_model_is_read_from_its_id_and_its_name() {
        let model = |value: &str, label: &str| Setup {
            settings: vec![Setting {
                id: "model".into(),
                label: "Model".into(),
                description: None,
                switch: false,
                category: Some("model".into()),
                value: value.into(),
                options: vec![SettingOption {
                    value: value.into(),
                    label: label.into(),
                    description: None,
                    group: None,
                }],
            }],
            commands: Vec::new(),
        };
        // The same model, paid to one or to the other.
        let own = model("deepseek/v4", "DeepSeek / V4");
        assert_eq!(own.seller(), Some(("deepseek", "DeepSeek")));
        let other = model("shop/deepseek-v4", "Shop API / DeepSeek V4");
        assert_eq!(other.seller(), Some(("shop", "Shop API")));
        assert_eq!(model("x/y", "Y").seller(), Some(("x", "x")));
        assert_eq!(model("opus", "Opus").seller(), None);
        let mut grouped = model("router/org/x", "Org/X");
        grouped.settings[0].options[0].group = Some("Router".into());
        assert_eq!(grouped.seller(), Some(("router", "Router")));
    }
}
