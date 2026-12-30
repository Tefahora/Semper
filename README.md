<p align="center"><img src="app/src-tauri/icons/icon.png" width="96" alt=""></p>
<h1 align="center">Semper</h1>
<p align="center"><strong>Models change. Semper stays.</strong><br>
One window for your AI coding agents. See what they change, undo any line, understand any project.</p>
<p align="center"><a href="https://github.com/Tefahora/Semper/releases/download/v0.1.14/Semper_0.1.14_x64-setup.exe"><img src="docs/download.svg" height="52" alt="Download for Windows"></a></p>
<p align="center"><sub>Version 0.1.14, 12 MB, for Windows 11. <a href="#install">How to install it</a> or <a href="https://github.com/Tefahora/Semper/releases">all versions</a><br>
Free and open source. No account, no tracking.</sub></p>

Semper is not one more agent. It is the place from where you drive those you choose, such as Claude Code, OpenCode or Codex: same window,
same habits, whichever model is the best one this month.

## See what changed, and undo it

Every line that an agent changed is there, even when a command changed it. Undo everything, a file or only a few lines, even in a project that
has no Git history.

![A conversation, and beside it the lines that the agent changed](docs/changes.webp)

## Understand a project

One page says what a project is for, how it is made, how it works and its commands, with diagrams that lead to the code. It can compare two
projects, and be saved as one file for someone without Semper.

![The page that explains a project: what it is for, and a diagram of its parts](docs/understand.webp)

## Drive all your agents

More than forty, from the official list of the [Agent Client Protocol](https://agentclientprotocol.com). You see who works and who waits for you.
When one reaches its limit, you go on with another.

![The first page: one agent waits for the user, two others work](docs/agents.webp)

- **Your agents as they are.** Same account, same settings, same memory as outside Semper. Nothing is lost if you go back to them alone.
- **Several tasks at once.** Each can work on its own copy of the project and its own branch, and an agent can open conversations for the
  parts of a large task.
- **They ask each other.** Tell one to ask another conversation, in any project and with any agent. You approve the first message,
  and the answer comes back by itself.
- **What is yours goes to all of them.** Instructions, memory, skills and MCP servers are set once. A skill is added with its link, once
  you have read it.
- **They draw.** An agent can show an idea as a diagram in its answer, before it is coded.
- **The tools are there.** Files, terminal, web preview, artifacts, and dictation that stays on your computer.
- **As you like it.** 11 themes, 11 languages, your shortcuts, and panels wherever you want them.

| An answer with a diagram | Themes |
|---|---|
| ![A diagram drawn by an agent in its answer](docs/diagram.webp) | ![The same window in four themes](docs/themes.webp) |
| **Connect the agents you want** | **A skill, read before it is added** |
| ![The list of agents, those of this computer first](docs/connect.webp) | ![A skill found by its link: its text and its files](docs/skills.webp) |

## Your data and your computer

- Semper never reads or copies the login of an agent. You sign in to your own agents, as you did before.
- It has no server and no account. Your conversations stay on your computer, and go only to the agents that you choose.
- Deleting a conversation erases it at the agent too, when the agent can do it.
- Semper asks the official list of agents, npm and GitHub for newer versions. It tells them nothing about you.
- What your agents may do, and when they ask first, is set in them. Semper shows what they ask and what they change, and can undo it. It
  is not a sandbox.
- The same goes for skills: some can make an agent act without asking. Semper shows it before you add one.

## Install

1. Install [Git](https://git-scm.com), free: Semper uses it to show changes and to undo them. The choices that its installer offers are fine.
2. [Download Semper](https://github.com/Tefahora/Semper/releases/download/v0.1.14/Semper_0.1.14_x64-setup.exe) and open the file.
3. Start Semper and choose the agent to connect. If it is not on your computer yet, the first page helps you to install it, then to sign in.
4. Add the folder of a project, and write your first message.

> [!NOTE]
> Semper is young and still being tried out. Its installer is not signed yet: if Windows shows a warning, choose **More info**, then
> **Run anyway**. Windows 10 was not tried.

Claude Code needs [Node.js](https://nodejs.org) 22.12 or later, as do the agents that npm installs. Its first conversation takes longer: npm downloads what
links Semper to it, about 75 MB. Newer versions then come by themselves, and one that does not start is not used.

## Agents

Semper begins empty: you connect the ones you want. It shows first those that are already on your computer.

- **Tried:** [Claude Code](https://code.claude.com/docs), [OpenCode](https://opencode.ai), [Antigravity](https://antigravity.google) of Google,
  [Qwen Code](https://github.com/QwenLM/qwen-code) and [Nunc](https://github.com/Tefahora/Nunc), our own agent, for the model that you want.
- **Known, not tried yet:** all the others of the official list, such as Codex, GitHub Copilot, Cursor and goose. New ones appear in Semper
  by themselves. Any other command that speaks the protocol can be added in the settings.

## Build it from the source

You need Git, Node.js 22.12, 24 or 26, [Rust](https://rustup.rs) 1.100 or later with the C++ tools of Visual Studio, and [CMake](https://cmake.org), in
the path or with its place in the variable `CMAKE`.

```
git clone https://github.com/Tefahora/Semper
cd Semper/app
npm ci
npm run tauri dev
```

`npm run bundle` makes the installer, in `target/release/bundle/nsis`. The first build takes several minutes. To test: `npm test` in `app`, and
`cargo test --workspace` at the root.

The rules of the project are in [AGENTS.md](AGENTS.md), its decisions in [NOTES.md](NOTES.md), and what is left to do in
[ROADMAP.md](ROADMAP.md). To help, see [CONTRIBUTING.md](CONTRIBUTING.md); to report a flaw, [SECURITY.md](SECURITY.md). It is made with [Tauri](https://tauri.app), Rust, React and TypeScript.

## License

[Apache License 2.0](LICENSE). Copyright 2026 Tefahora. What Semper takes from others is in [THIRD-PARTY.txt](THIRD-PARTY.txt).

Semper is an independent project. It is not made, supported or approved by Anthropic, OpenCode or any other maker of agents. Their names
and logos belong to them, and only serve to say which one is meant. It has no link either with the companies and products that are also
called Semper, which is Latin for "always".
