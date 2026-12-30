import type { Texts } from "../strings";
import { ago, region } from "./region";

const locale = region("zh");
const commits = (count: number) =>
  `${count.toLocaleString(locale)} 次提交`;
/** The day only when it is not today or tonight. */
const at = (date: Date) => {
  const near = date.getTime() - Date.now() < 20 * 60 * 60 * 1000;
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const day = date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  return `${near ? "" : `${day} `}${time}`;
};
const files = (count: number) => `${count.toLocaleString(locale)} 个文件`;

export const zh: Texts = {
  newConversation: "新对话",
  newInFolder: (folder) => `在 ${folder} 中新建对话`,
  newLoose: "新建不属于项目的对话",
  noProject: "无项目",
  noProjectNote: "只是聊聊。之后可以把它转为项目。",
  makeProject: "转为项目",
  makeProjectNote: "它的文件夹和对话都保持不变。",
  projects: "项目",
  showMore: (count) => `再显示 ${count} 个`,
  showLess: "收起",
  asksQuestion: "它有问题要问你",
  seeChanges: "查看更改",
  withValue: (name, value) => `${name}：${value}`,
  archives: "归档",
  archivesNote: "你收起来的对话。可以打开、放回列表或删除。",
  archivesEmpty: "这里还没有内容。要收起一个对话，请在它的菜单中选择“归档”。",
  usage: "用量",
  usageTitle: "智能体用量",
  spentToday: "今天",
  usageNone: "暂无数据。智能体工作时如果提供用量，就会显示在这里。",
  usageAgain: "新的周期已开始。智能体工作后会显示新数据。",
  usageTold: (name, ago) => `数据来自 ${name}，${ago}`,
  usageCost: (name) => `数据来自智能体 ${name}，仅含你在这里的使用。请以账户账单为准。`,
  usageCosts: "数据来自你的智能体，仅含你在这里的使用。请以账户账单为准。",
  usageOthers: (count) => `+ 另外 ${count} 个`,
  usageAccount: "查看我的账户",
  usageShow: "显示",
  usageShown: { today: "今天用过时", always: "始终", never: "从不" },
  library: "资料库",
  libraryNote: "智能体在你所有项目中创建的页面、文档和图片。",
  libraryEmpty: "暂无内容。让智能体做一个页面、文档或图片，就会出现在这里。",
  everyKind: "全部",
  panelButtons: "面板",
  /** In a narrow list: the unit is enough. */
  short: (time) => {
    const minutes = Math.floor(time / 60_000);
    if (minutes < 1) return "刚刚";
    if (minutes < 60) return `${minutes} 分钟`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} 小时`;
    return `${Math.floor(minutes / 60 / 24)} 天`;
  },
  conversations: "对话",
  chooseFolder: "选择文件夹",
  home: "主页",
  homeTitle: "你想做什么？",
  welcomeTitle: "欢迎使用 Semper",
  welcomeNote: "你的编程智能体，集中在一处。每个都是各自厂商的程序，有自己的账户。",
  welcomeStart: "从哪里开始？",
  welcomeAgent: "你想连接哪个智能体？",
  welcomeInstall: "现在安装它。",
  connectAgent: "连接",
  everyAgent: "查看所有智能体",
  welcomeNode: "首先，需要 Node.js，智能体要用到它。",
  install: "安装",
  installNote: "“安装”会在此处的终端中运行这条命令。如果它提问，请在那里回答。完成后 Semper 会自动识别。",
  signInOnce: "已安装。请在终端中登录一次。",
  installedElsewhere: "已经安装在别处？",
  homeAsking: "等你处理",
  homeNow: "当前",
  homeCalm: "全部已读，没有等你处理的事项。",
  homeWaits: (n) => `${n} 个智能体在等你`,
  homeWorks: (n) => `${n} 个智能体正在工作`,
  homeToRead: (n) => `${n} 条回复待查看`,
  markAllRead: "全部标为已读",
  draftOf: (words) => `草稿： ${words}`,
  homeProjects: "继续",
  compareWith: (name) => `与 ${name} 比较`,
  compareSee: "查看比较",
  compareNote: "智能体会阅读两个项目，不做任何更改。计入你的用量。",
  compareNamed: (mine, theirs) => `${mine} 与 ${theirs}`,
  compareRequest: (mine, theirs) =>
    `请将此对话的项目“${mine}”与“${theirs}”进行比较。阅读两者，不要运行或更改任何内容。告诉我它们的共同点、真正的区别，尤其是“${theirs}”中有哪些值得用到“${mine}”中，以及用在哪里。请注明文件和行号，每个路径以项目名称开头。如果没有值得借鉴的，请直说。`,
  projectHere: "此对话的项目",
  filesOfOther: (name) => `这是 ${name} 的文件，不属于此对话。`,
  filesBack: (name) => `返回 ${name}`,
  projectChoice: "项目",
  starting: "正在准备…",
  ago: (at) => (Date.now() - at < 60_000 ? "刚刚" : ago(locale, at)),
  lasting: (minutes) =>
    minutes < 1 ? "刚刚" : minutes < 60 ? `${minutes} 分钟` : `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分钟`,
  stepsDone: (done, all) => `${done}/${all}`,
  fileCount: files,
  addProject: "添加项目",
  fromFolder: "打开项目",
  fromFolderNote: "你电脑上已有的文件夹。",
  fromAddress: "下载项目",
  fromAddressNote: "从 GitHub 或其他地址下载。",
  newProject: "创建项目",
  newProjectNote: "一个新文件夹，由智能体和你一起填充内容。",
  justTalk: "只是聊聊",
  justTalkNote: "不需要项目，之后可以再创建。",
  projectAddress: "项目地址",
  projectName: "项目名称",
  createProject: "创建项目",
  putIn: "存放位置",
  change: "更改",
  stepBack: "返回",
  download: "下载",
  downloading: "正在下载…",
  stopDownload: "停止",
  whereToWork: "工作位置",
  inFolder: "在文件夹中",
  inFolderNote: "更改会直接写入你的项目。",
  inCopy: "在独立副本中",
  noGitNote: "此文件夹还没有 Git 历史记录，因此没有分支，也不能创建独立副本。",
  branch: "项目分支",
  findBranch: "搜索或新建分支",
  copyBranch: "复制分支名称",
  newBranch: (name) => `新建分支 ${name}`,
  branchElsewhere: "此分支已在其他文件夹中打开，例如独立副本。",
  newBranchFrom: (from) => `从 ${from} 开始，并带上未提交的更改`,
  copyFrom: "副本起始于",
  folderWhere: (branch, folder) => `项目文件夹，分支 ${branch}\n${folder}`,
  branchMoved: (was, now) => `此对话之前在分支 ${was} 上工作，项目现在位于 ${now}。`,
  backToBranch: (was) => `切换回 ${was}`,
  switchProblem: (name, reason) => {
    if (reason === "busy") return "有智能体正在此项目中工作。等它完成后，你就可以切换分支。";
    if (reason === "changes") return `有未提交的更改，无法切换到 ${name}。一切保持原样。请先提交，然后重试。`;
    if (reason === "exists") return `本地或线上已有分支 ${name}。`;
    if (reason === "bad_name")
      return `Git 不接受 ${name} 作为分支名称。请使用字母、数字和连字符。`;
    if (reason === "untrusted") return "你还没有信任此文件夹。";
    return `无法切换到 ${name}：${reason}`;
  },
  projectProblem: (reason) => {
    if (reason === "bad_address") return "这不是仓库地址。示例：https://github.com/author/project";
    if (reason === "in_use") return "有程序仍在使用此仓库。请将其关闭，然后重试。";
    if (reason === "exists") return "该位置已有同名文件夹。";
    if (reason === "bad_name") return "Windows 不接受这个文件夹名称。";
    if (reason === "too_long") return "下载时间过长，已停止。";
    if (/not found|could not read Username|terminal prompts disabled|Authentication|Could not read from remote/i.test(reason))
      return "此仓库不存在，或者你没有访问权限。";
    if (/Could not resolve host|Failed to connect|timed out/i.test(reason)) return "网站没有响应。请检查网络连接。";
    return `无法添加项目：${reason}`;
  },
  noAgent: "请先连接一个智能体。",

  search: "搜索",
  find: "搜索",
  findHint: "对话、文件、命令…",
  findGroups: {
    conversations: "对话",
    files: "文件",
    commands: "命令",
    projects: "在以下项目中新建对话",
    said: "消息内容",
  },
  showPanel: (panel: string) => `显示：${panel}`,
  hidePanel: (panel: string) => `隐藏：${panel}`,
  settingsPage: (page: string) => `设置：${page}`,
  shrinkWindow: "最小化",
  enlargeWindow: "最大化",
  restoreWindow: "还原",
  closeWindow: "关闭窗口",
  nothingFound: "没有匹配的结果。",
  actions: "操作",
  rename: "重命名",
  pin: "固定",
  unpin: "取消固定",
  pinned: "已固定",
  dropToPin: "拖到此处以固定",
  arrangeList: "整理列表",
  listBy: "分组",
  listGroupings: { project: "按项目", date: "按日期", none: "不分组" },
  listSort: "排序",
  projectOptions: "项目选项",
  elsewhere: "继续智能体的对话…",
  elsewhereIn: (project: string) => `Semper 之外的对话，${project}`,
  elsewhereNote: "你在此项目中、在 Semper 之外与智能体进行的对话。点击其中一个即可在这里继续。",
  elsewhereTaking: "正在获取对话…",
  elsewhereLooking: "智能体正在查找…",
  /** Agents that do not tell. */
  elsewhereSilent: (names: string[]) =>
    names.length === 1 ? `${new Intl.ListFormat(locale).format(names)} 不提供对话列表。` : `${new Intl.ListFormat(locale).format(names)} 不提供对话列表。`,
  projectColour: "项目颜色",
  projectColours: ["蓝色", "橙色", "绿色", "粉色", "黄色", "青色", "红色", "黄绿色", "靛蓝", "天蓝"],
  listSorts: { recent: "最近的在前", name: "按名称" },
  ages: {
    today: "今天",
    yesterday: "昨天",
    week: "过去 7 天",
    month: "过去 30 天",
    older: "更早",
  },
  group: "分组…",
  groupTitle: "放入分组",
  newGroup: "新分组的名称",
  createGroup: "创建分组",
  ungroup: "移出分组",
  archive: "归档",
  unarchive: "取消归档",
  archiveChildren: "归档从这里打开的对话…",
  archiveTitle: "归档这些对话？",
  archiveText: "你可以在归档中找到它们。",
  archiveWorking: "仍在工作：归档会使其停止。",
  archiveFate: {
    none: "没有独立副本：文件不会改变。",
    over: "全部内容都已在项目中：独立副本将被删除。",
    branch: "有些提交不在项目中：其副本将被删除，分支会保留。",
    kept: "有些工作未保存到 Git：其副本会留在磁盘上。",
    unknown: "无法检查其副本的状态：如果有工作未保存到 Git，副本会保留。",
  },
  delete: "删除",
  apartMaking: "正在创建副本…",
  apartNote: (starts) => {
    const copied = starts.filter(({ branch }) => branch);
    const real = starts.filter(({ branch }) => !branch).map(({ name }) => name);
    const from =
      starts.length === 1
        ? `副本从 ${copied[0]?.branch} 的最新提交开始，`
        : `每个文件夹都从各自的最新提交开始：${copied.map(({ name, branch }) => `${name}（${branch}）`).join("、")}，`;
    return [
      "在项目的副本中工作，使用单独的 Git 分支，不会影响原文件夹。",
      from,
      "不包含未提交的更改。",
      real.length > 0 && `没有 Git 提交就无法创建副本：智能体会直接在 ${real.join("、")} 中工作。`,
    ]
      .filter(Boolean)
      .join("");
  },
  notCopied: (folder) => `不是副本：智能体直接在此文件夹中工作\n${folder}`,
  apartWhere: (branch, folder) => `独立副本，分支 ${branch}\n${folder}`,
  unsavedWork: ({ files, commits }) =>
    [
      files > 0 && `有 ${files} 个更改过的文件尚未提交到 Git。`,
      commits && "部分提交可能不在任何分支上。",
    ]
      .filter(Boolean)
      .join("") + "这些工作会随独立副本一起丢失。",
  copyUnknown: "无法检查独立副本的状态。其中的工作可能会丢失。",
  merge: "合并回项目",
  merging: "正在合并…",
  mergeReading: "正在与项目比较…",
  mergeText: (commits, count, into) =>
    `将 ${commits} 个提交添加到项目的分支 ${into}。${count === 0 ? "没有文件" : files(count)}会发生更改。`,
  mergeStarted: (from, into) => `副本从 ${from} 开始，而项目位于 ${into}：${from} 的提交也会一并加入。`,
  mergeNothing: (into) => `没有新的提交可添加到项目的分支 ${into}。`,
  mergeNothingAnywhere: "没有新的提交可添加到项目。",
  mergeTogether: "所有文件夹会一起合并：只要有一个失败，其他的都会恢复原状。",
  mergeStuck: "所有文件夹会一起合并：请先解决阻碍合并的问题。",
  mergeUncommitted: (files) => `有 ${files} 个更改过的文件尚未提交，不会被合并。`,
  mergeConflicts: (into) => `这些文件在副本和 ${into} 中都有更改。目前没有修改任何内容。智能体可以在它的副本中解决冲突。`,
  mergeBlocked: "在你的项目中，这些文件有未提交的更改。请先提交或撤销，以免丢失。",
  mergeMoved: "项目或副本刚刚发生了更改。这是新的比较结果。",
  merged: (into) => `完成：工作已合并到项目的分支 ${into}。`,
  mergeOver: "全部内容都已在项目中。归档会收起此对话并删除其副本。你可以在归档中找到它。",
  askAgent: "准备给智能体的请求",
  askCommit: "把你的工作提交到 Git。",
  askCommits: "在你更改过的每个文件夹中，把你的工作提交到 Git。",
  askConflicts: (into, folder) =>
    `${folder ? `在 ${folder} 中，把` : "把"}分支 ${into} 合并到你的分支，就在你的副本里操作。解决冲突时保留双方的工作，然后提交。`,
  deleteAll: "连同这些工作一起删除",
  deleteTitle: "删除此对话？",
  deleteText: (title, both) =>
    both
      ? `“${title}”将从 Semper 和智能体中永久删除。你的文件不会改变。`
      : `“${title}”将从 Semper 中永久删除。你的文件不会改变。此智能体不支持删除，会保留它自己的对话记录。`,
  deleteLoose: (folder) => `如果智能体创建了文件，它们会保留在 ${folder} 中。`,
  deleteAsides: (count) => `它的 ${count} 个单独提问也会一并删除。`,
  askApart: "单独提问",
  quoteWords: "引用",
  newAside: "新提问",
  asideNote: "提一个问题，不打扰当前对话。智能体了解对话的内容。",
  asideHint: "输入你的问题",
  takeAside: "添加到对话",
  fromAside: (question, answer) => `这是我从单独提问中了解到的内容。\n\n问题：${question}\n\n回答：${answer}`,
  family: (asides, copies) =>
    [asides > 0 && `${asides} 个提问`, copies > 0 && `${copies} 个副本`].filter(Boolean).join("，"),
  signal: {
    asking: "智能体在等你决定",
    running: "智能体正在工作",
    unread: "已完成，尚未查看",
  },
  news: {
    asking: "智能体在等你决定。",
    finished: "智能体已完成。",
    failed: "智能体已停止。",
  },

  panels: {
    conversations: "对话",
    project: "了解项目",
    files: "文件",
    changes: "更改",
    preview: "预览",
    artifacts: "Artifact",
    diagram: "示意图",
    aside: "单独提问",
    terminal: "终端",
    beside: "并排对话",
  },
  conversation: "对话",
  moveTo: {
    left: "左侧",
    right: "右侧",
    bottom: "对话下方",
    float: "浮动",
    window: "独立窗口",
  },
  panelHint: "右键点击可选择位置",
  /** Read aloud by screen readers. */
  said: {
    open: (panel: string) => `${panel}：已打开`,
    close: (panel: string) => `${panel}：已关闭`,
    maximize: (panel: string) => `${panel}：已放大`,
    restore: (panel: string) => `${panel}：已恢复大小`,
    float: (panel: string) => `${panel}：已浮动`,
    dock: (panel: string) => `${panel}：已放回原位`,
    popout: (panel: string) => `${panel}：已移到独立窗口`,
  },
  nothingHere: "暂无内容。",
  zoom: "显示大小",
  zoomLabel: "整个界面",
  zoomNote: "放大或缩小整个 Semper，而不仅是文字。也可以按住 Ctrl 并滚动鼠标滚轮。",
  widthLabel: "对话宽度",
  widthNote: "对话文字的最大宽度。在小窗口中，三者相同。",
  widths: { narrow: "窄", medium: "中", wide: "宽" },
  zoomIn: "放大界面",
  zoomOut: "缩小界面",
  zoomUsual: "正常显示大小",
  zoomReset: "重置",
  panelPlaces: "面板",
  panelPlacesLabel: "面板位置",
  panelPlacesNote: "拖动面板的名称，把它放到你想要的位置。它会一直留在那里。",
  resetLayout: "恢复初始布局",
  waiting: (count) => `${count} 个智能体在等你`,
  shortcuts: "键盘快捷键",
  escape: "Esc",
  backquote: "`",
  control: "Ctrl",
  shift: "Shift",
  keyGroups: { talks: "对话", agent: "智能体", panels: "面板", display: "显示与设置" },
  keysNote: "点击一个快捷键，然后按下你想用的按键。Backspace 清除，Esc 取消。",
  keysPress: "请按键…",
  keysNone: "无",
  keysUsual: "恢复默认快捷键",
  keysReset: "恢复所有默认快捷键",
  keysTaken: (label) => `“${label}”原来使用这组按键，现在没有快捷键了。`,
  keysKept: (keys) => `${keys} 已被 Windows 使用，或用于输入文字。请选择其他按键。`,
  findHere: "在对话中查找",
  foundAt: (at, all) => (all === 0 ? "无结果" : `${at}/${all}`),
  foundBefore: "上一个结果",
  foundAfter: "下一个结果",
  nextWaiting: "下一个等你处理的对话",
  nextConversation: "下一个对话",
  previousConversation: "上一个对话",
  chooseMode: "选择模式",
  chooseModel: "选择模型",
  chooseEffort: "选择推理强度",

  plan: "计划",
  planDone: "已完成",
  context: (used, size) => `已用 ${used.toLocaleString(locale)} / ${size.toLocaleString(locale)} token`,
  contextTitle: "对话空间和限额",
  memory: "对话空间",
  cost: "对话费用",
  price: ({ amount, currency }) =>
    amount < 0.01
      ? `< ${(0.01).toLocaleString(locale, { style: "currency", currency })}`
      : amount.toLocaleString(locale, { style: "currency", currency }),
  limits: "订阅限额",
  tight: (percent) => (percent === null || percent >= 100 ? "已达限额" : `限额已用 ${Math.round(percent)}%`),
  period: { PT5H: "5 小时内", P7D: "7 天内" },
  resets: (date) => `${at(date)} 重置`,

  settings: "设置",
  settingsPages: {
    general: "常规",
    appearance: "外观",
    keys: "快捷键",
    memory: "记忆",
    skills: "技能",
    tools: "工具",
    agents: "智能体",
    security: "权限",
  },
  forAgents: "你的智能体",
  interfaceLanguage: "界面语言",
  interfaceLanguageNote: "仅用于 Semper。智能体使用它们自己的语言设置。",
  talks: "对话",
  viewShown: "智能体工作的视图",
  sendWith: "发送消息的按键",
  sendKeys: { enter: "Enter", ctrl: "Ctrl+Enter" },
  sendNotes: { enter: "Shift+Enter 换行。", ctrl: "Enter 换行。" },
  computer: "电脑",
  shell: "终端程序",
  shellNote: "用于你打开的终端。智能体使用它们自己的终端。",
  shellAuto: (name) => (name ? `自动（${name}）` : "自动"),
  commandPrompt: "命令提示符",
  systemLanguage: "跟随 Windows",
  memoryNote:
    "智能体在不同对话之间记住的内容：它们提议，你来决定。有用的笔记会发送给模型提供商：不要在其中写入密码或密钥。",
  searchNotes: "搜索记忆",
  newNote: "新笔记",
  noNotes: "暂无内容。写一条笔记，或者对智能体说“记住…”。",
  noNoteFound: "没有包含这些词的笔记。",
  noteTitle: "用一行写出要点",
  noteText: "详细内容和原因",
  noteScope: "适用于",
  everyProject: "所有项目",
  deleteNote: "删除",
  deleteNoteConfirm: "永久删除",
  whoRemembers: "使用记忆的智能体",
  childTitle: "智能体想打开另一个对话",
  childName: "标题",
  childBrief: "任务说明",
  childNote: (apart) =>
    `它会独立进行，结果会回到这里。${apart ? "副本从最近一次提交开始：尚未提交的内容不会包含在内。" : "两个智能体将在相同的文件中工作。"}`,
  byAgent: "由另一个对话的智能体撰写",
  byAgentOf: (title) => `由“${title}”的智能体撰写`,
  childOpen: "打开",
  childHere: "在这里做",
  childOpened: "从这里打开的对话",
  childReport: "回复",
  childCut: "未完成即中断",
  childSilent: "智能体什么也没说。",
  childGone: "对话已删除",
  childFrom: (title) => `从“${title}”打开`,
  childrenOf: (title) => `从“${title}”打开`,
  letterTitle: "智能体想给另一个对话发消息",
  letterTo: "收件对话",
  letterChoose: "选择对话",
  letterText: "消息",
  letterNamed: (name) => `智能体指定的是“${name}”。`,
  letterNote: (agent) =>
    `${agent} 会收到这条消息，回复会返回这里。之后它们可以直接互发消息，不再询问你；在你再次在此发言之前最多 3 条。`,
  letterSent: "消息已发送",
  keepTitle: "智能体想记住这条内容",
  keepNote: "保留之前可以修改。之后你的所有智能体都能使用它。",
  keep: "保留",
  replaces: "替换：",
  noteProblem: (reason) => {
    switch (reason) {
      case "note_exists":
        return "已有另一条笔记使用此标题。请更改标题，或编辑那条笔记。";
      case "note_empty":
        return "需要填写标题和正文。";
      case "note_long":
        return "作为一条笔记太长了。请只保留一个要点，或拆成多条笔记。";
      default:
        return reason;
    }
  },
  skillsNote:
    "技能是针对某类任务的一套说明。在这里添加后，你的所有智能体从下次启动起都能使用。",
  addSkill: "从文件夹添加",
  noSkills:
    "暂无内容。在网上查找技能，或选择一个包含 SKILL.md 文件的文件夹。",
  skillsFound: "已找到",
  rowsOn: "已启用",
  rowsOff: "未启用",
  searchSkill: "搜索技能",
  readSkill: "阅读",
  readAgain: "已添加，重新阅读",
  acceptSkill: "添加",
  replaceSkill: "替换我的技能",
  deleteSkill: "删除",
  deleteSkillConfirm: "永久删除",
  backToList: "返回",
  skillFiles: (count) => `另有 ${files(count)}`,
  skillAsks: "除正文外，此技能还设置了以下内容，智能体可能不经询问就执行：",
  findSkill: "查找技能",
  findSkillNote: "在 skills.sh 上选择一个技能，然后把链接粘贴到这里，也可以使用 GitHub 链接。任何人都可以在那里发布，添加前请先阅读。",
  openSkillSite: "打开 skills.sh",
  skillLink: "技能链接",
  skillProblem: (reason) => {
    if (reason.startsWith("no_skill")) return "这里没有技能。需要一个以名称和描述开头的 SKILL.md 文件。";
    if (reason.startsWith("skill_big")) return "此技能太大：最多 2,000 个文件、100 MB。";
    if (reason.startsWith("skill_busy")) return "有程序正在使用此技能。请关闭使用它的智能体，然后重试。";
    return reason;
  },
  inAgents: "你的智能体中已有的",
  inAgentsNote:
    "它们只安装在一个智能体中。在这里添加后，所有智能体都能使用；原来的保持不变。",
  addAll: "全部添加",
  connectorsNote:
    "MCP 服务器为你的智能体提供工具：搜索笔记、读取数据库等。在这里添加后，所有智能体从下次启动起都能使用。本地服务器以你的权限运行：请只添加你了解的服务器。",
  addConnector: "添加服务器",
  offersTitle: "目录",
  offersNote:
    "它们来自 GitHub 的公开目录，星标最多的排在前面。Semper 没有检查过它们：添加前请先看看是谁做的。",
  offersSearch: "服务名称，或英文单词：calendar、database…",
  offersNone:
    "没有匹配项。目录是英文的：试试“calendar”这样的单词，或服务名称。",
  offersPlace: "运行位置",
  offersPlaces: { all: "全部", online: "在线", local: "在这台电脑上" },
  offersOwn: "由服务方提供",
  offersOwnHint: "发布者与该服务同名。这只是线索，并不是保证。",
  offerPage: "查看它的 GitHub 页面",
  offerAdded: "已添加",
  offersMore: "查看更多",
  stars: (count: number) => `${count.toLocaleString(locale)} 颗星`,
  noConnectors: "还没有服务器。",
  connectorReach: "命令或地址",
  connectorReachExample: "npx -y name-of-the-server",
  connectorReachNote: "也可以粘贴服务器页面上提供的 JSON 配置，其余内容会自动填写。",
  connectorName: "名称",
  account: "账户",
  signIn: "登录",
  signOut: "退出登录",
  agentLogin: {
    looking: "正在检查账户…",
    signed_in: "已登录",
    signed_out: "未登录",
    not_needed: "不需要账户",
    unknown: "智能体没有说明你是否已登录",
  },
  signOutEverywhere: "在所有地方退出登录",
  signOutNote: "智能体会忘记此账户，在 Semper 之外也一样。",
  signedIn: "已登录",
  signInNote: "如果该服务有账户，请在浏览器中登录，无需复制密钥。",
  stopSignIn: "放弃",
  signingIn: "请在浏览器中完成登录，然后回到这里。",
  signedInNote: "你已登录。访问凭据保存在 Windows 凭据管理器中：智能体通过 Semper 访问，永远看不到它。",
  signInDone: "完成。你可以关闭此页面，回到 Semper。",
  signInFailed: "登录失败。请回到 Semper 查看原因。",
  connectorVariables: "变量",
  connectorHeaders: "标头",
  secretName: "名称",
  secretValue: "值",
  secretKept: "已保存，未更改",
  addSecret: "添加密钥",
  secretsNote: "这些值保存在 Windows 凭据管理器中，只会通过智能体发送给服务器。不要把密钥写在命令中。",
  tryConnector: "测试",
  trying: "正在连接… 首次连接时可能需要下载程序。",
  savedOff: (problem) => `已保存，但由于测试失败，目前处于关闭状态。${problem}`,
  toolsFound: (count) => (count === 0 ? "服务器有响应，但没有提供工具。" : `服务器有响应：${count} 个工具`),
  oneAtATime: (names) =>
    `此配置包含 ${names.length} 个服务器（${names.join("、")}）。这是第一个，其余的请逐个添加。`,
  connectorProblem: (reason) => {
    const [code = "", ...rest] = reason.split("\n");
    const more = rest.join("\n").trim();
    const known: Record<string, string> = {
      bad_name: "需要一个简短的名称，只能使用小写字母、数字和连字符。",
      name_taken: "此名称已被使用。请换一个。",
      program_missing: "找不到程序。请输入已安装程序的名称或完整路径。",
      bad_command: "无法运行此命令。",
      bad_address: "需要以 https:// 开头的地址；如果在这台电脑上，也可以用 http://。",
      bad_secret: "有密钥的名称为空，或者名称或值中含有不允许的字符。",
      secret_missing: "有密钥已不在 Windows 凭据管理器中。请重新输入。",
      secret_long: "有一个值太长，无法存入 Windows 凭据管理器。",
      server_ended: "程序没有响应就停止了。",
      server_unreachable: "无法访问此地址。",
      catalog_away: "GitHub 的目录没有响应。你仍然可以手动添加服务器。",
      server_silent: "该服务器的响应不符合 MCP 服务器的规范。",
      server_refuses: "服务器拒绝访问。请登录你的账户，或提供密钥。",
      account_missing: "你在此服务的登录已失效。请重新登录。",
      sign_in_none: "此服务不支持账户登录。它可能需要密钥。",
      sign_in_closed: "此服务只接受它已知的应用。请在其网站上创建密钥，然后添加到这里。",
      sign_in_refused: "你在浏览器中拒绝了访问。",
      sign_in_late: "登录时间过长。请重试。",
      sign_in_failed: "登录失败。",
    };
    const found = Object.keys(known).find((key) => code.startsWith(key));
    const text = found ? known[found]! : code.replace(/^server_status /, "服务器响应：");
    return more ? `${text}\n${more}` : text;
  },
  agentsNote: "智能体是你电脑上的程序，有自己的账户。Semper 负责启动它，并向你展示它在做什么。点击智能体即可设置。",
  commonFile: "所有智能体通用",
  commonFileNote: "你为所有项目制定的规则，最初为空。项目自己的规则优先。",
  addAgent: "添加智能体",
  addAgentNote: "从官方列表中选择一个智能体。如果此电脑上还没有，Semper 会帮助你安装。之后登录一次即可。",
  searchAgent: "搜索智能体",
  otherAgent: "其他智能体",
  agentFound: "已安装",
  agentHalf: "已安装，但缺少与 Semper 的连接组件",
  agentReady: "就绪",
  withVersion: (name: string, version: string) => `${name} ${version}`,
  update: "更新",
  updateReady: "新版本",
  updateWaits: "正在等待智能体完成…",
  updating: "正在更新…",
  updateSkip: "跳过此版本",
  agentOff: "已关闭",
  agentMissing: "找不到程序",
  agentToInstall: "需从其网站安装。Windows 能识别其命令后，Semper 就会看到它。",
  tryAgain: "重试",
  agentName: "名称",
  agentProgram: "程序",
  agentProgramNote: "留空则使用默认程序。否则请输入已安装程序的名称或完整路径。",
  agentCommand: "命令",
  agentCommandNote: "程序及其选项。它必须支持 ACP，即智能体的通用协议。",
  myAccount: "我的账户",
  myProviders: "我的服务商",
  provider: "服务商",
  sellerOf: (name: string) => `经由 ${name}`,
  otherMakers: "其他",
  providers: "服务商",
  recentModels: "最近使用",
  searchModel: "搜索模型",
  noProvider: "暂时没有。添加一个即可使用模型。",
  addProvider: "添加服务商",
  addProviderThere: (agent: string) => `${agent} 会在自己的窗口中询问。`,
  searchProvider: "搜索服务商",
  otherProvider: "其他服务",
  otherProviderNote: "任何与 OpenAI 接口兼容的服务，无论在互联网上还是在此电脑上。",
  modelsCount: (count: number) => (count === 1 ? "1 个模型" : `${count} 个模型`),
  keyInVariable: (name: string) => `变量 ${name} 中的密钥`,
  onThisComputer: "在此电脑上",
  providerFields: { key: "密钥", address: "地址", name: "名称", models: "模型" } as Record<string, string>,
  optional: "（可选）",
  providerModelsNote: "用逗号分隔。仅在服务不提供列表时需要。",
  providerKeyNote: (agent: string) => `Semper 把密钥交给 ${agent}，由它验证并保存。Semper 不会保留。`,
  keyTried: "正在验证…",
  keyNotChecked: (reason: string) => `密钥已保存，但无法验证。${reason}`,
  providerSaid: {
    refused: "密钥被拒绝。",
    needs_key: "此服务需要密钥。",
    no_models: "此服务不提供模型列表。请填写模型名称。",
    unprotected: "此地址未加密：密钥可能在传输途中被读取。",
  } as Record<string, string>,
  keepAnyway: "仍然继续",
  removeProvider: "忘记此服务商",
  moreSettings: "更多设置",
  modeNote: "智能体无需询问你就会做的事",
  ownSettingsNote:
    "你在 Semper 之外为此智能体所做的设置在这里同样有效，包括权限；反之亦然。新对话会采用这些设置。",
  ownFiles: { settings: "设置", rules: "个人指令" },
  notJson: (reason: string) => `此文件未保存：它不是有效的 JSON，智能体无法读取。 (${reason})`,
  agentStart: "对话开始时",
  agentStartUnknown: "与此智能体进行首次对话后，这里会显示可选项。",
  startSame: "与上次相同",
  startUsual: "智能体默认",
  settingName: { mode: "模式", model: "模型", thought_level: "推理强度" },
  agentLaunch: "启动",
  addVariable: "添加变量",
  agentVariablesNote:
    "如果开发方有要求，每次启动时会提供给此智能体，例如密钥或另一个账户。这些值由 Windows 保存。",
  otherAccount: "添加另一个账户",
  otherAccountNote: "再添加一次同一个智能体，使用单独的设置",
  agentInstall: "这台电脑上没有安装此程序，或者 Semper 找不到它。",
  agentSite: "打开其网站",
  agentProblem: (reason) => {
    const known: Record<string, string> = {
      sign_in_none: "智能体不再提供这种登录方式。",
      sign_in_late: "登录时间过长。请重试。",
      elsewhere_empty: "智能体没有提供此对话的任何内容。",
      elsewhere_known: "此对话已在 Semper 中。",
      untrusted: "你还没有信任此文件夹。",
      agent_off: "此智能体已关闭。你可以在“设置 → 智能体”中将其开启，或把对话交给另一个智能体。",
      agent_absent: "找不到程序。“设置 → 智能体”中有安装方法。",
      update_failed: "更新未成功。请关闭其他打开此智能体的窗口，然后重试。",
      link_failed: "无法下载连接 Semper 与此智能体的组件。首次使用需要 Node.js 和网络连接。请随后重试。",
      no_agent: "此智能体已不存在。请把对话交给另一个智能体，或在“设置 → 智能体”中重新添加。",
      bad_name: "需要一个名称，最多 40 个字符，且至少包含一个英文字母或数字。",
      program_missing: "找不到程序。请输入已安装程序的名称或完整路径。",
      bad_command: "无法运行此命令。",
      bad_variable: "有变量的名称或值中含有不允许的字符。",
      variable_taken: "此变量已由 Semper 设置。",
      secret_missing: "有一个值已不在 Windows 凭据管理器中。请重新输入。",
      secret_long: "有一个值太长，无法存入 Windows 凭据管理器。",
    };
    const code = Object.keys(known).find((key) => reason === key || reason.endsWith(`: ${key}`));
    return code ? reason.slice(0, -code.length) + known[code] : reason;
  },
  openFolder: "打开文件夹",
  theme: "主题",
  themeMode: "浅色或深色",
  themes: { system: "跟随 Windows", light: "浅色", dark: "深色" },
  themeNotes: {
    system: "Semper 随 Windows 切换：请为两种情况各选一个主题。",
    light: "始终使用浅色。",
    dark: "始终使用深色。",
  },
  whenWindows: { light: "Windows 为浅色时", dark: "Windows 为深色时" },
  fonts: "字体",
  font: "字体",
  fontSize: "字号",
  zones: {
    interface: "界面",
    mine: "你的消息",
    replies: "智能体的回复",
    code: "代码",
    terminal: "终端",
  },
  zoneNotes: {
    interface: "菜单、列表和按钮",
    mine: "你输入的内容",
    replies: "智能体回答的内容",
    code: "文件、更改、命令",
    terminal: "你打开的终端",
  },
  usualFont: "默认字体",
  asZone: (zone) => `与“${zone}”相同`,
  sameSize: (size) => `相同（${size} px）`,
  monoFonts: "等宽字体",
  otherFonts: "其他字体",
  sample: {
    title: "示例：使用这些字体的对话",
    mine: "给购物车加上总价。",
    replies: "完成：数量变化时，总价会随之更新。",
  },
  motion: "动画",
  still: "减少动画",
  stillNote: "不再有滑动或旋转效果。关闭此项时，Semper 遵循 Windows 的设置。",
  resetLook: "恢复默认外观",
  notifications: "通知",
  notifyDone: "智能体完成时通知我",
  notifyAsking: "智能体等我决定时通知我",
  notifySound: "播放提示音",
  awake: "工作期间防止电脑睡眠",
  awakeNote: "智能体工作时，电脑会保持运行。屏幕仍可关闭。",
  trustedFolders: "受信任的文件夹",
  searchAllowed: "搜索文件夹或网站",
  trustedFoldersNote: "移除后，智能体要在该文件夹中工作时，Semper 会再次征求你的同意。",
  readableSites: "智能体始终可以查看的网站",
  readableSitesNote: "移除后，智能体需要再次询问你。",
  none: "无。",
  remove: "移除",

  trustTitle: "是否信任此文件夹？",
  trustText: "智能体会读取其中的内容，并应用其中的设置，包括自动运行的命令。如果你不清楚它的来源，请不要继续。",
  trust: "信任此文件夹",
  cancel: "取消",

  placeholder: "描述你想做的事",
  takeNext: "使用此建议 (→)",
  placeholderRunning: "它工作时，你可以继续补充要求",
  send: "发送",
  dictate: "听写",
  dictateNow: "正在聆听…",
  dictateEnd: "写下我说的话（按 Esc 放弃）",
  dictateWriting: "正在写下你说的话…",
  dictation: "听写",
  dictationNote: (bytes) =>
    `语音识别组件在这台电脑上占用 ${Math.round(bytes / 1e6)} MB。移除后，下次使用时会再次提示下载。`,
  dictationFirst: (bytes) =>
    `要使用听写，Semper 需要先下载语音识别组件：${Math.round(bytes / 1e6)} MB，只需一次。之后一切都在这台电脑上完成：你的语音不会被发送，也不会被保存。`,
  dictationGet: "下载",
  dictationFailed: (why) => `下载失败：${why}`,
  nothingHeard: "没有听到声音。请检查 Windows 中是否选择了正确的麦克风。",
  noMicrophone: "这台电脑上没有麦克风。",
  microphoneRefused: "Windows 不允许 Semper 使用麦克风。请在 Windows 设置中打开“隐私和安全性”，然后选择“麦克风”。",
  sendLater: "等它完成后发送",
  later: "稍后发送的消息",
  laterAt: (date) => `${at(date)} 自动继续`,
  laterNow: "立即发送",
  laterChange: "取回此消息进行修改",
  laterRemove: "不再发送",
  laterFiles: "附件",
  resumeOffer: (date) => `${at(date)} 自动继续`,
  resumeText: "我的账户限额已恢复。请从你停下的地方继续。",
  add: "添加",
  foldersWith: (name: string) => `“${name}”的其他文件夹`,
  folderCount: (count) => `此项目有 ${count} 个文件夹`,
  addFolder: "添加文件夹",
  addFolderTo: (name: string) => `为 ${name} 添加文件夹`,
  removeFolder: (name) => `从项目中移除“${name}”。其中的文件会留在原处。`,
  folderOverlap: "此文件夹包含项目已有的文件夹，或位于其中。",
  addImage: "添加文件",
  removeImage: "移除此文件",
  badImage: "无法读取此文件。",
  pastedText: (lines) => `粘贴的文本，${lines} 行`,
  removePasted: "从消息中移除",
  insertPasted: "放入正文",
  toEnd: "转到底部",
  newBelow: "下方有新内容",
  background: "后台",
  backgroundDone: "已完成",
  backgroundMore: (count) => `另有 ${count} 个`,
  model: "模型",
  usualModel: "它的默认模型",
  workKind: { agent: "子智能体", command: "命令" },
  workState: { ended: "已完成", failed: "失败", stopped: "已停止" },
  look: "查看",
  noOutput: "暂无输出。",
  duration: (time) => {
    const seconds = Math.max(0, Math.round(time / 1000));
    if (seconds < 60) return `${seconds} 秒`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} 分 ${seconds % 60} 秒`;
    return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`;
  },
  agent: "智能体",
  stop: "停止",
  stopping: "正在停止…",
  working: "智能体正在工作",
  seeWork: "查看它在做什么",
  /** Said by the agent, when it does not say it itself. */
  doing: {
    think: "我在思考",
    sums: "我在总结对话，以腾出空间",
    answer: "我在写回答",
    wait: "需要你来决定",
    read: (file?: string) => (file ? `我在读 ${file}` : "我在阅读"),
    write: (file?: string) => (file ? `我在写 ${file}` : "我在写"),
    remove: (file?: string) => (file ? `我在删除 ${file}` : "我在删除文件"),
    move: (file?: string) => (file ? `我在移动 ${file}` : "我在移动文件"),
    search: (words?: string) => (words ? `我在查找“${words}”` : "我在文件中查找"),
    fetch: (words?: string) => (words ? `我在查阅 ${words}` : "我在网上查找"),
    run: "我在运行命令",
    use: (name: string) => `我在使用 ${name}`,
  },
  closeAgent: "关闭智能体",
  emptyConversation: "输入第一条消息，在此文件夹中启动智能体。",

  thought: "思考",
  nextView: "切换视图",
  views: { normal: "摘要", thinking: "思考", detailed: "详细" },
  viewNotes: {
    normal: "两条消息之间，智能体的工作只占一行。",
    thinking: "与摘要相同，并显示智能体的思考。",
    detailed: "每个操作及其结果，以及思考。",
  },
  beside: "并排打开",
  besideHint: "在列表中按住 Alt 点击，或将它拖到旁边",
  leave: "关闭这一侧",
  duplicate: "复制对话",
  duplicating: "正在复制对话…",
  copyOf: (title) => `${title}（副本）`,
  goBack: "回到这里",
  goBackTitle: "回到这条消息之前？",
  goBackText: "这条消息及其之后的所有内容都会从对话中移除，智能体也会忘记它们。这条消息会回到输入框。",
  goBackNoFiles: "当时的文件状态未知：文件不会改变。",
  goBackFiles: (count) => `同时将 ${files(count)}恢复原状`,
  goBackFilesNote: "包括这条消息之后项目中的所有更改，即使不是智能体所做的。",
  goBackConfirm: "回到此处",
  duplicateHere: "保留并复制",
  duplicateHereNote: "“保留并复制”会让此对话保持原样，并打开另一个到这条消息之前为止的对话。",
  oneMoment: "请稍候…",
  branchProblem: (reason) => {
    switch (reason) {
      case "busy":
        return "智能体完成后即可操作。";
      case "no_point":
        return "智能体无法在它的记录中准确找到这条消息。一切保持原样。请换一条消息试试。";
      case "untrusted":
        return "你已不再信任此文件夹。发送一条消息即可重新信任。";
      case "no_rewind":
        return "此智能体还不能回到指定的消息。你可以在列表中通过对话菜单复制整个对话。";
      case "no_branch":
        return "此智能体不能回到之前的消息，也不能复制对话。";
      case "apart":
        return "在项目独立副本中工作的对话暂时无法复制。";
      case "changed":
        return "期间有文件发生了更改。没有修改任何内容。请重试。";
      default:
        return reason;
    }
  },
  activity: ([first = "", ...rest]) => (rest.length === 0 ? first : `${first}，以及另外 ${rest.length} 个操作`),
  missed: (count) => `${count} 个未完成`,
  toolStatus: {
    pending: "等待中",
    in_progress: "进行中",
    completed: "已完成",
    failed: "未完成",
    interrupted: "已中断",
  },

  permissionFrom: (agent) => `子智能体“${agent}”在等你决定`,
  permissionMore: (count) => `后面还有 ${count} 个请求`,
  asks: {
    run: "运行此命令？",
    change: (file: string) => `更改 ${file}？`,
    changeMany: (count: number) => `更改${files(count)}？`,
    create: (file: string) => `创建 ${file}？`,
    remove: (file?: string) => (file ? `删除 ${file}？` : "删除文件？"),
    move: (file?: string) => (file ? `移动 ${file}？` : "移动文件？"),
    read: (file?: string) => (file ? `读取 ${file}？` : "读取这些文件？"),
    web: "查看网页？",
    use: (name: string) => `使用 ${name}？`,
    other: "允许此操作？",
  },
  showAll: (lines: number) => `全部显示（${lines} 行）`,
  approvePlan: "批准此计划？",
  siteTitle: (site, access) =>
    access === "read" ? `允许智能体查看 ${site}？` : `允许智能体在 ${site} 上执行操作？`,
  siteNote: {
    read: "它看到的网站页面与你看到的一样。如果你在预览中登录了账户，也包括账户内容。",
    act: "它可以在此网站上代你点击和输入。密码和银行卡仍由你自己处理。",
  },
  siteOnce: "仅此对话，24 小时",
  siteAlways: "始终允许查看此网站",
  allow: "允许",
  reject: "拒绝",

  replies: "建议的回复",
  advised: "推荐",
  repliesKeys: "未输入内容时选择第一个",
  questionStep: (step, all) => `${step} / ${all}`,
  questionNext: "下一步",
  questionBack: "上一个问题",
  questionTitle: "智能体有问题要问你",
  openPage: "打开页面",
  on: "开",
  off: "关",
  /** How many choices the agent wants. */
  howMany: (least: number, most: number | null) =>
    most === null ? `至少 ${least} 项` : least === 0 ? `最多 ${most} 项` : `${least} 到 ${most} 项`,
  compacted: "为腾出空间，对话已被总结。",
  reply: "回复",
  skip: "跳过",

  project: "项目",
  projectReading: "正在读取项目…",
  understand: "了解此项目",
  understandNamed: (name) => `了解 ${name}`,
  understandAgain: "重新生成此页面",
  projectWhy: "你可以在这一页上看到：",
  projectGets: [
    "用几句话说明项目的用途",
    "各部分及其关系的示意图，可以一直深入到代码",
    "一个示例，逐步说明使用时会发生什么",
    "用于安装、运行和测试的命令",
  ],
  projectEmpty: "此项目还是空的。有了第一批文件后，这里就会有内容。",
  projectExplaining: "此页面会自动填充。",
  projectStopped: "分析在完成前停止了。",
  runIt: "在终端中打开",
  runNote: "将此命令写入 Semper 的终端。按 Enter 运行。",
  projectOutdated: "此次分析之后，项目的文件夹发生了更改。",
  projectFollow: "查看对话",
  projectNoStart: "项目没有给出命令。",
  projectExplainNote: (agent) => `由 ${agent} 分析。计入你的用量。`,
  projectRequest:
    "分析此项目，填写它的“了解项目”页面：项目的用途、架构示意图、逐步说明使用时会发生什么的示例、数据示意图（如果项目用表保存数据），以及项目命令。先使用 project_parts，阅读代码，但不要运行或更改任何内容，然后使用 project_explain。如果你没有这些工具，请告诉我新建一个对话。",
  enterBlock: "进入此模块",
  enterBlockNote: "也可以双击模块。按 Esc 退出。",
  explainBlock: "显示内部结构",
  explainBlockAgain: "重新绘制",
  blockExplaining: "示意图会自动出现。",
  blockRequest: (title: string, block: string) =>
    `展示“了解项目”页面中模块“${title}”的内部结构。先使用 project_parts，参数为 block: "${block}"，阅读它的文件，但不要运行或更改任何内容，然后使用 project_detail，block 参数相同。如果你没有这些工具，请告诉我新建一个对话。`,
  projectBy: (agent, at) =>
    `由 ${agent} 于 ${new Date(at).toLocaleDateString(locale, { day: "numeric", month: "long" })}分析`,
  stale: "需复核",
  staleNote: "作出说明之后，这些行发生了更改",
  projectFiles: (count, more) => `${more ? "超过 " : ""}${files(count)}`,
  languagesOther: "其他",
  pulse: (count, last) => (count === 0 ? `最近一次提交：${last}` : `30 天内 ${commits(count)}，最近一次：${last}`),
  languageShare: (name, share) => `${name} ${share < 1 ? "< 1" : Math.round(share)}%`,
  licence: "许可证",
  licenceNone: "无许可证",
  licenceNoneNote: "未找到许可证。如果这不是你的代码，请先征得同意再使用。",
  licenceRead: "使用此代码前，请先阅读许可证。",
  licenceWhat: {
    MIT: "简而言之：可以使用，包括修改或出售，但须保留原始声明。",
    ISC: "简而言之：可以使用，包括修改或出售，但须保留原始声明。",
    BSD: "简而言之：可以使用，包括修改或出售，但须保留原始声明。",
    Apache: "简而言之：可以使用，包括修改或出售，但须保留声明并注明你的更改。",
    MPL: "简而言之：可以使用，但如果你进行分发，修改过的原始文件须保持开源。",
    AGPL: "简而言之：如果你分发自己的版本或在线提供服务，其代码须以相同许可证开源。",
    LGPL: "简而言之：可以作为库使用；如果你修改并分发它，你的更改须保持开源。",
    GPL: "简而言之：如果你分发自己的版本，其代码须以相同许可证开源。",
    Unlicense: "简而言之：没有任何条件。",
  },
  projectMade: "项目的构成",
  projectExport: "将此页面保存为文件，供没有 Semper 的人查看",
  projectWorks: "项目如何运作",
  projectKeeps: "保存的数据",
  projectStart: "项目命令",
  startIn: (folder) => `在 ${folder} 中：`,
  widen: "放大",
  narrow: "缩小",
  filesChanged: (count) => `${files(count)}已更改`,
  blockUses: "依赖：",
  blockUsedBy: "被依赖：",
  blockFiles: "文件：",
  linkTold: "据智能体说明",
  artifacts: "Artifact",
  allArtifacts: "项目的所有 Artifact",
  noArtifacts: "暂无内容。可以让智能体做一个页面、文档或图片。",
  artifactKinds: { page: "页面", text: "文档", image: "图片" },
  versions: "版本",
  version: (number) => `版本 ${number}`,
  backToVersion: "恢复到此版本",
  exportAs: "导出",
  exportPdf: "PDF",
  exportPicture: "图片 (PNG)",
  exportFile: (format: string) => `${format} 文件`,
  exporting: "正在导出…",
  exported: (name: string) => `已保存：${name}`,
  pointAt: "向智能体指出一个元素",
  pointing: "点击你想修改的部分。按 Esc 取消。",
  pointedAt: (where: string) => `元素 \`${where}\`：`,
  pageFailed: "页面有错误：",
  fixWithAgent: "让智能体修复",
  fixPage: "页面有错误，请修复。",
  draftKept: "你有手动修改的内容。",
  fullScreen: "全屏",
  openElsewhere: "在 Semper 外打开",
  copyContent: "复制内容",
  olderVersion: "上一个版本",
  newerVersion: "下一个版本",
  whatChanged: "更改内容",
  pageWidth: "页面宽度",
  pageWidths: { fit: "自适应", phone: "手机", tablet: "平板", computer: "电脑" },
  keepVisual: "保留",
  keepVisualHint: "存入项目的 Artifact，并在对话旁打开",
  noVisual: "无法显示此可视化内容。",
  artifactTalkAbout: (title, id) => `关于 Artifact“${title}”（${id}）：`,
  when: (at) =>
    new Date(at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  diagram: "示意图",
  diagramOpen: "打开",
  diagramLarger: "放大（Ctrl + 滚轮）",
  diagramSmaller: "缩小（Ctrl + 滚轮）",
  diagramWhole: "查看全部",
  diagramWholeNote: "查看整个示意图。拖动可移动。",
  diagramHint: "点击模块可查看它的作用和代码。",
  diagramDeepHint: "点击模块可查看它的作用和代码。双击堆叠的模块可进入其中。",
  diagramLost: "示意图生成后，这些行发生了更改。请打开文件，或让智能体重新绘制。",
  diagramNoCode: "此模块不在本项目的代码中。",
  diagramPlanned: "尚未编写代码",
  diagramNoneYet: "此部分尚未编写代码，或不在本项目的代码中。",
  diagramLinks: { main: "主要路径", side: "其他连接", wait: "等待有人处理" },
  diagramTalk: "讨论",
  diagramChanged: (count) => `${count} 个模块已更改`,
  diagramStale: (count, steps) => `${count} 个${steps ? "步骤" : "模块"}需复核：代码已更改`,
  tablesHint: "点击一个表，查看它的用途和代码。连线从 ∞ 到 1：一侧有多行，另一侧只有一行。",
  statesHint: "点击一个状态，查看它的含义和代码。实心点：开始。带圈的点：结束。",
  tableMore: (count) => `另有 ${count} 列`,
  exchangeStep: (number, title, from, to) =>
    from === to ? `${number}. ${title}，${from}` : `${number}. ${title}，从 ${from} 到 ${to}`,
  exchangeHint: "点击步骤可查看其中发生了什么以及相关代码。",
  exchangeNoCode: "此步骤不在本项目的代码中。",
  exchangeAnswer: "响应",
  exchangeAlways: "所有情况",
  diagramTalkAbout: (block, diagram, source, steps) =>
    `关于示意图“${diagram}”中的${steps ? "步骤" : "模块"}“${block}”${source ? `（${source.path}:${source.line}）` : ""}：`,
  andMore: (count) => `另有 ${count} 个`,

  changes: "更改",
  changesNote: "项目中的所有更改，无论来自智能体、它的命令还是你。不包括 Git 忽略的文件和超过 10 MB 的文件。",
  changedBlocks: (count) => `涉及示意图中的 ${count} 个模块`,
  reviewed: "已审阅",
  reviewNote: "将此文件标记为已审阅，并打开下一个。如果文件再有更改，需要重新审阅。",
  reviewedOf: (read, all) => `已审阅 ${read}/${all}`,
  unchanged: (count) => `${count} 行未更改`,
  showLines: "显示这些行",
  undoPart: "撤销此处更改",
  undoneLines: "1 处更改已恢复原状。",
  folderGone: "此对话的文件夹已不存在。",
  noChanges: "没有文件发生更改。",
  changesUnknown: "文件夹的状态尚不清楚：每次发送消息时会记录。",
  since: "起点",
  sinceWhat: { start: "从头开始", message: "上一条消息" },
  changeKind: { added: "新增", deleted: "已删除" },
  undo: { added: "删除此文件", modified: "撤销", deleted: "恢复此文件" },
  undoAll: "全部撤销",
  undoAllConfirm: (files) => `撤销 ${files} 个文件的更改`,
  undoLocked: "智能体完成后即可操作",
  undone: (count) => `${files(count)}已恢复原状。`,
  redo: "重新应用更改",
  restoreProblem: (reason) =>
    ({
      busy: "有智能体正在此文件夹中工作。请等它完成。",
      changed: "其中一个文件刚刚发生了更改。列表已更新，请检查后重试。",
    })[reason] ?? reason,
  binary: "此文件不是文本文件。",
  tooLong: "更改的行太多，无法在此显示。",
  onlyLineEnds: "仅换行符发生了变化。",
  otherEdits: "智能体的其他编辑",
  otherEditsNote: "位于项目之外或被 Git 忽略：Semper 无法撤销。已经恢复到最初状态的编辑也列在这里。",

  terminal: "终端",
  newTerminal: "新建终端",
  endTerminal: "结束此终端",
  findInTerminal: "在终端中查找",
  hide: "隐藏",
  noTerminal: "此对话中没有打开的终端。",
  quote: "引用到消息中",

  preview: "预览",
  address: "地址",
  back: "上一页",
  reload: "重新加载",
  openOutside: "在浏览器中打开",
  startServer: "启动",
  startingServer: "正在启动…",
  stopServer: "停止",
  serverRuns: "本地服务器运行中",
  logs: "日志",
  loading: "正在加载…",
  previewHint: "启动服务器，或输入网站地址。",
  previewEmpty: "输入网站地址，或让智能体在预览中启动项目。",
  blockedPage: (url) => `未在此处打开：${url}`,
  newTab: "新建标签页",
  closeTab: "关闭标签页",
  agentTab: "智能体正在此标签页中工作",
  siteAccess: {
    none: "智能体看不到此网站",
    read: "智能体可以查看此网站",
    act: "智能体可以查看此网站并执行操作",
  },
  takeBack: "撤回",
  clearCookies: "退出所有登录",
  clearCookiesNote: "清除在预览中打开过的所有网站的 Cookie 和数据",
  previewProblem: (reason) =>
    reason === "changed"
      ? "此服务器的命令刚刚发生了更改。请重新阅读后再启动。"
      : reason.includes("only opens web pages") || reason.includes("invalid")
        ? "这不是网站地址。"
        : reason.includes("too many tabs")
          ? "打开的标签页太多。请关闭一个。"
          : reason,

  files: "文件",
  openFile: "打开",
  showTree: "显示文件夹",
  treeRight: "文件夹放在右侧",
  showIgnored: "Git 忽略的文件",
  wrapLines: "长行自动换行",
  foldAll: "折叠所有文件夹",
  copyPath: "复制路径",
  seeLook: "预览",
  searchFile: "搜索文件",
  reveal: "在文件资源管理器中显示",
  openWith: (editor) => `在 ${editor} 中打开`,
  edit: "编辑",
  save: "保存",
  discardEdit: "放弃",
  discardTitle: "放弃你的更改？",
  discardText: (file) => `你在 ${file} 中写的内容将会丢失。`,
  unsavedEdits: "尚未保存",
  locked: {
    outside: "此文件不在对话的文件夹中。",
    format: "此文件不是 UTF-8 编码，或混用了多种换行符。在这里保存会损坏它。",
  },
  fileChanged: "你编辑期间，此文件发生了更改。下面是你的版本相对于磁盘上版本的更改。",
  fileGone: "此文件已不在磁盘上。你的版本仍保留在这里。",
  keepMine: "保留我的版本",
  takeTheirs: "使用磁盘上的版本",
  notSaved: (reason) => `文件未保存：${reason}`,
  editorPhrases: {
    Find: "查找",
    Replace: "替换",
    next: "下一个",
    previous: "上一个",
    all: "全部",
    "match case": "区分大小写",
    regexp: "正则表达式",
    "by word": "全字匹配",
    replace: "替换",
    "replace all": "全部替换",
    close: "关闭",
  },
  comment: "写给智能体的评论",
  commentLine: (line) => `评论第 ${line} 行`,
  addComment: "添加到消息",
  commented: (path, line, removed, code, comment) =>
    `在 \`${path}\` 中，第 ${line} 行${removed ? "（已删除）" : ""}：\n${code}\n${comment}`,
  notText: "此文件太大，或不是文本文件。",
  notPlayed: "Semper 无法播放此文件，或无法完整播放。",
  openPlayer: "用你的播放器打开",
  unreadable: (path) => `无法读取 ${path}。`,
  newFile: "新增",
  close: "关闭",
  copy: "复制",
  copied: "已复制",
  fullDate: (at) => new Date(at).toLocaleString(locale, { dateStyle: "full", timeStyle: "short" }),
  seeCode: "查看代码",
  seeDrawing: "查看图形",
  footnotes: "脚注",
  footnoteBack: "返回正文",
  framed: {
    note: "说明",
    tip: "提示",
    important: "重要",
    warning: "警告",
    caution: "危险",
  },

  handoverTitle: "交给另一个智能体继续",
  handoverText:
    "它会收到此对话的文字和已执行操作的列表，然后在同一文件夹中继续。所有这些内容都会发送给其模型的提供商。它会以自己的模式开始，该模式显示在消息框下方。",
  handoverGo: "继续",
  handoverOffer: "交给另一个智能体继续…",
  handoverProblem: (reason) => (reason === "busy" ? "有智能体或命令仍在运行。请等它结束，或将其停止。" : reason),
  goOn: "从停下的地方继续。",

  endedWhy: {
    max_tokens: "回答已达到最大长度。输入“继续”即可获取其余内容。",
    max_turn_requests: "智能体已达到最大步骤数。输入“继续”即可让它接着工作。",
    refusal: "模型拒绝回答这条消息。",
    cancelled: "智能体在完成前停止了。",
  },
  tooManyFiles: "其中的文件过多。",
  /** The same. */
  noGit: "需要 Git，可在 git-scm.com 免费获取。安装后请重新启动 Semper。",
  notice: (code, text) => {
    switch (code) {
      case "stopped":
        return "已停止。智能体及其所有命令都已关闭；你发送下一条消息时，对话会继续。";
      case "context_lost":
        return "智能体没有找到此对话的记录：它会根据你们之前的对话文字重新开始。";
      case "copy_again":
        return `此对话的副本及其分支已不存在。Semper 已从 ${text} 重新创建。未提交的内容无法恢复。`;
      case "one_folder":
        return "此智能体只能在一个文件夹中工作：它无法使用项目的其他文件夹。";
      case "servers_missing":
        return `以下服务器无法正常工作，因此没有提供给智能体：${text}。请在“设置 → 工具”中测试。`;
      case "mode":
        return `智能体已切换到“${text}”模式。`;
      case "work":
        return `无法停止此命令：${text}`;
      case "setting":
        return `此设置未生效：${text}`;
      case "untracked":
        return `此文件夹中的更改无法跟踪，也无法撤销：${text}`;
      case "restored_lines":
        return `一处更改已恢复原状：${text}。`;
      case "restored":
      case "redone": {
        const names = text.split("\n");
        const what = names.length <= 3 ? names.join("、") : files(names.length);
        return code === "redone" ? `已重新应用更改：${what}。` : `已恢复原状：${what}。`;
      }
      case "ended":
        return `智能体已中断（${text}）。`;
      case "quota":
        return `已达账户限额：${text}`;
      case "handover":
        return `接下来由 ${text} 继续。它会随你的下一条消息收到之前的对话文字。`;
      case "signed_out":
        return `请先登录智能体，然后重新发送消息。${text && `\n${text}`}`;
      case "compacted":
        return "为腾出空间，对话已被总结。";
      case "not_compacted":
        return `智能体无法总结对话。${text && `\n${text}`}`;
      case "failed":
        return `智能体无法继续：${text}`;
      default:
        return text;
    }
  },
};
