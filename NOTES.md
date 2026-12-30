# Notes

What the code does not say: decisions, pitfalls, measures, what was tried and left. By subject.
A decision that changes is corrected here, in its place. What is left to do is in `ROADMAP.md`.

## Base
- Tauri 2, React and TypeScript, a core in Rust. Agents over ACP v1 (v2 is a preview).
- `semper.db` is the only source of truth, the interface gets updates. `SEMPER_DATA_DIR`: another base, for trials. A version in development has
  its own identifier (`.dev`), so its own data.
- One SEMPER at a time on the same data (`alone` in `main.rs`, a locked file): opening takes what is at work for finished.
- Theme, sizes, shortcuts, drafts, unsaved files and artifacts written by hand are kept by the page (`storage.ts`), and belong to the computer.
  Writing there never fails: an error in an effect would empty the window, and that storage can be full.
- A piece of an answer must stay cheap in a long conversation (300 questions, 2100 edits: 12 ms). What an edit changed is counted once
  (`Diff.tsx`), and the files of a turn stay the same object, or every turn is drawn again.
- An agent is the user's own program: SEMPER tells of a newer version and updates it only at a click. The program cannot be replaced while it runs,
  so SEMPER waits until no conversation works with it. npm is not stopped with SEMPER: halfway, there would be no agent left.
- A newer SEMPER is told in the same place (`newer_release`). No updater: it would need a key of ours to sign with.
- What links SEMPER to Claude Code holds `claude-agent-sdk`, by Anthropic, "all rights reserved": it is not in the installer, `packages.rs` has npm
  bring it at the first use.

## Installer
- `look.nsh` only paints the pages of Tauri: a whole template would have to follow each version of it. To see them without touching an
  installed Semper: `tauri bundle` with another `productName`, then `/D=<folder>`.
- A file that a version no longer ships stays there after an update: name it in `NSIS_HOOK_POSTINSTALL`, which deletes it.
- `bundle.mjs` cuts the folder of who builds from what is compiled, and puts the Visual C++ libraries in the program: a new Windows has none.
- `LIBRARIES.txt` has the notices of all that it is made of. `licenses.mjs` reads them at each build, and stops on a library without one.
  What is copied in the source is in `THIRD-PARTY.txt`, by hand.

## Life of an agent
- It starts as soon as the user writes, to answer faster. A message sent while it works joins the turn if the agent allows it
  (`_session/steering`), else it waits for the next one.
- What the user will probably ask next (`Progress.next`) and the answers to a question (`replies.rs`) come from the agent only. SEMPER makes none up:
  it would be another request, in words that are not the agent's.
- Over ACP (`prompt_suggestions_update`), one suggestion waits in the message field and several are a card to click. `_meta.reply` has what ACP
  does not tell yet: `about`, a line under it, and `advised`. The tool `replies_offer`
  is for the agents that do not send several: those with `offers_choices` in their file do not get it. Claude sends one at most, and keeps the tool.
- Messages for later (`later` in the base): one mechanism for the queue and for going on after a limit. The next one leaves only if the answer
  went to its end. If the app is closed at that time, it stays in the queue: opening SEMPER never makes an agent work.
- An ACP cancel leaves background commands alive: Stop kills the whole tree of processes (`process.rs`, Job Object).
- What the user sent is never lost, even in a crash: it is in `unsent` until the conversation has it.
- After a stop, the next message starts again with `session/resume`. If the agent says that the session is lost, SEMPER opens another, gives it the
  past, and says so.
- An agent that crashes does not say so: the session listens for the end of the connection, even at rest.
- An agent idle for 10 minutes is stopped (Claude takes 330 MB). Never if it waits for an answer, if work goes on in the background, if it
  plans to act later, or if it cannot resume.
- Agent, folders and settings are only given at the opening: a change waits for the next message.
- Started in the background from Git Bash, SEMPER inherits a disabled Ctrl+C: to try it, start it normally.

## Trust and the user's own setup
- SEMPER is a front: it takes the agents as they are. It had its own safety before: projects that were only read, a mode of its own for OpenCode, a
  warning for a version not tried. Each agent had to be held to it, for a promise that is the agent's. Read this line before adding any.
- Opening a session is enough to run code of the project (hooks, MCP servers, plugins). So trust is asked once for each folder, before any agent
  and before Git, whose settings can run a program too.
