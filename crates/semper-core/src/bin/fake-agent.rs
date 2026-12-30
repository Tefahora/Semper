//! Scripted ACP agent for the tests. What a prompt does:
//! - `hang`: starts a background process and ignores cancellation
//! - `question`: sends a form
//! - `plan`: reports progress and a title
//! - `leave planning`: submits a plan
//! - `detach`: leaves a command running, and tells its process
//! - `delegate`: starts another agent, which asks for something, and a command,
//!   then ends its turn
//! - `use tools`: calls the first tool of the client
//! - `call <tool> <arguments>`: calls this one
//! - `say <text>`: says it
//! - `guess`: tells what the user will ask next, once its turn is over
//! - `/early`: says that it is over, then works
//! - `steer`: waits for a second message
//! - `spend`: has no credit left
//! - `show`: sends images, sounds, links, plans, a notice and a summary
//! - `page`: asks for something on a web page, which then says that it is done
//! - anything else: asks before writing a file
//!
//! Any argument disables steering. With the variable `ACCOUNT_FILE` it has an account, whose name is
//! in this file, and all that ACP lets an agent offer around a session.

use std::io::{BufRead, Write};

use serde_json::{Value, json};

fn send(message: Value) {
    let mut out = std::io::stdout().lock();
    writeln!(out, "{message}").unwrap();
    out.flush().unwrap();
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.get(1).is_some_and(|arg| arg == semper_core::BRIDGE) {
        let runtime = tokio::runtime::Runtime::new().unwrap();
        let _ = runtime.block_on(semper_core::bridge(&args[2]));
        std::process::exit(0);
    }
    let mut servers = Value::Null;
    let mut lines = std::io::stdin().lock().lines().map(|line| line.unwrap());
    let mut next = move || -> Option<Value> { Some(serde_json::from_str(&lines.next()?).unwrap()) };
    while let Some(message) = next() {
        let id = message["id"].clone();
        let result = match message["method"].as_str().unwrap_or_default() {
            "initialize" => {
                let mut hello = json!({
                    "protocolVersion": 1,
                    "agentCapabilities": { "quota": {}, "loadSession": true,
                        "promptCapabilities": { "embeddedContext": true },
                        "sessionCapabilities": { "resume": {}, "fork": {} } },
                    "_meta": { "steering": { "supported": std::env::args().len() == 1 } }
                });
                if account().is_some() {
                    let file = std::env::var("ACCOUNT_FILE").unwrap();
                    let kept = std::path::Path::new(&file).with_file_name("hello.json");
                    std::fs::write(kept, message["params"].to_string()).unwrap();
                    let offered = &mut hello["agentCapabilities"];
                    offered["auth"] = json!({ "status": {}, "logout": {} });
                    for name in ["options", "title", "close", "list", "delete"] {
                        offered["sessionCapabilities"][name] = json!({});
                    }
                    hello["_meta"]["providers"] = json!({});
                    hello["authMethods"] = json!([
                        { "id": "browser", "name": "In the browser" },
                        { "id": "console", "name": "In a terminal", "type": "terminal",
                            "args": ["--login"], "env": { "ASKED": "yes" } }
                    ]);
                }
                if std::path::Path::new("only-load").exists() {
                    hello["agentCapabilities"]["sessionCapabilities"]["resume"] = Value::Null;
                }
                if std::path::Path::new("prompts").exists() {
                    hello["agentCapabilities"]["sessionCapabilities"]["systemPrompt"] = json!({});
                }
                if std::path::Path::new("folders").exists() {
                    hello["agentCapabilities"]["sessionCapabilities"]["additionalDirectories"] =
                        json!({});
                }
                if let Ok(version) = std::fs::read_to_string("version") {
                    hello["agentInfo"] = json!({ "name": "fake", "version": version });
                }
                hello
            }
            "quota/status" => quota(40),
            "auth/status" => status(),
            "authenticate" => {
                assert_eq!(message["params"]["methodId"], "browser");
                sign("me@example.org");
                json!({})
            }
            "logout" => {
                sign("");
                json!({})
            }
            "_providers/list" => providers(),
            "_providers/set" => {
                let key = message["params"]["values"]["key"]
                    .as_str()
                    .unwrap_or_default();
                if key == "two words" {
                    send(json!({ "jsonrpc": "2.0", "id": id,
                        "error": { "code": -32603, "message": "this is not a key" } }));
                    continue;
                }
                let kept = key == "sesame" || message["params"]["anyway"] == true;
                if kept {
                    std::fs::write(providers_file(), "yes").unwrap();
                }
                let outcome = if kept { "kept" } else { "refused" };
                json!({ "outcome": outcome, "checked": key == "sesame" })
            }
            "_providers/remove" => {
                assert_eq!(message["params"]["id"], "p");
                std::fs::remove_file(providers_file()).unwrap();
                providers()
            }
            "session/options" => {
                let mut options = options("small");
                let models = options[0]["options"].as_array_mut().unwrap();
                models.push(json!({ "value": "newest", "name": "Newest" }));
                json!({ "modes": modes(), "configOptions": options })
            }
            "session/set_title" => {
                let title = message["params"]["title"].as_str().unwrap();
                std::fs::write("title.txt", title).unwrap();
                json!({})
            }
            "session/close" => {
                std::fs::write("closed.txt", "yes").unwrap();
                json!({})
            }
            "session/new" if account().is_some_and(|account| account.is_empty()) => {
                send(json!({ "jsonrpc": "2.0", "id": id,
                    "error": { "code": -32000, "message": "Sign in first" } }));
                continue;
            }
            "session/new" => {
                servers = message["params"]["mcpServers"].clone();
                std::fs::write("servers.txt", servers.to_string()).unwrap();
                if servers.to_string().contains("\"broken\"") {
                    send(json!({ "jsonrpc": "2.0", "id": id,
                        "error": { "code": -32603, "message": "no answer" } }));
                    continue;
                }
                keep_prompt(&message);
                let begin = &message["params"]["configOptions"];
                std::fs::write("begin.txt", begin.to_string()).unwrap();
                let chosen = |id: &str| {
                    let mut begin = begin.as_array().into_iter().flatten();
                    Some(begin.find(|it| it["configId"] == id)?["value"].clone())
                };
                let model = chosen("model").unwrap_or(json!("small"));
                if let Some(fast) = chosen("fast") {
                    std::fs::write("fast.txt", fast.to_string()).unwrap();
                }
                let options = options(model.as_str().unwrap());
                json!({ "sessionId": "s1", "modes": modes(), "configOptions": options })
            }
            "session/resume" if std::path::Path::new("forget").exists() => {
                send(json!({ "jsonrpc": "2.0", "id": id,
                    "error": { "code": -32002, "message": "unknown session" } }));
                continue;
            }
            "session/resume" => {
                servers = message["params"]["mcpServers"].clone();
                keep_prompt(&message);
                std::fs::write(
                    "resumed.txt",
                    message["params"]["sessionId"].as_str().unwrap(),
                )
                .unwrap();
                json!({ "modes": modes(), "configOptions": options("small") })
            }
            "session/delete" => {
                let file = std::env::var("ACCOUNT_FILE").unwrap();
                let file = std::path::Path::new(&file).with_file_name("erased.txt");
                let before = std::fs::read_to_string(&file).unwrap_or_default();
                let session = message["params"]["sessionId"].as_str().unwrap();
                std::fs::write(file, format!("{before}{session} ")).unwrap();
                json!({})
            }
            "session/list" => {
                // In two parts, as long lists come.
                let more = message["params"]["cursor"].is_string();
                let (id, title) = if more {
                    ("e2", "Second")
                } else {
                    ("e1", "First")
                };
                let mut part = json!({ "sessions": [{ "sessionId": id, "title": title,
                    "cwd": message["params"]["cwd"], "updatedAt": "2026-01-02T03:04:05.678Z" }] });
                if !more {
                    part["nextCursor"] = json!("more");
                }
                part
            }
            "session/load" if message["params"]["sessionId"] == "e1" => {
                loaded();
                json!({ "modes": modes(), "configOptions": options("big") })
            }
            "session/load" => {
                for (index, text) in history().iter().enumerate() {
                    tell(json!({ "sessionUpdate": "user_message_chunk",
                        "messageId": format!("m{index}"),
                        "content": { "type": "text", "text": text } }));
                    if index > 0 {
                        tell(json!({ "sessionUpdate": "cursor_update",
                            "cursorId": format!("c{index}"),
                            "capabilities": { "fork": {} },
                            "anchor": { "type": "user_message", "position": "before",
                                "messageId": format!("m{index}") } }));
                    }
                }
                json!({ "modes": modes(), "configOptions": options("small") })
            }
            "session/fork" => {
                let cursor = message["params"]["cursorId"].as_str().unwrap_or("all");
                std::fs::write(data("forked"), cursor).unwrap();
                json!({ "sessionId": "s2" })
            }
            "session/set_mode" => {
                std::fs::write("mode.txt", message["params"]["modeId"].as_str().unwrap()).unwrap();
                json!({})
            }
            "session/set_config_option" if message["params"]["configId"] == "fast" => {
                assert_eq!(message["params"]["type"], "boolean");
                let fast = message["params"]["value"].to_string();
                std::fs::write("fast.txt", fast).unwrap();
                json!({ "configOptions": options("small") })
            }
            "session/set_config_option" => {
                let value = message["params"]["value"].as_str().unwrap();
                if message["params"]["configId"] == "effort" {
                    std::fs::write("effort.txt", value).unwrap();
                    let model = std::fs::read_to_string("model.txt");
                    json!({ "configOptions": thinking(model.as_deref().unwrap_or("small"), value) })
                } else {
                    std::fs::write("model.txt", value).unwrap();
                    json!({ "configOptions": options(value) })
                }
            }
            "session/cancel" if message["params"]["sessionId"] == "c1" => {
                tell(
                    json!({ "sessionUpdate": "subagent_update", "sessionId": "c1",
                    "state": { "state": "idle", "stopReason": "cancelled" } }),
                );
                continue;
            }
            _ if id == "p2" => {
                let outcome = &message["result"]["outcome"]["optionId"];
                std::fs::write("child-outcome.txt", outcome.as_str().unwrap_or("none")).unwrap();
                continue;
            }
            "session/prompt" => {
                std::fs::write("prompt.txt", message["params"]["prompt"].to_string()).unwrap();
                let mut known = history();
                known.push(
                    message["params"]["prompt"][0]["text"]
                        .as_str()
                        .unwrap_or_default()
                        .into(),
                );
                std::fs::create_dir_all(data("history").parent().unwrap()).unwrap();
                std::fs::write(data("history"), json!(known).to_string()).unwrap();
                match message["params"]["prompt"][0]["text"].as_str() {
                    Some("hang") => hang(),
                    Some("crash") => std::process::exit(1),
                    Some("leave") => {
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        std::process::exit(1);
                    }
                    Some("spend") => {
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "error": { "code": -32003, "message": "Nothing left" } }));
                        continue;
                    }
                    Some("question") => {
                        question(&mut next);
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        continue;
                    }
                    Some("show") => {
                        show();
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        continue;
                    }
                    Some("page") => {
                        page(&mut next);
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        continue;
                    }
                    Some("plan") => {
                        report(message["params"]["prompt"][0]["text"].as_str().unwrap());
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        continue;
                    }
                    Some("detach") => {
                        detach();
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        continue;
                    }
                    Some("delegate") => {
                        delegate();
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        continue;
                    }
                    Some("use tools") => {
                        use_tools(&servers[0], None);
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        continue;
                    }
                    Some(text) if text.starts_with("call ") => {
                        for call in text[5..].split("\ncall ") {
                            let (tool, arguments) = call.split_once(' ').unwrap();
                            let arguments = serde_json::from_str(arguments).unwrap();
                            use_tools(&servers[0], Some((tool, arguments)));
                        }
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        continue;
                    }
                    Some("guess") => {
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        tell(json!({ "sessionUpdate": "prompt_suggestions_update",
                            "suggestions": [
                                { "prompt": [{ "type": "text", "text": " run the tests " }] }] }));
                        continue;
                    }
                    Some("choices") => {
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        tell(json!({ "sessionUpdate": "prompt_suggestions_update",
                            "suggestions": [
                                { "prompt": [{ "type": "text", "text": "not now" }] },
                                { "prompt": [{ "type": "text", "text": "commit" }],
                                    "_meta": { "reply": { "about": "On this computer",
                                        "advised": true } } }] }));
                        continue;
                    }
                    Some(text) if text.starts_with("say ") => {
                        tell(json!({ "sessionUpdate": "agent_message_chunk",
                            "content": { "type": "text", "text": &text[4..] } }));
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        continue;
                    }
                    Some(text) if text.starts_with("[SEMPER]") => {
                        std::fs::write("heard.txt", text).unwrap();
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        continue;
                    }
                    Some("/early") => {
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        let pause = || std::thread::sleep(std::time::Duration::from_millis(500));
                        pause();
                        tell(json!({ "sessionUpdate": "tool_call", "toolCallId": "e1",
                            "title": "look", "status": "in_progress" }));
                        pause();
                        tell(
                            json!({ "sessionUpdate": "tool_call_update", "toolCallId": "e1",
                            "status": "completed" }),
                        );
                        pause();
                        tell(json!({ "sessionUpdate": "agent_message_chunk",
                            "content": { "type": "text", "text": "really done" } }));
                        continue;
                    }
                    Some("steer") => {
                        steer(&mut next);
                        send(json!({ "jsonrpc": "2.0", "id": id,
                            "result": { "stopReason": "end_turn" } }));
                        continue;
                    }
                    _ => {}
                }
                let planning = message["params"]["prompt"][0]["text"] == "leave planning";
                let (kind, content) = match planning {
                    true => (
                        "switch_mode",
                        json!({ "type": "content",
                        "content": { "type": "text", "text": "# Plan" } }),
                    ),
                    false => (
                        "edit",
                        json!({ "type": "diff", "path": "out.txt", "newText": "hello" }),
                    ),
                };
                send(json!({
                    "jsonrpc": "2.0", "id": "p1", "method": "session/request_permission",
                    "params": {
                        "sessionId": "s1",
                        "toolCall": {
                            "toolCallId": "t1",
                            "title": "Write out.txt",
                            "rawInput": { "path": "out.txt" },
                            "kind": kind,
                            "content": [content]
                        },
                        "options": [
                            { "optionId": "yes", "name": "Allow", "kind": "allow_once" },
                            { "optionId": "no", "name": "Reject", "kind": "reject_once" }
                        ]
                    }
                }));
                let outcome = loop {
                    let reply = next().expect("client left");
                    if reply["id"] == "p1" {
                        break reply["result"]["outcome"].clone();
                    }
                };
                if outcome["optionId"] == "yes" {
                    std::fs::write("out.txt", "hello").unwrap();
                    let given = std::fs::read_to_string("given.txt").unwrap();
                    let given: Vec<String> = serde_json::from_str(&given).unwrap_or_default();
                    for folder in given {
                        std::fs::write(format!("{folder}/out.txt"), "hello").unwrap();
                    }
                }
                std::fs::write("outcome.txt", outcome["outcome"].as_str().unwrap()).unwrap();
                let cancelled = outcome["outcome"] == "cancelled";
                json!({ "stopReason": if cancelled { "cancelled" } else { "end_turn" } })
            }
            _ => continue,
        };
        send(json!({ "jsonrpc": "2.0", "id": id, "result": result }));
    }
}

