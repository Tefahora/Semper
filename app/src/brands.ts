/** Matches nothing: no model is called after an agent. */
const NONE = /(?!)/;

/** Who has a logo, and how the models of each are called. */
export const BRANDS = {
  claude: { name: "Claude", models: /claude|opus|sonnet|haiku|fable/ },
  cohere: { name: "Cohere", models: /command-[ar]|aya/ },
  deepseek: { name: "DeepSeek", models: /deepseek/ },
  gemini: { name: "Gemini", models: /gemini/ },
  gemma: { name: "Gemma", models: /gemma/ },
  grok: { name: "Grok", models: /grok/ },
  kimi: { name: "Kimi", models: /kimi/ },
  meta: { name: "Meta", models: /llama|muse/ },
  mimo: { name: "MiMo", models: /mimo/ },
  minimax: { name: "MiniMax", models: /minimax/ },
  mistral: { name: "Mistral", models: /(mis|minis|magis|devs|codes|pix|mix|vox)tral/ },
  nvidia: { name: "NVIDIA", models: /nemotron/ },
  openai: { name: "OpenAI", models: /gpt|codex|\bo[1-9]\b/ },
  qwen: { name: "Qwen", models: /qwen|qwq/ },
  zai: { name: "Z.ai", models: /\bglm/ },
  doubao: { name: "Doubao", models: /doubao|\bseed-/ },
  ernie: { name: "ERNIE", models: /ernie/ },
  granite: { name: "IBM", models: /granite/ },
  inception: { name: "Inception", models: /\bmercury-/ },
  ling: { name: "Ling", models: /\bling-\d|lingsante/ },
  longcat: { name: "LongCat", models: /longcat/ },
  nova: { name: "Nova", models: /\bnova-/ },
  reka: { name: "Reka", models: /\breka-/ },
  sakana: { name: "Sakana", models: /\bfugu/ },
  stepfun: { name: "StepFun", models: /\bstep-?\d|stepaudio/ },
  tencent: { name: "Tencent", models: /hunyuan|\bhy\d/ },
  upstage: { name: "Upstage", models: /\bsolar-/ },
  // Agents that work with the models of others.
  amp: { name: "Amp", models: NONE },
  antigravity: { name: "Antigravity", models: NONE },
  cline: { name: "Cline", models: NONE },
  codebuddy: { name: "CodeBuddy", models: NONE },
  copilot: { name: "GitHub Copilot", models: NONE },
  cursor: { name: "Cursor", models: NONE },
  devin: { name: "Devin", models: NONE },
  goose: { name: "goose", models: NONE },
  junie: { name: "Junie", models: NONE },
  kilo: { name: "Kilo", models: NONE },
  kiro: { name: "Kiro", models: NONE },
  nunc: { name: "Nunc", models: NONE },
  opencode: { name: "OpenCode", models: NONE },
  pi: { name: "Pi", models: NONE },
  poolside: { name: "Poolside", models: /\blaguna-/ },
  qoder: { name: "Qoder", models: NONE },
  // Those that sell the models of others.
  openrouter: { name: "OpenRouter", models: NONE },
  groq: { name: "Groq", models: NONE },
  ollama: { name: "Ollama", models: NONE },
  lmstudio: { name: "LM Studio", models: NONE },
  cerebras: { name: "Cerebras", models: NONE },
  cloudflare: { name: "Cloudflare", models: NONE },
  fireworks: { name: "Fireworks", models: NONE },
  together: { name: "Together", models: NONE },
  perplexity: { name: "Perplexity", models: NONE },
  huggingface: { name: "Hugging Face", models: NONE },
  novita: { name: "Novita", models: NONE },
  nebius: { name: "Nebius", models: NONE },
  vercel: { name: "Vercel", models: NONE },
  azure: { name: "Azure", models: NONE },
  bedrock: { name: "Bedrock", models: NONE },
  github: { name: "GitHub", models: NONE },
  deepinfra: { name: "DeepInfra", models: NONE },
  venice: { name: "Venice", models: NONE },
  baseten: { name: "Baseten", models: NONE },
  alibaba: { name: "Alibaba", models: NONE },
  agnes: { name: "Agnes", models: NONE },
  aihubmix: { name: "AIHubMix", models: NONE },
  aimlapi: { name: "AI/ML API", models: NONE },
  arcee: { name: "Arcee", models: NONE },
  chutes: { name: "Chutes", models: NONE },
  commandcode: { name: "CommandCode", models: NONE },
  crusoe: { name: "Crusoe", models: NONE },
  digitalocean: { name: "DigitalOcean", models: NONE },
  dothoosh: { name: "DotHoosh", models: NONE },
  empiriolabs: { name: "EmpirioLabs", models: NONE },
  friendli: { name: "Friendli", models: NONE },
  gmicloud: { name: "GMI Cloud", models: NONE },
  greenpt: { name: "GreenPT", models: NONE },
  huawei: { name: "Huawei", models: NONE },
  inceptron: { name: "Inceptron", models: NONE },
  ionet: { name: "IO.NET", models: NONE },
  llmgateway: { name: "LLM Gateway", models: NONE },
  modelscope: { name: "ModelScope", models: NONE },
  morph: { name: "Morph", models: NONE },
  phala: { name: "Phala", models: NONE },
  poe: { name: "Poe", models: NONE },
  qiniu: { name: "Qiniu", models: NONE },
  reflection: { name: "Reflection", models: NONE },
  sambanova: { name: "SambaNova", models: NONE },
  sensenova: { name: "SenseNova", models: NONE },
  snowflake: { name: "Snowflake", models: NONE },
  submodel: { name: "submodel", models: NONE },
  volcengine: { name: "Volcengine", models: NONE },
  wafer: { name: "Wafer", models: NONE },
  zenmux: { name: "ZenMux", models: NONE },
};