- The mode that an agent begins in is kept as it told it last (`own_mode`). Until it is known, there is no button.
- Thinking: "Default", a line that adapters add, does not say which level runs. Where `medium` is offered, it is asked for in its place.
- Claude: `settingSources` with `user`. What the user already allowed, their hooks and their mods pass without asking: the page of the agent says so.
  SEMPER has no mods of its own: what serves all agents is a server or a skill.
- OpenCode has no mode that asks before it acts: the user sets it in its own file (`permission`). It reads `~/.claude` by itself.
- The settings files of an agent open in its page, without a form: it would mean following every version of each.

## Changes and undo
- The state of each folder is noted before each message, in a hidden Git repository of SEMPER. The project needs no Git, and its own is
  never touched. Everything that changed is seen, also by a command or by the user.
- Undo is refused if an agent works in this folder, if a file changed since it was shown, or through a link. It is whole or nothing.
- Not followed: files ignored by Git, over 10 MB, nested repositories. Over 60 s, 30,000 files or 1 GB, the message leaves without following.
- A file made since where undo would write one is in no state when it is ignored: undo looks at the disk too, and refuses.
- Undoing a part: the interface sends line numbers, the engine joins the bytes of the two states.
- A line that only ends another way (CRLF, LF) is not shown as changed. `--ignore-cr-at-eol` leaves the file out even of `--raw`: hence a second call.
- "Reviewed" holds for one exact content (`reviewed.ts`): a file that changes is to review again.
- The files of each answer are counted **before** the end of the turn, in three seconds at most: in the background, they came too late.
- Going back and duplicating: the agent copies its session (`session/fork`, unstable). The message is found by its text and its rank; at the
  least doubt, refused. OpenCode cannot aim at a message.

## Folders, copies, branches
- A project has a first folder, where the agent starts, and others, each with its trust (`additionalDirectories`).
- Separate copy: a worktree per repository, on `semper/<number>`, laid out like the originals so that `../api` works. A folder without Git is
  not copied, and the agent knows it. Ignored files are copied if they are in `.worktreeinclude`.
- Archiving removes a copy if everything is in a commit. A branch with commits is never deleted. Deleting renames first, and follows no link.
- "Bring back": worked out in memory (`git merge-tree`, Git 2.38), refused as a whole at the first obstacle.
- A copy removed outside SEMPER comes back at the next message, from its last commit seen, never from the first one, which is older than the work.
- Changing branch is refused if a file ignored here exists there: Git would overwrite it without a word (`--no-overwrite-ignore`).
- Limits: dependencies to install again in each copy, one port for two copies, no submodules, no duplicate of a copy.

## Files and terminal
- A file is saved only if it is still the one that was opened. UTF-8 and line ends are kept; another encoding cannot be changed.
  Network paths are refused: opening them would send the Windows credentials.
- The first click on a file puts it under the pointer, so the second one falls elsewhere: `FilePanel` knows a double click by its place and time.
- What Git ignores is read one open folder at a time: `target` or `node_modules` can hold a hundred thousand files.
- `/media/` gives a video 2 MB at a time, what the `Range` of the player asks. A web page of the project is seen as the page of an agent: no
  network, no origin, and never `.env` nor `.json`, that a script could tell to the site of a library.
- The terminal is the user's, the agent does not see it. Ctrl + a letter goes to the shell, except the keys that find words.

## Web preview
- A real WebView2 page with its cookies, without any right on the commands: `capabilities/main.json` gives them to the main view only.
  `tauri-plugin-opener` caught the links of every view: turned off.
- It is native and covers the interface: it leaves the screen under a menu or a window. It is still drawn, so the agent can capture it.
- Local page: the agent looks, clicks and writes without asking; running JavaScript asks. Other sites: one approval per site to see, another to act,
  read again right before each action. Never in a password, a code, a card, or a frame. The rest is an instruction, not a lock.
- **Known hole**: a local page can show another site in a frame. The agent sees it and can click in it without anyone being asked.
  `Page.getFrameTree` does not list the frames of another process, and reading their addresses in the page can be got around.
- `replMode` waits for what the code awaits, not for a promise that it gives: `callFunctionOn` waits for that one. The page believes that it
  has the focus (`setFocusEmulationEnabled`), else `focusin` may not come.
- An application changes address without loading a page: `SourceChanged` says so, `on_page_load` does not.

## Tools given to the agents
- A local MCP server: the agent starts SEMPER with `--semper-tools`, linked by a named pipe of its own session, with a token. Each new tool
  must be added to the lists of `agents/claude.toml` and `agents/nunc.toml`, else they ask for an approval.