/// The name of its account, empty when nobody is signed in.
fn account() -> Option<String> {
    let file = std::env::var("ACCOUNT_FILE").ok()?;
    Some(std::fs::read_to_string(file).unwrap_or_default())
}

fn sign(name: &str) {
    std::fs::write(std::env::var("ACCOUNT_FILE").unwrap(), name).unwrap();
}

fn status() -> Value {
    match account().filter(|name| !name.is_empty()) {
        Some(name) => json!({ "state": "authenticated",
            "accounts": [{ "label": "Plan", "active": true, "email": name }] }),
        None => json!({ "state": "unauthenticated", "accounts": [] }),
    }
}

fn show() {
    let content =
        |value: Value| json!({ "sessionUpdate": "agent_message_chunk", "content": value });
    let notice = |severity: &str, title: &str| {
        json!({ "sessionUpdate": "notice", "severity": severity, "title": title,
            "description": "More" })
    };
    for update in [
        content(json!({ "type": "text", "text": "Look: " })),
        content(json!({ "type": "image", "data": "AAAA", "mimeType": "image/png" })),
        content(json!({ "type": "text", "text": "after" })),
        json!({ "sessionUpdate": "tool_call", "toolCallId": "i1", "title": "draw",
            "status": "completed", "locations": [{ "path": "a.rs", "line": 12 }],
            "content": [{ "type": "content", "content":
                { "type": "audio", "data": "BBBB", "mimeType": "audio/wav" } }] }),
        notice("warning", "Old version"),
        json!({ "sessionUpdate": "plan_update", "plan": { "type": "items", "planId": "one",
            "entries": [{ "content": "First", "priority": "high", "status": "pending" }] } }),
        json!({ "sessionUpdate": "plan_update", "plan": { "type": "markdown", "planId": "two",
            "content": "# All" } }),
        json!({ "sessionUpdate": "plan_update", "plan": { "type": "items", "planId": "three",
            "entries": [{ "content": "Last", "priority": "low", "status": "pending" }] } }),
        json!({ "sessionUpdate": "plan_removed", "planId": "three" }),
        json!({ "sessionUpdate": "compaction_update", "compactionId": "k",
            "status": "in_progress" }),
        json!({ "sessionUpdate": "compaction_summary_chunk", "compactionId": "k",
            "content": { "type": "text", "text": "So " } }),
        json!({ "sessionUpdate": "compaction_summary_chunk", "compactionId": "k",
            "content": { "type": "text", "text": "far" } }),
        json!({ "sessionUpdate": "compaction_update", "compactionId": "k",
            "status": "completed" }),
        json!({ "sessionUpdate": "compaction_summary_chunk", "compactionId": "k",
            "content": { "type": "text", "text": ", so good" } }),
        json!({ "sessionUpdate": "compaction_update", "compactionId": "k",
            "status": "completed" }),
    ] {
        tell(update);
    }
    let changed = json!({ "state": "authenticated", "accounts": [{ "label": "Other" }] });
    send(json!({ "jsonrpc": "2.0", "method": "auth/status_update", "params": changed }));
}

