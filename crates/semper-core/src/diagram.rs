//! Diagrams that an agent tells to answer a question: who acts, what they do,
//! what goes from one to the other, and the lines that show it. It gives no
//! position, and no colour: the interface draws them.
//! There are four forms: what something is made of, who tells what to whom in
//! time, what is kept, and the states that a thing goes through. A step, a table
//! and a state are blocks too: all that is known of a block, such as its lines,
//! is known of them.

use std::{
    collections::{BTreeMap, BTreeSet},
    sync::Arc,
};

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::{
    places::Places,
    project::{LONGEST_SOURCE, Source},
    tools::{Answer, Content, Toolbox},
};

const TOOL: &str = "diagram_show";
const EXCHANGES: &str = "exchange_show";
const TABLES: &str = "tables_show";
const STATES: &str = "states_show";
const LANES: usize = 6;
/// More would not be read at a glance.
const BLOCKS: usize = 14;
const LINKS: usize = 22;
/// Longest texts, in characters. They must fit in the drawing.
const TITLE: usize = 60;
const LANE: usize = 24;
const BLOCK: usize = 22;
const DETAIL: usize = 28;
const LABEL: usize = 16;
const TEXT: usize = 300;
/// An agent counts badly: a little more still fits.
const SLACK: usize = 4;
/// Of exchanges: they stand side by side, and go down.
const ACTORS: usize = 5;
const STEPS: usize = 16;
const STEP: usize = 28;
const CASE: usize = 28;
/// Of tables.
const MOST_TABLES: usize = 12;
const COLUMNS: usize = 10;
const TABLE: usize = 26;
const COLUMN: usize = 26;
const TYPE: usize = 16;
/// Of states.
const PHASES: usize = 5;
/// Lines of code shown for a source.
const CODE: usize = 16;
const ICONS: [&str; 16] = [
    "write", "list", "shield", "play", "spark", "stream", "chat", "warn", "check", "data", "undo",
    "folder", "clock", "search", "send", "gear",
];

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Diagram {
    pub title: String,
    /// From top to bottom.
    pub lanes: Vec<Lane>,
    pub blocks: Vec<Block>,
    pub links: Vec<Link>,
    /// One for each block, in time: what its lane tells to another. Then
    /// there is no link. Empty for the other form.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub exchanges: Vec<Exchange>,
    /// One for each block: it is a table then, and its lane is a group of them.
    /// There is no link: the columns say them. Empty for the other forms.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tables: Vec<Table>,
    /// One for each block: it is a state then, its lane is a phase, and a link
    /// is what makes it change. Empty for the other forms.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub states: Vec<Moment>,
    /// Not coded yet: an idea to talk about. Then a block may have no line to show.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub planned: bool,
}

/// Of a state, in the life of what goes through it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Moment {
    Start,
    Between,
    /// Nothing leaves it.
    End,
}