- SEMPER tells how its tools work and the context, in about 3,000 characters. Never how to answer: language and style were tried, then removed.
- Sent by `systemPrompt` (Claude) or with the instructions of the tools (OpenCode); Claude cuts these between 1,500 and 6,000 characters.
  A resumed session keeps the instructions of its opening: a change is joined to the next message (`told`), except to a `/` command.
- What must be followed goes in the briefing. The same words, said by the server of the tools of itself, were read whole and followed 0 times in
  3; in the briefing, 5 times in 5 (opening a conversation, Haiku 5.5).
- Agents are told that all of them read `AGENTS.md` (`SHARED`): 12 times out of 12 in a new project, where Claude Code wrote its own `CLAUDE.md` before.
  A project that has a `CLAUDE.md` keeps it. Claude Code reads `AGENTS.md` only if no folder above has a `CLAUDE.md`.
- OpenCode answers that a `/` command is over before it begins. With `early_commands`, SEMPER follows its signs of life until it falls quiet
  (`Pulse` in `session.rs`), only if none came before the answer: once OpenCode is right, nothing waits.
- The description of a tool says what it does in its first sentence and when to use it in the next, since some agents show their model only the
  beginning. Then its limits. Nothing about style.
- A refusal by the user is an answer and not an error, else the work shows it in red.

## Formatted text
- The words of a model are never changed, only dressed. An unknown or badly closed tag stays as it is.
- A picture from the Internet is never loaded, only linked: its address could tell a site what the agent has read.
- Mermaid is loaded at the first diagram and drawn as a picture, so nothing can run in it.

## Memory, skills, MCP servers
- A note is one fact, for a project or for all. The agent proposes, the user keeps. The agent gets the titles (100 at most) and opens them without
  asking. The title seemed worthless to Haiku until it was told that the detail is behind it.
- Skills: a shared folder, format `SKILL.md`, given as they are. The user reads a skill before adding it, with what it sets besides its text
  (`allowed-tools`, `hooks`, commands). They are found on skills.sh, in the browser: its API wants a token.
- Secret values are in the vault of Windows, 2,560 bytes each, one at a time (with two threads, 9 trials out of 25 failed). A server named
  `semper…` is refused: it would take our permissions. A command is never looked for in the project.
- "Already in your agents": a copy, the agent keeps its own. Keys go from the file to the vault, the interface only has their names.
- Catalogue of servers (`catalog.rs`): the public one of GitHub, that VS Code reads. The official registry says that it is not for apps. GitHub looks for
  one piece of text: the longest word goes to it, and we put first what has them all. Its use by other apps is neither promised nor
  forbidden: if it goes, the page says so and adding by hand stays.
- OpenCode waits for each server before opening. A server that fails its trial is off, and if the opening fails SEMPER leaves out those that do not
  answer, and says so.
- Accounts (OAuth) through `rmcp`. The agent has neither the address nor the key: `tools::relay` passes its messages.

## Agents
- All that is final in ACP is used. What is left, and why, is in `crates/semper-core/tests/acp.txt`; the test beside it reads the source of the protocol
  and fails when a new version adds or removes a word.
- The list is the official ACP registry (`registry.rs`), asked for at the start then every six hours. A copy is shipped, for who has no Internet: take
  the new one before a release. An agent in use that goes from the registry stays.
- The registry says what to download, not what the program is called: npm says it in the `package.json` of the package. Without npm: the name of the
  download, or `program` in `extra.json`. Nothing there is needed to talk with an agent, except the name `agy` of Antigravity.
- What is only for one agent, to look at again when ACP or its adapter changes: Claude, `CLAUDE_CODE_ENABLE_TODO_TOOLS`,
  `CLAUDE_CODE_THINKING_DISPLAY`, `[background]`; OpenCode, `todo`, `[tasks]`, `[background]`, `early_commands`; Nunc, `offers_choices`.
- What links SEMPER to Claude Code follows the registry (`Fleet::follow`): the new version comes beside the one in use, opens a session without a
  message, and serves only if that worked. The one named in `adapters`, with its hashes, is the first and the fallback.
- What is connected is in `connected.json`. The secrets of the vault are named after `agents.json`, which is gone.
- Account (`login.rs`): the agent says whether the user is signed in, and how to sign in, alone or in a terminal. SEMPER sees no password.
  The ways stay once signed in: an agent that works with several providers takes a key for each, and a key can be refused.