fn page(next: &mut impl FnMut() -> Option<Value>) {
    send(
        json!({ "jsonrpc": "2.0", "id": "q2", "method": "elicitation/create",
        "params": { "sessionId": "s1", "mode": "url", "message": "Allow it there",
            "elicitationId": "e1", "url": "https://example.org/allow" } }),
    );
    // Until the test has seen it.
    while !std::path::Path::new("visited").exists() {
        std::thread::sleep(std::time::Duration::from_millis(20));
    }
    send(json!({ "jsonrpc": "2.0", "method": "elicitation/complete",
        "params": { "elicitationId": "e1" } }));
    let reply = next().expect("client left");
    std::fs::write("answers.txt", reply["result"].to_string()).unwrap();
}

/// A file outside the project.
fn data(name: &str) -> std::path::PathBuf {
    std::env::current_dir()
        .unwrap()
        .with_extension("data")
        .join(name)
}

/// Every message received in this folder.
fn history() -> Vec<String> {
    let text = std::fs::read_to_string(data("history")).unwrap_or_default();
    serde_json::from_str(&text).unwrap_or_default()
}

fn tell(update: Value) {
    send(json!({ "jsonrpc": "2.0", "method": "session/update",
        "params": { "sessionId": "s1", "update": update } }));
}

fn delegate() {
    let child = |update: Value| {
        send(json!({ "jsonrpc": "2.0", "method": "session/update",
            "params": { "sessionId": "c1", "update": update } }));
    };
    tell(
        json!({ "sessionUpdate": "subagent_update", "sessionId": "c1", "title": "Helper",
        "capabilities": { "cancel": {} }, "state": { "state": "running" } }),
    );
    for id in ["a", "b"] {
        for text in ["one ", "message"] {
            tell(
                json!({ "sessionUpdate": "agent_message_chunk", "messageId": id,
                "content": { "type": "text", "text": text } }),
            );
        }
    }
    child(json!({ "sessionUpdate": "tool_call", "toolCallId": "ct1", "title": "Look around" }));
    child(json!({ "sessionUpdate": "agent_message_chunk",
        "content": { "type": "text", "text": "Found it" } }));
    send(
        json!({ "jsonrpc": "2.0", "id": "p2", "method": "session/request_permission",
        "params": { "sessionId": "c1",
            "toolCall": { "toolCallId": "ct2", "title": "Child asks" },
            "options": [{ "optionId": "yes", "name": "Allow", "kind": "allow_once" }] } }),
    );
    tell(
        json!({ "sessionUpdate": "tool_call", "toolCallId": "b1", "title": "ping",
        "status": "in_progress" }),
    );
    // As an agent does between the announcement and the start.
    std::thread::sleep(std::time::Duration::from_millis(50));
    let output = data("output.txt");
    let mut ping = std::process::Command::new("ping")
        .args(["-n", "300", "127.0.0.1"])
        .stdout(std::fs::File::create(&output).unwrap())
        .spawn()
        .unwrap();
    std::fs::write("child.txt", ping.id().to_string()).unwrap();
    std::thread::spawn(move || ping.wait());
    // The agent may look at the file too.
    std::mem::forget(std::fs::File::open(&output).unwrap());
    tell(
        json!({ "sessionUpdate": "tool_call_update", "toolCallId": "b1",
        "status": "completed", "_meta": { "test": { "output": output } } }),
    );
}

