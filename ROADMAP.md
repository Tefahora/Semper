# What is left

What is done and why is in `NOTES.md`.
An idea gets in if it is useful often, saves time, and adds no button that is always there.

## First
1. Use it on real projects, and fix what gets in the way.
2. Live the first launch on a Windows without Node.js nor agent: it was only tried with a simulated one.
3. Sign the installer: Windows warns about it.

## On the day it is public
- On GitHub: private reports of flaws (`SECURITY.md` leads to them), alerts on the libraries, `docs/social.png` as the picture of the page.
- `tests.yml` starts by itself again, on `pull_request` and on a push to `main`: it is free for a public repository.

## Known, not done
- Uninstalling with "delete the data" also removes the separate copies of projects, and leaves the keys in the vault of Windows.
- Git that hangs in a hook while a lost copy is made again cannot be stopped. Stopping it halfway would leave a copy without all its files.
- An adapter that does not start is downloaded again at each launch, until the registry has another.
- `libraries.rs` has its own HTTP client: `reqwest` is there, but it does not find the proxy of a company by itself.
- "Show ignored" stops at 2,000 entries for each folder without saying so.
- Agents that need `uv` (fast-agent, Minion Code) are not told that it is missing.
- The terminal has no mode for screen readers.
- Speed, if it is ever felt: `App` is drawn again at each piece of an answer, the Markdown of an answer that comes is read again from its start, and
  opening a long conversation holds the store.

## Not tried yet
Dictation with a real voice, messages in the queue with OpenCode, MCP servers with a real account, the agents of the ACP registry other
than Antigravity and Qwen Code, a real installation of an agent at a click, and a version of the adapter of Claude that does not start.

## Waiting for others
- The gauge of Claude shows the window of the model (1M), but Claude Code can sum up much sooner:
  https://github.com/agentclientprotocol/claude-agent-acp/issues/1402, fix proposed in 1777. No number of ours in the meantime.
- `chrono` is no longer maintained (no known flaw): `oauth2` brings it, through `rmcp`. Look again at each update.

## Left out
Git history as a timeline, separate Chat and Code sections, live collaboration, sessions in the cloud, syncing chats (it would need a
server), themes to share, a public link to an artifact ("Save as…" is enough), roles and automatic delegation between agents (measured, see
`NOTES.md`; a conversation opened from another one is there), "Why this line?", favourite requests (a skill does it), a summary of "while you
were away" (the home page shows it), forbidden files (set in the agent), following pull requests, scheduled tasks, SSH and WSL, a canvas.
Computer use: possible through an MCP server, nothing to build (see `NOTES.md`).