- Providers of models: an agent that announces `providers` in the `_meta` of its first answer (`_providers/list`, `set`, `remove`) has them in its page. A
  key goes through the memory of SEMPER to the agent, that tries it and keeps it: never written, logged or kept here. The `providers/set` of ACP, not
  final, replaces the address of a provider and knows neither names nor whether a key is there: ours goes the day it does. For another agent, such as
  OpenCode, the page counts them from the names of its models, and one is added by its own sign-in.
- The page of an agent: where its models come from, how a conversation begins, the other settings folded. What is chosen is saved at once.
  The command and the variables are folded apart, last, and are never called a key: a key goes with the providers. They wait for a button, as half of
  one starts nothing.
- Nunc, our own agent, is a program apart: it is in no registry yet, so it has a file, with the line that installs it, and a logo of ours. It keeps the keys itself.
- Installing: a terminal runs the command that is written beside the button. It is a `cmd`: PowerShell refuses the npm of a new Windows, which is a
  script. Windows tells the new places of `PATH` only to what starts after: `installers.rs` reads them again in the registry of Windows.
- Conversations from outside SEMPER (`elsewhere.rs`): listed by the agent, told again (`session/load`), then kept like the others.
- Deleting a conversation has the agent erase its own copy (`session/delete`), with the sessions left by going back or changing agent. What fails
  waits for the next start.
- Going to another agent takes a click: the text leaves for another provider. It gets 20,000 tokens at most, no thoughts or pictures.
- Background commands of Claude: one runs as long as a process has its output file open (Restart Manager). Those of OpenCode: by their number.
- A page does not know the path of a dropped file: `dropped.rs` asks WebView2. The message that carries the files must be a text, else wry
  returns an error (0.58).
- A long pasted text is a code block `pasted` at the end of the message: nothing to keep apart, and it is a label everywhere (`pasted.ts`).
- The usage is by who is paid (`accounts.ts`), whatever the agent: a model of DeepSeek sold by OpenRouter counts for OpenRouter. An agent that works
  with several sellers has no line of its own, unless it tells something of itself. SEMPER cannot tell two
  accounts at the same seller apart: it names the seller, never "your account" there. Currencies and percents are never added. A choice saved
  when each agent had its own line (`agent/seller`) still holds, until the user makes another one.
- No price is worked out: the limits and the costs are those that the agent announces. The balance is not read, it would need the key.

## Conversations opened from another
- For a task that the user wants to follow apart (`children.rs`). An agent proposes it, nothing runs before the user opens it. It is an ordinary
  conversation, that gets its brief and not what was said before. One level only.
- Its last answer goes to the parent when both are idle, as the words of an agent, which approve nothing. The parent can write to it three times
  before the user speaks again.
- A copy starts from the last commit, and the card says so. From a conversation that is itself in a copy, always a copy.

## Messages between conversations
- An agent can write to any other conversation, in any project and with any agent (`conversation_write`), only when the user asks for it. A side
  question cannot, nor get one.
- The user sees the message, chooses who gets it and can change both. The agent never gets the list of the conversations: their titles would leave
  for its provider. It only gives a name, and the card selects the conversation when a single one has it.
- Then the pair goes on by itself, 3 messages at most until the user writes again in the one that asks; after that the card comes back. The same
  when one of the two changes agent, as the text would go to another provider, or when the last answer was stopped or failed.
- What goes back is only the answer to that message (`exchange` in the database), not what the user says there next. A message waits for the end of
  what the other agent does.
- As with a report, these are the words of an agent, which approve nothing.

## Teams of agents: built, measured, removed
Handing work to other agents (Reader, Coder, Checker). The measure is in `bench/measure`; its tasks were in French then, so new results do not
compare with these.

| | 8 bugs to fix | Spreadsheet (69 checks) | 12 questions |
|---|---|---|---|
| Sonnet alone | 8, 44 s, $0.18 | 69, 391 s, $0.79 | 11, 26 s, $0.11 |
| Opus alone | 8, 139 s, $0.68 | 69, 518 s, $1.88 | 12, 30 s, $0.23 |
| DeepSeek V4.1 Flash alone | 8, 354 s, $0.02 | 69, 942 s, $0.07 | 11, 69 s, $0.01 |
| Haiku 5.5 alone, mean of 3 | 8, 99 s, $0.04 | 69, 580 s, $0.34 | 10.3, 66 s, $0.02 |
| Team, all Claude | 8, 359 s, $1.43 | 69, 1140 s, $3.25 | 12, 152 s, $0.57 |
| Mixed team | 8, 479 s, $1.00 | 69, 971 s, $3.34 | 12, 192 s, $0.25 |