/// A command whose output is written by someone else.
fn detach() {
    let output = data("detached.txt");
    std::fs::write(&output, "so far").unwrap();
    let mut ping = std::process::Command::new("ping")
        .args(["-n", "300", "127.0.0.1"])
        .stdout(std::process::Stdio::null())
        .spawn()
        .unwrap();
    let id = ping.id();
    std::fs::write("child.txt", id.to_string()).unwrap();
    std::thread::spawn(move || ping.wait());
    let result = format!("Moved to the background.\nOutput: {}", output.display());
    tell(
        json!({ "sessionUpdate": "tool_call", "toolCallId": "d1", "title": "ping",
        "kind": "execute", "status": "in_progress" }),
    );
    tell(
        json!({ "sessionUpdate": "tool_call_update", "toolCallId": "d1", "status": "completed",
        "content": [{ "type": "content", "content": { "type": "text", "text": result } }],
        "rawOutput": { "pid": id } }),
    );
}

fn keep_prompt(message: &Value) {
    let folders = message["params"]["additionalDirectories"].to_string();
    std::fs::write("given.txt", folders).unwrap();
    std::fs::write("system.txt", message["params"]["systemPrompt"].to_string()).unwrap();
}

fn use_tools(server: &Value, call: Option<(&str, Value)>) {
    use std::process::{Command, Stdio};
    let text = |value: &Value| value.as_str().unwrap().to_string();
    let mut child = Command::new(text(&server["command"]))
        .args(server["args"].as_array().unwrap().iter().map(text))
        .envs(
            server["env"]
                .as_array()
                .unwrap()
                .iter()
                .map(|env| (text(&env["name"]), text(&env["value"]))),
        )
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut input = child.stdin.take().unwrap();
    let mut output = std::io::BufReader::new(child.stdout.take().unwrap()).lines();
    let mut ask = |method: &str, params: Value| -> Value {
        let request = json!({ "jsonrpc": "2.0", "id": 1, "method": method, "params": params });
        writeln!(input, "{request}").unwrap();
        serde_json::from_str(&output.next().unwrap().unwrap()).unwrap()
    };
    let hello = ask("initialize", json!({ "protocolVersion": "2025-06-18" }));
    assert_eq!(hello["result"]["serverInfo"]["name"], "test");
    std::fs::write(
        "instructions.txt",
        hello["result"]["instructions"].as_str().unwrap(),
    )
    .unwrap();
    assert_eq!(ask("nonsense", json!({}))["error"]["code"], -32601);
    let first = ask("tools/list", json!({}))["result"]["tools"][0]["name"].clone();
    let (tool, arguments) = match call {
        Some((tool, arguments)) => (json!(tool), arguments),
        None => (first, json!({ "a": 1 })),
    };
    let answer = ask(
        "tools/call",
        json!({ "name": tool, "arguments": arguments }),
    );
    std::fs::write("tools.txt", answer["result"].to_string()).unwrap();
    drop(input);
    assert!(child.wait().unwrap().success());
}

