# Security

Semper starts programs, gives them folders and shows web pages: a flaw in it matters.

**Do not open a public issue for one.** Use [Report a vulnerability](https://github.com/Tefahora/Semper/security/advisories/new), which only the
maintainer can read. Say which version, what someone can do with the flaw, and how to see it. The project is small: an answer may take a few
days. Only the latest version is corrected.

## What Semper promises

- It never reads, copies or stores the login of an agent.
- An agent only gets the folders that the user trusted, and never the access of an account that the user connected in Semper.
- A page made by an agent cannot reach the network, nor the commands of Semper.
- Stop leaves no process of the agent running.

## What it does not

- Semper is not a sandbox. What an agent may do, and when it asks first, is decided by the agent and set in it.
- In the web preview, a local page can show another site in a frame, and the agent can act in it without a question. This is known, see
  [NOTES.md](NOTES.md).
- A page saved out of Semper no longer has its protections.