- 1.9 to 9.2 times slower, without a better mark. Hence the rule: a layer around the model stays only if a measure shows that it beats it alone.
- Limits: tasks too easy to see a gain, small projects. Nothing on a second opinion or on reading in parallel.

## "Understand" page and diagrams
- The goal: to understand a project in a minute. A first version copied the README and drew a map of the folders: it taught nothing.
- The agent gives a sheet, SEMPER checks all of it and draws: lines quoted, parts forgotten, arrows against the imports (`links.rs`). It does not
  judge whether the text is right: each link leads to the lines. In 5 analyses out of 5, the check made the agent correct itself.
- The agent places nothing: `flow.ts` keeps the most readable layout, always the same for the same sheet. A bad arrow is ours to correct.
- The analysis is a side question (`explains`): the conversation stays as it is, and its agent is asked to change nothing.
- Four forms, and the agent chooses the tool: `diagram_show`, `exchange_show`, `tables_show`, `states_show`. Each column and each state must be written in
  the lines that the agent names, else nothing is drawn. A last line quoted up to 3 lines beyond the end of a file is brought back to it.
- How the forms are named in the instructions decides whether they are used: named together, the right one 8 times in 8; one named after the others,
  nothing drawn in 3 of 3.
- `planned`: in the chat they also draw what is not coded yet, and say so. Never on the page of a project (`coded`).
- Colours only help to recognize (`hues.ts`): the six of the terminal of the palette, since those of the code are often the same twice.
- "Compare with" reads two projects (`beside`) and answers freely. A sheet of ours was tried: it lost the faults and the examples.
- The page in one file (`handout.tsx`): no network, and only the lines of code that the diagrams quote.
- Left out: classes, timeline, tree, a choice between list and diagram, a tool to change a part of a diagram, showing the drawing to the agent.

## Artifacts
- A result to look at or to use, made by an agent and kept in the project, that any other agent can take over. SEMPER says nothing about its style.
- The page is served by `artifact.localhost`, without the same origin: network, frames, forms, navigation and commands refused. `frame-src` keeps
  it from leaving, but not in `tauri dev`. A content policy does not stop WebRTC: the window of the app is started without a network (dead proxy
  and `disable_non_proxied_udp`). Saved and then opened elsewhere, a page no longer has this protection.
- A file of the project can only be shown if it is a picture, or `.html` for a page and `.md` for a text: else the tool would read a `.env`.
- A page names the images of the project by their path (`parts.rs`). Each version keeps its copies; what is no image by its bytes is not taken.
- Libraries: nine known sites, downloaded by SEMPER and kept. `/gh/` refused: it would be any file.
- `pointed.js` tells the errors of a page and what the user points at. A page can forge all of it, so it only ever becomes words in the message, that
  the user sees and sends.
- The agent gets two pictures of its page, 1280 and 400 pixels wide, and its errors: it corrected a real fault in 4 of 4 trials, for a third more
  time. With `artifact_look` it sees further down: 3 of 3 on long moving pages, nothing gained to repair a page.
- What the agent corrects before the next message takes the place of what it made: the same card and the same number (`label`), at its own address
  (`number`). Never over what the user wrote.
- PDF and picture: a web view out of sight, with the arguments of the main window, else it does not open.
- Full screen: WebView2 refuses `requestFullscreen` through wry 0.58, so the window itself is put on the whole screen.

## Interface
- The meaning of each colour, size, shape and icon is in `app/src/charter/rules.ts`. `charter.test.ts` and `style.test.ts` refuse what is out of it.
  Vitest empties the CSS by default: without `test.css`, they would always pass.
- A request of the agent comes before everything. A click in the 400 ms after it arrives does not count: it was the second click on the one before.
  Nothing of what it sends is left out: beyond 13 lines it is folded, and the button says how many there are.
- Home is sorted by who must act. "Allow" is not there: one must see what is allowed.
- The row under the message is always one line. What leaves when there is no room (`Place` measures it): the branch, the effort, who sells the
  model (its logo alone would say nothing), then names are cut. The tip of the button has all of it.
  The project and the mode are always there.
- Who sells the model is there only when the agent works with several. The agent always is: the user must know who drives.
  Its name leaves after the one of the seller, its logo never. During a conversation, a click on it goes on with another one: the agents are
  listed, then the same menu of models as here, on the last one that served.