/// A finished plan, the context size, a title and a new limit.
fn report(title: &str) {
    send(json!({ "jsonrpc": "2.0", "method": "quota/status_update", "params": quota(90) }));
    for update in [
        json!({ "sessionUpdate": "plan", "entries": [
            { "content": "First", "priority": "medium", "status": "completed" }
        ] }),
        json!({ "sessionUpdate": "tool_call", "toolCallId": "l1", "title": "todo",
            "status": "pending" }),
        json!({ "sessionUpdate": "tool_call_update", "toolCallId": "l1", "title": "todo",
            "status": "completed", "rawInput": { "todos": [
                { "content": "Listed", "status": "completed" },
                { "content": "Dropped", "status": "cancelled" }
            ] } }),
        json!({ "sessionUpdate": "tool_call_update", "toolCallId": "l1", "status": "completed" }),
        json!({ "sessionUpdate": "usage_update", "used": 50, "size": 200,
            "cost": { "amount": 0.25, "currency": "USD" } }),
        json!({ "sessionUpdate": "session_info_update", "title": format!("About {title}") }),
    ] {
        send(json!({ "jsonrpc": "2.0", "method": "session/update",
            "params": { "sessionId": "s1", "update": update } }));
    }
}

/// Two limits with a figure, and one that says nothing.
fn quota(percent: u32) -> Value {
    json!({ "pools": [
        { "poolId": "plan", "label": "Plan", "meters": [
            { "meterId": "h", "label": "5 hours", "window": "PT5H", "usedPercent": percent,
              "resetsAt": "2030-01-01T00:00:00Z", "status": "ok" },
            { "meterId": "w", "label": "Week", "window": "P7D" }
        ] },
        { "poolId": "m", "label": "One model", "meters": [
            { "meterId": "w", "window": "P7D", "status": "exceeded",
              "resetsAt": std::fs::read_to_string("resets").ok() }
        ] }
    ] })
}