/// Something that is kept, one line for each.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Table {
    pub columns: Vec<Column>,
    /// Columns that are not shown.
    pub left_out: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Column {
    pub name: String,
    #[serde(rename = "type")]
    pub holds: String,
    pub key: Key,
    /// Index of the table whose lines it points to.
    pub to: Option<usize>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Key {
    None,
    Primary,
    /// No two lines have the same.
    Unique,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Exchange {
    /// Index of a lane. The one of the block: it does this by itself.
    pub to: usize,
    pub kind: ExchangeKind,
    /// Only then. Empty: always.
    pub case: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ExchangeKind {
    Main,
    Side,
    /// Everything stops until this person answers.
    Wait,
    /// It gives back what was asked.
    Answer,
}

/// Who acts, or where things are.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Lane {
    pub name: String,
    pub kind: LaneKind,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LaneKind {
    Person,
    /// Of this project.
    Code,
    /// Something this project uses.
    Outside,
    Storage,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Block {
    pub id: String,
    /// Index of its lane.
    pub lane: usize,
    pub title: String,
    pub detail: String,
    /// What it does, read when it is chosen.
    pub text: String,
    pub icon: String,
    pub sources: Vec<Source>,
    /// The parts of the project it stands for. Only told on its page.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub parts: Vec<String>,
    /// Of the layer above: it is only there to show what comes in and out.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub around: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Link {
    pub from: String,
    pub to: String,
    #[serde(default)]
    pub label: String,
    pub kind: LinkKind,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LinkKind {
    /// The path to read first.
    Main,
    Side,
    /// A person is waited for.
    Wait,
}

/// A diagram with its lines as the files are now.
#[derive(Debug, Serialize)]
pub struct DiagramView {
    pub diagram: Diagram,
    /// What each source of each block says, or nothing if it is gone.
    pub code: Vec<Vec<String>>,
}

impl DiagramView {
    pub(crate) fn new(mut diagram: Diagram, places: &Places) -> Self {
        let mut read: BTreeMap<String, String> = BTreeMap::new();
        let code = diagram
            .blocks
            .iter_mut()
            .map(|block| {
                let show = |source: &mut Source| {
                    let text = read
                        .entry(source.path.clone())
                        .or_insert_with(|| places.text(&source.path).unwrap_or_default());
                    source.review(text);
                    if source.stale {
                        return String::new();
                    }
                    let lines = text.lines().skip(source.line - 1);
                    let lines = lines.take((source.end - source.line + 1).min(CODE));
                    from_the_edge(&lines.collect::<Vec<_>>())
                };
                block.sources.iter_mut().map(show).collect()
            })
            .collect();
        Self { diagram, code }
    }
}

/// Without the indentation that all these lines share.
fn from_the_edge(lines: &[&str]) -> String {
    let edge = |line: &&str| line.len() - line.trim_start().len();
    let written = lines.iter().filter(|line| !line.trim().is_empty());
    let shared = written.map(edge).min().unwrap_or(0);
    let cut: Vec<_> = lines
        .iter()
        .map(|line| line.get(shared..).unwrap_or_default())
        .collect();
    cut.join("\n")
}

/// The tools of the application, and the one that draws.
pub(crate) struct WithDiagram {
    others: Arc<dyn Toolbox>,
    instructions: String,
    places: Places,
    show: Show,
}

/// Shows a diagram in the conversation. False if it is over.
type Show = Arc<dyn Fn(Diagram) -> bool + Send + Sync>;

/// Some agents only load a tool when they know that they need it.
const INSTRUCTIONS: &str = "When the user asks for a diagram, or to see how something works, how \
     data is organized or what something goes through, draw it, even if you must load the tool \
     first: tables_show for the data that is kept, states_show for the states of one thing, \
     exchange_show for who tells what to whom in time, diagram_show for the rest. Neither Mermaid \
     nor arrows in text: they are not drawn here. What is only an idea is drawn too, with planned.";

impl WithDiagram {
    pub(crate) fn new(others: Arc<dyn Toolbox>, places: Places, show: Show) -> Self {
        Self {
            instructions: format!("{}\n\n{INSTRUCTIONS}", others.instructions())
                .trim_start()
                .into(),
            others,
            places,
            show,
        }
    }
}

impl Toolbox for WithDiagram {
    fn name(&self) -> &str {
        self.others.name()
    }

    fn instructions(&self) -> &str {
        &self.instructions
    }

    fn list(&self) -> Value {
        let mut tools = self.others.list();
        if let Some(tools) = tools.as_array_mut() {
            let all = [
                description(),
                exchanges_description(),
                tables_description(),
                states_description(),
            ];
            tools.extend(all.map(plannable));
        }
        tools
    }

    fn call(&self, conversation: i64, tool: String, arguments: Value) -> Answer {
        let read = match &*tool {
            TOOL => |places: &Places, told| read(places, told, &[]),
            EXCHANGES => read_exchanges,
            TABLES => read_tables,
            STATES => read_states,
            _ => return self.others.call(conversation, tool, arguments),
        };
        let (places, show) = (self.places.clone(), self.show.clone());
        Box::pin(async move {
            let work = tokio::task::spawn_blocking(move || {
                read(&places, arguments)
                    .context("Nothing was drawn. Correct this and send everything again")
            });
            if !show(work.await??) {
                bail!("the conversation is closed");
            }
            Ok(vec![Content::Text(
                "The user sees it now in the conversation, and can open the code of each part. \
                 Add a sentence or two at most, without repeating it."
                    .into(),
            )])
        })
    }
}

/// What to do when the lines of a planned part do not hold it.
const TO_ADD: &str = ", or give no source if it is still to add";

/// In a conversation, a diagram may show what is still to be made. The page of a project shows what is there.
fn plannable(mut tool: Value) -> Value {
    tool["inputSchema"]["properties"]["planned"] = json!({
        "type": "boolean",
        "description": "true only for what is not coded yet: an idea, or a change to come. A part \
            that the code has already still gives its sources, one to add gives none. Never for \
            code that you have not read.",
    });
    tool
}

/// Of what is there, whatever the agent says.
pub(crate) fn coded(mut told: Value) -> Value {
    if let Some(told) = told.as_object_mut() {
        told.remove("planned");
    }
    told
}

/// What an agent must tell of a diagram.
pub(crate) fn schema() -> Value {
    let text = |description: String| json!({ "type": "string", "description": description });
    let list = |items: Value, description: &str| json!({ "type": "array", "items": items, "description": description });
    let object = |properties: Value| {
        let required: Vec<_> = properties
            .as_object()
            .into_iter()
            .flat_map(|properties| properties.keys().cloned())
            .collect();
        json!({ "type": "object", "required": required, "properties": properties })
    };
    let lane = object(json!({
        "name": text(format!("At most {LANE} characters.")),
        "kind": {
            "type": "string",
            "enum": ["person", "code", "outside", "storage"],
            "description": "person: the user or someone else. code: this project. outside: what \
                it uses, like a service or a library. storage: files, database.",
        },
    }));
    let block = object(json!({
        "id": text("Short, for the links.".into()),
        "lane": text("The name of its lane.".into()),
        "title": text(format!("What happens, in one to three words. At most {BLOCK} characters.")),
        "detail": text(format!("A few words under it. At most {DETAIL} characters.")),
        "text": text(format!(
            "What it does and why, in one to three sentences, {TEXT} characters at most. No more \
             than the code shows."
        )),
        "icon": { "type": "string", "enum": ICONS },
        "sources": list(
            json!({ "type": "string" }),
            &format!(
                "One or two places that show it best: path:12 or path:12-30, relative to the \
                 project, {LONGEST_SOURCE} lines at most each. Empty only outside the code of this \
                 project."
            ),
        ),
    }));
    let link = object(json!({
        "from": text("The id of a block.".into()),
        "to": text("The id of a block.".into()),
        "label": text(format!(
            "A verb or a condition, at most {LABEL} characters. Empty if it says nothing more."
        )),
        "kind": {
            "type": "string",
            "enum": ["main", "side", "wait"],
            "description": "main: the path to read first, from start to end. wait: a person is \
                waited for, or answers. side: the rest.",
        },
    }));
    let mut input = object(json!({
        "title": text(format!("The question it answers, as a title. At most {TITLE} characters.")),
        "lanes": list(lane, "Who acts, from top to bottom: two to five."),
        "blocks": list(block, "In the order things happen: 5 to 12 is best."),
        "links": list(link, "What goes from a block to another."),
    }));
    input["additionalProperties"] = json!(false);
    input
}

fn description() -> Value {
    json!({
        "name": TOOL,
        "description": "Draws a diagram in the conversation: how something happens, step by step, \
            and who does what. Use it when the user asks to see, draw or show how something \
            works, or for any diagram, instead of Mermaid or characters. Read the code first. \
            Show one behaviour, with what decides, what can fail and how it ends, in the language \
            of the user.",
        "inputSchema": schema(),
    })
}

/// What an agent must tell of exchanges.
pub(crate) fn exchanges_schema() -> Value {
    let text = |description: String| json!({ "type": "string", "description": description });
    let object = |properties: Value| {
        let required: Vec<_> = properties
            .as_object()
            .into_iter()
            .flat_map(|properties| properties.keys().cloned())
            .collect();
        json!({
            "type": "object", "required": required, "properties": properties,
            "additionalProperties": false,
        })
    };
    let step = object(json!({
        "from": text("The name of who acts.".into()),
        "to": text("The name of who receives. The same one for what it does by itself.".into()),
        "title": text(format!(
            "What is told or done, in a few words, from the side of who acts. At most {STEP} \
             characters."
        )),
        "kind": {
            "type": "string",
            "enum": ["main", "side", "wait", "answer"],
            "description": "main: what to read first. side: the rest. answer: gives back what was \
                asked. wait: a person is asked, and everything stops until they answer.",
        },
        "case": text(format!(
            "Empty if it always happens, once. Else its condition, such as \"If it is refused\", \
             or \"Until the tests pass\" if it is done again: the same words for each step of \
             a case, that follow each other. At most {CASE} characters."
        )),
        "text": text(format!(
            "What happens and why, in one to three sentences, {TEXT} characters at most. No more \
             than the code shows."
        )),
        "sources": {
            "type": "array",
            "items": { "type": "string" },
            "description": format!(
                "One or two places that show it best: path:12 or path:12-30, relative to the \
                 project, {LONGEST_SOURCE} lines at most each. Empty only when no code of this \
                 project does it."
            ),
        },
    }));
    object(json!({
            "title": text(format!("The question it answers, as a title. At most {TITLE} characters.")),
            "actors": {
                "type": "array",
                "description": "From left to right, so that those who talk together are side by \
                    side: two to four is best.",
                "items": object(json!({
                    "name": text(format!("At most {LANE} characters.")),
                    "kind": {
                        "type": "string",
                        "enum": ["person", "code", "outside", "storage"],
                        "description": "person: the user or someone else. code: this project. \
                            outside: what it uses, like a service. storage: files, database.",
                    },
                })),
            },
            "steps": {
                "type": "array", "items": step,
                "description": format!("In time: 5 to 12 is best, {STEPS} at most."),
            },
    }))
}

fn exchanges_description() -> Value {
    json!({
        "name": EXCHANGES,
        "description": "Draws a sequence diagram in the conversation: who tells what to whom, in \
            time. Use it instead of diagram_show when the order of the messages between a few \
            actors matters: a request, a sign-in, a payment, a protocol. Read the code first. \
            Show one behaviour, with what can fail and how it ends, in the language of the user.",
        "inputSchema": exchanges_schema(),
    })
}

/// What an agent must tell of tables.
pub(crate) fn tables_schema() -> Value {
    let text = |description: String| json!({ "type": "string", "description": description });
    json!({
        "type": "object",
        "required": ["title", "tables"],
        "additionalProperties": false,
        "properties": {
            "title": text(format!("At most {TITLE} characters.")),
            "tables": {
                "type": "array",
                "description": format!("Those that matter most: {MOST_TABLES} at most."),
                "items": {
                    "type": "object",
                    "required": ["name", "group", "text", "columns", "left_out", "sources"],
                    "additionalProperties": false,
                    "properties": {
                        "name": text(format!("As the code writes it. At most {TABLE} characters.")),
                        "group": text(format!(
                            "What it is about, such as Customers: one to four groups in all. At \
                             most {LANE} characters."
                        )),
                        "text": text(format!(
                            "What one line of it is, and what it is for, in one or two sentences. \
                             At most {TEXT} characters."
                        )),
                        "columns": {
                            "type": "array",
                            "description": format!(
                                "Its keys, then those that say the most: {COLUMNS} at most."
                            ),
                            "items": {
                                "type": "object",
                                "required": ["name", "type", "key", "refers"],
                                "additionalProperties": false,
                                "properties": {
                                    "name": text(format!("As the code writes it. At most {COLUMN} characters.")),
                                    "type": text(format!("Short. At most {TYPE} characters.")),
                                    "key": { "type": "string", "enum": ["none", "primary", "unique"] },
                                    "refers": text("The table it points to, if it does. Else empty.".into()),
                                },
                            },
                        },
                        "left_out": {
                            "type": "integer",
                            "description": "How many columns it has besides those.",
                        },
                        "sources": {
                            "type": "array",
                            "items": { "type": "string" },
                            "description": format!(
                                "The lines where its columns are written: path:12-30, relative to \
                                 the project. One or two, of {LONGEST_SOURCE} lines at most each."
                            ),
                        },
                    },
                },
            },
        },
    })
}

fn tables_description() -> Value {
    json!({
        "name": TABLES,
        "description": "Draws an entity-relationship diagram in the conversation: the tables of a \
            project, their columns and their links. Use it instead of diagram_show when the \
            question is about a database, a schema, models or what is stored. Read where they are \
            written first: migrations, models, SQL. In the language of the user, except the names \
            of the code.",
        "inputSchema": tables_schema(),
    })
}

#[derive(Deserialize)]
struct ToldTables {
    title: String,
    #[serde(default)]
    planned: bool,
    tables: Vec<ToldTable>,
}

#[derive(Deserialize)]
struct ToldTable {
    name: String,
    group: String,
    text: String,
    columns: Vec<ToldColumn>,
    #[serde(default)]
    left_out: usize,
    sources: Vec<String>,
}

#[derive(Deserialize)]
struct ToldColumn {
    name: String,
    #[serde(rename = "type")]
    holds: String,
    key: Key,
    #[serde(default)]
    refers: String,
}

/// Tables that an agent told, if they can be drawn and their columns are written
/// in the lines that it names.
pub(crate) fn read_tables(places: &Places, arguments: Value) -> Result<Diagram> {
    let told: ToldTables = serde_json::from_value(arguments).context("Not understood")?;
    let ToldTables {
        mut title,
        planned,
        tables,
    } = told;
    let mut problems = Vec::new();
    fits(&mut problems, "title".into(), &mut title, 1, TITLE);
    if tables.is_empty() || tables.len() > MOST_TABLES {
        problems.push(format!("1 to {MOST_TABLES} tables: keep those that matter"));
    }
    let names: Vec<String> = tables
        .iter()
        .map(|table| table.name.trim().to_string())
        .collect();
    let (mut lanes, mut blocks, mut kept) = (Vec::<Lane>::new(), Vec::new(), Vec::new());
    for (index, mut table) in tables.into_iter().enumerate() {
        let name = names[index].clone();
        if names[..index].contains(&name) {
            problems.push(format!("two tables are named \"{name}\""));
        }
        fits(
            &mut problems,
            format!("name of {name}"),
            &mut table.name,
            1,
            TABLE,
        );
        fits(
            &mut problems,
            format!("group of {name}"),
            &mut table.group,
            1,
            LANE,
        );
        fits(
            &mut problems,
            format!("text of {name}"),
            &mut table.text,
            1,
            TEXT,
        );
        if table.columns.is_empty() || table.columns.len() > COLUMNS {
            problems.push(format!(
                "{name}: 1 to {COLUMNS} columns, and the number of the others in left_out"
            ));
        }
        if table.sources.is_empty() && !planned {
            problems.push(format!(
                "{name}: no source. Name the lines where its columns are written"
            ));
        }
        let sources = sources(&mut problems, places, &name, &table.sources);
        let written = written(places, &sources);
        let mut columns = Vec::new();
        let mut found = false;
        for mut column in table.columns {
            let what = format!("column {} of {name}", column.name);
            fits(&mut problems, what.clone(), &mut column.name, 1, COLUMN);
            fits(
                &mut problems,
                format!("type of {what}"),
                &mut column.holds,
                0,
                TYPE,
            );
            // Some write `customers.id`.
            let wanted = column.refers.trim();
            let table = wanted.split_once('.').map_or(wanted, |(table, _)| table);
            let to = names
                .iter()
                .position(|name| name == wanted || name == table);
            if !wanted.is_empty() && to.is_none() {
                problems.push(format!(
                    "{what}: no table is named \"{wanted}\". Add it, or leave refers empty"
                ));
            }
            // A key is often made by the tool that keeps the data, and `customer` is kept as `customer_id`.
            let letters = plain(&column.name);
            let short = to.and_then(|_| letters.strip_suffix("id"));
            let seen = |name: &str| written.contains(name);
            let there = seen(&letters) || short.is_some_and(seen);
            found |= there;
            if !planned && !sources.is_empty() && column.key != Key::Primary && !there {
                problems.push(format!(
                    "{what}: not in the lines you name. Name those where it is written, or leave it out"
                ));
            }
            columns.push(Column {
                name: column.name,
                holds: column.holds,
                key: column.key,
                to,
            });
        }
        // One that is there may gain columns, but not all of them.
        if planned && !sources.is_empty() && !found {
            problems.push(format!(
                "{name}: none of its columns is in the lines you name. Name those where it is written{TO_ADD}"
            ));
        }
        let lane = lanes.iter().position(|lane| lane.name == table.group);
        let lane = lane.unwrap_or_else(|| {
            lanes.push(Lane {
                name: table.group,
                kind: LaneKind::Storage,
            });
            lanes.len() - 1
        });
        blocks.push(Block {
            id: name,
            lane,
            title: table.name,
            detail: String::new(),
            text: table.text,
            icon: "data".into(),
            sources,
            parts: Vec::new(),
            around: false,
        });
        kept.push(Table {
            columns,
            left_out: table.left_out,
        });
    }
    if !problems.is_empty() {
        bail!("{}", problems.join("\n"));
    }
    Ok(Diagram {
        title,
        lanes,
        blocks,
        links: Vec::new(),
        exchanges: Vec::new(),
        tables: kept,
        states: Vec::new(),
        planned,
    })
}

fn states_description() -> Value {
    let text = |description: String| json!({ "type": "string", "description": description });
    json!({
        "name": STATES,
        "description": "Draws a state diagram in the conversation: the states of one thing, such \
            as an order or a task, and what makes it change. Use it instead of diagram_show when \
            the question is about a status, or what can become of something. Read where the code \
            writes and changes them first. In the language of the user, except the names of the \
            code.",
        "inputSchema": {
            "type": "object",
            "required": ["title", "states", "changes"],
            "additionalProperties": false,
            "properties": {
                "title": text(format!("At most {TITLE} characters.")),
                "states": {
                    "type": "array",
                    "description": format!("2 to {BLOCKS}, from the one where it begins."),
                    "items": {
                        "type": "object",
                        "required": ["name", "code", "phase", "text", "sources"],
                        "additionalProperties": false,
                        "properties": {
                            "name": text(format!("In the words of the user. At most {BLOCK} characters.")),
                            "code": text(format!(
                                "Only its value, as the code writes it, such as pending. Without one, the \
                                 field that tells it. At most {DETAIL} characters."
                            )),
                            "phase": text(format!(
                                "What it shares with others, such as In progress, Done, Failed. \
                                 Two or three in all are best, {PHASES} at most. At most \
                                 {LANE} characters."
                            )),
                            "text": text(format!(
                                "What it means and what can happen then, in one or two sentences. At \
                                 most {TEXT} characters."
                            )),
                            "sources": {
                                "type": "array",
                                "items": { "type": "string" },
                                "description": format!(
                                    "The lines that write it in the code: path:12-30, relative to \
                                     the project. One or two, of {LONGEST_SOURCE} lines at most each."
                                ),
                            },
                        },
                    },
                },
                "changes": {
                    "type": "array",
                    "description": "Only those that the code makes.",
                    "items": {
                        "type": "object",
                        "required": ["from", "to", "when", "kind"],
                        "additionalProperties": false,
                        "properties": {
                            "from": text("The name of a state.".into()),
                            "to": text("The name of a state.".into()),
                            "when": text(format!("What makes it change, at most {LABEL} characters. Several causes of the same change go together.")),
                            "kind": {
                                "type": "string",
                                "enum": ["main", "side"],
                                "description": "main: when all goes well. side: the rest.",
                            },
                        },
                    },
                },
            },
        },
    })
}

#[derive(Deserialize)]
struct ToldStates {
    title: String,
    #[serde(default)]
    planned: bool,
    states: Vec<ToldState>,
    changes: Vec<ToldChange>,
}

#[derive(Deserialize)]
struct ToldState {
    name: String,
    code: String,
    phase: String,
    text: String,
    sources: Vec<String>,
}

#[derive(Deserialize)]
struct ToldChange {
    from: String,
    to: String,
    when: String,
    kind: LinkKind,
}

/// States that an agent told, if they can be drawn and are written in the lines
/// that it names.
fn read_states(places: &Places, arguments: Value) -> Result<Diagram> {
    let told: ToldStates = serde_json::from_value(arguments).context("Not understood")?;
    let ToldStates {
        mut title,
        planned,
        states,
        changes,
    } = told;
    let mut problems = Vec::new();
    fits(&mut problems, "title".into(), &mut title, 1, TITLE);
    if states.len() < 2 || states.len() > BLOCKS {
        problems.push(format!("2 to {BLOCKS} states: keep those that matter"));
    }
    if changes.len() > LINKS {
        problems.push(format!("{LINKS} changes at most"));
    }
    let names: Vec<[String; 2]> = states
        .iter()
        .map(|state| [&state.name, &state.code].map(|name| name.trim().to_string()))
        .collect();
    let (mut lanes, mut blocks) = (Vec::<Lane>::new(), Vec::new());
    for (index, mut state) in states.into_iter().enumerate() {
        let name = names[index][0].clone();
        if names[..index].iter().any(|[other, _]| *other == name) {
            problems.push(format!("two states are named \"{name}\""));
        }
        fits(
            &mut problems,
            format!("name of {name}"),
            &mut state.name,
            1,
            BLOCK,
        );
        fits(
            &mut problems,
            format!("code of {name}"),
            &mut state.code,
            1,
            DETAIL,
        );
        fits(
            &mut problems,
            format!("phase of {name}"),
            &mut state.phase,
            1,
            LANE,
        );
        fits(
            &mut problems,
            format!("text of {name}"),
            &mut state.text,
            1,
            TEXT,
        );
        if state.sources.is_empty() && !planned {
            problems.push(format!("{name}: no source. Name the lines that write it"));
        }
        let sources = sources(&mut problems, places, &name, &state.sources);
        if !sources.is_empty() && !written(places, &sources).contains(&plain(&state.code)) {
            let or = if planned { TO_ADD } else { "" };
            problems.push(format!(
                "{name}: \"{}\" is not in the lines you name. Name those where it is written{or}",
                state.code
            ));
        }
        let lane = lanes.iter().position(|lane| lane.name == state.phase);
        let lane = lane.unwrap_or_else(|| {
            lanes.push(Lane {
                name: state.phase,
                kind: LaneKind::Code,
            });
            lanes.len() - 1
        });
        blocks.push(Block {
            id: name,
            lane,
            title: state.name,
            detail: state.code,
            text: state.text,
            icon: String::new(),
            sources,
            parts: Vec::new(),
            around: false,
        });
    }
    if lanes.len() > PHASES {
        problems.push(format!("{PHASES} phases at most"));
    }
    let mut links = Vec::<Link>::new();
    for mut change in changes {
        let what = format!("change {} to {}", change.from, change.to);
        fits(
            &mut problems,
            format!("when of {what}"),
            &mut change.when,
            0,
            LABEL,
        );
        let mut find = |wanted: &str| {
            let wanted = wanted.trim();
            let by = |at: usize| names.iter().find(|names| names[at] == wanted);
            let found = by(0).or_else(|| by(1)).map(|[name, _]| name.clone());
            if found.is_none() {
                problems.push(format!("{what}: no state is named \"{wanted}\""));
            }
            found
        };
        let (Some(from), Some(to)) = (find(&change.from), find(&change.to)) else {
            continue;
        };
        // Nothing to draw: it stays as it is.
        if from == to {
            continue;
        }
        // Two causes are one arrow.
        let mut same = links.iter_mut();
        if let Some(link) = same.find(|link| link.from == from && link.to == to) {
            let causes = [std::mem::take(&mut link.label), change.when];
            let causes: Vec<_> = causes.into_iter().filter(|it| !it.is_empty()).collect();
            link.label = causes.join(", ");
            fits(
                &mut problems,
                format!("when of {what}, told twice: join its causes"),
                &mut link.label,
                0,
                LABEL,
            );
            continue;
        }
        links.push(Link {
            from,
            to,
            label: change.when,
            kind: change.kind,
        });
    }
    let moments = blocks.iter().enumerate().map(|(index, block)| {
        let leaves = links.iter().any(|link| link.from == block.id);
        let comes = links.iter().any(|link| link.to == block.id);
        if !leaves && !comes {
            problems.push(format!("{}: no change leads to it or leaves it", block.id));
        }
        match (index == 0 || !comes, leaves) {
            (true, _) => Moment::Start,
            (_, true) => Moment::Between,
            _ => Moment::End,
        }
    });
    let states = moments.collect();
    if !problems.is_empty() {
        bail!("{}", problems.join("\n"));
    }
    let mut diagram = Diagram {
        title,
        lanes,
        blocks,
        links,
        exchanges: Vec::new(),
        tables: Vec::new(),
        states,
        planned,
    };
    diagram.calm();
    Ok(diagram)
}

/// All that these lines say, as `plain` gives it.
fn written(places: &Places, sources: &[Source]) -> String {
    let lines = |source: &Source| {
        let text = places.text(&source.path).unwrap_or_default();
        let lines = text.lines().skip(source.line - 1);
        plain(&lines.take(source.end - source.line + 1).collect::<String>())
    };
    sources.iter().map(lines).collect()
}

/// `created_at` and `createdAt` are the same name.
fn plain(text: &str) -> String {
    let letters = text.chars().filter(|letter| letter.is_alphanumeric());
    letters.flat_map(char::to_lowercase).collect()
}

#[derive(Deserialize)]
struct ToldExchanges {
    title: String,
    #[serde(default)]
    planned: bool,
    actors: Vec<Lane>,
    steps: Vec<ToldStep>,
}

#[derive(Deserialize)]
struct ToldStep {
    from: String,
    to: String,
    title: String,
    kind: ExchangeKind,
    #[serde(default)]
    case: String,
    text: String,
    #[serde(default)]
    sources: Vec<String>,
}

#[derive(Deserialize)]
struct Told {
    title: String,
    #[serde(default)]
    planned: bool,
    lanes: Vec<Lane>,
    blocks: Vec<ToldBlock>,
    links: Vec<Link>,
}

#[derive(Deserialize)]
struct ToldBlock {
    id: String,
    lane: String,
    title: String,
    detail: String,
    text: String,
    #[serde(default)]
    icon: String,
    #[serde(default)]
    sources: Vec<String>,
    #[serde(default)]
    parts: Vec<String>,
}

impl Diagram {
    /// Nobody is waited for in an architecture.
    pub(crate) fn calm(&mut self) {
        for link in &mut self.links {
            if link.kind == LinkKind::Wait {
                link.kind = LinkKind::Side;
            }
        }
    }
}

/// On one line, and not too long to be drawn.
fn fits(problems: &mut Vec<String>, what: String, text: &mut String, least: usize, most: usize) {
    *text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let size = text.chars().count();
    if size < least || size > most + SLACK {
        problems.push(format!("{what}: {least} to {most} characters, not {size}"));
    }
}

fn sources(
    problems: &mut Vec<String>,
    places: &Places,
    what: &str,
    told: &[String],
) -> Vec<Source> {
    let mut sources = Vec::new();
    for written in told {
        match Source::new(places, written) {
            Ok(source) => sources.push(source),
            Err(problem) => problems.push(format!("{what}: {written}: {problem:#}")),
        }
    }
    sources
}

/// Exchanges that an agent told, if they can be drawn and their lines exist.
pub(crate) fn read_exchanges(places: &Places, arguments: Value) -> Result<Diagram> {
    let told: ToldExchanges = serde_json::from_value(arguments).context("Not understood")?;
    let ToldExchanges {
        mut title,
        planned,
        actors: mut lanes,
        steps,
    } = told;
    let mut problems = Vec::new();
    fits(&mut problems, "title".into(), &mut title, 1, TITLE);
    for lane in &mut lanes {
        let what = format!("actor \"{}\"", lane.name);
        fits(&mut problems, what, &mut lane.name, 1, LANE);
    }
    if lanes.len() < 2 || lanes.len() > ACTORS {
        problems.push(format!("2 to {ACTORS} actors"));
    }
    if steps.len() < 2 || steps.len() > STEPS {
        problems.push(format!(
            "2 to {STEPS} steps: keep what answers the question"
        ));
    }
    let (mut blocks, mut exchanges) = (Vec::new(), Vec::new());
    for (index, mut step) in steps.into_iter().enumerate() {
        let id = (index + 1).to_string();
        let what = format!("step {id}");
        let mut fit = |name: &str, text: &mut String, least, most| {
            let what = format!("{name} of {what}");
            fits(&mut problems, what, text, least, most);
        };
        fit("title", &mut step.title, 1, STEP);
        fit("case", &mut step.case, 0, CASE);
        fit("text", &mut step.text, 1, TEXT);
        let mut actor = |told: &str| {
            let name = told.split_whitespace().collect::<Vec<_>>().join(" ");
            let found = lanes.iter().position(|lane| lane.name == name);
            if found.is_none() {
                problems.push(format!("{what}: no actor is named \"{name}\""));
            }
            found
        };
        let (Some(lane), Some(to)) = (actor(&step.from), actor(&step.to)) else {
            continue;
        };
        if !planned && step.sources.is_empty() && lanes[lane].kind == LaneKind::Code {
            problems.push(format!(
                "{what}: no source. Name the lines that show it, such as src/main.rs:12-30, or change \
                 the kind of its actor if it is not in this project"
            ));
        }
        // Mauve only ever means that someone is waited for.
        let asked = lane != to && lanes[to].kind == LaneKind::Person;
        let kind = match step.kind {
            ExchangeKind::Wait if !asked => ExchangeKind::Main,
            kind => kind,
        };
        exchanges.push(Exchange {
            to,
            kind,
            case: step.case,
        });
        blocks.push(Block {
            id,
            lane,
            title: step.title,
            detail: String::new(),
            text: step.text,
            icon: String::new(),
            sources: sources(&mut problems, places, &what, &step.sources),
            parts: Vec::new(),
            around: false,
        });
    }
    for (index, lane) in lanes.iter().enumerate() {
        let acts = blocks.iter().any(|block| block.lane == index);
        if lanes[..index].iter().any(|other| other.name == lane.name) {
            problems.push(format!("two actors are named \"{}\"", lane.name));
        } else if !acts && !exchanges.iter().any(|exchange| exchange.to == index) {
            problems.push(format!("actor \"{}\": in no step", lane.name));
        }
    }
    if !problems.is_empty() {
        bail!("{}", problems.join("\n"));
    }
    Ok(Diagram {
        title,
        lanes,
        blocks,
        links: Vec::new(),
        exchanges,
        tables: Vec::new(),
        states: Vec::new(),
        planned,
    })
}

/// What an agent told, if it can be drawn and its lines exist. `around`: other
/// blocks that its links may name, and whether each is a person.
pub(crate) fn read(places: &Places, arguments: Value, around: &[(&str, bool)]) -> Result<Diagram> {
    let told: Told = serde_json::from_value(arguments).context("Not understood")?;
    let mut problems = Vec::new();
    let mut fits = |what: String, text: &mut String, least: usize, most: usize| {
        fits(&mut problems, what, text, least, most);
    };

    let Told {
        mut title,
        planned,
        mut lanes,
        blocks,
        mut links,
    } = told;
    fits("title".into(), &mut title, 1, TITLE);
    for lane in &mut lanes {
        fits(format!("lane \"{}\"", lane.name), &mut lane.name, 1, LANE);
    }
    for link in &mut links {
        let name = format!("label of {} to {}", link.from, link.to);
        fits(name, &mut link.label, 0, LABEL);
    }
    let mut told_blocks = blocks;
    for block in &mut told_blocks {
        let id = block.id.clone();
        fits(format!("title of {id}"), &mut block.title, 1, BLOCK);
        fits(format!("detail of {id}"), &mut block.detail, 0, DETAIL);
        fits(format!("text of {id}"), &mut block.text, 1, TEXT);
    }

    if lanes.is_empty() || lanes.len() > LANES {
        problems.push(format!("1 to {LANES} lanes"));
    }
    if told_blocks.len() < 2 || told_blocks.len() > BLOCKS {
        problems.push(format!(
            "2 to {BLOCKS} blocks: keep what answers the question"
        ));
    }
    if links.len() > LINKS {
        problems.push(format!("{LINKS} links at most"));
    }

    let mut ids = BTreeSet::new();
    let mut kept = Vec::new();
    for block in told_blocks {
        let ToldBlock { id, .. } = &block;
        if !ids.insert(id.clone()) {
            problems.push(format!("{id}: two blocks have this id"));
        }
        if around.iter().any(|(known, _)| known == id) {
            problems.push(format!(
                "{id}: this block is around it. Only name it in the links"
            ));
        }
        let wanted = block.lane.trim();
        let Some(lane) = lanes.iter().position(|lane| lane.name == wanted) else {
            problems.push(format!("{id}: no lane is named \"{wanted}\""));
            continue;
        };
        if !planned && block.sources.is_empty() && lanes[lane].kind == LaneKind::Code {
            problems.push(format!(
                "{id}: no source. Name the lines that show it, such as src/main.rs:12-30, or move \
                 it to a lane of another kind if it is not in this project"
            ));
        }
        let sources = sources(&mut problems, places, id, &block.sources);
        kept.push(Block {
            id: block.id,
            lane,
            title: block.title,
            detail: block.detail,
            text: block.text,
            icon: block.icon,
            sources,
            parts: block.parts.iter().map(|part| places.name(part)).collect(),
            around: false,
        });
    }
    for (index, lane) in lanes.iter().enumerate() {
        if lanes[..index].iter().any(|other| other.name == lane.name) {
            problems.push(format!("two lanes are named \"{}\"", lane.name));
        } else if !kept.iter().any(|block| block.lane == index) {
            problems.push(format!("lane \"{}\": no block", lane.name));
        }
    }

    // Mauve only ever means that someone is waited for.
    let person = |id: &String| {
        let block = kept.iter().find(|block| block.id == *id);
        block.is_some_and(|block| lanes[block.lane].kind == LaneKind::Person)
            || around.contains(&(&**id, true))
    };
    for link in &mut links {
        if link.kind == LinkKind::Wait && !person(&link.from) && !person(&link.to) {
            link.kind = LinkKind::Side;
        }
    }
    let mut linked = BTreeSet::new();
    for link in &links {
        let Link { from, to, .. } = link;
        let outside = |id: &String| around.iter().any(|(known, _)| known == id);
        if outside(from) && outside(to) {
            problems.push(format!("link {from} to {to}: both are around this diagram"));
        }
        for id in [from, to] {
            if !ids.contains(id) && !outside(id) {
                problems.push(format!("link {from} to {to}: no block {id}"));
            }
        }
        if from == to {
            problems.push(format!("link {from} to {to}: the same block"));
        }
        if !linked.insert((from, to)) {
            problems.push(format!("link {from} to {to}: told twice"));
        }
    }
    for id in &ids {
        if !links.iter().any(|link| link.from == *id || link.to == *id) {
            problems.push(format!("{id}: no link"));
        }
    }
    if !links.iter().any(|link| link.kind == LinkKind::Main) {
        problems.push("no main link: which path is to be read first?".into());
    }

    if !problems.is_empty() {
        bail!("{}", problems.join("\n"));
    }
    Ok(Diagram {
        title,
        lanes,
        blocks: kept,
        links,
        exchanges: Vec::new(),
        tables: Vec::new(),
        states: Vec::new(),
        planned,
    })
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::*;

    fn folder(name: &str) -> PathBuf {
        let folder = std::env::temp_dir().join(format!("semper-{name}-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        folder
    }

    fn told() -> Value {
        json!({
            "title": "How it goes",
            "lanes": [
                { "name": "You", "kind": "person" },
                { "name": "App", "kind": "code" },
            ],
            "blocks": [
                { "id": "ask", "lane": "You", "title": "Ask", "detail": "", "text": "You ask.", "icon": "chat", "sources": [] },
                { "id": "do", "lane": "App", "title": "Do", "detail": "at  once", "text": "It does.", "icon": "gear", "sources": ["./a.rs:2"] },
            ],
            "links": [{ "from": "ask", "to": "do", "label": "sends", "kind": "main" }],
        })
    }

    #[test]
    fn a_diagram_is_drawn_only_when_everything_holds() {
        let folder = folder("diagram");
        std::fs::write(folder.join("a.rs"), "fn a() {}\n  fn b() {}\n").unwrap();
        let diagram = read(&Places::new(&folder, &[]), told(), &[]).unwrap();
        assert_eq!(diagram.blocks[1].lane, 1);
        assert_eq!(diagram.blocks[1].detail, "at once");

        let refused = |path: &str, value: Value, expected: &str| {
            let mut wrong = told();
            *wrong.pointer_mut(path).unwrap() = value;
            let problem = format!(
                "{:#}",
                read(&Places::new(&folder, &[]), wrong, &[]).unwrap_err()
            );
            assert!(problem.contains(expected), "{problem}");
        };
        refused("/blocks/1/sources", json!([]), "do: no source");
        refused(
            "/blocks/1/sources",
            json!(["a.rs:9"]),
            "the file has 2 lines",
        );
        refused("/blocks/1/sources", json!(["../a.rs:1"]), "do: ../a.rs:1");
        refused("/blocks/1/lane", json!("Apps"), "no lane is named \"Apps\"");
        refused("/blocks/1/id", json!("ask"), "two blocks have this id");
        refused(
            "/blocks/0/title",
            json!("x".repeat(27)),
            "title of ask: 1 to 22",
        );
        refused("/links/0/to", json!("gone"), "no block gone");
        refused("/links/0/to", json!("ask"), "the same block");
        refused("/links/0/kind", json!("side"), "no main link");
        refused("/links/0/kind", json!("bold"), "Not understood");
        refused("/lanes/0/name", json!("App"), "two lanes are named \"App\"");
        refused("/links", json!([]), "ask: no link");

        let mut waits = told();
        waits["links"][0]["kind"] = json!("wait");
        let links = waits["links"].as_array_mut().unwrap();
        links.push(json!({ "from": "do", "to": "ask", "kind": "main" }));
        let kind = |told: Value| read(&Places::new(&folder, &[]), told, &[]).unwrap().links[0].kind;
        assert_eq!(kind(waits.clone()), LinkKind::Wait);
        waits["lanes"][0]["kind"] = json!("outside");
        assert_eq!(kind(waits), LinkKind::Side);
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn exchanges_are_drawn_only_when_everything_holds() {
        let folder = folder("exchanges");
        std::fs::write(folder.join("a.rs"), "fn a() {}\n").unwrap();
        let places = Places::new(&folder, &[]);
        let told = json!({
            "title": "Who tells what",
            "actors": [
                { "name": "You", "kind": "person" },
                { "name": "App", "kind": "code" },
            ],
            "steps": [
                { "from": "You", "to": "App", "title": "Send", "kind": "main", "case": "", "text": "You send.", "sources": [] },
                { "from": "App", "to": "You", "title": "Allow  it?", "kind": "wait", "case": "", "text": "It asks.", "sources": ["a.rs:1"] },
                { "from": "App", "to": "App", "title": "Works", "kind": "wait", "case": "If you do", "text": "It works.", "sources": ["a.rs:1"] },
            ],
        });
        let diagram = read_exchanges(&places, told.clone()).unwrap();
        assert_eq!(diagram.blocks[1].title, "Allow it?");
        let kept: Vec<_> = diagram.exchanges.iter().map(|e| (e.to, e.kind)).collect();
        // Nobody is waited for by what works alone.
        assert_eq!(
            kept,
            [
                (1, ExchangeKind::Main),
                (0, ExchangeKind::Wait),
                (1, ExchangeKind::Main)
            ]
        );
        let written = serde_json::to_string(&diagram).unwrap();
        assert_eq!(serde_json::from_str::<Diagram>(&written).unwrap(), diagram);

        let refused = |path: &str, value: Value, expected: &str| {
            let mut wrong = told.clone();
            *wrong.pointer_mut(path).unwrap() = value;
            let problem = format!("{:#}", read_exchanges(&places, wrong).unwrap_err());
            assert!(problem.contains(expected), "{problem}");
        };
        refused("/steps/1/sources", json!([]), "step 2: no source");
        refused("/steps/1/sources", json!(["a.rs:9"]), "step 2: a.rs:9");
        refused("/steps/0/to", json!("Apps"), "no actor is named \"Apps\"");
        refused("/steps/0/title", json!("x".repeat(40)), "title of step 1");
        refused("/actors/0/name", json!("App"), "two actors are named");
        refused("/steps", json!([]), "2 to 16 steps");
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn tables_are_drawn_only_when_their_columns_are_written() {
        let folder = folder("tables");
        std::fs::write(
            folder.join("a.sql"),
            "CREATE TABLE customers (id INTEGER PRIMARY KEY, email TEXT UNIQUE);\n\
             CREATE TABLE orders (id INTEGER PRIMARY KEY, customer INTEGER, paidAt TEXT);\n",
        )
        .unwrap();
        let places = Places::new(&folder, &[]);
        let column = |name: &str, key: &str, refers: &str| json!({ "name": name, "type": "text", "key": key, "refers": refers });
        let told = json!({
            "title": "What is kept",
            "tables": [
                {
                    "name": "customers", "group": "People", "text": "One who buys.", "left_out": 0,
                    "columns": [column("id", "primary", ""), column("email", "unique", "")],
                    "sources": ["a.sql:1"],
                },
                {
                    "name": "orders", "group": "Sales", "text": "What they buy.", "left_out": 2,
                    "columns": [column("customer_id", "none", "customers.id"), column("paid_at", "none", "")],
                    "sources": ["a.sql:2"],
                },
            ],
        });
        let diagram = read_tables(&places, told.clone()).unwrap();
        assert_eq!(diagram.tables[1].columns[0].to, Some(0));
        assert_eq!(diagram.blocks[1].lane, 1);
        let written = serde_json::to_string(&diagram).unwrap();
        assert_eq!(serde_json::from_str::<Diagram>(&written).unwrap(), diagram);

        let refused = |path: &str, value: Value, expected: &str| {
            let mut wrong = told.clone();
            *wrong.pointer_mut(path).unwrap() = value;
            let problem = format!("{:#}", read_tables(&places, wrong).unwrap_err());
            assert!(problem.contains(expected), "{problem}");
        };
        refused(
            "/tables/1/columns/1/name",
            json!("sent_at"),
            "sent_at of orders: not in the lines",
        );
        refused(
            "/tables/1/columns/0/refers",
            json!("users"),
            "no table is named \"users\"",
        );
        refused("/tables/1/name", json!("customers"), "two tables are named");
        refused("/tables/1/sources", json!([]), "orders: no source");
        refused("/tables/1/columns", json!([]), "orders: 1 to 10 columns");
        refused("/tables", json!([]), "1 to 12 tables");
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn an_idea_is_drawn_without_code_and_says_so() {
        let folder = folder("planned");
        std::fs::write(folder.join("a.sql"), "id, name").unwrap();
        let places = Places::new(&folder, &[]);
        let mut tables = json!({ "title": "A shop", "tables": [{
            "name": "orders", "group": "Sales", "text": "An order.", "left_out": 0, "sources": [],
            "columns": [{ "name": "paid_at", "type": "date", "key": "none", "refers": "" }],
        }]});
        let state = |name: &str| json!({ "name": name, "code": name, "phase": "Life", "text": "So.", "sources": [] });
        let mut states = json!({ "title": "An order", "states": [state("open"), state("paid")],
            "changes": [{ "from": "open", "to": "paid", "when": "", "kind": "main" }] });
        let mut blocks = told();
        blocks["blocks"][1]["sources"] = json!([]);
        type Read = fn(&Places, Value) -> Result<Diagram>;
        let all: [(&mut Value, Read); 3] = [
            (&mut tables, read_tables),
            (&mut states, read_states),
            (&mut blocks, |places, told| read(places, told, &[])),
        ];
        for (told, read) in all {
            assert!(read(&places, told.clone()).is_err());
            told["planned"] = json!(true);
            assert!(read(&places, told.clone()).unwrap().planned);
            // The page of a project never takes it.
            assert!(read(&places, coded(told.clone())).is_err());
        }
        // The lines beside which a state would go do not say that it is there.
        states["states"][0]["sources"] = json!(["a.sql:1"]);
        let problem = read_states(&places, states).unwrap_err().to_string();
        assert!(
            problem.contains("no source if it is still to add"),
            "{problem}"
        );
        // What is there already may be shown, and must exist.
        tables["tables"][0]["sources"] = json!(["a.sql:1"]);
        let problem = read_tables(&places, tables.clone())
            .unwrap_err()
            .to_string();
        assert!(problem.contains("none of its columns"), "{problem}");
        // It gains a column.
        let there = json!({ "name": "name", "type": "text", "key": "none", "refers": "" });
        let columns = tables["tables"][0]["columns"].as_array_mut().unwrap();
        columns.push(there);
        assert!(read_tables(&places, tables.clone()).is_ok());
        tables["tables"][0]["sources"] = json!(["b.sql:1"]);
        assert!(read_tables(&places, tables).is_err());
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn states_are_drawn_only_when_they_are_written() {
        let folder = folder("states");
        std::fs::write(folder.join("a.py"), "PENDING = 'pending'\nPAID = 'paid'\n").unwrap();
        let places = Places::new(&folder, &[]);
        let state = |name: &str, code: &str, phase: &str, source: &str| json!({ "name": name, "code": code, "phase": phase, "text": "So.", "sources": [source] });
        let told = json!({
            "title": "The life of an order",
            "states": [
                state("Waiting", "pending", "In progress", "a.py:1"),
                state("Paid", "paid", "Done", "a.py:2"),
            ],
            "changes": [
                { "from": "Waiting", "to": "paid", "when": "The bank agrees", "kind": "main" },
                { "from": "Waiting", "to": "Waiting", "when": "", "kind": "side" },
            ],
        });
        let diagram = read_states(&places, told.clone()).unwrap();
        assert_eq!(diagram.states, [Moment::Start, Moment::End]);
        assert_eq!(diagram.links.len(), 1);
        assert_eq!(diagram.links[0].to, "Paid");
        let written = serde_json::to_string(&diagram).unwrap();
        assert_eq!(serde_json::from_str::<Diagram>(&written).unwrap(), diagram);

        // Two causes are one arrow, and none waits for the user.
        let twice = |one: &str, two: &str| {
            let change =
                |when| json!({ "from": "Waiting", "to": "Paid", "when": when, "kind": "wait" });
            let mut twice = told.clone();
            twice["changes"] = json!([change(one), change(two)]);
            read_states(&places, twice)
        };
        let diagram = twice("bank", "cash").unwrap();
        assert_eq!(diagram.links.len(), 1);
        assert_eq!(diagram.links[0].label, "bank, cash");
        assert_eq!(diagram.links[0].kind, LinkKind::Side);
        let problem = twice("the bank agrees", "the user pays").unwrap_err();
        assert!(problem.to_string().contains("join its causes"));

        let refused = |path: &str, value: Value, expected: &str| {
            let mut wrong = told.clone();
            *wrong.pointer_mut(path).unwrap() = value;
            let problem = format!("{:#}", read_states(&places, wrong).unwrap_err());
            assert!(problem.contains(expected), "{problem}");
        };
        refused(
            "/states/1/code",
            json!("sent"),
            "Paid: \"sent\" is not in the lines",
        );
        refused("/states/1/name", json!("Waiting"), "two states are named");
        refused("/states/1/sources", json!([]), "Paid: no source");
        refused("/changes/0/to", json!("Gone"), "no state is named \"Gone\"");
        refused("/changes", json!([]), "Paid: no change");
        refused("/states", json!([]), "2 to 14 states");
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn the_code_of_a_diagram_is_the_one_of_now() {
        let folder = folder("diagram-code");
        let file = folder.join("a.rs");
        std::fs::write(&file, "fn a() {}\nfn b() {}\n").unwrap();
        let diagram = read(&Places::new(&folder, &[]), told(), &[]).unwrap();
        std::fs::write(&file, "// New\nfn a() {}\nfn b() {}\n").unwrap();
        let view = DiagramView::new(diagram.clone(), &Places::new(&folder, &[]));
        assert_eq!(view.diagram.blocks[1].sources[0].line, 3);
        assert_eq!(view.code, [vec![], vec!["fn b() {}".to_string()]]);
        std::fs::remove_file(&file).unwrap();
        let view = DiagramView::new(diagram, &Places::new(&folder, &[]));
        assert!(view.diagram.blocks[1].sources[0].stale);
        assert_eq!(view.code[1], [""]);
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
