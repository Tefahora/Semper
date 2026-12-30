# SEMPER

Desktop control room for AI coding agents. Windows first. Code, comments and documents in English.
SEMPER is not an agent: it drives existing ones over ACP v1. Decisions and pitfalls are in `NOTES.md`, what is left in `ROADMAP.md`.
Read the section of `NOTES.md` about a subject before changing it.

## Rules

Agents
- `semper-core` never names a provider. Anything specific goes in `agents/*.toml`.
- The same for every agent: it works as its user set it up outside SEMPER, its own memory included. SEMPER adds what is common to all,
  cuts and replaces nothing of the agent, and gives it nothing personal of another one.
- ACP and its official registry are enough to connect an agent. What we add for one only shows what ACP does not tell yet: without it
  the agent still works, and it goes the day ACP does it. No workaround for an agent that does not follow ACP: its maker is told.
  What a project says goes to all of them, and so does what the user puts in SEMPER.
- SEMPER is a front: the agent decides what it may do. SEMPER adds no mode, no restriction and no warning, promises nothing in its place,
  and shows what the agent asks. An agent begins in its own mode, or in the one the user chose for it in SEMPER.
- SEMPER begins empty: no agent is connected, and no model chosen, before the user does it. It offers all the agents it knows in one list,
  those of this computer first, and none has a place of its own.
- The files where the user sets up an agent are named in its file (`own_settings`) and changed from its page. SEMPER writes in them
  only what the user wrote, and has no form for their content: each agent changes its own.
- SEMPER never tells an agent how to answer or work: only how its own tools work, and what the agent cannot know. The rest is the
  user's, in the `AGENTS.md` that all agents get. A setting of an agent is shown as the agent offers it.
- A layer around the model stays only if a measure shows that it beats the model alone.

Safety
- Never read, copy or store a Claude login. The user signs in to their own Claude Code.
- The installer and this repository hold no program of Anthropic: npm brings them to the user, from their maker (`packages.rs`).
- An agent never gets the access of an account: it goes through `tools::relay`.
- A project has one or several folders, each trusted by the user. An agent only gets those.
- Stop means no process left, not just an ACP cancel.

Interface
- What each colour, size, shape and icon means is in `app/src/charter/rules.ts`. Read it before any change of what is seen.
  Something new gets its meaning there first, and never one that another has.
- Mauve means one thing: the agent waits for the user. Red: errors and what is removed. In a diagram,
  colours only help to recognize: these meanings do not bind it.
- Every text is in `languages`, one complete file per language. No colour in `style.css`: they come from `palettes.ts` through
  `theme.ts`. Sizes, corners and spaces come from the scales at the top of `style.css`.

Parts
- The app is Rust and TypeScript, and nothing else to install or to run beside it, except the agents. A new part must be
  a crate or an npm package that does its job alone. Check its license and its size first.

## Layout

Each file of the core says at its top what it is for. A file of the interface has the name of what it draws.
- `crates/semper-core`: everything that is not the interface. `engine` has the conversations, `session` one agent at work.
- `app/src-tauri`: thin shell that gives the engine to the interface. A new command goes in `main.rs` and in
  `capabilities/main.json`. The app id is in `tauri.conf.json` only.
- `app/src`: the React interface. `App.tsx` holds it together, `api.ts` is all it asks of Rust.
- `agents`: how to start the agents. `registry.json` is a copy of the ACP registry, `extra.json` the little it does not say. Claude,
  OpenCode and Nunc have a file.
- `adapters`: what stands between SEMPER and an agent. The version of Claude's then follows the registry (`packages.rs`).
- `bench` and `crates/semper-probe`: trials with real agents.

## Commands

Once: `npm ci` in `app`. Rust also builds a speech engine in C++: it needs CMake in the path, or its place in the variable `CMAKE`.
- In `app`: `npm run tauri dev` to run, `npm test`, `npm run bundle` for the installer.
- In `app`: `npm run charter` draws the charter from the code, in `CHARTER.html`.
- `cargo test --workspace`, `cargo clippy --workspace --all-targets`
- `cargo test -p semper-core --test acp` fails when a new version of ACP brings something: use it, or say why not in `tests/acp.txt`.

Trials with real agents, on the accounts of the user: `bench/README.md`.