fn modes() -> Value {
    json!({
        "currentModeId": "auto",
        "availableModes": [{ "id": "auto", "name": "Auto" }, { "id": "ask", "name": "Ask" }]
    })
}

/// Each model begins without a level that has a name.
fn options(model: &str) -> Value {
    thinking(model, "default")
}

fn thinking(model: &str, effort: &str) -> Value {
    let mut options = json!([{
        "id": "model", "name": "Model", "category": "model", "type": "select",
        "currentValue": model,
        "options": [{ "value": "small", "name": "Small" }, { "value": "big", "name": "Big" }]
    }, {
        "id": "effort", "name": "Effort", "category": "thought_level", "type": "select",
        "currentValue": effort,
        "options": [{ "value": "default", "name": "Default" }, { "value": "low", "name": "Low" },
            { "value": "medium", "name": "Medium" }]
    }]);
    if account().is_some() {
        let on = std::fs::read_to_string("fast.txt").is_ok_and(|on| on == "true");
        options
            .as_array_mut()
            .unwrap()
            .push(json!({ "id": "fast", "name": "Fast",
            "description": "Costs more", "type": "boolean", "currentValue": on }));
    }
    options
}

fn question(next: &mut impl FnMut() -> Option<Value>) {
    send(json!({
        "jsonrpc": "2.0", "id": "q1", "method": "elicitation/create",
        "params": {
            "sessionId": "s1", "mode": "form", "message": "Which colour?",
            "requestedSchema": { "type": "object", "properties": {
                "colour": { "type": "string", "title": "Colour",
                    "oneOf": [{ "const": "red", "title": "Red", "description": "Warm" }] },
                "sizes": { "type": "array", "items": { "anyOf": [{ "const": "s", "title": "S" }] } }
            } }
        }
    }));
    let reply = next().expect("client left");
    std::fs::write("answers.txt", reply["result"].to_string()).unwrap();
}

