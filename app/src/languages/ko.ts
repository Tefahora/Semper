import type { Texts } from "../strings";
import { ago, region } from "./region";

const locale = region("ko");
const commits = (count: number) =>
  `커밋 ${count.toLocaleString(locale)}개`;
/** The day only when it is not today or tonight. */
const at = (date: Date) => {
  const near = date.getTime() - Date.now() < 20 * 60 * 60 * 1000;
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const day = date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  return `${near ? "" : `${day} `}${time}에`;
};
const files = (count: number) => `파일 ${count.toLocaleString(locale)}개`;

export const ko: Texts = {
  newConversation: "새 대화",
  newInFolder: (folder) => `${folder}에서 새 대화`,
  newLoose: "프로젝트 없이 새 대화",
  noProject: "프로젝트 없음",
  noProjectNote: "가볍게 대화할 때 좋아요. 나중에 프로젝트로 만들 수 있어요.",
  makeProject: "프로젝트로 만들기",
  makeProjectNote: "폴더와 대화는 그대로 유지돼요.",
  projects: "프로젝트",
  showMore: (count) => `${count}개 더 보기`,
  showLess: "간단히 보기",
  asksQuestion: "에이전트가 질문했어요",
  seeChanges: "변경 사항 보기",
  withValue: (name, value) => `${name}: ${value}`,
  archives: "보관함",
  archivesNote: "보관한 대화예요. 열어 보거나, 목록으로 되돌리거나, 삭제할 수 있어요.",
  archivesEmpty: "보관한 대화가 없어요. 대화를 보관하려면 대화 메뉴에서 “보관”을 선택하세요.",
  usage: "사용량",
  usageTitle: "에이전트 사용량",
  spentToday: "오늘",
  usageNone: "아직 수치가 없어요. 에이전트가 작업하면서 알려 주면 표시돼요.",
  usageAgain: "새 기간이 시작됐어요. 에이전트가 작업하면 수치가 표시돼요.",
  usageTold: (name, ago) => `${name} 제공, ${ago}`,
  usageCost: (name) => `${name} 에이전트가 알려 준 금액으로, 여기서 한 작업만 포함돼요. 정확한 금액은 계정 청구서를 확인하세요.`,
  usageCosts: "에이전트들이 알려 준 금액으로, 여기서 한 작업만 포함돼요. 정확한 금액은 계정 청구서를 확인하세요.",
  usageOthers: (count) => `+ ${count}개 더`,
  usageAccount: "내 계정 보기",
  usageShow: "표시",
  usageShown: { today: "오늘 사용했을 때", always: "항상", never: "안 함" },
  library: "라이브러리",
  libraryNote: "모든 프로젝트에서 에이전트가 만든 페이지, 문서, 이미지예요.",
  libraryEmpty: "아직 아무것도 없어요. 에이전트에게 페이지, 문서, 이미지를 요청하면 여기에 모여요.",
  everyKind: "전체",
  panelButtons: "패널",
  /** In a narrow list: the unit is enough. */
  short: (time) => {
    const minutes = Math.floor(time / 60_000);
    if (minutes < 1) return "방금";
    if (minutes < 60) return `${minutes}분`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}시간`;
    return `${Math.floor(minutes / 60 / 24)}일`;
  },
  conversations: "대화",
  chooseFolder: "폴더 선택",
  home: "홈",
  homeTitle: "무엇을 할까요?",
  welcomeTitle: "Semper에 오신 것을 환영해요",
  welcomeNote: "코딩 에이전트를 한곳에서. 각각 만든 곳이 다른 프로그램이고, 계정도 따로 있어요.",
  welcomeStart: "무엇부터 시작할까요?",
  welcomeAgent: "어떤 에이전트를 연결할까요?",
  welcomeInstall: "이제 설치하세요.",
  connectAgent: "연결",
  everyAgent: "모든 에이전트 보기",
  welcomeNode: "먼저 Node.js가 필요해요. 에이전트가 사용해요.",
  install: "설치",
  installNote: "‘설치’를 누르면 이 명령이 여기 터미널에서 실행돼요. 무언가 물어보면 거기에서 답하세요. 끝나면 Semper가 알아서 확인해요.",
  signInOnce: "설치됐어요. 터미널에서 한 번 로그인하세요.",
  installedElsewhere: "다른 곳에 이미 설치했나요?",
  homeAsking: "응답 필요",
  homeNow: "지금",
  homeCalm: "모두 읽었어요. 기다리는 항목이 없어요.",
  homeWaits: (n) => `응답을 기다리는 에이전트 ${n}개`,
  homeWorks: (n) => `작업 중인 에이전트 ${n}개`,
  homeToRead: (n) => `읽지 않은 답변 ${n}개`,
  markAllRead: "모두 읽음으로 표시",
  draftOf: (words) => `초안: ${words}`,
  homeProjects: "이어서 하기",
  compareWith: (name) => `${name}와(과) 비교`,
  compareSee: "비교 보기",
  compareNote: "에이전트가 아무것도 바꾸지 않고 두 프로젝트를 읽어요. 사용량에 포함돼요.",
  compareNamed: (mine, theirs) => `${mine} 및 ${theirs}`,
  compareRequest: (mine, theirs) =>
    `이 대화의 프로젝트 “${mine}”을(를) “${theirs}”와(과) 비교해 주세요. 아무것도 실행하거나 바꾸지 말고 둘 다 읽어 주세요. 공통점, 진짜 차이점, 그리고 무엇보다 “${theirs}”에서 “${mine}”(으)로 가져올 가치가 있는 것과 그 위치를 알려 주세요. 파일과 줄을 밝히고, 각 경로는 프로젝트 이름으로 시작해 주세요. 가져올 만한 것이 없으면 그렇다고 말해 주세요.`,
  projectHere: "이 대화의 프로젝트",
  filesOfOther: (name) => `이 대화가 아닌 ${name}의 파일이에요.`,
  filesBack: (name) => `${name}(으)로 돌아가기`,
  projectChoice: "프로젝트",
  starting: "준비 중…",
  ago: (at) => (Date.now() - at < 60_000 ? "방금" : ago(locale, at)),
  lasting: (minutes) =>
    minutes < 1 ? "방금" : minutes < 60 ? `${minutes}분` : `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`,
  stepsDone: (done, all) => `${done}/${all}`,
  fileCount: files,
  addProject: "프로젝트 추가",
  fromFolder: "프로젝트 열기",
  fromFolderNote: "PC에 이미 있는 폴더예요.",
  fromAddress: "프로젝트 다운로드",
  fromAddressNote: "GitHub 등의 주소에서 가져와요.",
  newProject: "프로젝트 만들기",
  newProjectNote: "새 폴더를 에이전트와 함께 채워 가요.",
  justTalk: "대화만 하기",
  justTalkNote: "프로젝트 없이 시작해요. 나중에 만들 수 있어요.",
  projectAddress: "프로젝트 주소",
  projectName: "프로젝트 이름",
  createProject: "프로젝트 만들기",
  putIn: "저장 위치",
  change: "변경",
  stepBack: "뒤로",
  download: "다운로드",
  downloading: "다운로드 중…",
  stopDownload: "중지",
  whereToWork: "작업 위치",
  inFolder: "폴더에서",
  inFolderNote: "변경 사항이 프로젝트에 바로 적용돼요.",
  inCopy: "별도 사본에서",
  noGitNote: "이 폴더에는 아직 Git 기록이 없어서 브랜치와 별도 사본을 쓸 수 없어요.",
  branch: "프로젝트 브랜치",
  findBranch: "브랜치 검색 또는 만들기",
  copyBranch: "브랜치 이름 복사",
  newBranch: (name) => `${name} 브랜치 만들기`,
  branchElsewhere: "이 브랜치는 별도 사본 등 다른 폴더에서 이미 열려 있어요.",
  newBranchFrom: (from) => `${from}에서 시작하고, 진행 중인 변경 사항도 가져가요`,
  copyFrom: "사본의 시작 브랜치",
  folderWhere: (branch, folder) => `프로젝트 폴더, ${branch} 브랜치\n${folder}`,
  branchMoved: (was, now) => `이 대화는 ${was} 브랜치에서 작업했어요. 지금 프로젝트는 ${now} 브랜치에 있어요.`,
  backToBranch: (was) => `${was} 브랜치로 돌아가기`,
  switchProblem: (name, reason) => {
    if (reason === "busy") return "에이전트가 이 프로젝트에서 작업 중이에요. 작업이 끝나면 브랜치를 바꿀 수 있어요.";
    if (reason === "changes")
      return `커밋하지 않은 변경 사항이 있어 ${name} 브랜치로 전환할 수 없어요. 바뀐 것은 없어요. 커밋한 뒤 다시 시도하세요.`;
    if (reason === "exists") return `${name} 브랜치가 여기나 온라인에 이미 있어요.`;
    if (reason === "bad_name")
      return `Git에서는 ${name}을(를) 브랜치 이름으로 쓸 수 없어요. 글자, 숫자, 하이픈으로 해 보세요.`;
    if (reason === "untrusted") return "아직 신뢰하지 않은 폴더예요.";
    return `${name} 브랜치로 전환하지 못했어요: ${reason}`;
  },
  projectProblem: (reason) => {
    if (reason === "bad_address")
      return "저장소 주소가 아니에요. 예: https://github.com/author/project";
    if (reason === "in_use") return "다른 프로그램이 이 저장소를 사용 중이에요. 프로그램을 닫고 다시 시도하세요.";
    if (reason === "exists") return "그 위치에 같은 이름의 폴더가 이미 있어요.";
    if (reason === "bad_name") return "Windows에서 사용할 수 없는 폴더 이름이에요.";
    if (reason === "too_long") return "다운로드가 너무 오래 걸려서 중지했어요.";
    if (/not found|could not read Username|terminal prompts disabled|Authentication|Could not read from remote/i.test(reason))
      return "저장소가 없거나 접근 권한이 없어요.";
    if (/Could not resolve host|Failed to connect|timed out/i.test(reason))
      return "사이트가 응답하지 않아요. 인터넷 연결을 확인하세요.";
    return `프로젝트를 추가하지 못했어요: ${reason}`;
  },
  noAgent: "먼저 에이전트를 연결하세요.",

  search: "검색",
  find: "검색",
  findHint: "대화, 파일, 명령…",
  findGroups: {
    conversations: "대화",
    files: "파일",
    commands: "명령",
    projects: "새 대화를 시작할 프로젝트",
    said: "메시지 내용",
  },
  showPanel: (panel: string) => `표시: ${panel}`,
  hidePanel: (panel: string) => `숨기기: ${panel}`,
  settingsPage: (page: string) => `설정: ${page}`,
  shrinkWindow: "최소화",
  enlargeWindow: "최대화",
  restoreWindow: "이전 크기로 복원",
  closeWindow: "창 닫기",
  nothingFound: "일치하는 항목이 없어요.",
  actions: "작업",
  rename: "이름 바꾸기",
  pin: "고정",
  unpin: "고정 해제",
  pinned: "고정됨",
  dropToPin: "여기에 놓아 고정",
  arrangeList: "목록 정리",
  listBy: "그룹화",
  listGroupings: { project: "프로젝트별", date: "날짜별", none: "그룹 없음" },
  listSort: "정렬",
  projectOptions: "프로젝트 옵션",
  elsewhere: "에이전트의 대화 이어서 하기…",
  elsewhereIn: (project: string) => `Semper 밖에서 한 대화, ${project}`,
  elsewhereNote: "이 프로젝트에서 Semper 밖에서 에이전트와 나눈 대화예요. 클릭하면 여기에서 이어서 할 수 있어요.",
  elsewhereTaking: "대화를 가져오는 중…",
  elsewhereLooking: "에이전트가 찾고 있어요…",
  /** Agents that do not tell. */
  elsewhereSilent: (names: string[]) =>
    names.length === 1 ? `${new Intl.ListFormat(locale).format(names)} 에이전트는 대화 목록을 알려 주지 않아요.` : `${new Intl.ListFormat(locale).format(names)} 에이전트는 대화 목록을 알려 주지 않아요.`,
  projectColour: "프로젝트 색상",
  projectColours: ["파랑", "주황", "초록", "분홍", "노랑", "청록", "빨강", "연두", "남색", "하늘색"],
  listSorts: { recent: "최신순", name: "이름순" },
  ages: {
    today: "오늘",
    yesterday: "어제",
    week: "지난 7일",
    month: "지난 30일",
    older: "이전",
  },
  group: "그룹…",
  groupTitle: "그룹에 넣기",
  newGroup: "새 그룹 이름",
  createGroup: "그룹 만들기",
  ungroup: "그룹에서 제거",
  archive: "보관",
  unarchive: "보관 해제",
  archiveChildren: "여기에서 연 대화 보관…",
  archiveTitle: "이 대화들을 보관할까요?",
  archiveText: "보관함에서 다시 볼 수 있어요.",
  archiveWorking: "아직 작업 중이에요. 보관하면 중지돼요.",
  archiveFate: {
    none: "별도 사본이 없어요. 파일은 바뀌지 않아요.",
    over: "모두 프로젝트에 들어 있어요. 사본은 삭제돼요.",
    branch: "프로젝트에 없는 커밋이 있어요. 사본은 삭제되고 브랜치는 남아요.",
    kept: "Git에 저장되지 않은 작업이 있어요. 사본은 디스크에 남아요.",
    unknown: "사본의 상태를 확인하지 못했어요. Git에 저장되지 않은 작업이 있으면 사본은 남아요.",
  },
  delete: "삭제",
  apartMaking: "사본 만드는 중…",
  apartNote: (starts) => {
    const copied = starts.filter(({ branch }) => branch);
    const real = starts.filter(({ branch }) => !branch).map(({ name }) => name);
    const from =
      starts.length === 1
        ? `사본은 ${copied[0]?.branch} 브랜치의 마지막 커밋에서 시작하며,`
        : `각 폴더는 마지막 커밋에서 시작하며(${copied.map(({ name, branch }) => `${name}: ${branch}`).join(", ")}),`;
    return [
      "원래 폴더는 건드리지 않고, 별도 Git 브랜치를 쓰는 프로젝트 사본에서 작업해요.",
      from,
      "커밋하지 않은 변경 사항은 포함되지 않아요.",
      real.length > 0 && `Git 커밋이 없으면 사본을 만들 수 없어서, 에이전트가 다음 폴더에서 직접 작업해요: ${real.join(", ")}.`,
    ]
      .filter(Boolean)
      .join(" ");
  },
  notCopied: (folder) => `사본 아님: 에이전트가 이 폴더에서 직접 작업해요\n${folder}`,
  apartWhere: (branch, folder) => `별도 사본, ${branch} 브랜치\n${folder}`,
  unsavedWork: ({ files, commits }) =>
    [
      files > 0 && `변경된 파일 ${files}개가 Git에 커밋되지 않았어요.`,
      commits && "어느 브랜치에도 없는 커밋이 있을 수 있어요.",
    ]
      .filter(Boolean)
      .join(" ") + " 별도 사본을 삭제하면 이 작업도 사라져요.",
  copyUnknown: "별도 사본의 상태를 확인하지 못했어요. 사본에 있는 작업이 사라질 수 있어요.",
  merge: "프로젝트에 병합",
  merging: "진행 중…",
  mergeReading: "프로젝트와 비교하는 중…",
  mergeText: (commits, count, into) =>
    `프로젝트의 ${into} 브랜치에 커밋 ${commits}개를 추가해요. ${
      count === 0 ? "변경되는 파일은 없어요." : `${files(count)}가 변경돼요.`
    }`,
  mergeStarted: (from, into) =>
    `사본은 ${from} 브랜치에서 시작했고 프로젝트는 ${into} 브랜치에 있어요. ${from} 브랜치의 커밋도 함께 추가돼요.`,
  mergeNothing: (into) => `프로젝트의 ${into} 브랜치에 추가할 새 커밋이 없어요.`,
  mergeNothingAnywhere: "프로젝트에 추가할 새 커밋이 없어요.",
  mergeTogether: "모든 폴더를 한꺼번에 병합해요. 하나라도 실패하면 나머지도 원래대로 돌아가요.",
  mergeStuck: "모든 폴더를 한꺼번에 병합해요. 먼저 막힌 문제를 해결하세요.",
  mergeUncommitted: (files) => `변경된 파일 ${files}개는 커밋되지 않아서 병합되지 않아요.`,
  mergeConflicts: (into) =>
    `이 파일들은 사본과 ${into} 브랜치 양쪽에서 변경됐어요. 아직 아무것도 수정하지 않았어요. 에이전트가 사본에서 충돌을 해결할 수 있어요.`,
  mergeBlocked:
    "프로젝트의 이 파일들에 커밋하지 않은 변경 사항이 있어요. 잃어버리지 않도록 먼저 커밋하거나 되돌리세요.",
  mergeMoved: "프로젝트나 사본이 방금 변경됐어요. 새로 비교한 결과예요.",
  merged: (into) => `완료했어요. 작업이 프로젝트의 ${into} 브랜치에 병합됐어요.`,
  mergeOver: "모두 프로젝트에 들어 있어요. 보관하면 이 대화는 정리되고 사본은 삭제돼요. 대화는 보관함에서 다시 볼 수 있어요.",
  askAgent: "에이전트에게 보낼 요청 작성",
  askCommit: "작업한 내용을 커밋해 주세요.",
  askCommits: "변경한 폴더마다 작업한 내용을 커밋해 주세요.",
  askConflicts: (into, folder) =>
    `${folder ? `${folder} 폴더에서 ` : ""}${into} 브랜치를 지금 이 사본의 브랜치에 병합하고, 양쪽 작업을 모두 살려서 충돌을 해결해 주세요. 그런 다음 커밋해 주세요.`,
  deleteAll: "이 작업까지 삭제",
  deleteTitle: "이 대화를 삭제할까요?",
  deleteText: (title, both) =>
    both
      ? `“${title}” 대화가 Semper와 에이전트에서 모두 영구적으로 삭제돼요. 파일은 바뀌지 않아요.`
      : `“${title}” 대화가 Semper에서 영구적으로 삭제돼요. 파일은 바뀌지 않아요. 이 에이전트는 삭제를 지원하지 않아 대화 내용이 에이전트에 남아요.`,
  deleteLoose: (folder) => `에이전트가 만든 파일이 있다면 ${folder}에 그대로 남아요.`,
  deleteAsides: (count) => `별도 질문 ${count}개도 함께 삭제돼요.`,
  askApart: "별도 질문",
  quoteWords: "인용",
  newAside: "새 질문",
  asideNote:
    "대화를 방해하지 않고 질문할 수 있어요. 에이전트는 대화 내용을 알고 있어요.",
  asideHint: "질문을 입력하세요",
  takeAside: "대화에 추가",
  fromAside: (question, answer) =>
    `별도 질문에서 알게 된 내용이에요.\n\n질문: ${question}\n\n답변: ${answer}`,
  family: (asides, copies) =>
    [asides > 0 && `질문 ${asides}개`, copies > 0 && `사본 ${copies}개`].filter(Boolean).join(", "),
  signal: {
    asking: "에이전트가 결정을 기다리고 있어요",
    running: "에이전트가 작업 중이에요",
    unread: "완료됨, 아직 읽지 않음",
  },
  news: {
    asking: "에이전트가 결정을 기다리고 있어요.",
    finished: "에이전트가 작업을 마쳤어요.",
    failed: "에이전트가 중단됐어요.",
  },

  panels: {
    conversations: "대화",
    project: "이해하기",
    files: "파일",
    changes: "변경 사항",
    preview: "미리보기",
    artifacts: "아티팩트",
    diagram: "다이어그램",
    aside: "별도 질문",
    terminal: "터미널",
    beside: "옆에 연 대화",
  },
  conversation: "대화",
  moveTo: {
    left: "왼쪽",
    right: "오른쪽",
    bottom: "대화 아래",
    float: "위에 띄우기",
    window: "별도 창",
  },
  panelHint: "마우스 오른쪽 버튼으로 위치 선택",
  /** Read aloud by screen readers. */
  said: {
    open: (panel: string) => `${panel}: 열림`,
    close: (panel: string) => `${panel}: 닫힘`,
    maximize: (panel: string) => `${panel}: 확대됨`,
    restore: (panel: string) => `${panel}: 원래 크기로 돌아옴`,
    float: (panel: string) => `${panel}: 위에 띄움`,
    dock: (panel: string) => `${panel}: 제자리로 돌아옴`,
    popout: (panel: string) => `${panel}: 별도 창에서 열림`,
  },
  nothingHere: "아직 표시할 내용이 없어요.",
  zoom: "화면 크기",
  zoomLabel: "전체 화면",
  zoomNote: "글자뿐 아니라 Semper 전체를 확대하거나 축소해요. Ctrl과 마우스 휠로도 할 수 있어요.",
  widthLabel: "대화 너비",
  widthNote: "대화 글의 최대 너비예요. 작은 창에서는 셋 다 같아요.",
  widths: { narrow: "좁게", medium: "보통", wide: "넓게" },
  zoomIn: "화면 확대",
  zoomOut: "화면 축소",
  zoomUsual: "기본 화면 크기",
  zoomReset: "초기화",
  panelPlaces: "패널",
  panelPlacesLabel: "패널 위치",
  panelPlacesNote: "패널 이름을 끌어서 원하는 곳에 놓으세요. 그 위치가 유지돼요.",
  resetLayout: "처음 배치로 되돌리기",
  waiting: (count) => `에이전트 ${count}개가 응답을 기다리고 있어요`,
  shortcuts: "키보드 단축키",
  escape: "Esc",
  backquote: "`",
  control: "Ctrl",
  shift: "Shift",
  keyGroups: { talks: "대화", agent: "에이전트", panels: "패널", display: "화면 및 설정" },
  keysNote: "단축키를 클릭한 다음 원하는 키를 누르세요. Backspace를 누르면 제거되고, Esc를 누르면 취소돼요.",
  keysPress: "키를 누르세요…",
  keysNone: "없음",
  keysUsual: "기본값으로 되돌리기",
  keysReset: "모두 기본값으로 되돌리기",
  keysTaken: (label) => `“${label}”에서 쓰던 키라서, 그쪽 단축키는 없어졌어요.`,
  keysKept: (keys) => `${keys} 키는 Windows나 글자 입력에 이미 쓰여요. 다른 키를 선택하세요.`,
  findHere: "대화에서 찾기",
  foundAt: (at, all) => (all === 0 ? "결과 없음" : `${at}/${all}`),
  foundBefore: "이전 결과",
  foundAfter: "다음 결과",
  nextWaiting: "응답을 기다리는 다음 대화",
  nextConversation: "다음 대화",
  previousConversation: "이전 대화",
  chooseMode: "모드 선택",
  chooseModel: "모델 선택",
  chooseEffort: "추론 강도 선택",

  plan: "계획",
  planDone: "완료",
  context: (used, size) => `${used.toLocaleString(locale)}/${size.toLocaleString(locale)} 토큰`,
  contextTitle: "대화의 남은 공간과 한도",
  memory: "대화 공간",
  cost: "대화 비용",
  price: ({ amount, currency }) =>
    amount < 0.01
      ? `< ${(0.01).toLocaleString(locale, { style: "currency", currency })}`
      : amount.toLocaleString(locale, { style: "currency", currency }),
  limits: "구독 한도",
  tight: (percent) =>
    percent === null || percent >= 100 ? "한도 도달" : `한도의 ${Math.round(percent)}%`,
  period: { PT5H: "5시간 기준", P7D: "7일 기준" },
  resets: (date) => `${at(date)} 초기화`,

  settings: "설정",
  settingsPages: {
    general: "일반",
    appearance: "모양",
    keys: "단축키",
    memory: "메모리",
    skills: "스킬",
    tools: "도구",
    agents: "에이전트",
    security: "권한",
  },
  forAgents: "내 에이전트",
  interfaceLanguage: "인터페이스 언어",
  interfaceLanguageNote: "Semper에만 적용돼요. 에이전트의 언어는 그대로예요.",
  talks: "대화",
  viewShown: "에이전트 작업 보기 방식",
  sendWith: "메시지 보내기 키",
  sendKeys: { enter: "Enter", ctrl: "Ctrl+Enter" },
  sendNotes: { enter: "Shift+Enter를 누르면 줄이 바뀌어요.", ctrl: "Enter를 누르면 줄이 바뀌어요." },
  computer: "컴퓨터",
  shell: "터미널 프로그램",
  shellNote: "직접 여는 터미널에 적용돼요. 에이전트는 자체 터미널을 써요.",
  shellAuto: (name) => (name ? `자동(${name})` : "자동"),
  commandPrompt: "명령 프롬프트",
  systemLanguage: "Windows와 동일",
  memoryNote:
    "에이전트가 다음 대화에서도 기억하는 내용이에요. 에이전트가 제안하고, 저장할지는 직접 결정해요. 필요한 노트는 모델 제공업체로 전송되니, 비밀번호나 키는 적지 마세요.",
  searchNotes: "메모리 검색",
  newNote: "새 노트",
  noNotes: "아직 아무것도 없어요. 노트를 작성하거나 에이전트에게 “…라고 기억해 줘”라고 말해 보세요.",
  noNoteFound: "이 단어가 들어 있는 노트가 없어요.",
  noteTitle: "핵심을 한 줄로",
  noteText: "자세한 내용과 이유",
  noteScope: "적용 대상",
  everyProject: "모든 프로젝트",
  deleteNote: "삭제",
  deleteNoteConfirm: "영구 삭제",
  whoRemembers: "메모리를 사용하는 에이전트",
  childTitle: "에이전트가 다른 대화를 열려고 해요",
  childName: "제목",
  childBrief: "맡길 내용",
  childNote: (apart) =>
    `따로 진행되고, 결과는 여기로 돌아와요. ${apart ? "사본은 마지막 커밋에서 시작해요. 아직 커밋하지 않은 내용은 들어가지 않아요." : "두 에이전트가 같은 파일에서 작업하게 돼요."}`,
  byAgent: "다른 대화의 에이전트가 쓴 메시지",
  byAgentOf: (title) => `‘${title}’의 에이전트가 쓴 메시지`,
  childOpen: "열기",
  childHere: "여기서 하기",
  childOpened: "여기서 연 대화",
  childReport: "답변",
  childCut: "끝나기 전에 중단됨",
  childSilent: "에이전트가 아무 말도 하지 않았어요.",
  childGone: "삭제된 대화",
  childFrom: (title) => `‘${title}’에서 연 대화`,
  childrenOf: (title) => `‘${title}’에서 연 대화`,
  letterTitle: "에이전트가 다른 대화에 메시지를 보내려고 해요",
  letterTo: "받는 대화",
  letterChoose: "대화 선택",
  letterText: "메시지",
  letterNamed: (name) => `에이전트가 지정한 이름: ‘${name}’`,
  letterNote: (agent) =>
    `${agent}에게 이 메시지가 전달되고, 답변은 여기로 돌아와요. 이후 여기에 글을 쓰기 전까지 최대 3개의 메시지를 다시 묻지 않고 주고받을 수 있어요.`,
  letterSent: "메시지 보냄",
  keepTitle: "에이전트가 이 내용을 기억하려고 해요",
  keepNote: "저장하기 전에 고칠 수 있어요. 저장하면 모든 에이전트가 사용할 수 있어요.",
  keep: "저장",
  replaces: "대체할 노트:",
  noteProblem: (reason) => {
    switch (reason) {
      case "note_exists":
        return "같은 제목의 노트가 이미 있어요. 제목을 바꾸거나 기존 노트를 수정하세요.";
      case "note_empty":
        return "제목과 내용을 모두 입력하세요.";
      case "note_long":
        return "노트가 너무 길어요. 한 가지 내용만 남기거나 여러 노트로 나누세요.";
      default:
        return reason;
    }
  },
  skillsNote:
    "스킬은 특정 작업을 위한 지침이에요. 여기에 추가하면 모든 에이전트가 다음에 시작할 때부터 사용해요.",
  addSkill: "폴더에서 추가",
  noSkills:
    "아직 아무것도 없어요. 인터넷에서 스킬을 찾거나, SKILL.md 파일이 들어 있는 폴더를 선택하세요.",
  skillsFound: "찾은 스킬",
  rowsOn: "사용 중",
  rowsOff: "사용 안 함",
  searchSkill: "스킬 검색",
  readSkill: "읽기",
  readAgain: "이미 추가됨, 다시 읽기",
  acceptSkill: "추가",
  replaceSkill: "내 스킬 바꾸기",
  deleteSkill: "삭제",
  deleteSkillConfirm: "영구 삭제",
  backToList: "뒤로",
  skillFiles: (count) => `다른 파일 ${count.toLocaleString(locale)}개`,
  skillAsks: "이 스킬은 본문 외에 다음을 설정해요. 에이전트가 묻지 않고 따를 수 있어요:",
  findSkill: "스킬 찾기",
  findSkillNote: "skills.sh에서 스킬을 고른 뒤 링크를 여기에 붙여넣으세요. GitHub 링크도 돼요. 누구나 올릴 수 있는 곳이니 추가하기 전에 읽어 보세요.",
  openSkillSite: "skills.sh 열기",
  skillLink: "스킬 링크",
  skillProblem: (reason) => {
    if (reason.startsWith("no_skill"))
      return "여기에는 스킬이 없어요. 이름과 설명으로 시작하는 SKILL.md 파일이 필요해요.";
    if (reason.startsWith("skill_big"))
      return "스킬이 너무 커요. 파일 2,000개, 100MB까지만 추가할 수 있어요.";
    if (reason.startsWith("skill_busy"))
      return "다른 프로그램이 이 스킬을 사용 중이에요. 스킬을 쓰는 에이전트를 닫고 다시 시도하세요.";
    return reason;
  },
  inAgents: "에이전트에 이미 있는 항목",
  inAgentsNote:
    "한 에이전트에만 설치되어 있어요. 여기에 추가하면 모든 에이전트가 사용해요. 원본은 그대로 남아요.",
  addAll: "모두 추가",
  connectorsNote:
    "MCP 서버는 노트 검색이나 데이터베이스 읽기 같은 도구를 에이전트에게 제공해요. 여기에 추가하면 모든 에이전트가 다음에 시작할 때부터 사용해요. 로컬 서버는 내 권한으로 실행되니, 믿을 수 있는 것만 추가하세요.",
  addConnector: "서버 추가",
  offersTitle: "카탈로그",
  offersNote:
    "GitHub의 공개 카탈로그에서 별이 많은 순서로 보여 줘요. Semper가 확인한 것은 아니니, 추가하기 전에 누가 만들었는지 살펴보세요.",
  offersSearch: "서비스 이름 또는 영어 단어: calendar, database…",
  offersNone:
    "일치하는 항목이 없어요. 카탈로그는 영어로 되어 있으니 ‘calendar’ 같은 단어나 서비스 이름으로 찾아보세요.",
  offersPlace: "실행 위치",
  offersPlaces: { all: "전체", online: "온라인", local: "이 PC" },
  offersOwn: "서비스가 직접 제공",
  offersOwnHint: "게시한 쪽의 이름이 서비스와 같아요. 참고일 뿐 보장은 아니에요.",
  offerPage: "GitHub 페이지 보기",
  offerAdded: "이미 추가됨",
  offersMore: "더 보기",
  stars: (count: number) => `별 ${count.toLocaleString(locale)}개`,
  noConnectors: "아직 서버가 없어요.",
  connectorReach: "명령 또는 주소",
  connectorReachExample: "npx -y server-name",
  connectorReachNote:
    "서버 페이지에 있는 JSON 구성을 붙여넣어도 돼요. 나머지는 자동으로 채워져요.",
  connectorName: "이름",
  account: "계정",
  signIn: "로그인",
  signOut: "로그아웃",
  agentLogin: {
    looking: "계정을 확인하는 중…",
    signed_in: "로그인됨",
    signed_out: "로그인 안 됨",
    not_needed: "계정이 필요 없어요",
    unknown: "에이전트가 로그인 여부를 알려 주지 않아요",
  },
  signOutEverywhere: "모든 곳에서 로그아웃",
  signOutNote: "에이전트가 이 계정을 잊어요. Semper 밖에서도 마찬가지예요.",
  signedIn: "로그인됨",
  signInNote: "계정이 있는 서비스라면 브라우저에서 로그인하세요. 키를 복사할 필요가 없어요.",
  stopSignIn: "취소",
  signingIn: "브라우저에서 로그인을 마친 뒤 여기로 돌아오세요.",
  signedInNote:
    "로그인했어요. 접근 정보는 Windows 자격 증명 관리자에만 보관돼요. 에이전트는 Semper를 거쳐 연결하고, 접근 정보를 볼 수 없어요.",
  signInDone: "완료했어요. 이 페이지를 닫고 Semper로 돌아가세요.",
  signInFailed: "로그인하지 못했어요. Semper로 돌아가서 이유를 확인하세요.",
  connectorVariables: "변수",
  connectorHeaders: "헤더",
  secretName: "이름",
  secretValue: "값",
  secretKept: "저장된 값 유지",
  addSecret: "키 추가",
  secretsNote:
    "값은 Windows 자격 증명 관리자에 보관되고, 에이전트를 거쳐 서버에만 전달돼요. 명령에는 키를 넣지 마세요.",
  tryConnector: "테스트",
  trying: "연결 중… 처음에는 프로그램을 다운로드할 수 있어요.",
  savedOff: (problem) => `저장했지만 테스트에 실패해서 꺼 두었어요. ${problem}`,
  toolsFound: (count) =>
    count === 0 ? "서버가 응답하지만 제공하는 도구가 없어요." : `서버가 응답해요: 도구 ${count}개`,
  oneAtATime: (names) =>
    `이 구성에는 서버 ${names.length}개가 있어요(${names.join(", ")}). 지금 보이는 것은 첫 번째 서버예요. 나머지는 하나씩 추가하세요.`,
  connectorProblem: (reason) => {
    const [code = "", ...rest] = reason.split("\n");
    const more = rest.join("\n").trim();
    const known: Record<string, string> = {
      bad_name: "영문 소문자, 숫자, 하이픈으로 된 짧은 이름을 입력하세요.",
      name_taken: "이미 사용 중인 이름이에요. 다른 이름을 선택하세요.",
      program_missing: "프로그램을 찾을 수 없어요. 설치된 프로그램의 이름이나 전체 경로를 입력하세요.",
      bad_command: "실행할 수 없는 명령이에요.",
      bad_address: "https:// 주소를 입력하세요. 이 PC에 있는 서버라면 http://도 쓸 수 있어요.",
      bad_secret: "키의 이름이 비어 있거나, 이름이나 값에 사용할 수 없는 문자가 있어요.",
      secret_missing: "Windows 자격 증명 관리자에 키가 없어요. 다시 입력하세요.",
      secret_long: "값이 너무 길어서 Windows 자격 증명 관리자에 저장할 수 없어요.",
      server_ended: "프로그램이 응답 없이 종료됐어요.",
      server_unreachable: "이 주소에 연결할 수 없어요.",
      catalog_away: "GitHub 카탈로그가 응답하지 않아요. 서버는 직접 추가할 수도 있어요.",
      server_silent: "MCP 서버의 응답이 아니에요.",
      server_refuses: "서버가 접근을 거부했어요. 계정에 로그인하거나 키를 입력하세요.",
      account_missing: "이 서비스의 로그인이 만료됐어요. 다시 로그인하세요.",
      sign_in_none: "이 서비스는 계정 로그인을 지원하지 않아요. 키가 필요할 수 있어요.",
      sign_in_closed: "이 서비스는 이미 등록된 앱만 허용해요. 서비스 사이트에서 키를 만들어 여기에 추가하세요.",
      sign_in_refused: "브라우저에서 접근을 거부했어요.",
      sign_in_late: "로그인이 너무 오래 걸렸어요. 다시 시도하세요.",
      sign_in_failed: "로그인하지 못했어요.",
    };
    const found = Object.keys(known).find((key) => code.startsWith(key));
    const text = found ? known[found]! : code.replace(/^server_status /, "서버 응답: ");
    return more ? `${text}\n${more}` : text;
  },
  agentsNote:
    "에이전트는 내 컴퓨터에 설치된 프로그램이고, 각자 계정이 있어요. Semper는 에이전트를 시작하고 무엇을 하는지 보여 줘요. 설정하려면 에이전트를 클릭하세요.",
  commonFile: "모든 에이전트 공통",
  commonFileNote:
    "모든 프로젝트에 적용되는 내 규칙이에요. 처음에는 비어 있어요. 프로젝트에 규칙이 있으면 그 규칙이 우선해요.",
  addAgent: "에이전트 추가",
  addAgentNote:
    "공식 목록에서 에이전트를 고르세요. 이 PC에 아직 없으면 Semper가 설치를 도와줘요. 그다음 한 번 로그인하면 돼요.",
  searchAgent: "에이전트 검색",
  otherAgent: "다른 에이전트",
  agentFound: "설치됨",
  agentHalf: "설치됨 (Semper와 연결하는 부분 제외)",
  agentReady: "준비됨",
  withVersion: (name: string, version: string) => `${name} ${version}`,
  update: "업데이트",
  updateReady: "새 버전",
  updateWaits: "에이전트가 끝나기를 기다리는 중…",
  updating: "업데이트 중…",
  updateSkip: "이 버전은 건너뛰기",
  agentOff: "꺼짐",
  agentMissing: "프로그램을 찾을 수 없음",
  agentToInstall: "해당 사이트에서 설치해야 해요. Windows가 명령을 인식하면 Semper에도 보여요.",
  tryAgain: "다시 시도",
  agentName: "이름",
  agentProgram: "프로그램",
  agentProgramNote: "비워 두면 기본 프로그램을 사용해요. 바꾸려면 설치된 프로그램의 이름이나 전체 경로를 입력하세요.",
  agentCommand: "명령",
  agentCommandNote: "프로그램과 옵션을 입력하세요. 에이전트 공용 프로토콜인 ACP를 지원해야 해요.",
  myAccount: "내 계정",
  myProviders: "내 제공업체",
  provider: "제공업체",
  sellerOf: (name: string) => `${name} 경유`,
  otherMakers: "기타",
  providers: "제공업체",
  recentModels: "최근 사용",
  searchModel: "모델 검색",
  noProvider: "아직 없어요. 추가하면 모델을 쓸 수 있어요.",
  addProvider: "제공업체 추가",
  addProviderThere: (agent: string) => `${agent}이(가) 자체 창에서 물어봐요.`,
  searchProvider: "제공업체 검색",
  otherProvider: "다른 서비스",
  otherProviderNote: "OpenAI와 같은 방식으로 통신하는 서비스라면 인터넷이든 이 PC든 모두 쓸 수 있어요.",
  modelsCount: (count: number) => (count === 1 ? "모델 1개" : `모델 ${count}개`),
  keyInVariable: (name: string) => `변수 ${name}의 키`,
  onThisComputer: "이 PC에 있음",
  providerFields: { key: "키", address: "주소", name: "이름", models: "모델" } as Record<string, string>,
  optional: "(선택 사항)",
  providerModelsNote: "쉼표로 구분하세요. 서비스가 목록을 제공하지 않을 때만 필요해요.",
  providerKeyNote: (agent: string) => `Semper는 키를 ${agent}에 전달하고, ${agent}이(가) 확인한 뒤 보관해요. Semper에는 남지 않아요.`,
  keyTried: "확인 중…",
  keyNotChecked: (reason: string) => `키는 저장됐지만 확인하지 못했어요. ${reason}`,
  providerSaid: {
    refused: "키가 거부됐어요.",
    needs_key: "이 서비스에는 키가 필요해요.",
    no_models: "이 서비스는 모델 목록을 제공하지 않아요. 모델 이름을 적어 주세요.",
    unprotected: "이 주소는 암호화되지 않아서 전송 중에 키가 노출될 수 있어요.",
  } as Record<string, string>,
  keepAnyway: "그래도 계속",
  removeProvider: "이 제공업체 지우기",
  moreSettings: "설정 더 보기",
  modeNote: "에이전트가 묻지 않고 하는 일",
  ownSettingsNote:
    "Semper 밖에서 이 에이전트에 설정한 내용은 권한을 포함해 여기에서도 적용되고, 그 반대도 마찬가지예요. 새 대화부터 반영돼요.",
  ownFiles: { settings: "설정", rules: "개인 지침" },
  notJson: (reason: string) => `이 파일은 저장되지 않았어요. 올바른 JSON이 아니어서 에이전트가 읽을 수 없어요. (${reason})`,
  agentStart: "대화를 시작할 때",
  agentStartUnknown: "이 에이전트와 첫 대화를 하고 나면 여기에 선택 항목이 표시돼요.",
  startSame: "마지막 설정 그대로",
  startUsual: "에이전트 기본값",
  settingName: { mode: "모드", model: "모델", thought_level: "추론 강도" },
  agentLaunch: "시작",
  addVariable: "변수 추가",
  agentVariablesNote:
    "제작사가 요구하는 경우 이 에이전트가 시작될 때마다 전달돼요(키, 다른 계정 등). 값은 Windows에 보관돼요.",
  otherAccount: "다른 계정 추가",
  otherAccountNote: "같은 에이전트를 별도 설정으로 하나 더 추가해요",
  agentInstall: "이 컴퓨터에 프로그램이 설치되어 있지 않거나 Semper가 찾지 못했어요.",
  agentSite: "사이트 열기",
  agentProblem: (reason) => {
    const known: Record<string, string> = {
      sign_in_none: "에이전트가 이 로그인 방법을 더는 제공하지 않아요.",
      sign_in_late: "로그인이 너무 오래 걸렸어요. 다시 시도하세요.",
      elsewhere_empty: "에이전트가 이 대화의 내용을 주지 않았어요.",
      elsewhere_known: "이 대화는 이미 Semper에 있어요.",
      untrusted: "아직 신뢰하지 않은 폴더예요.",
      agent_off: "꺼져 있는 에이전트예요. 설정 → 에이전트에서 켜거나 다른 에이전트에게 대화를 넘기세요.",
      agent_absent: "프로그램을 찾을 수 없어요. 설정 → 에이전트에서 설치 방법을 확인하세요.",
      update_failed: "업데이트하지 못했어요. 이 에이전트가 열려 있는 다른 창을 닫고 다시 시도하세요.",
      link_failed: "Semper와 이 에이전트를 연결하는 구성 요소를 내려받지 못했어요. 처음 한 번은 Node.js와 인터넷이 필요해요. 그런 다음 다시 시도하세요.",
      no_agent: "더 이상 없는 에이전트예요. 다른 에이전트에게 대화를 넘기거나 설정 → 에이전트에서 다시 추가하세요.",
      bad_name: "이름은 40자 이하로, 영문자나 숫자를 하나 이상 넣어 입력하세요.",
      program_missing: "프로그램을 찾을 수 없어요. 설치된 프로그램의 이름이나 전체 경로를 입력하세요.",
      bad_command: "실행할 수 없는 명령이에요.",
      bad_variable: "변수의 이름이나 값에 사용할 수 없는 문자가 있어요.",
      variable_taken: "Semper가 이미 설정한 변수예요.",
      secret_missing: "Windows 자격 증명 관리자에 값이 없어요. 다시 입력하세요.",
      secret_long: "값이 너무 길어서 Windows 자격 증명 관리자에 저장할 수 없어요.",
    };
    const code = Object.keys(known).find((key) => reason === key || reason.endsWith(`: ${key}`));
    return code ? reason.slice(0, -code.length) + known[code] : reason;
  },
  openFolder: "폴더 열기",
  theme: "테마",
  themeMode: "밝게 또는 어둡게",
  themes: { system: "Windows와 동일", light: "밝게", dark: "어둡게" },
  themeNotes: {
    system: "Semper가 Windows 설정에 따라 바뀌어요. 각각 사용할 테마를 선택하세요.",
    light: "항상 밝게 표시해요.",
    dark: "항상 어둡게 표시해요.",
  },
  whenWindows: { light: "Windows가 밝은 모드일 때", dark: "Windows가 어두운 모드일 때" },
  fonts: "글꼴",
  font: "글꼴",
  fontSize: "크기",
  zones: {
    interface: "인터페이스",
    mine: "내 메시지",
    replies: "에이전트 답변",
    code: "코드",
    terminal: "터미널",
  },
  zoneNotes: {
    interface: "메뉴, 목록, 버튼",
    mine: "내가 쓰는 글",
    replies: "에이전트가 답하는 글",
    code: "파일, 변경 사항, 명령",
    terminal: "직접 여는 터미널",
  },
  usualFont: "기본 글꼴",
  asZone: (zone) => `“${zone}”와(과) 동일`,
  sameSize: (size) => `동일(${size}px)`,
  monoFonts: "고정폭",
  otherFonts: "기타",
  sample: {
    title: "예: 이 글꼴로 본 대화",
    mine: "장바구니에 합계를 추가해 주세요.",
    replies: "완료했어요. 수량을 바꿀 때마다 합계도 바뀌어요.",
  },
  motion: "움직임",
  still: "애니메이션 줄이기",
  stillNote: "미끄러지거나 회전하는 효과를 없애요. 끄면 Windows 설정을 따라요.",
  resetLook: "기본 모양으로 되돌리기",
  notifications: "알림",
  notifyDone: "에이전트가 작업을 마치면 알림",
  notifyAsking: "에이전트가 결정을 기다리면 알림",
  notifySound: "소리로도 알림",
  awake: "작업 중 절전 모드 방지",
  awakeNote: "에이전트가 작업하는 동안 컴퓨터가 켜져 있어요. 화면은 꺼질 수 있어요.",
  trustedFolders: "신뢰하는 폴더",
  searchAllowed: "폴더 또는 사이트 검색",
  trustedFoldersNote:
    "폴더를 제거하면, 에이전트가 그 폴더에서 작업하기 전에 Semper가 다시 승인을 요청해요.",
  readableSites: "에이전트가 항상 읽을 수 있는 사이트",
  readableSitesNote: "사이트를 제거하면 에이전트가 다시 물어봐야 해요.",
  none: "없음",
  remove: "제거",

  trustTitle: "이 폴더를 신뢰하나요?",
  trustText:
    "에이전트가 폴더의 내용을 읽고, 자동으로 실행되는 명령을 포함해 그 안의 설정을 적용해요. 출처를 모르는 폴더라면 계속하지 마세요.",
  trust: "이 폴더 신뢰",
  cancel: "취소",

  placeholder: "하고 싶은 작업을 설명하세요",
  takeNext: "이 제안 사용 (→)",
  placeholderRunning: "작업하는 동안 요청을 보충할 수 있어요",
  send: "보내기",
  dictate: "음성 입력",
  dictateNow: "듣고 있어요…",
  dictateEnd: "말한 내용 입력(취소: Esc)",
  dictateWriting: "말한 내용을 입력하는 중…",
  dictation: "음성 입력",
  dictationNote: (bytes) =>
    `음성 인식에 필요한 파일이 이 PC에서 ${Math.round(bytes / 1e6)}MB를 차지해요. 제거하면 다음에 사용할 때 다운로드를 다시 안내해요.`,
  dictationFirst: (bytes) =>
    `음성 입력을 쓰려면 먼저 음성 인식에 필요한 파일(${Math.round(bytes / 1e6)}MB)을 한 번만 다운로드해야 해요. 그다음부터는 모두 이 PC에서 처리되고, 음성은 전송되거나 저장되지 않아요.`,
  dictationGet: "다운로드",
  dictationFailed: (why) => `다운로드하지 못했어요: ${why}`,
  nothingHeard: "아무 소리도 들리지 않았어요. Windows에서 올바른 마이크가 선택되어 있는지 확인하세요.",
  noMicrophone: "이 PC에 마이크가 없어요.",
  microphoneRefused:
    "Windows에서 Semper의 마이크 사용이 차단되어 있어요. Windows 설정의 개인 정보 및 보안 > 마이크에서 허용하세요.",
  sendLater: "작업이 끝나면 보내기",
  later: "나중에 보낼 메시지",
  laterAt: (date) => `${at(date)} 자동으로 계속`,
  laterNow: "지금 보내기",
  laterChange: "이 메시지를 다시 가져와 수정",
  laterRemove: "보내지 않기",
  laterFiles: "첨부 파일",
  resumeOffer: (date) => `${at(date)} 자동으로 계속하기`,
  resumeText: "계정 한도가 풀렸어요. 멈춘 곳부터 계속해 주세요.",
  add: "추가",
  foldersWith: (name: string) => `“${name}”의 다른 폴더`,
  folderCount: (count) => `이 프로젝트의 폴더 ${count}개`,
  addFolder: "폴더 추가",
  addFolderTo: (name: string) => `${name}에 폴더 추가`,
  removeFolder: (name) =>
    `프로젝트에서 “${name}” 폴더를 제거해요. 파일은 원래 위치에 그대로 남아요.`,
  folderOverlap: "이 폴더는 프로젝트의 다른 폴더를 포함하거나 그 안에 들어 있어요.",
  addImage: "파일 추가",
  removeImage: "이 파일 제거",
  badImage: "파일을 읽지 못했어요.",
  pastedText: (lines) => `붙여넣은 텍스트, ${lines}줄`,
  removePasted: "메시지에서 제거",
  insertPasted: "본문에 넣기",
  toEnd: "맨 아래로",
  newBelow: "아래에 내용이 더 있어요",
  background: "백그라운드",
  backgroundDone: "완료",
  backgroundMore: (count) => `외 ${count}개`,
  model: "모델",
  usualModel: "에이전트 기본 모델",
  workKind: { agent: "하위 에이전트", command: "명령" },
  workState: { ended: "완료", failed: "실패", stopped: "중지됨" },
  look: "보기",
  noOutput: "아직 출력이 없어요.",
  duration: (time) => {
    const seconds = Math.max(0, Math.round(time / 1000));
    if (seconds < 60) return `${seconds}초`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}분 ${seconds % 60}초`;
    return `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
  },
  agent: "에이전트",
  stop: "중지",
  stopping: "중지하는 중…",
  working: "에이전트가 작업 중이에요",
  seeWork: "하는 일 보기",
  /** Said by the agent, when it does not say it itself. */
  doing: {
    think: "생각하고 있어요",
    sums: "공간을 확보하려고 대화를 요약하고 있어요",
    answer: "답변을 쓰고 있어요",
    wait: "결정이 필요해요",
    read: (file?: string) => (file ? `${file} 파일을 읽고 있어요` : "읽고 있어요"),
    write: (file?: string) => (file ? `${file} 파일에 쓰고 있어요` : "쓰고 있어요"),
    remove: (file?: string) => (file ? `${file} 파일을 삭제하고 있어요` : "파일을 삭제하고 있어요"),
    move: (file?: string) => (file ? `${file} 파일을 옮기고 있어요` : "파일을 옮기고 있어요"),
    search: (words?: string) => (words ? `“${words}” 찾는 중이에요` : "파일에서 찾고 있어요"),
    fetch: (words?: string) => (words ? `${words} 살펴보는 중이에요` : "웹에서 찾아보고 있어요"),
    run: "명령을 실행하고 있어요",
    use: (name: string) => `${name} 사용 중이에요`,
  },
  closeAgent: "에이전트 닫기",
  emptyConversation: "첫 메시지를 보내면 이 폴더에서 에이전트가 시작돼요.",

  thought: "생각",
  nextView: "보기 방식 바꾸기",
  views: { normal: "요약", thinking: "생각", detailed: "자세히" },
  viewNotes: {
    normal: "메시지 사이에 에이전트의 작업을 한 줄로 표시해요.",
    thinking: "요약에 에이전트의 생각을 함께 표시해요.",
    detailed: "모든 작업과 그 결과, 에이전트의 생각을 표시해요.",
  },
  beside: "옆에 열기",
  besideHint: "목록에서 Alt+클릭하거나 옆으로 끌어다 놓기",
  leave: "이쪽 닫기",
  duplicate: "복제",
  duplicating: "복제 중…",
  copyOf: (title) => `${title}(사본)`,
  goBack: "여기로 되돌리기",
  goBackTitle: "이 메시지를 보내기 전으로 되돌릴까요?",
  goBackText:
    "이 메시지와 그 뒤의 모든 내용이 대화에서 사라지고, 에이전트도 잊어버려요. 메시지는 입력란으로 돌아가요.",
  goBackNoFiles: "당시 파일 상태를 알 수 없어서 파일은 바뀌지 않아요.",
  goBackFiles: (count) => `${files(count)}도 이전 상태로 되돌리기`,
  goBackFilesNote:
    "에이전트가 하지 않은 변경까지, 이 메시지 이후 프로젝트에서 바뀐 모든 내용이 포함돼요.",
  goBackConfirm: "되돌리기",
  duplicateHere: "유지하고 복제",
  duplicateHereNote:
    "“유지하고 복제”를 선택하면 이 대화는 그대로 두고, 이 메시지 직전까지의 내용으로 새 대화를 열어요.",
  oneMoment: "잠시만 기다려 주세요…",
  branchProblem: (reason) => {
    switch (reason) {
      case "busy":
        return "에이전트가 작업을 마친 뒤에 할 수 있어요.";
      case "no_point":
        return "에이전트의 기록에서 이 메시지를 정확히 찾을 수 없어요. 바뀐 것은 없어요. 다른 메시지로 시도해 보세요.";
      case "untrusted":
        return "더 이상 신뢰하지 않는 폴더예요. 다시 신뢰하려면 메시지를 보내세요.";
      case "no_rewind":
        return "이 에이전트는 아직 특정 메시지로 되돌릴 수 없어요. 대신 목록의 대화 메뉴에서 대화 전체를 복제할 수 있어요.";
      case "no_branch":
        return "이 에이전트는 되돌리기와 복제를 지원하지 않아요.";
      case "apart":
        return "프로젝트의 별도 사본에서 작업하는 대화는 아직 복제할 수 없어요.";
      case "changed":
        return "그사이 파일이 변경됐어요. 아무것도 수정하지 않았어요. 다시 시도하세요.";
      default:
        return reason;
    }
  },
  activity: ([first = "", ...rest]) => (rest.length === 0 ? first : `${first} 외 작업 ${rest.length}개`),
  missed: (count) => `${count}개 완료되지 않음`,
  toolStatus: {
    pending: "대기 중",
    in_progress: "진행 중",
    completed: "완료",
    failed: "완료되지 않음",
    interrupted: "중단됨",
  },

  permissionFrom: (agent) => `하위 에이전트 “${agent}”의 요청이 결정을 기다리고 있어요`,
  permissionMore: (count) => `이어지는 요청이 ${count}개 더 있어요`,
  asks: {
    run: "이 명령을 실행할까요?",
    change: (file: string) => `${file} 파일을 변경할까요?`,
    changeMany: (count: number) => `${files(count)}를 변경할까요?`,
    create: (file: string) => `${file} 파일을 만들까요?`,
    remove: (file?: string) => (file ? `${file} 파일을 삭제할까요?` : "파일을 삭제할까요?"),
    move: (file?: string) => (file ? `${file} 파일을 옮길까요?` : "파일을 옮길까요?"),
    read: (file?: string) => (file ? `${file} 파일을 읽을까요?` : "이 파일들을 읽을까요?"),
    web: "웹을 찾아볼까요?",
    use: (name: string) => `${name} 도구를 사용할까요?`,
    other: "이 작업을 허용할까요?",
  },
  showAll: (lines: number) => `모두 보기 (${lines}줄)`,
  approvePlan: "이 계획을 승인할까요?",
  siteTitle: (site, access) =>
    access === "read" ? `에이전트가 ${site} 사이트를 보도록 허용할까요?` : `에이전트가 ${site} 사이트를 조작하도록 허용할까요?`,
  siteNote: {
    read: "에이전트에게도 이 사이트가 똑같이 보여요. 미리보기에서 로그인했다면 계정 내용도 볼 수 있어요.",
    act: "에이전트가 이 사이트에서 대신 클릭하고 입력할 수 있어요. 비밀번호와 카드 정보는 직접 입력해야 해요.",
  },
  siteOnce: "이 대화에서만, 24시간",
  siteAlways: "이 사이트 보기 항상 허용",
  allow: "허용",
  reject: "거부",

  replies: "제안된 답변",
  advised: "추천",
  repliesKeys: "아무것도 쓰지 않았을 때 첫 번째 답변 선택",
  questionStep: (step, all) => `${step} / ${all}`,
  questionNext: "다음",
  questionBack: "이전 질문",
  questionTitle: "에이전트가 질문했어요",
  openPage: "페이지 열기",
  on: "켜짐",
  off: "꺼짐",
  /** How many choices the agent wants. */
  howMany: (least: number, most: number | null) =>
    most === null ? `${least}개 이상` : least === 0 ? `${most}개 이하` : `${least}~${most}개`,
  compacted: "공간을 확보하려고 대화를 요약했어요.",
  reply: "답변",
  skip: "건너뛰기",

  project: "프로젝트",
  projectReading: "프로젝트를 읽는 중…",
  understand: "이 프로젝트 이해하기",
  understandNamed: (name) => `${name} 이해하기`,
  understandAgain: "이 페이지 다시 만들기",
  projectWhy: "한 페이지에서 다음 내용을 볼 수 있어요:",
  projectGets: [
    "프로젝트의 용도를 설명하는 짧은 글",
    "구성 요소와 연결을 코드까지 살펴볼 수 있는 다이어그램",
    "사용할 때 일어나는 일을 단계별로 보여 주는 예",
    "설치, 시작, 테스트에 쓰는 명령",
  ],
  projectEmpty: "아직 빈 프로젝트예요. 파일이 생기면 여기에서 살펴볼 수 있어요.",
  projectExplaining: "이 페이지는 자동으로 채워져요.",
  projectStopped: "분석이 끝나기 전에 멈췄어요.",
  runIt: "터미널에서 열기",
  runNote: "이 명령을 Semper 터미널에 입력해요. Enter를 누르면 실행돼요.",
  projectOutdated: "이 분석 이후 프로젝트의 폴더가 바뀌었어요.",
  projectFollow: "대화 보기",
  projectNoStart: "프로젝트에 명령이 나와 있지 않아요.",
  projectExplainNote: (agent) => `${agent} 에이전트가 분석해요. 사용량에 포함돼요.`,
  projectRequest:
    "이 프로젝트를 분석해서 “이해하기” 페이지를 채워 주세요. 프로젝트의 용도, 아키텍처 다이어그램, 사용할 때 일어나는 일을 단계별로 보여 주는 예, 테이블에 데이터를 저장한다면 그 다이어그램, 명령이 필요해요. 먼저 project_parts를 사용하고, 아무것도 실행하거나 변경하지 말고 코드를 읽은 다음 project_explain을 사용하세요. 이 도구들이 없으면 새 대화를 열라고 알려 주세요.",
  enterBlock: "이 블록 안으로 들어가기",
  enterBlockNote: "더블 클릭해도 들어갈 수 있어요. 나가려면 Esc를 누르세요.",
  explainBlock: "내부 구조 보기",
  explainBlockAgain: "다이어그램 다시 그리기",
  blockExplaining: "다이어그램은 자동으로 표시돼요.",
  blockRequest: (title: string, block: string) =>
    `“이해하기” 페이지에 있는 블록 “${title}”의 내부 구조를 보여 주세요. 먼저 block: "${block}" 값으로 project_parts를 사용하고, 아무것도 실행하거나 변경하지 말고 파일을 읽은 다음 같은 block 값으로 project_detail을 사용하세요. 이 도구들이 없으면 새 대화를 열라고 알려 주세요.`,
  projectBy: (agent, at) =>
    `${new Date(at).toLocaleDateString(locale, { day: "numeric", month: "long" })}에 ${agent} 에이전트가 분석했어요`,
  stale: "재확인 필요",
  staleNote: "설명이 작성된 뒤 이 줄들이 변경됐어요",
  projectFiles: (count, more) => `${files(count)}${more ? " 이상" : ""}`,
  languagesOther: "기타",
  pulse: (count, last) => (count === 0 ? `마지막 커밋: ${last}` : `30일 동안 ${commits(count)}, 마지막: ${last}`),
  languageShare: (name, share) => `${name} ${share < 1 ? "< 1" : Math.round(share)}%`,
  licence: "라이선스",
  licenceNone: "라이선스 없음",
  licenceNoneNote: "라이선스를 찾지 못했어요. 직접 작성한 코드가 아니라면 재사용하기 전에 허락을 받으세요.",
  licenceRead: "이 코드를 재사용하기 전에 라이선스를 읽어 보세요.",
  licenceWhat: {
    MIT: "요약: 원래 고지를 유지하면 수정하거나 판매하는 경우에도 재사용할 수 있어요.",
    ISC: "요약: 원래 고지를 유지하면 수정하거나 판매하는 경우에도 재사용할 수 있어요.",
    BSD: "요약: 원래 고지를 유지하면 수정하거나 판매하는 경우에도 재사용할 수 있어요.",
    Apache:
      "요약: 고지를 유지하고 변경한 내용을 밝히면 수정하거나 판매하는 경우에도 재사용할 수 있어요.",
    MPL: "요약: 재사용할 수 있지만, 배포할 때는 수정한 원본 파일을 공개해야 해요.",
    AGPL: "요약: 수정한 버전을 배포하거나 온라인으로 제공하면 같은 라이선스로 코드를 공개해야 해요.",
    LGPL: "요약: 라이브러리로 사용할 수 있어요. 수정해서 배포하면 변경한 내용을 공개해야 해요.",
    GPL: "요약: 수정한 버전을 배포하면 같은 라이선스로 코드를 공개해야 해요.",
    Unlicense: "요약: 아무 조건이 없어요.",
  },
  projectMade: "어떻게 만들어졌나요",
  projectExport: "이 페이지를 파일로 저장 (Semper가 없는 사람에게 줄 수 있어요)",
  projectWorks: "어떻게 작동하나요",
  projectKeeps: "저장하는 데이터",
  projectStart: "프로젝트 명령",
  startIn: (folder) => `${folder}에서:`,
  widen: "확대",
  narrow: "축소",
  filesChanged: (count) => `${files(count)} 변경됨`,
  blockUses: "사용하는 블록:",
  blockUsedBy: "사용되는 곳:",
  blockFiles: "파일:",
  linkTold: "에이전트의 설명",
  artifacts: "아티팩트",
  allArtifacts: "프로젝트의 모든 아티팩트",
  noArtifacts: "아직 아무것도 없어요. 에이전트에게 페이지, 문서, 이미지를 요청해 보세요.",
  artifactKinds: { page: "페이지", text: "문서", image: "이미지" },
  versions: "버전",
  version: (number) => `버전 ${number}`,
  backToVersion: "이 버전으로 되돌리기",
  exportAs: "내보내기",
  exportPdf: "PDF",
  exportPicture: "이미지 (PNG)",
  exportFile: (format: string) => `${format} 파일`,
  exporting: "내보내는 중…",
  exported: (name: string) => `저장됨: ${name}`,
  pointAt: "에이전트에게 요소 보여 주기",
  pointing: "바꾸고 싶은 부분을 클릭하세요. Esc를 누르면 취소돼요.",
  pointedAt: (where: string) => `요소 \`${where}\`:`,
  pageFailed: "페이지에 오류가 있어요:",
  fixWithAgent: "에이전트로 수정",
  fixPage: "페이지에 오류가 있으니 수정해 주세요.",
  draftKept: "직접 수정한 내용이 있어요.",
  fullScreen: "전체 화면",
  openElsewhere: "Semper 밖에서 열기",
  copyContent: "내용 복사",
  olderVersion: "이전 버전",
  newerVersion: "다음 버전",
  whatChanged: "변경된 내용",
  pageWidth: "페이지 너비",
  pageWidths: { fit: "맞춤", phone: "휴대폰", tablet: "태블릿", computer: "컴퓨터" },
  keepVisual: "저장",
  keepVisualHint: "프로젝트의 아티팩트에 넣고 대화 옆에 열기",
  noVisual: "이 시각 자료를 표시할 수 없어요.",
  artifactTalkAbout: (title, id) => `아티팩트 “${title}”(${id})에 대해: `,
  when: (at) =>
    new Date(at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  diagram: "다이어그램",
  diagramOpen: "열기",
  diagramLarger: "확대 (Ctrl+마우스 휠)",
  diagramSmaller: "축소 (Ctrl+마우스 휠)",
  diagramWhole: "전체 보기",
  diagramWholeNote: "다이어그램 전체를 봐요. 드래그해서 이동할 수 있어요.",
  diagramHint: "블록을 클릭하면 역할과 코드를 볼 수 있어요.",
  diagramDeepHint:
    "블록을 클릭하면 역할과 코드를 볼 수 있어요. 겹쳐진 블록은 더블 클릭하면 안으로 들어가요.",
  diagramLost: "다이어그램이 만들어진 뒤 이 줄들이 변경됐어요. 파일을 열거나 새 다이어그램을 요청하세요.",
  diagramNoCode: "이 블록은 이 프로젝트의 코드에 속하지 않아요.",
  diagramPlanned: "아직 코드로 작성되지 않음",
  diagramNoneYet: "이 부분은 아직 코드로 작성되지 않았거나, 이 프로젝트의 코드에 속하지 않아요.",
  diagramLinks: { main: "주요 경로", side: "기타 연결", wait: "사람을 기다림" },
  diagramTalk: "이 내용으로 대화",
  diagramChanged: (count) => `블록 ${count}개 변경됨`,
  diagramStale: (count, steps) => `코드가 변경되어 다시 확인할 ${steps ? "단계" : "블록"} ${count}개`,
  tablesHint: "테이블을 클릭하면 용도와 코드를 볼 수 있어요. 연결은 ∞에서 1로 이어져요. 한쪽은 여러 행, 다른 쪽은 한 행이에요.",
  statesHint: "상태를 클릭하면 의미와 코드를 볼 수 있어요. 채워진 점은 시작, 고리 안의 점은 끝이에요.",
  tableMore: (count) => `열 ${count}개 더`,
  exchangeStep: (number, title, from, to) =>
    from === to ? `${number}. ${title}, ${from}` : `${number}. ${title}, ${from} → ${to}`,
  exchangeHint: "단계를 클릭하면 어떤 일이 일어나는지와 코드를 볼 수 있어요.",
  exchangeNoCode: "이 단계는 이 프로젝트의 코드에 속하지 않아요.",
  exchangeAnswer: "응답",
  exchangeAlways: "모든 경우",
  diagramTalkAbout: (block, diagram, source, steps) =>
    `다이어그램 “${diagram}”의 ${steps ? "단계" : "블록"} “${block}”${source ? `(${source.path}:${source.line})` : ""}에 대해: `,
  andMore: (count) => `외 ${count}개`,

  changes: "변경 사항",
  changesNote:
    "에이전트, 에이전트가 실행한 명령, 또는 내가 프로젝트에서 변경한 모든 내용이에요. Git이 무시하는 파일과 10MB가 넘는 파일은 제외돼요.",
  changedBlocks: (count) => `다이어그램에서 블록 ${count}개가 영향을 받음`,
  reviewed: "검토함",
  reviewNote: "이 파일을 검토한 것으로 표시하고 다음 파일을 열어요. 파일이 변경되면 다시 검토해야 해요.",
  reviewedOf: (read, all) => `${all}개 중 ${read}개 검토함`,
  unchanged: (count) => `변경되지 않은 ${count}줄`,
  showLines: "표시하기",
  undoPart: "이 부분 되돌리기",
  undoneLines: "변경된 부분 1곳을 되돌렸어요.",
  folderGone: "이 대화의 폴더가 더 이상 없어요.",
  noChanges: "변경된 파일이 없어요.",
  changesUnknown: "아직 폴더 상태를 알 수 없어요. 상태는 메시지를 보낼 때마다 기록돼요.",
  since: "비교 시점",
  sinceWhat: { start: "처음부터", message: "마지막 메시지부터" },
  changeKind: { added: "추가됨", deleted: "삭제됨" },
  undo: { added: "이 파일 삭제", modified: "되돌리기", deleted: "이 파일 복원" },
  undoAll: "모두 되돌리기",
  undoAllConfirm: (files) => `파일 ${files}개 되돌리기`,
  undoLocked: "에이전트가 작업을 마친 뒤에 할 수 있어요",
  undone: (count) => `${files(count)}를 이전 상태로 되돌렸어요.`,
  redo: "변경 사항 다시 적용",
  restoreProblem: (reason) =>
    ({
      busy: "에이전트가 이 폴더에서 작업 중이에요. 끝날 때까지 기다리세요.",
      changed: "이 파일 중 하나가 방금 변경됐어요. 목록을 새로 고쳤으니 확인하고 다시 시도하세요.",
    })[reason] ?? reason,
  binary: "텍스트 파일이 아니에요.",
  tooLong: "변경된 줄이 너무 많아서 여기에 표시할 수 없어요.",
  onlyLineEnds: "줄바꿈 문자만 바뀌었어요.",
  otherEdits: "에이전트의 기타 편집",
  otherEditsNote:
    "프로젝트 밖에 있거나 Git이 무시하는 파일이라 Semper에서 되돌릴 수 없어요. 이미 원래 상태로 돌아간 편집도 여기에 표시돼요.",

  terminal: "터미널",
  newTerminal: "새 터미널",
  endTerminal: "이 터미널 종료",
  findInTerminal: "터미널에서 찾기",
  hide: "숨기기",
  noTerminal: "이 대화에 열린 터미널이 없어요.",
  quote: "메시지에 인용",

  preview: "미리보기",
  address: "주소",
  back: "이전 페이지",
  reload: "새로 고침",
  openOutside: "브라우저에서 열기",
  startServer: "시작",
  startingServer: "시작하는 중…",
  stopServer: "중지",
  serverRuns: "로컬 서버 실행 중",
  logs: "로그",
  loading: "불러오는 중…",
  previewHint: "서버를 시작하거나 사이트 주소를 입력하세요.",
  previewEmpty: "사이트 주소를 입력하거나, 에이전트에게 미리보기에서 프로젝트를 시작해 달라고 요청하세요.",
  blockedPage: (url) => `여기에서 열지 않음: ${url}`,
  newTab: "새 탭",
  closeTab: "탭 닫기",
  agentTab: "에이전트가 이 탭에서 작업 중이에요",
  siteAccess: {
    none: "에이전트가 이 사이트를 볼 수 없어요",
    read: "에이전트가 이 사이트를 볼 수 있어요",
    act: "에이전트가 이 사이트를 보고 조작할 수 있어요",
  },
  takeBack: "허용 취소",
  clearCookies: "모두 로그아웃",
  clearCookiesNote: "미리보기에서 연 모든 사이트의 쿠키와 데이터를 지워요",
  previewProblem: (reason) =>
    reason === "changed"
      ? "이 서버의 명령이 방금 변경됐어요. 시작하기 전에 다시 확인하세요."
      : reason.includes("only opens web pages") || reason.includes("invalid")
        ? "사이트 주소가 아니에요."
        : reason.includes("too many tabs")
          ? "열린 탭이 너무 많아요. 하나를 닫으세요."
          : reason,

  files: "파일",
  openFile: "열기",
  showTree: "폴더 보기",
  treeRight: "폴더를 오른쪽에 두기",
  showIgnored: "Git이 무시하는 파일",
  wrapLines: "긴 줄 바꿈",
  foldAll: "모든 폴더 닫기",
  copyPath: "경로 복사",
  seeLook: "미리 보기",
  searchFile: "파일 검색",
  reveal: "파일 탐색기에서 보기",
  openWith: (editor) => `${editor}에서 열기`,
  edit: "편집",
  save: "저장",
  discardEdit: "버리기",
  discardTitle: "편집한 내용을 버릴까요?",
  discardText: (file) => `${file}에 작성한 내용이 사라져요.`,
  unsavedEdits: "아직 저장되지 않음",
  locked: {
    outside: "이 대화의 폴더에 없는 파일이에요.",
    format: "UTF-8이 아니거나 여러 줄 바꿈 형식이 섞인 파일이에요. 여기에서 저장하면 파일이 손상돼요.",
  },
  fileChanged:
    "편집하는 동안 파일이 변경됐어요. 내 버전을 저장하면 디스크의 파일이 이렇게 바뀌어요.",
  fileGone: "디스크에 더 이상 없는 파일이에요. 내 버전은 여기에 남아 있어요.",
  keepMine: "내 버전 유지",
  takeTheirs: "디스크 버전 사용",
  notSaved: (reason) => `파일을 저장하지 못했어요: ${reason}`,
  editorPhrases: {
    Find: "찾기",
    Replace: "바꾸기",
    next: "다음",
    previous: "이전",
    all: "모두",
    "match case": "대/소문자 구분",
    regexp: "정규식",
    "by word": "단어 단위",
    replace: "바꾸기",
    "replace all": "모두 바꾸기",
    close: "닫기",
  },
  comment: "에이전트에게 남길 댓글",
  commentLine: (line) => `${line}번째 줄에 댓글 달기`,
  addComment: "메시지에 추가",
  commented: (path, line, removed, code, comment) =>
    `\`${path}\` ${line}번째 줄${removed ? "(삭제됨)" : ""}:\n${code}\n${comment}`,
  notText: "파일이 너무 크거나 텍스트 파일이 아니에요.",
  notPlayed: "이 파일을 재생할 수 없거나 일부만 재생할 수 있어요.",
  openPlayer: "사용 중인 플레이어에서 열기",
  unreadable: (path) => `파일을 읽을 수 없어요: ${path}`,
  newFile: "새 파일",
  close: "닫기",
  copy: "복사",
  copied: "복사됨",
  fullDate: (at) => new Date(at).toLocaleString(locale, { dateStyle: "full", timeStyle: "short" }),
  seeCode: "코드 보기",
  seeDrawing: "그림 보기",
  footnotes: "각주",
  footnoteBack: "본문으로 돌아가기",
  framed: {
    note: "참고",
    tip: "팁",
    important: "중요",
    warning: "주의",
    caution: "위험",
  },

  handoverTitle: "다른 에이전트로 계속하기",
  handoverText:
    "새 에이전트가 이 대화의 텍스트와 수행한 작업 목록을 받아 같은 폴더에서 계속해요. 이 내용은 모두 해당 모델의 제공업체로 전송돼요. 에이전트 자체 모드로 시작하고, 모드는 메시지 입력란 아래에 표시돼요.",
  handoverGo: "계속",
  handoverOffer: "다른 에이전트로 계속하기…",
  handoverProblem: (reason) =>
    reason === "busy" ? "아직 작업 중인 에이전트나 명령이 있어요. 끝날 때까지 기다리거나 중지하세요." : reason,
  goOn: "멈춘 곳부터 계속해 주세요.",

  endedWhy: {
    max_tokens: "답변이 최대 길이에 도달했어요. 나머지를 보려면 “계속”이라고 입력하세요.",
    max_turn_requests: "에이전트가 최대 단계 수에 도달했어요. 이어서 진행하려면 “계속”이라고 입력하세요.",
    refusal: "모델이 이 메시지에 대한 답변을 거부했어요.",
    cancelled: "에이전트가 끝나기 전에 멈췄어요.",
  },
  tooManyFiles: "파일이 너무 많아요.",
  /** The same. */
  noGit: "Git이 필요해요. git-scm.com에서 무료로 받은 뒤 Semper를 다시 시작하세요.",
  notice: (code, text) => {
    switch (code) {
      case "stopped":
        return "중지했어요. 에이전트와 실행하던 명령이 모두 종료됐어요. 다음 메시지를 보내면 대화가 이어져요.";
      case "context_lost":
        return "에이전트가 이 대화의 기록을 찾지 못해서, 주고받은 텍스트를 바탕으로 다시 시작해요.";
      case "copy_again":
        return `이 대화의 사본과 브랜치가 없어져서 Semper가 ${text}에서 다시 만들었어요. 커밋하지 않은 내용은 되살릴 수 없었어요.`;
      case "one_folder":
        return "이 에이전트는 한 폴더에서만 작업할 수 있어요. 프로젝트의 다른 폴더는 전달되지 않아요.";
      case "servers_missing":
        return `작동하지 않아서 에이전트에 전달하지 않은 서버: ${text}. 설정의 도구 페이지에서 테스트해 보세요.`;
      case "mode":
        return `에이전트가 “${text}” 모드로 전환했어요.`;
      case "work":
        return `이 명령을 중지하지 못했어요: ${text}`;
      case "setting":
        return `이 설정을 적용하지 못했어요: ${text}`;
      case "untracked":
        return `이 폴더의 변경 사항은 추적하거나 되돌릴 수 없어요: ${text}`;
      case "restored_lines":
        return `변경된 부분을 되돌렸어요: ${text}`;
      case "restored":
      case "redone": {
        const names = text.split("\n");
        const what = names.length <= 3 ? names.join(", ") : files(names.length);
        return code === "redone" ? `변경 사항을 다시 적용했어요: ${what}` : `이전 상태로 되돌렸어요: ${what}`;
      }
      case "ended":
        return `에이전트가 중단됐어요(${text}).`;
      case "quota":
        return `계정 한도에 도달했어요: ${text}`;
      case "handover":
        return `이제 ${text} 에이전트가 이어서 작업해요. 다음 메시지를 보낼 때 지금까지의 대화 텍스트가 함께 전달돼요.`;
      case "signed_out":
        return `에이전트에 로그인한 뒤 메시지를 다시 보내세요.${text && `\n${text}`}`;
      case "compacted":
        return "공간을 확보하려고 대화를 요약했어요.";
      case "not_compacted":
        return `에이전트가 대화를 요약하지 못했어요.${text && `\n${text}`}`;
      case "failed":
        return `에이전트가 작업을 계속하지 못했어요: ${text}`;
      default:
        return text;
    }
  },
};
