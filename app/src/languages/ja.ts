import type { Texts } from "../strings";
import { ago, region } from "./region";

const locale = region("ja");
const commits = (count: number) =>
  `${count.toLocaleString(locale)} 件のコミット`;
/** The day only when it is not today or tonight. */
const at = (date: Date) => {
  const near = date.getTime() - Date.now() < 20 * 60 * 60 * 1000;
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const day = date.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "long" });
  return `${near ? "" : `${day} `}${time}`;
};
const files = (count: number) => `${count.toLocaleString(locale)} 個のファイル`;

export const ja: Texts = {
  newConversation: "新しい会話",
  newInFolder: (folder) => `${folder} で新しい会話`,
  newLoose: "プロジェクトなしの新しい会話",
  noProject: "プロジェクトなし",
  noProjectNote: "話すだけならこちら。あとでプロジェクトにできます。",
  makeProject: "プロジェクトにする",
  makeProjectNote: "フォルダーと会話はそのまま残ります。",
  projects: "プロジェクト",
  showMore: (count) => `さらに ${count} 件を表示`,
  showLess: "表示を減らす",
  asksQuestion: "エージェントからの質問があります",
  seeChanges: "変更を見る",
  withValue: (name, value) => `${name}: ${value}`,
  archives: "アーカイブ",
  archivesNote: "アーカイブした会話です。開く、一覧に戻す、削除することができます。",
  archivesEmpty: "まだ何もありません。会話をアーカイブするには、メニューで「アーカイブ」を選びます。",
  usage: "使用量",
  usageTitle: "エージェントの使用量",
  spentToday: "今日",
  usageNone: "まだ数値がありません。エージェントが作業中に使用量を通知すると、ここに表示されます。",
  usageAgain: "新しい期間が始まりました。次にエージェントが作業すると、数値が表示されます。",
  usageTold: (name, ago) => `${name} からの情報 (${ago})`,
  usageCost: (name) => `ここでの作業について ${name} が通知した金額です。正確な金額はアカウントの請求書で確認してください。`,
  usageCosts: "ここでの作業についてエージェントが通知した金額です。正確な金額はアカウントの請求書で確認してください。",
  usageOthers: (count) => `+ 他 ${count} 件`,
  usageAccount: "アカウントを見る",
  usageShow: "表示",
  usageShown: { today: "今日使ったときだけ", always: "常に表示", never: "表示しない" },
  library: "ライブラリ",
  libraryNote: "すべてのプロジェクトで、エージェントが作ったページ、文書、画像です。",
  libraryEmpty: "まだ何もありません。エージェントにページ、文書、画像を頼むと、ここに集まります。",
  everyKind: "すべて",
  panelButtons: "パネル",
  /** In a narrow list: the unit is enough. */
  short: (time) => {
    const minutes = Math.floor(time / 60_000);
    if (minutes < 1) return "今";
    if (minutes < 60) return `${minutes} 分`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} 時間`;
    return `${Math.floor(minutes / 60 / 24)} 日`;
  },
  conversations: "会話",
  chooseFolder: "フォルダーを選択",
  home: "ホーム",
  homeTitle: "何をしますか?",
  welcomeTitle: "Semperへようこそ",
  welcomeNote: "コーディングエージェントを、ひとつの場所に。それぞれが各メーカーのプログラムで、アカウントも別々です。",
  welcomeStart: "何から始めますか?",
  welcomeAgent: "どのエージェントを接続しますか？",
  welcomeInstall: "次に、インストールします。",
  connectAgent: "接続",
  everyAgent: "すべてのエージェントを見る",
  welcomeNode: "まずはNode.jsを。エージェントに必要です。",
  install: "インストール",
  installNote: "「インストール」を押すと、このコマンドがここのターミナルで実行されます。何か聞かれたら、そこで答えてください。終わるとSemperが自動で気づきます。",
  signInOnce: "インストール済みです。ターミナルで一度サインインしてください。",
  installedElsewhere: "別の場所にインストール済みですか?",
  homeAsking: "対応待ち",
  homeNow: "現在の状況",
  homeCalm: "すべて既読です。対応待ちはありません。",
  homeWaits: (n) => `${n} 件が対応待ち`,
  homeWorks: (n) => `${n} 件が作業中`,
  homeToRead: (n) => `未読の回答 ${n} 件`,
  markAllRead: "すべて既読にする",
  draftOf: (words) => `下書き: ${words}`,
  homeProjects: "続きから",
  compareWith: (name) => `${name} と比較`,
  compareSee: "比較を見る",
  compareNote: "エージェントが両方のプロジェクトを、何も変更せずに読みます。使用量に含まれます。",
  compareNamed: (mine, theirs) => `${mine} と ${theirs}`,
  compareRequest: (mine, theirs) =>
    `この会話のプロジェクト「${mine}」と「${theirs}」を比較してください。何も実行せず、何も変更せずに両方を読んでください。共通点、本当の違い、そして何より「${theirs}」から「${mine}」に取り入れる価値のあるものとその場所を教えてください。ファイルと行を示し、各パスはプロジェクト名から書き始めてください。取り入れる価値のあるものがなければ、そう言ってください。`,
  projectHere: "この会話のプロジェクト",
  filesOfOther: (name) => `この会話ではなく ${name} のファイルです。`,
  filesBack: (name) => `${name} に戻る`,
  projectChoice: "プロジェクト",
  starting: "準備中…",
  ago: (at) => (Date.now() - at < 60_000 ? "たった今" : ago(locale, at)),
  lasting: (minutes) =>
    minutes < 1 ? "1 分未満" : minutes < 60 ? `${minutes} 分` : `${Math.floor(minutes / 60)} 時間 ${minutes % 60} 分`,
  stepsDone: (done, all) => `${done}/${all}`,
  fileCount: files,
  addProject: "プロジェクトを追加",
  fromFolder: "プロジェクトを開く",
  fromFolderNote: "PC にすでにあるフォルダーを使います。",
  fromAddress: "プロジェクトをダウンロード",
  fromAddressNote: "GitHub などのアドレスから取得します。",
  newProject: "プロジェクトを作る",
  newProjectNote: "新しいフォルダーに、エージェントと一緒にファイルを作ります。",
  justTalk: "話すだけ",
  justTalkNote: "プロジェクトなし。あとで作れます。",
  projectAddress: "プロジェクトのアドレス",
  projectName: "プロジェクト名",
  createProject: "プロジェクトを作成",
  putIn: "保存先",
  change: "変更",
  stepBack: "戻る",
  download: "ダウンロード",
  downloading: "ダウンロード中…",
  stopDownload: "中止",
  whereToWork: "作業する場所",
  inFolder: "フォルダー内",
  inFolderNote: "変更はプロジェクトに直接反映されます。",
  inCopy: "別のコピー",
  noGitNote: "このフォルダーにはまだ Git の履歴がないため、ブランチも別のコピーも使えません。",
  branch: "プロジェクトのブランチ",
  findBranch: "ブランチを検索または作成",
  copyBranch: "ブランチ名をコピー",
  newBranch: (name) => `ブランチ ${name} を作成`,
  branchElsewhere: "このブランチは、別のコピーなど、ほかのフォルダーですでに開かれています。",
  newBranchFrom: (from) => `${from} から、作業中の変更も引き継ぎます`,
  copyFrom: "コピー元",
  folderWhere: (branch, folder) => `プロジェクトのフォルダー、ブランチ ${branch}\n${folder}`,
  branchMoved: (was, now) => `この会話はブランチ ${was} で作業していましたが、プロジェクトは現在 ${now} にあります。`,
  backToBranch: (was) => `${was} に戻る`,
  switchProblem: (name, reason) => {
    if (reason === "busy") return "このプロジェクトでエージェントが作業中です。終わるとブランチを切り替えられます。";
    if (reason === "changes")
      return `作業中の変更があるため、${name} に切り替えられません。何も変わっていません。コミットしてから、もう一度試してください。`;
    if (reason === "exists") return `${name} というブランチは、ここかオンラインにすでにあります。`;
    if (reason === "bad_name")
      return `Git では ${name} をブランチ名に使えません。文字、数字、ハイフンで試してください。`;
    if (reason === "untrusted") return "このフォルダーはまだ信頼されていません。";
    return `${name} に切り替えられませんでした: ${reason}`;
  },
  projectProblem: (reason) => {
    if (reason === "bad_address")
      return "リポジトリのアドレスではありません。例: https://github.com/author/project";
    if (reason === "in_use") return "このリポジトリを使用中のプログラムがあります。閉じてから、もう一度試してください。";
    if (reason === "exists") return "同じ名前のフォルダーがすでにあります。";
    if (reason === "bad_name") return "このフォルダー名は Windows では使えません。";
    if (reason === "too_long") return "ダウンロードに時間がかかりすぎたため、中止しました。";
    if (/not found|could not read Username|terminal prompts disabled|Authentication|Could not read from remote/i.test(reason))
      return "このリポジトリは存在しないか、アクセス権がありません。";
    if (/Could not resolve host|Failed to connect|timed out/i.test(reason))
      return "サイトが応答しません。接続を確認してください。";
    return `プロジェクトを追加できませんでした: ${reason}`;
  },
  noAgent: "先にエージェントを接続してください。",

  search: "検索",
  find: "検索",
  findHint: "会話、ファイル、コマンド…",
  findGroups: {
    conversations: "会話",
    files: "ファイル",
    commands: "コマンド",
    projects: "新しい会話の開始先",
    said: "メッセージ内",
  },
  showPanel: (panel: string) => `表示: ${panel}`,
  hidePanel: (panel: string) => `非表示: ${panel}`,
  settingsPage: (page: string) => `設定: ${page}`,
  shrinkWindow: "最小化",
  enlargeWindow: "最大化",
  restoreWindow: "元のサイズに戻す",
  closeWindow: "ウィンドウを閉じる",
  nothingFound: "一致するものがありません。",
  actions: "操作",
  rename: "名前を変更",
  pin: "ピン留めする",
  unpin: "ピン留めを外す",
  pinned: "ピン留め",
  dropToPin: "ここにドロップしてピン留め",
  arrangeList: "一覧の整理",
  listBy: "グループ化",
  listGroupings: { project: "プロジェクト別", date: "日付別", none: "グループなし" },
  listSort: "並べ替え",
  projectOptions: "プロジェクトのオプション",
  elsewhere: "エージェントの会話を再開…",
  elsewhereIn: (project: string) => `Semper 以外での会話、${project}`,
  elsewhereNote: "このプロジェクトで、Semper の外でエージェントと行った会話です。クリックすると、ここで続けられます。",
  elsewhereTaking: "会話を取り込んでいます…",
  elsewhereLooking: "エージェントが探しています…",
  /** Agents that do not tell. */
  elsewhereSilent: (names: string[]) =>
    names.length === 1 ? `${new Intl.ListFormat(locale).format(names)} は会話の一覧を提供していません。` : `${new Intl.ListFormat(locale).format(names)} は会話の一覧を提供していません。`,
  projectColour: "プロジェクトの色",
  projectColours: ["青", "オレンジ", "緑", "ピンク", "黄", "青緑", "赤", "黄緑", "藍", "水色"],
  listSorts: { recent: "新しい順", name: "名前順" },
  ages: {
    today: "今日",
    yesterday: "昨日",
    week: "過去 7 日間",
    month: "過去 30 日間",
    older: "それ以前",
  },
  group: "グループ化…",
  groupTitle: "グループに入れる",
  newGroup: "新しいグループの名前",
  createGroup: "グループを作成",
  ungroup: "グループから外す",
  archive: "アーカイブ",
  unarchive: "アーカイブから戻す",
  archiveChildren: "ここから開いた会話をアーカイブ…",
  archiveTitle: "これらの会話をアーカイブしますか?",
  archiveText: "会話はアーカイブから開けます。",
  archiveWorking: "まだ作業中です。アーカイブすると停止します。",
  archiveFate: {
    none: "別のコピーはありません。ファイルは変わりません。",
    over: "すべてプロジェクトに入っています。コピーは削除されます。",
    branch: "プロジェクトに入っていないコミットがあります。コピーは削除され、ブランチは残ります。",
    kept: "Git に保存されていない作業があります。コピーはディスクに残ります。",
    unknown: "コピーの状態を確認できませんでした。Git に保存されていない作業があれば、コピーは残ります。",
  },
  delete: "削除",
  apartMaking: "コピー中…",
  apartNote: (starts) => {
    const copied = starts.filter(({ branch }) => branch);
    const real = starts.filter(({ branch }) => !branch).map(({ name }) => name);
    const from =
      starts.length === 1
        ? `${copied[0]?.branch} の最後のコミットから始まり、`
        : `各フォルダーの最後のコミット (${copied.map(({ name, branch }) => `${name}: ${branch}`).join("、")}) から始まり、`;
    return [
      "元のフォルダーには触れず、プロジェクトのコピーで、専用の Git ブランチを使って作業します。",
      from,
      "コミットしていない変更は含まれません。",
      real.length > 0 && `Git のコミットがないものはコピーされず、エージェントは ${real.join("、")} で直接作業します。`,
    ]
      .filter(Boolean)
      .join("");
  },
  notCopied: (folder) => `コピーではありません。エージェントはこのフォルダーで直接作業します\n${folder}`,
  apartWhere: (branch, folder) => `別のコピー、ブランチ ${branch}\n${folder}`,
  unsavedWork: ({ files, commits }) =>
    [
      files > 0 && `変更された ${files} 個のファイルが Git にコミットされていません。`,
      commits && "どのブランチにも含まれないコミットがある可能性があります。",
    ]
      .filter(Boolean)
      .join("") + "この作業は、別のコピーとともに失われます。",
  copyUnknown: "別のコピーの状態を確認できませんでした。その作業が失われる可能性があります。",
  merge: "プロジェクトに取り込む",
  merging: "処理中…",
  mergeReading: "プロジェクトと比較中…",
  mergeText: (commits, count, into) =>
    `プロジェクトのブランチ ${into} に ${commits} 件のコミットを追加します。${
      count === 0 ? "変更されるファイルはありません。" : `${files(count)}が変更されます。`
    }`,
  mergeStarted: (from, into) =>
    `コピーは ${from} から始まりましたが、プロジェクトは ${into} にあります。${from} のコミットも一緒に取り込まれます。`,
  mergeNothing: (into) => `プロジェクトのブランチ ${into} に追加する新しいコミットはありません。`,
  mergeNothingAnywhere: "プロジェクトに追加する新しいコミットはありません。",
  mergeTogether: "すべてまとめて取り込みます。1 つでも失敗すると、ほかのフォルダーも元の状態に戻ります。",
  mergeStuck: "すべてまとめて取り込むため、先に問題を解決する必要があります。",
  mergeUncommitted: (files) => `変更された ${files} 個のファイルがコミットされていません。これらは取り込まれません。`,
  mergeConflicts: (into) =>
    `これらのファイルは、コピーと ${into} の両方で変更されています。まだ何も変更していません。この競合は、エージェントがコピーの中で解決できます。`,
  mergeBlocked:
    "プロジェクト内のこれらのファイルに、コミットしていない変更があります。失わないように、先にコミットするか元に戻してください。",
  mergeMoved: "プロジェクトまたはコピーが変更されたため、比較し直しました。",
  merged: (into) => `完了しました。作業はプロジェクトのブランチ ${into} に入りました。`,
  mergeOver: "すべてプロジェクトに入っています。アーカイブすると、この会話は片付けられ、そのコピーは削除されます。会話はアーカイブから開けます。",
  askAgent: "エージェントへの依頼を用意",
  askCommit: "作業内容をコミットしてください。",
  askCommits: "変更したフォルダーごとに、作業内容をコミットしてください。",
  askConflicts: (into, folder) =>
    `${folder ? `${folder} で、` : ""}ブランチ ${into} を、このコピーで使っているブランチにマージし、両方の作業を残しながら競合を解決してください。そのあと、コミットしてください。`,
  deleteAll: "この作業ごと削除",
  deleteTitle: "この会話を削除しますか?",
  deleteText: (title, both) =>
    both
      ? `「${title}」は Semper とエージェントの両方から完全に削除されます。ファイルは変わりません。`
      : `「${title}」は Semper から完全に削除されます。ファイルは変わりません。このエージェントは削除に対応していないため、エージェント側にはやり取りの記録が残ります。`,
  deleteLoose: (folder) => `エージェントが作ったファイルは ${folder} に残ります。`,
  deleteAsides: (count) => (count > 1 ? `${count} 件のサイド質問も削除されます。` : "サイド質問も削除されます。"),
  askApart: "サイド質問",
  quoteWords: "引用",
  newAside: "新しい質問",
  asideNote:
    "会話を中断せずに質問できます。エージェントは会話の内容を知っています。",
  asideHint: "質問を入力",
  takeAside: "会話に追加",
  fromAside: (question, answer) => `サイド質問でわかったことです。\n\n質問: ${question}\n\n回答: ${answer}`,
  family: (asides, copies) =>
    [asides > 0 && `質問 ${asides} 件`, copies > 0 && `コピー ${copies} 件`].filter(Boolean).join("、"),
  signal: {
    asking: "エージェントが判断を待っています",
    running: "エージェントが作業中です",
    unread: "完了、未読",
  },
  news: {
    asking: "エージェントが判断を待っています。",
    finished: "エージェントの作業が終わりました。",
    failed: "エージェントが停止しました。",
  },

  panels: {
    conversations: "会話",
    project: "概要",
    files: "ファイル",
    changes: "変更",
    preview: "プレビュー",
    artifacts: "アーティファクト",
    diagram: "図",
    aside: "サイド質問",
    terminal: "ターミナル",
    beside: "横に並べた会話",
  },
  conversation: "会話",
  moveTo: {
    left: "左側",
    right: "右側",
    bottom: "会話の下",
    float: "手前に重ねる",
    window: "別のウィンドウ",
  },
  panelHint: "右クリックで場所を選択",
  /** Read aloud by screen readers. */
  said: {
    open: (panel: string) => `${panel}: 開きました`,
    close: (panel: string) => `${panel}: 閉じました`,
    maximize: (panel: string) => `${panel}: 拡大しました`,
    restore: (panel: string) => `${panel}: 元のサイズに戻しました`,
    float: (panel: string) => `${panel}: 手前に重ねました`,
    dock: (panel: string) => `${panel}: 元の場所に戻しました`,
    popout: (panel: string) => `${panel}: 別のウィンドウに移しました`,
  },
  nothingHere: "表示するものはまだありません。",
  zoom: "表示サイズ",
  zoomLabel: "全体の表示",
  zoomNote: "文字だけでなく、Semper 全体を拡大・縮小します。Ctrl とマウスホイールでも変更できます。",
  widthLabel: "会話の幅",
  widthNote: "会話の文章の最大幅です。小さいウィンドウでは、どれも同じになります。",
  widths: { narrow: "狭い", medium: "標準", wide: "広い" },
  zoomIn: "表示を拡大",
  zoomOut: "表示を縮小",
  zoomUsual: "通常の表示サイズ",
  zoomReset: "リセット",
  panelPlaces: "パネル",
  panelPlacesLabel: "配置",
  panelPlacesNote: "パネル名をドラッグすると、好きな場所に移せます。配置は保存されます。",
  resetLayout: "最初の配置に戻す",
  waiting: (count) => `${count} 個のエージェントが対応を待っています`,
  shortcuts: "キーボード ショートカット",
  escape: "Esc",
  backquote: "半角/全角",
  control: "Ctrl",
  shift: "Shift",
  keyGroups: { talks: "会話", agent: "エージェント", panels: "パネル", display: "表示と設定" },
  keysNote: "ショートカットをクリックし、使いたいキーを押します。Backspace で削除、Esc でキャンセルします。",
  keysPress: "キーを押してください…",
  keysNone: "なし",
  keysUsual: "既定に戻す",
  keysReset: "すべて既定に戻す",
  keysTaken: (label) => `このキーは「${label}」で使われていました。「${label}」のショートカットはなくなりました。`,
  keysKept: (keys) => `${keys} は Windows や文字入力で使われています。別のキーを選んでください。`,
  findHere: "会話内を検索",
  foundAt: (at, all) => (all === 0 ? "結果なし" : `${at}/${all} 件`),
  foundBefore: "前の結果",
  foundAfter: "次の結果",
  nextWaiting: "次の対応待ちの会話",
  nextConversation: "次の会話",
  previousConversation: "前の会話",
  chooseMode: "モードを選択",
  chooseModel: "モデルを選択",
  chooseEffort: "推論レベルを選択",

  plan: "プラン",
  planDone: "完了",
  context: (used, size) => `${used.toLocaleString(locale)} / ${size.toLocaleString(locale)} トークン`,
  contextTitle: "会話の容量と利用上限",
  memory: "会話の容量",
  cost: "会話の料金",
  price: ({ amount, currency }) =>
    amount < 0.01
      ? `< ${(0.01).toLocaleString(locale, { style: "currency", currency })}`
      : amount.toLocaleString(locale, { style: "currency", currency }),
  limits: "サブスクリプションの利用上限",
  tight: (percent) =>
    percent === null || percent >= 100 ? "上限に達しました" : `上限の ${Math.round(percent)}%`,
  period: { PT5H: "5 時間枠", P7D: "7 日間枠" },
  resets: (date) => `${at(date)} にリセット`,

  settings: "設定",
  settingsPages: {
    general: "全般",
    appearance: "外観",
    keys: "ショートカット",
    memory: "メモリ",
    skills: "スキル",
    tools: "ツール",
    agents: "エージェント",
    security: "権限",
  },
  forAgents: "エージェント用",
  interfaceLanguage: "表示言語",
  interfaceLanguageNote: "Semper だけに適用されます。エージェントの言語は変わりません。",
  talks: "会話",
  viewShown: "エージェントの作業の表示",
  sendWith: "メッセージの送信キー",
  sendKeys: { enter: "Enter", ctrl: "Ctrl+Enter" },
  sendNotes: { enter: "Shift+Enter で改行します。", ctrl: "Enter で改行します。" },
  computer: "コンピューター",
  shell: "ターミナルのプログラム",
  shellNote: "自分で開くターミナルに使います。エージェントは専用のものを使います。",
  shellAuto: (name) => (name ? `自動 (${name})` : "自動"),
  commandPrompt: "コマンド プロンプト",
  systemLanguage: "Windows と同じ",
  memoryNote:
    "エージェントが会話をまたいで覚えておくことです。エージェントが提案し、残すかどうかは自分で決めます。役立つメモはモデルの提供元に送られるため、パスワードやキーは書かないでください。",
  searchNotes: "メモリを検索",
  newNote: "新しいメモ",
  noNotes: "まだ何もありません。メモを書くか、エージェントに「…を覚えておいて」と伝えてください。",
  noNoteFound: "この語句を含むメモはありません。",
  noteTitle: "要点を 1 行で",
  noteText: "詳細とその理由",
  noteScope: "対象",
  everyProject: "すべてのプロジェクト",
  deleteNote: "削除",
  deleteNoteConfirm: "完全に削除",
  whoRemembers: "メモリを使うエージェント",
  childTitle: "エージェントが別の会話を開こうとしています",
  childName: "タイトル",
  childBrief: "依頼内容",
  childNote: (apart) =>
    `別に進み、結果はここに戻ります。${apart ? "コピーは最後のコミットから作られます。まだコミットしていない変更は含まれません。" : "2 つのエージェントが同じファイルで作業します。"}`,
  byAgent: "別の会話のエージェントが書いたメッセージ",
  byAgentOf: (title) => `「${title}」のエージェントが書いたメッセージ`,
  childOpen: "開く",
  childHere: "ここで行う",
  childOpened: "ここから開いた会話",
  childReport: "返答",
  childCut: "途中で中断されました",
  childSilent: "エージェントは何も答えませんでした。",
  childGone: "削除された会話",
  childFrom: (title) => `「${title}」から開いた会話`,
  childrenOf: (title) => `「${title}」から開いた会話`,
  letterTitle: "エージェントが別の会話にメッセージを送ろうとしています",
  letterTo: "宛先",
  letterChoose: "会話を選択",
  letterText: "メッセージ",
  letterNamed: (name) => `エージェントの指定:「${name}」`,
  letterNote: (agent) =>
    `${agent} がこのメッセージを受け取り、返答はここに戻ります。その後は、あなたがここで発言するまで最大 3 件、確認なしでやり取りできます。`,
  letterSent: "メッセージを送信しました",
  keepTitle: "エージェントがこれを覚えようとしています",
  keepNote: "保存する前に修正できます。保存すると、すべてのエージェントが使えるようになります。",
  keep: "保存",
  replaces: "置き換え対象:",
  noteProblem: (reason) => {
    switch (reason) {
      case "note_exists":
        return "同じタイトルのメモがすでにあります。タイトルを変えるか、そのメモを編集してください。";
      case "note_empty":
        return "タイトルと本文が必要です。";
      case "note_long":
        return "メモとしては長すぎます。1 つの事柄に絞るか、複数のメモに分けてください。";
      default:
        return reason;
    }
  },
  skillsNote:
    "スキルは、ある種類の作業のための手順書です。ここに追加すると、次回の起動からすべてのエージェントで使えます。",
  addSkill: "フォルダーから追加",
  noSkills:
    "まだ何もありません。インターネットでスキルを探すか、SKILL.md ファイルが入ったフォルダーを選んでください。",
  skillsFound: "見つかったスキル",
  rowsOn: "オン",
  rowsOff: "オフ",
  searchSkill: "スキルを検索",
  readSkill: "読む",
  readAgain: "追加済み、もう一度読む",
  acceptSkill: "追加",
  replaceSkill: "今のものと置き換える",
  deleteSkill: "削除",
  deleteSkillConfirm: "完全に削除",
  backToList: "戻る",
  skillFiles: (count) => `ほか ${files(count)}`,
  skillAsks: "このスキルは本文のほかに次の設定を含みます。エージェントは確認なしに従うことがあります:",
  findSkill: "スキルを探す",
  findSkillNote: "skills.shでスキルを選び、そのリンクをここに貼り付けてください。GitHubのリンクも使えます。誰でも公開できる場所なので、追加する前に内容を読んでください。",
  openSkillSite: "skills.shを開く",
  skillLink: "スキルのリンク",
  skillProblem: (reason) => {
    if (reason.startsWith("no_skill"))
      return "スキルが見つかりません。先頭に名前と説明が書かれた SKILL.md ファイルが必要です。";
    if (reason.startsWith("skill_big"))
      return "このスキルは大きすぎます。上限は 2,000 ファイル、100 MB です。";
    if (reason.startsWith("skill_busy"))
      return "このスキルを使用中のプログラムがあります。使っているエージェントを閉じてから、もう一度試してください。";
    return reason;
  },
  inAgents: "エージェントにすでにあるもの",
  inAgentsNote:
    "1つのエージェントだけに入っています。ここに追加すると、すべてのエージェントで使えます。元のものはそのまま残ります。",
  addAll: "すべて追加",
  connectorsNote:
    "MCP サーバーは、メモの検索やデータベースの読み取りなどのツールをエージェントに提供します。ここに追加すると、次回の起動からすべてのエージェントで使えます。ローカルのサーバーは自分と同じ権限で動くため、信頼できるものだけを追加してください。",
  addConnector: "サーバーを追加",
  offersTitle: "カタログ",
  offersNote:
    "GitHub の公開カタログから、スターの多い順に表示します。Semper は確認していません。追加する前に、誰が作ったかを見てください。",
  offersSearch: "サービス名、または英単語：calendar、database…",
  offersNone:
    "一致するものがありません。カタログは英語です。「calendar」のような単語か、サービス名で試してください。",
  offersPlace: "動く場所",
  offersPlaces: { all: "すべて", online: "オンライン", local: "この PC" },
  offersOwn: "サービス本体が提供",
  offersOwnHint: "公開者の名前がサービスと同じです。目安であり、保証ではありません。",
  offerPage: "GitHub のページを見る",
  offerAdded: "追加済み",
  offersMore: "もっと見る",
  stars: (count: number) => `スター ${count.toLocaleString(locale)}`,
  noConnectors: "サーバーはまだありません。",
  connectorReach: "コマンドまたはアドレス",
  connectorReachExample: "npx -y name-of-the-server",
  connectorReachNote: "サーバーのページにある JSON 設定を貼り付けることもできます。残りは自動で入力されます。",
  connectorName: "名前",
  account: "アカウント",
  signIn: "サインイン",
  signOut: "サインアウト",
  agentLogin: {
    looking: "アカウントを確認しています…",
    signed_in: "サインイン済み",
    signed_out: "サインインしていません",
    not_needed: "アカウントは不要です",
    unknown: "サインインしているかどうかをエージェントが伝えていません",
  },
  signOutEverywhere: "すべての場所でサインアウト",
  signOutNote: "エージェントはこのアカウントを忘れます。Semper の外でも同じです。",
  signedIn: "サインイン済み",
  signInNote: "アカウントのあるサービスなら、ブラウザーでサインインできます。キーのコピーは不要です。",
  stopSignIn: "中止",
  signingIn: "ブラウザーで手続きを終えてから、ここに戻ってください。",
  signedInNote:
    "サインインしています。アクセス情報は Windows の資格情報マネージャーに保管されます。エージェントは Semper を経由し、アクセス情報を見ることはありません。",
  signInDone: "完了しました。このページを閉じて Semper に戻ってください。",
  signInFailed: "サインインできませんでした。理由は Semper に戻って確認してください。",
  connectorVariables: "変数",
  connectorHeaders: "ヘッダー",
  secretName: "名前",
  secretValue: "値",
  secretKept: "保存済み、変更なし",
  addSecret: "キーを追加",
  secretsNote:
    "値は Windows の資格情報マネージャーに保管され、エージェントを通じてサーバーにだけ渡されます。コマンドにはキーを書かないでください。",
  tryConnector: "試す",
  trying: "接続中… 初回はプログラムがダウンロードされることがあります。",
  savedOff: (problem) => `保存しましたが、接続を確認できなかったためオフにしました。${problem}`,
  toolsFound: (count) =>
    count === 0 ? "サーバーは応答しましたが、ツールがありません。" : `サーバーが応答しました: ツール ${count} 個`,
  oneAtATime: (names) =>
    `この設定には ${names.length} 個のサーバーが含まれています (${names.join("、")})。最初の 1 つを表示しています。残りは 1 つずつ追加してください。`,
  connectorProblem: (reason) => {
    const [code = "", ...rest] = reason.split("\n");
    const more = rest.join("\n").trim();
    const known: Record<string, string> = {
      bad_name: "英小文字、数字、ハイフンだけの短い名前が必要です。",
      name_taken: "この名前はすでに使われています。別の名前を選んでください。",
      program_missing: "プログラムが見つかりません。インストール済みのプログラム名か、完全なパスを入力してください。",
      bad_command: "このコマンドは実行できません。",
      bad_address: "https:// で始まるアドレスが必要です。この PC 上なら http:// も使えます。",
      bad_secret: "キーの名前が空か、名前または値に使えない文字が含まれています。",
      secret_missing: "Windows の資格情報マネージャーにキーがありません。もう一度入力してください。",
      secret_long: "値が長すぎて、Windows の資格情報マネージャーに保存できません。",
      server_ended: "プログラムが応答せずに終了しました。",
      server_unreachable: "このアドレスに接続できません。",
      catalog_away: "GitHub のカタログが応答しません。サーバーは手動でも追加できます。",
      server_silent: "MCP サーバーとしての応答がありません。",
      server_refuses: "サーバーにアクセスを拒否されました。アカウントにサインインするか、キーを追加してください。",
      account_missing: "このサービスへのサインインが無効になりました。もう一度サインインしてください。",
      sign_in_none: "このサービスにはアカウントでのサインインがありません。キーが必要かもしれません。",
      sign_in_closed: "このサービスは登録済みのアプリしか受け付けません。サービスのサイトでキーを作り、ここに追加してください。",
      sign_in_refused: "ブラウザーでアクセスが拒否されました。",
      sign_in_late: "サインインに時間がかかりすぎました。もう一度試してください。",
      sign_in_failed: "サインインできませんでした。",
    };
    const found = Object.keys(known).find((key) => code.startsWith(key));
    const text = found ? known[found]! : code.replace(/^server_status /, "サーバーの応答: ");
    return more ? `${text}\n${more}` : text;
  },
  agentsNote:
    "エージェントは PC 上のプログラムで、それぞれ独自のアカウントを使います。Semper はエージェントを起動し、その作業を表示します。クリックすると設定できます。",
  commonFile: "全エージェント共通",
  commonFileNote: "すべてのプロジェクトに適用するルールです。最初は空です。プロジェクトのルールが優先されます。",
  addAgent: "エージェントを追加",
  addAgentNote:
    "公式リストからエージェントを選んでください。このPCにまだない場合は、Semperがインストールをお手伝いします。その後、一度サインインします。",
  searchAgent: "エージェントを検索",
  otherAgent: "その他のエージェント",
  agentFound: "インストール済み",
  agentHalf: "インストール済み（Semper との連携部分を除く）",
  agentReady: "準備完了",
  withVersion: (name: string, version: string) => `${name} ${version}`,
  update: "更新",
  updateReady: "新しいバージョン",
  updateWaits: "エージェントの作業が終わるのを待っています…",
  updating: "更新中…",
  updateSkip: "このバージョンは不要",
  agentOff: "オフ",
  agentMissing: "プログラムが見つかりません",
  agentToInstall: "公式サイトからインストールします。Windowsでコマンドが使えるようになると、Semperが認識します。",
  tryAgain: "再試行",
  agentName: "名前",
  agentProgram: "プログラム",
  agentProgramNote: "空欄なら通常のプログラムを使います。変える場合は、インストール済みのプログラム名か完全なパスを入力します。",
  agentCommand: "コマンド",
  agentCommandNote: "プログラムとそのオプションです。エージェントの共通プロトコルである ACP に対応している必要があります。",
  myAccount: "自分のアカウント",
  myProviders: "自分のプロバイダー",
  provider: "プロバイダー",
  sellerOf: (name: string) => `${name} 経由`,
  otherMakers: "その他",
  providers: "プロバイダー",
  recentModels: "最近使ったモデル",
  searchModel: "モデルを検索",
  noProvider: "まだありません。追加するとモデルを使えます。",
  addProvider: "プロバイダーを追加",
  addProviderThere: (agent: string) => `${agent} が専用のウィンドウで確認します。`,
  searchProvider: "プロバイダーを検索",
  otherProvider: "その他のサービス",
  otherProviderNote: "OpenAI と同じ形式で通信するサービスなら、インターネット上でもこの PC 上でも使えます。",
  modelsCount: (count: number) => (count === 1 ? "1 個のモデル" : `${count} 個のモデル`),
  keyInVariable: (name: string) => `変数 ${name} のキー`,
  onThisComputer: "この PC 上",
  providerFields: { key: "キー", address: "アドレス", name: "名前", models: "モデル" } as Record<string, string>,
  optional: "（任意）",
  providerModelsNote: "コンマで区切ります。サービスが一覧を出さない場合だけ必要です。",
  providerKeyNote: (agent: string) => `Semper はキーを ${agent} に渡し、${agent} が確認して保存します。Semper には残りません。`,
  keyTried: "確認中…",
  keyNotChecked: (reason: string) => `キーは保存されましたが、確認できませんでした。${reason}`,
  providerSaid: {
    refused: "キーが拒否されました。",
    needs_key: "このサービスにはキーが必要です。",
    no_models: "このサービスはモデルの一覧を出しません。モデル名を入力してください。",
    unprotected: "このアドレスは暗号化されていません。キーが途中で読み取られるおそれがあります。",
  } as Record<string, string>,
  keepAnyway: "それでも続ける",
  removeProvider: "このプロバイダーを忘れる",
  moreSettings: "その他の設定",
  modeNote: "エージェントが確認せずに行うこと",
  ownSettingsNote:
    "Semper の外でこのエージェントに設定した内容は、権限も含めてここでも有効です。ここでの変更も外で有効になります。新しい会話から反映されます。",
  ownFiles: { settings: "設定", rules: "個人用の指示" },
  notJson: (reason: string) => `このファイルは保存されていません。有効な JSON ではないため、エージェントが読み取れません。 (${reason})`,
  agentStart: "会話を始めるとき",
  agentStartUnknown: "このエージェントと一度会話すると、ここに選択肢が表示されます。",
  startSame: "前回と同じ",
  startUsual: "エージェントの既定",
  settingName: { mode: "モード", model: "モデル", thought_level: "推論レベル" },
  agentLaunch: "起動",
  addVariable: "変数を追加",
  agentVariablesNote:
    "提供元が求める場合に、起動のたびにこのエージェントへ渡されます（キーや別のアカウントなど）。値は Windows が保管します。",
  otherAccount: "別のアカウントを追加",
  otherAccountNote: "同じエージェントを、別の設定でもう 1 つ追加します",
  agentInstall: "このプログラムがこの PC にインストールされていないか、Semper が見つけられません。",
  agentSite: "サイトを開く",
  agentProblem: (reason) => {
    const known: Record<string, string> = {
      sign_in_none: "エージェントはこのサインイン方法を提供しなくなりました。",
      sign_in_late: "サインインに時間がかかりすぎました。もう一度試してください。",
      elsewhere_empty: "エージェントからこの会話の内容を取得できませんでした。",
      elsewhere_known: "この会話はすでに Semper にあります。",
      untrusted: "このフォルダーはまだ信頼されていません。",
      agent_off: "このエージェントはオフです。[設定] → [エージェント] でオンにするか、会話を別のエージェントに引き継いでください。",
      agent_absent: "プログラムが見つかりません。インストール方法は [設定] → [エージェント] で確認できます。",
      update_failed: "更新できませんでした。このエージェントを開いているほかのウィンドウを閉じてから、もう一度お試しください。",
      link_failed: "Semper とこのエージェントをつなぐ部品をダウンロードできませんでした。初回のみ Node.js とインターネット接続が必要です。その後、もう一度お試しください。",
      no_agent: "このエージェントはもうありません。会話を別のエージェントに引き継ぐか、[設定] → [エージェント] で追加し直してください。",
      bad_name: "名前は 40 文字以内で、半角の英字か数字を 1 文字以上含めてください。",
      program_missing: "プログラムが見つかりません。インストール済みのプログラム名か、完全なパスを入力してください。",
      bad_command: "このコマンドは実行できません。",
      bad_variable: "変数の名前または値に、使えない文字が含まれています。",
      variable_taken: "この変数は Semper がすでに設定しています。",
      secret_missing: "Windows の資格情報マネージャーに値がありません。もう一度入力してください。",
      secret_long: "値が長すぎて、Windows の資格情報マネージャーに保存できません。",
    };
    const code = Object.keys(known).find((key) => reason === key || reason.endsWith(`: ${key}`));
    return code ? reason.slice(0, -code.length) + known[code] : reason;
  },
  openFolder: "フォルダーを開く",
  theme: "テーマ",
  themeMode: "ライトまたはダーク",
  themes: { system: "Windows と同じ", light: "ライト", dark: "ダーク" },
  themeNotes: {
    system: "Windows に合わせて切り替わります。それぞれのテーマを選んでください。",
    light: "常にライトで表示します。",
    dark: "常にダークで表示します。",
  },
  whenWindows: { light: "Windows がライトのとき", dark: "Windows がダークのとき" },
  fonts: "フォント",
  font: "フォント",
  fontSize: "サイズ",
  zones: {
    interface: "インターフェイス",
    mine: "自分のメッセージ",
    replies: "エージェントの返信",
    code: "コード",
    terminal: "ターミナル",
  },
  zoneNotes: {
    interface: "メニュー、一覧、ボタン",
    mine: "自分が書いた内容",
    replies: "エージェントからの返答",
    code: "ファイル、変更、コマンド",
    terminal: "自分で開いたターミナル",
  },
  usualFont: "既定のフォント",
  asZone: (zone) => `「${zone}」と同じ`,
  sameSize: (size) => `同じ (${size} px)`,
  monoFonts: "等幅",
  otherFonts: "その他",
  sample: {
    title: "例：これらのフォントでの会話",
    mine: "カートに合計金額を追加してください。",
    replies: "完了しました。数量を変えるたびに合計が更新されます。",
  },
  motion: "動き",
  still: "アニメーションを減らす",
  stillNote: "スライドや回転の動きをなくします。オフの場合は Windows の設定に従います。",
  resetLook: "外観を既定に戻す",
  notifications: "通知",
  notifyDone: "エージェントの作業が終わったら通知",
  notifyAsking: "エージェントが判断を待っているときに通知",
  notifySound: "音を鳴らす",
  awake: "作業中はスリープしない",
  awakeNote: "エージェントの作業中は、コンピューターの電源を保ちます。画面はオフになることがあります。",
  trustedFolders: "信頼済みフォルダー",
  searchAllowed: "フォルダーまたはサイトを検索",
  trustedFoldersNote: "取り除くと、エージェントがそのフォルダーで作業する前に、Semper が再び承認を求めます。",
  readableSites: "エージェントが常に閲覧できるサイト",
  readableSitesNote: "取り除くと、エージェントは再び許可を求めます。",
  none: "ありません。",
  remove: "取り除く",

  trustTitle: "このフォルダーを信頼しますか?",
  trustText:
    "エージェントはフォルダーの内容を読み、自動実行コマンドを含む設定を適用します。入手元がわからない場合は、続行しないでください。",
  trust: "フォルダーを信頼する",
  cancel: "キャンセル",

  placeholder: "やりたいことを入力",
  takeNext: "この提案を使う (→)",
  placeholderRunning: "作業中でも、依頼の補足を入力できます",
  send: "送信",
  dictate: "音声入力",
  dictateNow: "聞いています…",
  dictateEnd: "話した内容を文字にする (Esc で中止)",
  dictateWriting: "文字に変換中…",
  dictation: "音声入力",
  dictationNote: (bytes) =>
    `音声認識モデルは、この PC で ${Math.round(bytes / 1e6)} MB を使っています。取り除いても、次に使うときに再びダウンロードできます。`,
  dictationFirst: (bytes) =>
    `音声入力を使うには、最初に音声認識モデル (${Math.round(bytes / 1e6)} MB) を一度だけダウンロードします。その後の処理はすべてこの PC で行われ、音声が送信されたり保存されたりすることはありません。`,
  dictationGet: "ダウンロード",
  dictationFailed: (why) => `ダウンロードできませんでした: ${why}`,
  nothingHeard: "音声が聞き取れませんでした。Windows で正しいマイクが選ばれているか確認してください。",
  noMicrophone: "この PC にはマイクがありません。",
  microphoneRefused:
    "Windows の設定で、Semper のマイク使用が許可されていません。Windows の [設定] > [プライバシーとセキュリティ] > [マイク] を確認してください。",
  sendLater: "作業が終わったら送信",
  later: "あとで送信するメッセージ",
  laterAt: (date) => `${at(date)} に自動で再開`,
  laterNow: "今すぐ送信",
  laterChange: "メッセージを戻して編集",
  laterRemove: "送信を取り消す",
  laterFiles: "添付ファイル",
  resumeOffer: (date) => `${at(date)} に自動で再開する`,
  resumeText: "アカウントの利用上限が解除されました。中断したところから続けてください。",
  add: "追加",
  foldersWith: (name: string) => `「${name}」のほかのフォルダー`,
  folderCount: (count) => `このプロジェクトのフォルダー: ${count} 個`,
  addFolder: "フォルダーを追加",
  addFolderTo: (name: string) => `${name} にフォルダーを追加`,
  removeFolder: (name) => `「${name}」をプロジェクトから外します。ファイルは元の場所に残ります。`,
  folderOverlap: "このフォルダーは、プロジェクトのフォルダーを含んでいるか、その中にあります。",
  addImage: "ファイルを追加",
  removeImage: "このファイルを外す",
  badImage: "このファイルを読み込めませんでした。",
  pastedText: (lines) => `貼り付けたテキスト、${lines} 行`,
  removePasted: "メッセージから外す",
  insertPasted: "本文に入れる",
  toEnd: "一番下へ移動",
  newBelow: "下に続きがあります",
  background: "バックグラウンド",
  backgroundDone: "完了",
  backgroundMore: (count) => `ほか ${count} 件`,
  model: "モデル",
  usualModel: "既定のモデル",
  workKind: { agent: "サブエージェント", command: "コマンド" },
  workState: { ended: "完了", failed: "失敗", stopped: "停止" },
  look: "表示",
  noOutput: "まだ何もありません。",
  duration: (time) => {
    const seconds = Math.max(0, Math.round(time / 1000));
    if (seconds < 60) return `${seconds} 秒`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} 分 ${seconds % 60} 秒`;
    return `${Math.floor(minutes / 60)} 時間 ${minutes % 60} 分`;
  },
  agent: "エージェント",
  stop: "停止",
  stopping: "停止中…",
  working: "エージェントが作業中です",
  seeWork: "作業の内容を見る",
  /** Said by the agent, when it does not say it itself. */
  doing: {
    think: "考えています",
    sums: "空きを作るため、会話を要約しています",
    answer: "回答を書いています",
    wait: "あなたの判断が必要です",
    read: (file?: string) => (file ? `${file} を読んでいます` : "読んでいます"),
    write: (file?: string) => (file ? `${file} に書いています` : "書いています"),
    remove: (file?: string) => (file ? `${file} を削除しています` : "ファイルを削除しています"),
    move: (file?: string) => (file ? `${file} を移動しています` : "ファイルを移動しています"),
    search: (words?: string) => (words ? `「${words}」を探しています` : "ファイルの中を探しています"),
    fetch: (words?: string) => (words ? `${words} を調べています` : "ウェブで調べています"),
    run: "コマンドを実行しています",
    use: (name: string) => `${name} を使っています`,
  },
  closeAgent: "エージェントを閉じる",
  emptyConversation: "最初のメッセージを送ると、このフォルダーでエージェントが起動します。",

  thought: "思考",
  nextView: "表示を切り替える",
  views: { normal: "要約", thinking: "思考", detailed: "詳細" },
  viewNotes: {
    normal: "エージェントの作業を、メッセージの間に 1 行で表示します。",
    thinking: "要約に加えて、エージェントの思考を表示します。",
    detailed: "すべての操作とその結果、思考を表示します。",
  },
  beside: "横に並べて開く",
  besideHint: "一覧で Alt + クリック、または横にドラッグ",
  leave: "こちら側を閉じる",
  duplicate: "複製",
  duplicating: "複製中…",
  copyOf: (title) => `${title} (コピー)`,
  goBack: "ここに戻る",
  goBackTitle: "このメッセージの前に戻りますか?",
  goBackText:
    "このメッセージ以降はすべて会話から消え、エージェントもその内容を忘れます。メッセージは入力欄に戻ります。",
  goBackNoFiles: "その時点のファイルの状態が不明なため、ファイルは変わりません。",
  goBackFiles: (count) => `${files(count)}も元の状態に戻す`,
  goBackFilesNote: "エージェント以外による変更も含め、このメッセージ以降にプロジェクトで変わったものすべてが対象です。",
  goBackConfirm: "戻る",
  duplicateHere: "残して複製",
  duplicateHereNote: "「残して複製」を選ぶと、この会話はそのまま残り、このメッセージの前までの会話が新しく開きます。",
  oneMoment: "お待ちください…",
  branchProblem: (reason) => {
    switch (reason) {
      case "busy":
        return "エージェントの作業が終わると実行できます。";
      case "no_point":
        return "エージェントの記録から、このメッセージを確実に特定できませんでした。何も変わっていません。別のメッセージで試してください。";
      case "untrusted":
        return "このフォルダーは信頼済みではなくなりました。もう一度信頼するには、メッセージを送信してください。";
      case "no_rewind":
        return "このエージェントは、特定のメッセージに戻ることにまだ対応していません。一覧のメニューから、会話全体を複製できます。";
      case "no_branch":
        return "このエージェントは、前に戻ることにも複製にも対応していません。";
      case "apart":
        return "プロジェクトの別のコピーで作業している会話は、まだ複製できません。";
      case "changed":
        return "その間にファイルが変更されました。何も変更していません。もう一度試してください。";
      default:
        return reason;
    }
  },
  activity: ([first = "", ...rest]) => (rest.length === 0 ? first : `${first}、ほか ${rest.length} 件の操作`),
  missed: (count) => `未完了 ${count} 件`,
  toolStatus: {
    pending: "待機中",
    in_progress: "実行中",
    completed: "完了",
    failed: "未完了",
    interrupted: "中断",
  },

  permissionFrom: (agent) => `サブエージェント「${agent}」が判断を待っています`,
  permissionMore: (count) => `ほか ${count} 件の確認があります`,
  asks: {
    run: "このコマンドを実行しますか?",
    change: (file: string) => `${file} を変更しますか?`,
    changeMany: (count: number) => `${files(count)}を変更しますか?`,
    create: (file: string) => `${file} を作成しますか?`,
    remove: (file?: string) => (file ? `${file} を削除しますか?` : "ファイルを削除しますか?"),
    move: (file?: string) => (file ? `${file} を移動しますか?` : "ファイルを移動しますか?"),
    read: (file?: string) => (file ? `${file} を読みますか?` : "これらのファイルを読みますか?"),
    web: "ウェブを見ますか?",
    use: (name: string) => `${name} を使いますか?`,
    other: "この操作を許可しますか?",
  },
  showAll: (lines: number) => `すべて表示 (${lines} 行)`,
  approvePlan: "このプランを承認しますか?",
  siteTitle: (site, access) =>
    access === "read"
      ? `エージェントに ${site} の閲覧を許可しますか?`
      : `エージェントに ${site} での操作を許可しますか?`,
  siteNote: {
    read: "エージェントには、このサイトのページが自分と同じように見えます。プレビューでサインインしていれば、アカウントの内容も含まれます。",
    act: "エージェントは、このサイトで代わりにクリックや入力ができます。パスワードとカード情報の入力は自分で行います。",
  },
  siteOnce: "この会話で 24 時間",
  siteAlways: "このサイトの閲覧を常に許可",
  allow: "許可",
  reject: "拒否",

  replies: "提案された返信",
  advised: "おすすめ",
  repliesKeys: "何も書いていないときに最初の回答を選ぶ",
  questionStep: (step, all) => `${step} / ${all}`,
  questionNext: "次へ",
  questionBack: "前の質問",
  questionTitle: "エージェントからの質問",
  openPage: "ページを開く",
  on: "オン",
  off: "オフ",
  /** How many choices the agent wants. */
  howMany: (least: number, most: number | null) =>
    most === null ? `${least} 個以上` : least === 0 ? `${most} 個まで` : `${least}～${most} 個`,
  compacted: "空きを作るため、会話を要約しました。",
  reply: "回答",
  skip: "スキップ",

  project: "プロジェクト",
  projectReading: "プロジェクトを読み込み中…",
  understand: "このプロジェクトを理解する",
  understandNamed: (name) => `${name} を理解する`,
  understandAgain: "このページを作り直す",
  projectWhy: "次の内容が 1 ページにまとまります:",
  projectGets: [
    "何のためのプロジェクトか、短い説明",
    "構成要素とそのつながりの図 (コードまでたどれます)",
    "使ったときに何が起こるかを順に示す例",
    "インストール、起動、テストのコマンド",
  ],
  projectEmpty: "このプロジェクトはまだ空です。ファイルができると、ここで内容を理解できるようになります。",
  projectExplaining: "このページは自動で埋まります。",
  projectStopped: "分析は途中で止まりました。",
  runIt: "ターミナルで開く",
  runNote: "このコマンドを Semper のターミナルに入力します。Enter で実行されます。",
  projectOutdated: "この分析のあとに、プロジェクトのフォルダーが変わりました。",
  projectFollow: "会話を見る",
  projectNoStart: "このプロジェクトにはコマンドが書かれていません。",
  projectExplainNote: (agent) => `${agent} が分析します。使用量に含まれます。`,
  projectRequest:
    "このプロジェクトを分析して「概要」ページを作成してください。内容は、何のためのプロジェクトか、アーキテクチャの図、使ったときに何が起こるかを順に示す例、テーブルにデータを保存している場合はその図、コマンドです。まず project_parts を使い、実行も変更もせずにコードを読んでから、project_explain を使ってください。これらのツールがない場合は、新しい会話を開くよう伝えてください。",
  enterBlock: "このブロックの中へ",
  enterBlockNote: "ダブルクリックでも入れます。Esc で出ます。",
  explainBlock: "中身を見る",
  explainBlockAgain: "図を作り直す",
  blockExplaining: "図は自動で表示されます。",
  blockRequest: (title: string, block: string) =>
    `「概要」ページのブロック「${title}」の内部を図にしてください。まず block: "${block}" を指定して project_parts を使い、実行も変更もせずにそのファイルを読んでから、同じ block で project_detail を使ってください。これらのツールがない場合は、新しい会話を開くよう伝えてください。`,
  projectBy: (agent, at) =>
    `${new Date(at).toLocaleDateString(locale, { day: "numeric", month: "long" })}に ${agent} が分析しました`,
  stale: "要確認",
  staleNote: "説明のあとに、これらの行が変更されました",
  projectFiles: (count, more) => `${files(count)}${more ? "以上" : ""}`,
  languagesOther: "その他",
  pulse: (count, last) => (count === 0 ? `最新のコミット: ${last}` : `30 日間で ${commits(count)}、最新: ${last}`),
  languageShare: (name, share) => `${name} ${share < 1 ? "< 1" : Math.round(share)}%`,
  licence: "ライセンス",
  licenceNone: "ライセンスなし",
  licenceNoneNote: "ライセンスが見つかりません。自分のコードでない場合は、再利用する前に作者に確認してください。",
  licenceRead: "このコードを再利用する前に、ライセンスを読んでください。",
  licenceWhat: {
    MIT: "要約: 元の著作権表示を残せば、改変や販売も含めて再利用できます。",
    ISC: "要約: 元の著作権表示を残せば、改変や販売も含めて再利用できます。",
    BSD: "要約: 元の著作権表示を残せば、改変や販売も含めて再利用できます。",
    Apache: "要約: 著作権などの表示を残し、変更点を明記すれば、改変や販売も含めて再利用できます。",
    MPL: "要約: 再利用できますが、配布する場合、変更した元のファイルは公開する必要があります。",
    AGPL: "要約: 改変版を配布またはオンラインで提供する場合、同じライセンスでコードを公開する必要があります。",
    LGPL: "要約: ライブラリとして使えます。改変して配布する場合は、変更点を公開する必要があります。",
    GPL: "要約: 改変版を配布する場合、同じライセンスでコードを公開する必要があります。",
    Unlicense: "要約: 条件はありません。",
  },
  projectMade: "つくり",
  projectExport: "このページをファイルに保存 (Semper を持っていない人に渡せます)",
  projectWorks: "動き方",
  projectKeeps: "保存するデータ",
  projectStart: "プロジェクトのコマンド",
  startIn: (folder) => `${folder} で:`,
  widen: "拡大",
  narrow: "縮小",
  filesChanged: (count) => `${files(count)}を変更`,
  blockUses: "依存先:",
  blockUsedBy: "依存元:",
  blockFiles: "ファイル:",
  linkTold: "エージェントの説明による",
  artifacts: "アーティファクト",
  allArtifacts: "プロジェクトのすべてのアーティファクト",
  noArtifacts: "まだ何もありません。エージェントにページ、文書、画像を頼んでみてください。",
  artifactKinds: { page: "ページ", text: "文書", image: "画像" },
  versions: "バージョン",
  version: (number) => `バージョン ${number}`,
  backToVersion: "このバージョンに戻す",
  exportAs: "書き出す",
  exportPdf: "PDF",
  exportPicture: "画像 (PNG)",
  exportFile: (format: string) => `${format} ファイル`,
  exporting: "書き出しています…",
  exported: (name: string) => `保存しました: ${name}`,
  pointAt: "エージェントに要素を示す",
  pointing: "変更したい部分をクリックしてください。Esc でキャンセルします。",
  pointedAt: (where: string) => `要素 \`${where}\`:`,
  pageFailed: "ページにエラーがあります:",
  fixWithAgent: "エージェントで修正",
  fixPage: "ページにエラーがあります。修正してください。",
  draftKept: "手動で加えた変更があります。",
  fullScreen: "全画面表示",
  openElsewhere: "Semper の外で開く",
  copyContent: "内容をコピー",
  olderVersion: "前のバージョン",
  newerVersion: "次のバージョン",
  whatChanged: "変更点",
  pageWidth: "ページの幅",
  pageWidths: { fit: "自動", phone: "スマートフォン", tablet: "タブレット", computer: "パソコン" },
  keepVisual: "保存",
  keepVisualHint: "プロジェクトのアーティファクトに加え、会話の横に開きます",
  noVisual: "このビジュアルは表示できません。",
  artifactTalkAbout: (title, id) => `アーティファクト「${title}」 (${id}) について: `,
  when: (at) =>
    new Date(at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  diagram: "図",
  diagramOpen: "開く",
  diagramLarger: "拡大 (Ctrl + ホイール)",
  diagramSmaller: "縮小 (Ctrl + ホイール)",
  diagramWhole: "全体を表示",
  diagramWholeNote: "図の全体を表示します。ドラッグで移動できます。",
  diagramHint: "ブロックをクリックすると、その役割とコードが表示されます。",
  diagramDeepHint:
    "ブロックをクリックすると、その役割とコードが表示されます。重なったブロックは、ダブルクリックで中に入れます。",
  diagramLost: "図の作成後に、これらの行が変更されました。ファイルを開くか、新しい図を頼んでください。",
  diagramNoCode: "このブロックは、このプロジェクトのコードの外にあります。",
  diagramPlanned: "まだコードになっていません",
  diagramNoneYet: "この部分はまだコードになっていないか、このプロジェクトのコードの外にあります。",
  diagramLinks: { main: "主な経路", side: "その他のつながり", wait: "人の対応待ち" },
  diagramTalk: "これについて話す",
  diagramChanged: (count) => `${count} 個のブロックを変更`,
  diagramStale: (count, steps) => `要確認の${steps ? "ステップ" : "ブロック"}: ${count} 個 (コードが変更されました)`,
  tablesHint: "テーブルをクリックすると、役割とコードが表示されます。線は ∞ から 1 へ向かいます。一方は複数の行、もう一方は 1 行だけです。",
  statesHint: "状態をクリックすると、意味とコードが表示されます。塗りつぶした点は始まり、輪の中の点は終わりです。",
  tableMore: (count) => `ほか ${count} 列`,
  exchangeStep: (number, title, from, to) =>
    from === to ? `${number}. ${title}、${from}` : `${number}. ${title}、${from} から ${to} へ`,
  exchangeHint: "ステップをクリックすると、その内容とコードが表示されます。",
  exchangeNoCode: "このステップは、このプロジェクトのコードの外にあります。",
  exchangeAnswer: "応答",
  exchangeAlways: "すべての場合",
  diagramTalkAbout: (block, diagram, source, steps) =>
    `図「${diagram}」の${steps ? "ステップ" : "ブロック"}「${block}」${source ? ` (${source.path}:${source.line}) ` : ""}について: `,
  andMore: (count) => `ほか ${count} 件`,

  changes: "変更",
  changesNote:
    "エージェント、そのコマンド、または自分がプロジェクトで変更したものすべてです。Git が無視するファイルと、10 MB を超えるファイルは含まれません。",
  changedBlocks: (count) => `図の ${count} 個のブロックに影響`,
  reviewed: "確認済み",
  reviewNote: "このファイルを確認済みにして、次のファイルを開きます。変更されると、再び確認が必要になります。",
  reviewedOf: (read, all) => `${read}/${all} 確認済み`,
  unchanged: (count) => `変更のない ${count} 行`,
  showLines: "表示する",
  undoPart: "この部分を元に戻す",
  undoneLines: "1 か所を元に戻しました。",
  folderGone: "この会話のフォルダーはもうありません。",
  noChanges: "変更されたファイルはありません。",
  changesUnknown: "フォルダーの状態はまだ不明です。メッセージを送るたびに記録されます。",
  since: "起点",
  sinceWhat: { start: "最初から", message: "最後のメッセージ以降" },
  changeKind: { added: "新規", deleted: "削除" },
  undo: { added: "このファイルを削除", modified: "元に戻す", deleted: "このファイルを復元" },
  undoAll: "すべて元に戻す",
  undoAllConfirm: (files) => (files > 1 ? `${files} 個のファイルを元に戻す` : "このファイルを元に戻す"),
  undoLocked: "エージェントの作業が終わると実行できます",
  undone: (count) => `${files(count)}を元に戻しました。`,
  redo: "変更を再適用",
  restoreProblem: (reason) =>
    ({
      busy: "このフォルダーでエージェントが作業中です。終わるまでお待ちください。",
      changed: "ファイルの 1 つが変更されました。一覧を更新したので、確認してからもう一度試してください。",
    })[reason] ?? reason,
  binary: "このファイルはテキストではありません。",
  tooLong: "変更された行が多すぎて、ここには表示できません。",
  onlyLineEnds: "変更されたのは改行コードだけです。",
  otherEdits: "エージェントによるその他の編集",
  otherEditsNote:
    "プロジェクトの外にあるか、Git が無視するファイルのため、Semper では元に戻せません。すでに元の状態に戻っているものも表示されます。",

  terminal: "ターミナル",
  newTerminal: "新しいターミナル",
  endTerminal: "このターミナルを終了",
  findInTerminal: "ターミナル内を検索",
  hide: "非表示",
  noTerminal: "この会話で開いているターミナルはありません。",
  quote: "メッセージに引用",

  preview: "プレビュー",
  address: "アドレス",
  back: "前のページ",
  reload: "再読み込み",
  openOutside: "ブラウザーで開く",
  startServer: "起動",
  startingServer: "起動中…",
  stopServer: "停止",
  serverRuns: "ローカルサーバー実行中",
  logs: "ログ",
  loading: "読み込み中…",
  previewHint: "サーバーを起動するか、サイトのアドレスを入力してください。",
  previewEmpty: "サイトのアドレスを入力するか、エージェントに頼んでプロジェクトをプレビューで起動してください。",
  blockedPage: (url) => `ここでは開きません: ${url}`,
  newTab: "新しいタブ",
  closeTab: "タブを閉じる",
  agentTab: "エージェントがこのタブで作業中です",
  siteAccess: {
    none: "エージェントはこのサイトを閲覧できません",
    read: "エージェントはこのサイトを閲覧できます",
    act: "エージェントはこのサイトを閲覧し、操作できます",
  },
  takeBack: "取り消す",
  clearCookies: "すべてサインアウト",
  clearCookiesNote: "プレビューで開いたすべてのサイトの Cookie とデータを消去します",
  previewProblem: (reason) =>
    reason === "changed"
      ? "このサーバーのコマンドが変更されました。起動する前に、もう一度確認してください。"
      : reason.includes("only opens web pages") || reason.includes("invalid")
        ? "サイトのアドレスではありません。"
        : reason.includes("too many tabs")
          ? "開いているタブが多すぎます。1 つ閉じてください。"
          : reason,

  files: "ファイル",
  openFile: "開く",
  showTree: "フォルダーを表示",
  treeRight: "フォルダーを右側に置く",
  showIgnored: "Git が無視するファイル",
  wrapLines: "長い行を折り返す",
  foldAll: "すべてのフォルダーを閉じる",
  copyPath: "パスをコピー",
  seeLook: "プレビュー",
  searchFile: "ファイルを検索",
  reveal: "エクスプローラーで表示",
  openWith: (editor) => `${editor} で開く`,
  edit: "編集",
  save: "保存",
  discardEdit: "破棄",
  discardTitle: "変更を破棄しますか?",
  discardText: (file) => `${file} に書いた内容は失われます。`,
  unsavedEdits: "未保存",
  locked: {
    outside: "このファイルは会話のフォルダーの中にありません。",
    format: "このファイルは UTF-8 ではないか、複数の改行コードが混在しています。ここで保存すると壊れるおそれがあります。",
  },
  fileChanged: "編集中にこのファイルが変更されました。自分のバージョンを保存した場合の、ディスク上のファイルとの違いを表示しています。",
  fileGone: "このファイルはディスク上にもうありません。自分のバージョンはここに残っています。",
  keepMine: "自分のバージョンを残す",
  takeTheirs: "ディスクのバージョンを使う",
  notSaved: (reason) => `ファイルを保存できませんでした: ${reason}`,
  editorPhrases: {
    Find: "検索",
    Replace: "置換",
    next: "次へ",
    previous: "前へ",
    all: "すべて",
    "match case": "大文字と小文字を区別",
    regexp: "正規表現",
    "by word": "単語単位",
    replace: "置換",
    "replace all": "すべて置換",
    close: "閉じる",
  },
  comment: "エージェントへのコメント",
  commentLine: (line) => `${line} 行目にコメント`,
  addComment: "メッセージに追加",
  commented: (path, line, removed, code, comment) =>
    `\`${path}\` の ${line} 行目${removed ? " (削除済み)" : ""}:\n${code}\n${comment}`,
  notText: "このファイルは大きすぎるか、テキストではありません。",
  notPlayed: "このファイルは再生できないか、一部しか再生できません。",
  openPlayer: "いつものプレーヤーで開く",
  unreadable: (path) => `${path} を読み込めません。`,
  newFile: "新規",
  close: "閉じる",
  copy: "コピー",
  copied: "コピーしました",
  fullDate: (at) => new Date(at).toLocaleString(locale, { dateStyle: "full", timeStyle: "short" }),
  seeCode: "コードを表示",
  seeDrawing: "図を表示",
  footnotes: "脚注",
  footnoteBack: "本文に戻る",
  framed: {
    note: "メモ",
    tip: "ヒント",
    important: "重要",
    warning: "注意",
    caution: "危険",
  },

  handoverTitle: "別のエージェントで続ける",
  handoverText:
    "新しいエージェントは、この会話のテキストと実行済みの操作の一覧を受け取り、同じフォルダーで続けます。これらはすべて、そのモデルの提供元に送信されます。最初は、そのエージェント自身のモードで始まります。モードはメッセージ欄の下に表示されます。",
  handoverGo: "続ける",
  handoverOffer: "別のエージェントで続ける…",
  handoverProblem: (reason) =>
    reason === "busy" ? "エージェントまたはコマンドがまだ動作中です。終わるのを待つか、停止してください。" : reason,
  goOn: "中断したところから続けてください。",

  endedWhy: {
    max_tokens: "回答が最大の長さに達しました。続きを読むには「続けて」と入力してください。",
    max_turn_requests: "エージェントがステップ数の上限に達しました。再開するには「続けて」と入力してください。",
    refusal: "モデルがこのメッセージへの回答を拒否しました。",
    cancelled: "エージェントが途中で停止しました。",
  },
  tooManyFiles: "ファイルが多すぎます。",
  /** The same. */
  noGit: "Gitが必要です。git-scm.comから無料で入手し、Semperを再起動してください。",
  notice: (code, text) => {
    switch (code) {
      case "stopped":
        return "停止しました。エージェントとそのコマンドはすべて終了しています。次のメッセージを送ると会話が再開します。";
      case "context_lost":
        return "エージェントがこの会話の記録を見つけられなかったため、これまでのやり取りのテキストをもとに再開します。";
      case "copy_again":
        return `この会話のコピーとそのブランチがなくなっていたため、Semper が ${text} から作り直しました。コミットされていなかった内容は戻せませんでした。`;
      case "one_folder":
        return "このエージェントは 1 つのフォルダーでしか作業できません。プロジェクトのほかのフォルダーは渡されません。";
      case "servers_missing":
        return `動作しないため、エージェントに渡されなかったサーバー: ${text}。[設定] の [ツール] ページで試してください。`;
      case "mode":
        return `エージェントがモード「${text}」に切り替わりました。`;
      case "work":
        return `このコマンドを停止できませんでした: ${text}`;
      case "setting":
        return `この設定は適用されませんでした: ${text}`;
      case "untracked":
        return `このフォルダーの変更は、追跡することも元に戻すこともできません: ${text}`;
      case "restored_lines":
        return `一部を元に戻しました: ${text}`;
      case "restored":
      case "redone": {
        const names = text.split("\n");
        const what = names.length <= 3 ? names.join("、") : files(names.length);
        return code === "redone" ? `変更を再適用しました: ${what}` : `元に戻しました: ${what}`;
      }
      case "ended":
        return `エージェントが中断されました (${text})。`;
      case "quota":
        return `アカウントの利用上限に達しました: ${text}`;
      case "handover":
        return `ここからは ${text} が引き継ぎます。次のメッセージと一緒に、これまでのやり取りのテキストを受け取ります。`;
      case "signed_out":
        return `エージェントにサインインしてから、メッセージをもう一度送ってください。${text && `\n${text}`}`;
      case "compacted":
        return "空きを作るため、会話を要約しました。";
      case "not_compacted":
        return `エージェントは会話を要約できませんでした。${text && `\n${text}`}`;
      case "failed":
        return `エージェントは続行できませんでした: ${text}`;
      default:
        return text;
    }
  },
};