fn steer(next: &mut impl FnMut() -> Option<Value>) {
    let message = next().expect("client left");
    assert_eq!(message["method"], "_session/steering");
    let text = message["params"]["prompt"][0]["text"].as_str().unwrap();
    std::fs::write("steered.txt", text).unwrap();
    send(json!({ "jsonrpc": "2.0", "id": message["id"], "result": { "outcome": "injected" } }));
}

/// It is there when a key was given.
fn providers_file() -> std::path::PathBuf {
    let file = std::env::var("ACCOUNT_FILE").unwrap();
    std::path::Path::new(&file).with_file_name("provider.txt")
}

fn providers() -> Value {
    let given = providers_file().exists();
    let key = json!([{ "id": "key", "name": "Key", "secret": true, "required": true }]);
    json!({ "providers": [{ "id": "p", "name": "P", "from": given.then_some("vault"),
        "models": if given { 2 } else { 0 }, "removable": given, "fields": key }] })
}

fn hang() -> ! {
    let mut child = std::process::Command::new("ping")
        .args(["-n", "300", "127.0.0.1"])
        .stdout(std::process::Stdio::null())
        .spawn()
        .unwrap();
    std::fs::write("child.txt", child.id().to_string()).unwrap();
    send(json!({
        "jsonrpc": "2.0", "method": "session/update",
        "params": {
            "sessionId": "s1",
            "update": {
                "sessionUpdate": "agent_message_chunk",
                "content": { "type": "text", "text": "started" }
            }
        }
    }));
    send(json!({
        "jsonrpc": "2.0", "method": "session/update",
        "params": {
            "sessionId": "s1",
            "update": {
                "sessionUpdate": "tool_call", "toolCallId": "h1",
                "title": "ping", "status": "in_progress"
            }
        }
    }));
    child.wait().unwrap();
    loop {
        std::thread::park();
    }
}