export type Brand = keyof typeof BRANDS;

/** Only by the name of the model: who sells it can sell those of others. Never a guess. */
export function brandOf(model: string | null | undefined): Brand | null {
  const name = (model ?? "").toLowerCase().split("/").at(-1)!;
  // The one named first: "deepseek-r1-distill-llama" is of DeepSeek.
  const found = (Object.keys(BRANDS) as Brand[])
    .map((brand) => ({ brand, at: name.search(BRANDS[brand].models) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at);
  return found[0]?.brand ?? null;
}

/** Those whose models do not have their name. */
const MAKERS: Partial<Record<Brand, string>> = {
  claude: "Anthropic",
  doubao: "ByteDance",
  ernie: "Baidu",
  gemini: "Google",
  gemma: "Google",
  grok: "xAI",
  kimi: "Moonshot AI",
  ling: "Ant Group",
  longcat: "Meituan",
  mimo: "Xiaomi",
  nova: "Amazon",
  qwen: "Alibaba",
};

/** The name of who makes a model, when it is known. */
export function makerOf(model: string): string | null {
  const brand = brandOf(model);
  return brand && (MAKERS[brand] ?? BRANDS[brand].name);
}

/** Those that sell under another name than the one of the logo, by how their id begins. */
const SELLERS: Record<string, Brand> = {
  "amazon-bedrock": "bedrock",
  "github-copilot": "copilot",
  anthropic: "claude",
  google: "gemini",
  moonshotai: "kimi",
  xai: "grok",
  xiaomi: "mimo",
  zhipuai: "zai",
};

/** Who sells models, by its id, then by how its id or its name begins: "OpenCode Zen" is of OpenCode. */
export function brandOfSeller(id: string, name: string): Brand | null {
  const other = Object.keys(SELLERS).find((one) => id === one || id.startsWith(`${one}-`));
  if (other) return SELLERS[other]!;
  const first = id.split(/[-.]/)[0]!;
  const known = [id.replaceAll("-", ""), first].find((one) => Object.hasOwn(BRANDS, one));
  if (known) return known as Brand;
  const word = name.toLowerCase().split(/[\s/]/)[0];
  return (Object.keys(BRANDS) as Brand[]).find((brand) => BRANDS[brand].name.toLowerCase() === word) ?? null;
}