- OpenCode is an agent and a seller. So the seller comes after the model, with "via": its logo is not beside the one of the agent.
- `sellers.ts` reads who sells a model: its id before the first `/`, its name from the group of the model, or before a `/` in its label. The core does
  the same (`Setup::seller`): the row, the menu and the usage must say one name.
- The menu of the models: search in all of them, the last ones (`recent.ts`, kept on this computer), then by who sells them. With only one seller, the
  models are there at once. A long list is sorted by who makes them (`makerOf`), those that are not known last, unless the agent has its own groups.
- The welcome (`Welcome.tsx`) is for who has no agent that can work: none connected, none on this computer, or all signed out. It stays until the
  user begins, to add several. With an agent and no conversation, only where to begin is asked. Another agent is added from the menu of the agent.
- Logos (`Mark.tsx`): a model has the one of its maker, else of its seller (`ModelMark`); a seller has its own, else the first letter of its name
  (`SellerMark`); the robot is only for an agent.
  A conversation in a list has the one of its agent, then the one of the maker of its model (`Pair`): both change how the work is done.
  What happens in it (works, waits, to read) is beside the time, never in their place. `brands.ts` was compared with all of models.dev, as Nunc keeps it: do it again when names look wrong.
- Without a project, each conversation has its folder in `Semper` of the home folder. "Turn into a project" moves nothing, else the agent would lose its
  memory.
- A long conversation is drawn from its end, 15 questions first. Searching draws it whole. What is folded is only drawn once open.
- `dockview-react`: the conversation takes the room through an internal field (`_priority`), and `Dock.tsx` puts the sizes back. Its slow lines are redone in
  `style.css`. **To check again at each update of Dockview.**
- A detached window has no right on the commands. It loses the frame of Windows right after it is made: during, the app hangs. Its size is put
  back afterwards, else it grows by 30 px at each opening. What the main page tells it comes from `parent.opener`.
- `zoom.ts` is the zoom of WebView2: the web page beside the chat keeps its own, and its place must be multiplied by this zoom.
- Tips: the code only writes `title`, and `tips.ts` takes it away while the pointer is there. None on a page or a picture, nor one that repeats
  words read whole beside it. The name of an `iframe` is its `aria-label`.
- The palettes are the colours of Zed (data only); `theme.ts` corrects what reads badly, a test checks the contrast.
- Code has one engine everywhere, the grammars of CodeMirror. Many only say "a word": `sense` in `grammar.ts` tells types, calls and constants by the
  writing. `HighlightStyle.define([])` in the editor is needed: without it, `basicSetup` adds its own.
- What costs in an animation is each new picture of the window: always by steps, all at the same instant (`main.tsx`), and none at rest unless
  something moved by half a dot.
- `scrollbar-width` and `scrollbar-color` turn off our bars in WebView2 (`none` is still allowed).
- The flower at work says what the agent does (`alive.ts`, `choreography.ts`), and the sentence takes the agent's own words when it gives some (`doing.ts`).
- Lucide is drawn on 24: at 16 its lines fall between two pixels, at 18 it is clean. The icon of the app is drawn for each size below 64 (`icon.rs`).
- `brand.ttf` only has the letters of "Semper": if the name changes, make the file again. The logo is also in the installer and in `docs`.

## Languages
- Eleven, without a library: the compiler refuses a language that lacks a text. A new text is written in the eleven files at once.
- Translated by agents, checked on the screen. Only French was reviewed by a native: corrections are welcome.
- `t` is read when it is shown; a `memo` component that shows a text calls `useLanguage()`.
- The key left of "1" depends on the keyboard, not on the language: the keyboard is asked.

## Dictation
- The voice stays on the computer and is not kept. Engine: `transcribe.cpp`, without a graphics card: 4 MB in the app, against 43 more with Vulkan, for
  nothing visible. Model: Cohere Transcribe 2 Nano (528 MB), downloaded at the first use, address and hash fixed in `dictation.rs`.
- 12 sentences in French, synthetic voice: 8 % of words wrong, 0.5 s for 5 s of speech.
- The model cannot stream: what was said since the last cut is written again about every second, and a cut is made in a silence. Nothing is
  shown before one second of voice: with half a second, French came out in Arabic. Without a voice nothing is written: a model makes words up.
- To try it without a microphone: `--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<file.wav>`.

## Computer use: tried, not built
- Cua Driver (MIT) works as an MCP server, without a line of code in SEMPER. In a mode that asks, 13 approvals for two words. Limited to some
  applications: `CUA_DRIVER_PERMISSION_MODE=bounded` with a manifest; without one, it sees and touches everything.