/// What was said in a session outside SEMPER.
fn loaded() {
    let times = std::fs::read_to_string("loaded.txt").unwrap_or_default();
    std::fs::write("loaded.txt", times + "x").unwrap();
    let told = |mut update: Value| {
        let kind = update["sessionUpdate"].clone();
        if kind.as_str().unwrap().ends_with("message_chunk") {
            update["content"] = json!({ "type": "text", "text": update["text"] });
        }
        send(json!({ "jsonrpc": "2.0", "method": "session/update",
            "params": { "sessionId": "e1", "update": update } }));
    };
    told(json!({ "sessionUpdate": "user_message_chunk", "messageId": "a", "text": "Do " }));
    told(json!({ "sessionUpdate": "user_message_chunk", "messageId": "a", "text": "it" }));
    send(
        json!({ "jsonrpc": "2.0", "method": "session/update", "params": { "sessionId": "e1",
        "update": { "sessionUpdate": "user_message_chunk", "messageId": "a",
            "content": { "type": "resource_link", "name": "a.rs", "uri": "file:///C:/a.rs" } } } }),
    );
    told(json!({ "sessionUpdate": "agent_message_chunk", "messageId": "b", "text": "On " }));
    told(json!({ "sessionUpdate": "agent_message_chunk", "messageId": "b", "text": "it.\n" }));
    told(
        json!({ "sessionUpdate": "tool_call", "toolCallId": "t", "title": "look",
        "status": "pending" }),
    );
    told(json!({ "sessionUpdate": "agent_message_chunk", "messageId": "c", "text": "Done" }));
    told(json!({ "sessionUpdate": "tool_call_update", "toolCallId": "t", "status": "completed" }));
}
