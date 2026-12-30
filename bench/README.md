# Trials with real agents

They use the accounts of who runs them, and cost what the agents cost. Nothing here is part of the app.

From the root of the repository:

- `cargo run -p semper-probe -- agents/claude.toml <folder>`: a conversation in the console.
- `cargo run -p semper-probe --bin memory -- claude=haiku opencode`: agents must find each other's notes.
- `cargo run -p semper-probe --bin rules -- claude=haiku opencode`: in a new project, agents must write `AGENTS.md`.
- `python bench/measure/run.py <results.jsonl> 3 opus,sonnet:bugs`: the same marked tasks for each agent, after
  `cargo build -p semper-probe --bin measure`. The tasks are `bugs`, `sheet` and `questions`; three trials at once here.

`measure/sheet_reference.py` is a right answer to `sheet_spec.md`, to check the hidden checks. The results so far are in [NOTES.md](../NOTES.md).
