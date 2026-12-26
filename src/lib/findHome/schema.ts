import { VISA_TYPES, VISA_TYPES_WITHOUT_PROCESS } from "../visaOptions.js";

/**
 * 找房需求問卷（/find-home）的欄位定義與驗證。
 *
 * 前端表單與後端 API 共用這一份：選項、必填規則、互斥規則只寫一次，
 * 前端擋下的錯誤後端也一定擋得下（後端是唯一的安全邊界，前端只是為了體驗）。
 *
 * 個資原則（使用者定案，見 docs/LEADS_ADMIN.md）：
 *   - 只收稱呼（綽號可）＋一種聯絡方式＋找房需求；不收真名、電話、證件、收入。
 *   - 聯絡方式只保留到「已聯絡上」或送出後 30 天，之後刪除；稱呼與需求保留。
 */

export type Option<T extends string = string> = { id: T; label: string };

export const MOVE_IN_OPTIONS = [
  { id: "1m", label: "1 個月內" },
  { id: "2m", label: "2 個月內" },
  { id: "3m", label: "3 個月內" },
  { id: "flexible", label: "不急" },
  { id: "date", label: "指定日期" },
] as const satisfies readonly Option[];

export const REASON_OPTIONS = [
  { id: "lease-end", label: "租約到期" },
  { id: "commute", label: "通勤通學" },
  { id: "moving-to-japan", label: "赴日" },
  { id: "job-change", label: "轉職" },
  { id: "transfer", label: "轉勤" },
  { id: "upgrade", label: "想住更好" },
  { id: "other", label: "其他" },
] as const satisfies readonly Option[];
/** 2026-12-08 拿掉的選項：新問卷不能再選，只留著讓舊紀錄在後台照樣顯示中文。 */
export const LEGACY_REASON_OPTIONS = [
  { id: "living-together", label: "同居" },
  { id: "just-looking", label: "先看看" },
] as const satisfies readonly Option[];
export const REASON_LABEL_OPTIONS: readonly Option[] = [...REASON_OPTIONS, ...LEGACY_REASON_OPTIONS];

export const RESIDENCE_OPTIONS = [
  { id: "japan", label: "日本" },
  { id: "overseas", label: "海外" },
] as const satisfies readonly Option[];

/**
 * 簽證種類（在留資格）：和費用試算共用 src/lib/visaOptions.ts 的清單（代號一致，之後可直接帶進費用試算），
 * 問卷另外多「其他（自填）」。
 */
export const VISA_TYPE_OPTIONS = [
  ...VISA_TYPES.map(({ value, shortLabel }) => ({ id: value, label: shortLabel })),
  { id: "other", label: "其他" },
] as const satisfies readonly Option[];

export const GENDER_OPTIONS = [
  { id: "male", label: "男性" },
  { id: "female", label: "女性" },
  { id: "no-answer", label: "其他／不想回答" },
] as const satisfies readonly Option[];

export const AGE_RANGE_OPTIONS = [
  { id: "under-20", label: "未滿 20 歲" },
  { id: "20s", label: "20–29 歲" },
  { id: "30s", label: "30–39 歲" },
  { id: "40s", label: "40–49 歲" },
  { id: "50s", label: "50–59 歲" },
  { id: "60plus", label: "60 歲以上" },
] as const satisfies readonly Option[];

/** 不需要再問簽證辦理進度的身分。 */
export const NO_VISA_PROCESS: readonly string[] = VISA_TYPES_WITHOUT_PROCESS;

export const RENT_ORDER_ERROR = "最高月租需大於或等於理想月租。";

/** 初期費用估算：月租的 4～6 倍；理想與最高都有填就各算一個，相同或只填一個時只列一個。 */
export function initialCostEstimates(idealMan: number, maxMan: number): { label: string; rent: number; low: number; high: number }[] {
  const rents = idealMan > 0 && maxMan > 0 && idealMan !== maxMan
    ? [{ label: "理想", rent: idealMan }, { label: "最高", rent: maxMan }]
    : [{ label: "", rent: maxMan || idealMan }].filter(item => item.rent > 0);
  return rents.map(item => ({ ...item, low: Math.round(item.rent * 4), high: Math.round(item.rent * 6) }));
}

/** 簽證辦理進度（海外、且需要辦簽證時才問）。 */
export const VISA_OPTIONS = [
  { id: "issued", label: "已核發" },
  { id: "applying", label: "申請中" },
  { id: "not-yet", label: "還沒申請" },
  { id: "unsure", label: "不確定" },
] as const satisfies readonly Option[];

type VisaProgressId = (typeof VISA_OPTIONS)[number]["id"];
interface VisaProgressQuestion {
  /** 問卷題目。 */
  question: string;
  hint?: string;
  options: readonly { id: VisaProgressId; label: string }[];
  /** 文字版與後台的欄位名稱、內容。 */
  summaryLabel: string;
  summary: Record<VisaProgressId, string>;
}

const VISA_PROGRESS_COE: VisaProgressQuestion = {
  question: "是否已取得在留資格認定證明書（COE）？",
  hint: "由日本的入管核發，通常由學校、公司或家人在日本代為申請。",
  options: [{ id: "issued", label: "已取得" }, { id: "applying", label: "申請中" }, { id: "not-yet", label: "尚未申請" }, { id: "unsure", label: "不確定" }],
  summaryLabel: "COE（在留資格認定證明書）",
  summary: { issued: "已取得", applying: "尚未取得（申請中）", "not-yet": "尚未取得（尚未申請）", unsure: "不確定" },
};

const VISA_PROGRESS_STICKER: VisaProgressQuestion = {
  question: "護照上是否已貼有簽證？",
  hint: "打工度假或 J-Find 簽證核發後，會貼在護照內頁。",
  options: [{ id: "issued", label: "已貼簽證" }, { id: "applying", label: "申請中" }, { id: "not-yet", label: "尚未申請" }, { id: "unsure", label: "不確定" }],
  summaryLabel: "護照簽證",
  summary: { issued: "已貼簽證", applying: "尚未貼簽（申請中）", "not-yet": "尚未貼簽（尚未申請）", unsure: "不確定" },
};

const VISA_PROGRESS_GENERAL: VisaProgressQuestion = {
  question: "簽證辦理進度",
  options: VISA_OPTIONS,
  summaryLabel: "簽證辦理進度",
  summary: { issued: "已核發", applying: "申請中", "not-yet": "還沒申請", unsure: "不確定" },
};

/** 依簽證種類決定要問 COE、護照簽證或一般進度；儲存的代號相同，舊資料可以照常顯示。 */
export function visaProgressQuestion(visaType?: string): VisaProgressQuestion {
  if (!visaType || visaType === "other" || NO_VISA_PROCESS.includes(visaType)) return VISA_PROGRESS_GENERAL;
  return visaType === "打工度假" ? VISA_PROGRESS_STICKER : VISA_PROGRESS_COE;
}

export const LAYOUT_OPTIONS = [
  { id: "1R", label: "1R" },
  { id: "1K", label: "1K" },
  { id: "1DK", label: "1DK" },
  { id: "1LDK", label: "1LDK" },
  { id: "2K+", label: "2K／2DK" },
  { id: "2LDK+", label: "2LDK 以上" },
] as const satisfies readonly Option[];

/** 想要的條件：和費用試算的設備項目一致（中文），另加室內洗衣機放置區、朝南。 */
export const MUST_HAVE_OPTIONS = [
  { id: "second-floor", label: "2 樓以上" },
  { id: "pets", label: "可養寵物" },
  { id: "washbasin", label: "獨立洗面台" },
  { id: "bidet", label: "免治馬桶" },
  { id: "autolock", label: "一樓門禁自動門" },
  { id: "elevator", label: "電梯" },
  { id: "separate-bath", label: "乾濕分離" },
  { id: "furnished", label: "家具家電" },
  { id: "no-key-money", label: "免禮金" },
  { id: "no-deposit", label: "免押金" },
  { id: "free-internet", label: "免費網路" },
  { id: "balcony", label: "附陽台" },
  { id: "two-burner", label: "爐具 2 口以上" },
  { id: "city-gas", label: "都市瓦斯" },
  { id: "indoor-washer", label: "室內洗衣機放置區" },
  { id: "south-facing", label: "朝南" },
] as const satisfies readonly Option[];

/** 舊版問卷用過、現在改由下拉選單處理的條件：只用於顯示舊資料，不再出現在問卷上。 */
export const LEGACY_MUST_HAVE_OPTIONS = [
  { id: "near-station", label: "車站 10 分內" },
  { id: "newer-building", label: "屋齡 20 年內" },
] as const satisfies readonly Option[];
/** 勾了「可養寵物」才問：種類決定能找的房子（很多只限小型犬或不可養貓）。 */
export const PET_KIND_OPTIONS = [
  { id: "cat", label: "貓" },
  { id: "small-dog", label: "小型犬" },
  { id: "large-dog", label: "中大型犬" },
  { id: "other", label: "其他" },
] as const satisfies readonly Option[];
export const PET_COUNT_OPTIONS = [
  { id: "1", label: "1 隻" },
  { id: "2", label: "2 隻" },
  { id: "3", label: "3 隻以上" },
] as const satisfies readonly Option[];
export type PetKind = Ids<typeof PET_KIND_OPTIONS>;
/** 「貓 1 隻、小型犬 2 隻、其他（兔子）1 隻」 */
export function petSummary(r: { petKinds?: readonly string[]; petCounts?: Partial<Record<string, number>>; petOther?: string }) {
  return (r.petKinds ?? []).map(kind => {
    const name = kind === "other" ? `其他${r.petOther ? `（${r.petOther}）` : ""}` : PET_KIND_OPTIONS.find(o => o.id === kind)?.label ?? kind;
    const n = r.petCounts?.[kind];
    return n ? `${name}${kind === "other" && r.petOther ? "" : " "}${PET_COUNT_OPTIONS.find(o => o.id === String(n))?.label ?? n + " 隻"}` : name;
  }).join("、");
}

export const MUST_HAVE_LABEL_OPTIONS: readonly Option[] = [...MUST_HAVE_OPTIONS, ...LEGACY_MUST_HAVE_OPTIONS];

/** 徒步到車站（分鐘上限，0 = 不限）。 */
export const WALK_OPTIONS = [
  { id: "0", label: "不限" },
  { id: "5", label: "5 分內" },
  { id: "10", label: "10 分內" },
  { id: "15", label: "15 分內" },
  { id: "20", label: "20 分內" },
] as const satisfies readonly Option[];

/** 屋齡上限（年，0 = 不限），與費用試算相同的級距。 */
export const AGE_OPTIONS = [
  { id: "0", label: "不限" },
  ...[3, 5, 7, 10, 15, 20, 25, 30, 40, 50].map(year => ({ id: String(year), label: `${year} 年內` })),
] as readonly Option[];

/** 建築結構：問「最低接受到哪一種」。 */
export const STRUCTURE_OPTIONS = [
  { id: "any", label: "不限" },
  { id: "non-wood", label: "非木造（鐵骨造以上）" },
  { id: "rc", label: "鋼筋混凝土以上（RC・SRC 造）" },
] as const satisfies readonly Option[];

/** 家具家電：日本多為空屋出租，獨立成一題，不再放在條件清單裡。 */
export const FURNISHING_OPTIONS = [
  { id: "own", label: "可以，家具家電自行準備" },
  { id: "rental", label: "可以，想了解租借或二手" },
  { id: "required", label: "一定要附家具家電" },
] as const satisfies readonly Option[];

/** 初期費用：先給估算金額，再問能不能準備。 */
export const INITIAL_COST_READY_OPTIONS = [
  { id: "ok", label: "可以準備" },
  { id: "reduce", label: "希望壓低" },
  { id: "unsure", label: "還不確定" },
] as const satisfies readonly Option[];

/** 新版條件題（一定要有最多 3 項／有的話更好）的格式代號；沒有這個欄位的是舊問卷。 */
export const CONDITION_FORMAT = 2;
export const MUST_LIMIT = 3;
const STRUCTURE_CONDITIONS = [
  { id: "non-wood", label: "非木造（鐵骨造以上）" },
  { id: "rc", label: "RC・SRC 造" },
] as const satisfies readonly Option[];
/** 新版條件題的選項：建築結構和設備放在一起選，家具家電另外問。 */
export const CONDITION_OPTIONS: readonly Option[] = [...STRUCTURE_CONDITIONS, ...MUST_HAVE_OPTIONS.filter(option => option.id !== "furnished")];
export const isStructureCondition = (id: string) => STRUCTURE_CONDITIONS.some(option => option.id === id);

interface ConditionFields { mustHaves: readonly string[]; top3: readonly string[]; structure?: string; structureRank?: number }
/** 「一定要有」的完整順序（把建築結構插回客人點選的位置）。 */
export function mustConditions(r: ConditionFields): string[] {
  const list = r.top3.filter(id => id !== "furnished");
  if (r.structureRank && r.structure && r.structure !== "any") list.splice(r.structureRank - 1, 0, r.structure);
  return list;
}
/** 「有的話更好」：已勾選、但不在「一定要有」裡的條件。 */
export function niceConditions(r: ConditionFields): string[] {
  const extras = r.mustHaves.filter(id => id !== "furnished" && !r.top3.includes(id));
  return r.structure && r.structure !== "any" && !r.structureRank ? [r.structure, ...extras] : extras;
}
/** 由兩組選擇組回儲存格式。 */
export function buildConditions(must: readonly string[], nice: readonly string[], furnished: boolean) {
  const rank = must.findIndex(isStructureCondition);
  const top3 = must.filter(id => !isStructureCondition(id));
  const extras = nice.filter(id => !isStructureCondition(id) && !top3.includes(id));
  return {
    top3,
    mustHaves: [...top3, ...extras, ...(furnished ? ["furnished"] : [])],
    structure: rank >= 0 ? must[rank] : nice.find(isStructureCondition),
    structureRank: rank >= 0 ? rank + 1 : undefined,
  };
}

export const ADJUSTABLE_OPTIONS = [
  { id: "budget", label: "提高預算" },
  { id: "area", label: "擴大地區" },
  { id: "age", label: "屋齡較舊" },
  { id: "walk", label: "走路遠一點" },
  { id: "size", label: "小一點" },
  { id: "equipment", label: "放寬設備" },
  { id: "keep", label: "維持原條件" },
] as const satisfies readonly Option[];

export const ON_MATCH_OPTIONS = [
  { id: "apply-asap", label: "想儘快申請" },
  { id: "view-first", label: "希望先看房（內見）" },
  { id: "compare", label: "想多比較幾間" },
  { id: "market-only", label: "先了解行情就好" },
] as const satisfies readonly Option[];

/** 可以接受的申請方式（說明文字用租屋指南的 applicationRoutes，標題必須一致）。 */
export const APPLICATION_ROUTE_OPTIONS = [
  { id: "general", label: "一般申請" },
  { id: "advance-application", label: "先行申請" },
  { id: "advance-contract", label: "先行契約" },
] as const satisfies readonly Option[];

/** 最小面積（㎡ 以上，"" = 不限）。 */
export const MIN_AREA_OPTIONS = [
  { id: "", label: "不限" },
  ...[15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80].map(sqm => ({ id: String(sqm), label: `${sqm}㎡ 以上` })),
] as readonly Option[];

export const IF_NOT_FOUND_OPTIONS = [
  { id: "adjust", label: "調整條件" },
  { id: "reconsider", label: "再評估" },
  { id: "wait", label: "繼續等" },
  { id: "pause", label: "暫停" },
] as const satisfies readonly Option[];

export const OTHER_AGENTS_OPTIONS = [
  { id: "yes", label: "有" },
  { id: "no", label: "沒有" },
  { id: "maybe", label: "可能會" },
] as const satisfies readonly Option[];

export const CONTACT_CHANNEL_OPTIONS = [
  { id: "line", label: "LINE" },
  { id: "wechat", label: "WeChat" },
  { id: "email", label: "Email" },
] as const satisfies readonly Option[];

export const CONTACT_TIME_OPTIONS = [
  { id: "weekday-day", label: "平日白天" },
  { id: "weekday-evening", label: "平日晚上" },
  { id: "weekend", label: "週末" },
  { id: "any", label: "都可以" },
] as const satisfies readonly Option[];

type Ids<T extends readonly Option[]> = T[number]["id"];
export type MoveIn = Ids<typeof MOVE_IN_OPTIONS>;
export type Reason = Ids<typeof REASON_OPTIONS>;
export type Residence = Ids<typeof RESIDENCE_OPTIONS>;
export type Visa = Ids<typeof VISA_OPTIONS>;
export type VisaType = Ids<typeof VISA_TYPE_OPTIONS>;
export type Gender = Ids<typeof GENDER_OPTIONS>;
export type AgeRange = Ids<typeof AGE_RANGE_OPTIONS>;
export type Layout = Ids<typeof LAYOUT_OPTIONS>;
export type MustHave = Ids<typeof MUST_HAVE_OPTIONS> | Ids<typeof LEGACY_MUST_HAVE_OPTIONS>;
export type Structure = Ids<typeof STRUCTURE_OPTIONS>;
export type Adjustable = Ids<typeof ADJUSTABLE_OPTIONS>;
export type OnMatch = Ids<typeof ON_MATCH_OPTIONS>;
export type IfNotFound = Ids<typeof IF_NOT_FOUND_OPTIONS>;
export type ApplicationRoute = Ids<typeof APPLICATION_ROUTE_OPTIONS>;
export type OtherAgents = Ids<typeof OTHER_AGENTS_OPTIONS>;
/** whatsapp 已不再提供，只保留型別讓舊資料能正常顯示。 */
export type ContactChannel = Ids<typeof CONTACT_CHANNEL_OPTIONS> | "whatsapp";
export type ContactTime = Ids<typeof CONTACT_TIME_OPTIONS>;

/** 客人填的需求（後台修改也是改這一包，變更紀錄比對的也是這一包）。 */
export interface Requirement {
  gender?: Gender; // 必填（舊資料可能沒有）
  ageRange?: AgeRange; // 必填（舊資料可能沒有）
  moveIn: MoveIn;
  moveInDate?: string; // YYYY-MM-DD，moveIn = date 時必填
  reasons: Reason[];
  reasonOther?: string;
  residence: Residence;
  entryDate?: string; // YYYY-MM-DD，海外必填
  visaType?: VisaType; // 必填（舊資料可能沒有）
  visaTypeOther?: string; // visaType = other 時必填
  nationality?: string; // 海外必填
  visa?: Visa; // 海外且需要辦簽證時必填
  areas: string;
  commuteTarget?: string;
  occupants: number;
  layouts: Layout[];
  minAreaSqm?: number;
  walkMaxMin?: number; // 徒步到車站上限（分），0 或沒有 = 不限
  ageMaxYears?: number; // 屋齡上限（年），0 或沒有 = 不限
  structure?: Structure;
  rentIdealMan: number; // 萬円，含管理費
  rentMaxMan: number;
  initialCostMaxMan?: number;
  /** 2 = 新版條件題：top3 是「一定要有」，mustHaves 其餘是「有的話更好」。 */
  conditionFormat?: typeof CONDITION_FORMAT;
  /** 建築結構在「一定要有」裡的順位；沒有代表「有的話更好」。 */
  structureRank?: number;
  furnishing?: Ids<typeof FURNISHING_OPTIONS>;
  initialCostReady?: Ids<typeof INITIAL_COST_READY_OPTIONS>;
  mustHaves: MustHave[];
  top3: MustHave[];
  adjustable: Adjustable[];
  petKinds?: PetKind[]; // 勾「可養寵物」時必填
  /** 每一種各幾隻：1～3（3 = 3 隻以上）。 */
  petCounts?: Partial<Record<PetKind, number>>;
  petOther?: string; // 選「其他」時必填：是什麼動物
}

export interface Decision {
  onMatch: OnMatch;
  applicationRoutes?: ApplicationRoute[];
  ifNotFound?: IfNotFound;
  otherAgents?: OtherAgents;
  note?: string;
}

export interface ContactInput {
  channel: ContactChannel;
  value: string;
}

export interface FindHomeSubmission {
  nickname: string;
  contact: ContactInput;
  contactTimes: ContactTime[];
  requirement: Requirement;
  decision: Decision;
  privacyAck: true;
}

/** 隱私權政策版本：條文改了就改這裡，同意紀錄會存下當時的版本。 */
export const PRIVACY_POLICY_VERSION = "2026-11-10.4";

export const LIMITS = {
  nickname: 30,
  areas: 120,
  commuteTarget: 120,
  reasonOther: 80,
  visaTypeOther: 40,
  petOther: 30,
  nationality: 30,
  note: 500,
  contact: 100,
  maxOccupants: 8,
  maxRentMan: 200,
  maxAreaSqm: 300,
} as const;

export type FieldErrors = Record<string, string>;

const has = <T extends readonly Option[]>(options: T, value: unknown): value is Ids<T> =>
  typeof value === "string" && options.some(option => option.id === value);

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}

function pickMany<T extends readonly Option[]>(options: T, value: unknown): Ids<T>[] {
  if (!Array.isArray(value)) return [];
  const picked = value.filter(item => has(options, item)) as Ids<T>[];
  return [...new Set(picked)];
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(String(value).replace(/[,，\s]/g, ""));
  return Number.isFinite(number) ? number : null;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * 正規化聯絡方式並檢查格式。回傳空字串代表不合格。
 * 只做「明顯不是聯絡方式」的檢查，不嘗試驗證帳號是否真的存在。
 */
export function normalizeContact(channel: ContactChannel, raw: unknown): string {
  const value = cleanText(raw, LIMITS.contact);
  if (!value) return "";
  switch (channel) {
    case "email": {
      const email = value.toLowerCase();
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : "";
    }
    case "whatsapp": {
      // 國碼＋號碼；允許空白、連字號、括號，存成 +886912345678 這種形式。
      const digits = value.replace(/[\s\-()（）]/g, "");
      return /^\+?\d{8,15}$/.test(digits) ? (digits.startsWith("+") ? digits : `+${digits}`) : "";
    }
    case "line":
    case "wechat": {
      // LINE／WeChat ID：英數、底線、點、連字號；也接受貼上 @ 開頭的寫法。
      const id = value.replace(/^@/, "");
      return /^[A-Za-z0-9._-]{3,40}$/.test(id) ? id : "";
    }
  }
}

export const CONTACT_PLACEHOLDER: Record<ContactChannel, string> = {
  line: "您的 LINE ID",
  wechat: "您的 WeChat ID",
  email: "you@example.com",
  whatsapp: "+886 912 345 678",
};

export const CONTACT_ERROR: Record<ContactChannel, string> = {
  line: "請確認一下 LINE ID（需為 3–40 碼英數字）。",
  wechat: "請確認一下 WeChat ID（需為 3–40 碼英數字）。",
  email: "Email 格式看起來不太對，請再檢查一下。",
  whatsapp: "請填含國碼的電話號碼，例如 +886 912 345 678。",
};

/** 每一步要檢查的欄位，前端按「下一步」時只驗證這一步。 */
export type StepId = 1 | 2 | 3 | 4;

/**
 * lenient：後台修改用。舊資料沒有後來才加的欄位（簽證種類、國籍），後台改其他欄位時不因此被擋。
 */
export function validateRequirement(input: any, step?: StepId, lenient = false): { value: Requirement; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const check = (s: StepId) => step === undefined || step === s;

  const moveIn = has(MOVE_IN_OPTIONS, input?.moveIn) ? input.moveIn : undefined;
  const residence = has(RESIDENCE_OPTIONS, input?.residence) ? input.residence : undefined;
  const occupants = toNumber(input?.occupants);
  const minArea = toNumber(input?.minAreaSqm);
  const rentIdeal = toNumber(input?.rentIdealMan);
  const rentMax = toNumber(input?.rentMaxMan);
  const initialCost = toNumber(input?.initialCostMaxMan);
  // 後台修改舊資料時保留舊版條件代號，避免被當成「客人刪掉了」而記成變更。
  const mustHaves = pickMany(lenient ? MUST_HAVE_LABEL_OPTIONS : MUST_HAVE_OPTIONS, input?.mustHaves) as MustHave[];
  let adjustable = pickMany(ADJUSTABLE_OPTIONS, input?.adjustable);
  if (adjustable.includes("keep") && adjustable.length > 1) adjustable = ["keep"];

  const value: Requirement = {
    moveIn: moveIn as MoveIn,
    reasons: pickMany(REASON_OPTIONS, input?.reasons),
    residence: residence as Residence,
    areas: cleanText(input?.areas, LIMITS.areas),
    occupants: occupants === null ? 0 : Math.round(occupants),
    layouts: pickMany(LAYOUT_OPTIONS, input?.layouts),
    rentIdealMan: rentIdeal ?? 0,
    rentMaxMan: rentMax ?? 0,
    mustHaves,
    // 最不能妥協只能從已勾選的條件挑，最多 3 項；取消勾選某條件時自動剔除。
    top3: (pickMany(MUST_HAVE_LABEL_OPTIONS, input?.top3) as MustHave[]).filter(id => mustHaves.includes(id)).slice(0, 3),
    adjustable,
  };

  if (check(1)) {
    if (has(GENDER_OPTIONS, input?.gender)) value.gender = input.gender;
    else if (!lenient) errors.gender = "請選擇性別。";
    if (has(AGE_RANGE_OPTIONS, input?.ageRange)) value.ageRange = input.ageRange;
    else if (!lenient) errors.ageRange = "請選擇年齡層。";
    if (!moveIn) errors.moveIn = "請選擇預計入住時間。";
    if (moveIn === "date") {
      if (isValidDate(input?.moveInDate)) value.moveInDate = input.moveInDate;
      else errors.moveInDate = "請選擇入住日期。";
    }
    if (value.reasons.includes("other")) {
      const other = cleanText(input?.reasonOther, LIMITS.reasonOther);
      if (other) value.reasonOther = other;
    }
    if (!residence) errors.residence = "請選擇目前住在日本或海外。";
    if (has(VISA_TYPE_OPTIONS, input?.visaType)) value.visaType = input.visaType;
    else if (!lenient) errors.visaType = "請選擇簽證種類。";
    if (value.visaType === "other") {
      const other = cleanText(input?.visaTypeOther, LIMITS.visaTypeOther);
      if (other) value.visaTypeOther = other;
      else if (!lenient) errors.visaTypeOther = "請填寫簽證種類。";
    }
    const nationality = cleanText(input?.nationality, LIMITS.nationality);
    if (nationality) value.nationality = nationality;
    else if (!lenient) errors.nationality = "請填寫國籍。";
    if (residence === "overseas") {
      if (isValidDate(input?.entryDate)) value.entryDate = input.entryDate;
      else if (!lenient || input?.entryDate) errors.entryDate = "請選擇預計入境日期（大概的日期也可以）。";
      if (!value.visaType || !NO_VISA_PROCESS.includes(value.visaType)) {
        if (has(VISA_OPTIONS, input?.visa)) value.visa = input.visa;
        else if (!lenient) errors.visa = visaProgressQuestion(value.visaType) === VISA_PROGRESS_GENERAL ? "請選擇簽證辦理進度。" : "請選擇目前的辦理狀況。";
      }
    }
    if (!value.areas) errors.areas = "請填想住的地區、路線或車站。";
    const commute = cleanText(input?.commuteTarget, LIMITS.commuteTarget);
    if (commute) value.commuteTarget = commute;
    if (!occupants || occupants < 1 || occupants > LIMITS.maxOccupants) errors.occupants = `入住人數請填 1–${LIMITS.maxOccupants} 人。`;
    if (value.layouts.length === 0) errors.layouts = "請至少選一種房型。";
    if (minArea !== null) {
      if (minArea <= 0 || minArea > LIMITS.maxAreaSqm) errors.minAreaSqm = "面積請填 1–300 ㎡。";
      else value.minAreaSqm = Math.round(minArea);
    }
  }

  if (check(2)) {
    if (rentIdeal === null || rentIdeal <= 0 || rentIdeal > LIMITS.maxRentMan) errors.rentIdealMan = "請填理想月租（萬円）。";
    if (rentMax === null || rentMax <= 0 || rentMax > LIMITS.maxRentMan) errors.rentMaxMan = "請填最高月租（萬円）。";
    if (rentIdeal !== null && rentMax !== null && rentMax > 0 && rentIdeal > rentMax) errors.rentMaxMan = RENT_ORDER_ERROR;
    if (initialCost !== null) {
      if (initialCost <= 0 || initialCost > 1000) errors.initialCostMaxMan = "初期費用請填 1–1000 萬円之間，或先留空。";
      else value.initialCostMaxMan = initialCost;
    }
    const walk = toNumber(input?.walkMaxMin);
    if (walk !== null && WALK_OPTIONS.some(option => option.id === String(walk)) && walk > 0) value.walkMaxMin = walk;
    const age = toNumber(input?.ageMaxYears);
    if (age !== null && AGE_OPTIONS.some(option => option.id === String(age)) && age > 0) value.ageMaxYears = age;
    if (has(STRUCTURE_OPTIONS, input?.structure) && input.structure !== "any") value.structure = input.structure;
    if (input?.conditionFormat === CONDITION_FORMAT) {
      value.conditionFormat = CONDITION_FORMAT;
      const rank = toNumber(input?.structureRank);
      if (value.structure && rank !== null && Number.isInteger(rank) && rank >= 1 && rank <= MUST_LIMIT) value.structureRank = rank;
      if (has(FURNISHING_OPTIONS, input?.furnishing)) value.furnishing = input.furnishing;
      else if (!lenient) errors.furnishing = "請選擇能否接受空屋。";
      if (has(INITIAL_COST_READY_OPTIONS, input?.initialCostReady)) value.initialCostReady = input.initialCostReady;
      else if (!lenient) errors.initialCostReady = "請選擇初期費用的準備狀況。";
      value.top3 = value.top3.filter(id => id !== "furnished").slice(0, value.structureRank ? MUST_LIMIT - 1 : MUST_LIMIT);
      value.mustHaves = [...mustHaves.filter(id => id !== "furnished"), ...(value.furnishing === "required" ? ["furnished" as MustHave] : [])];
    }
    if (adjustable.length === 0) errors.adjustable = "請至少選一項；若都不想調整可以選「維持原條件」。";
    if (mustHaves.includes("pets" as MustHave)) {
      const petKinds = pickMany(PET_KIND_OPTIONS, input?.petKinds);
      if (petKinds.length) value.petKinds = petKinds;
      else if (!lenient) errors.petKinds = "請選寵物種類。";
      // 每一種各問幾隻（貓 1 隻、小型犬 2 隻…）
      const counts: Partial<Record<PetKind, number>> = {};
      for (const kind of petKinds) {
        const n = toNumber(input?.petCounts?.[kind]);
        if (n !== null && PET_COUNT_OPTIONS.some(option => option.id === String(n))) counts[kind] = n;
      }
      if (petKinds.length && Object.keys(counts).length) value.petCounts = counts;
      if (!lenient && petKinds.some(kind => !counts[kind])) errors.petCounts = "請選每一種各幾隻。";
      if (petKinds.includes("other")) {
        const other = cleanText(input?.petOther, LIMITS.petOther);
        if (other) value.petOther = other;
        else if (!lenient) errors.petOther = "請填是什麼動物。";
      }
    }
    if (value.conditionFormat) {
      if (!lenient && mustConditions(value).length === 0) errors.top3 = "請至少選一項一定要有的條件。";
    } else if (!lenient && mustHaves.length === 0) errors.mustHaves = "請至少選一項想要的條件。";
    else if (!lenient && value.top3.length === 0) errors.top3 = "請至少選一項最不能妥協的條件。";
  }

  return { value, errors };
}

/** requireRoutes：租房問卷要求至少選一種申請方式（買房問卷、後台修改不要求）。 */
export function validateDecision(input: any, check = true, requireRoutes = false): { value: Decision; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const value: Decision = { onMatch: input?.onMatch };
  if (!check) return { value, errors };
  if (!has(ON_MATCH_OPTIONS, input?.onMatch)) errors.onMatch = "請選擇找到合適物件時的打算。";
  const routes = pickMany(APPLICATION_ROUTE_OPTIONS, input?.applicationRoutes);
  if (routes.length) value.applicationRoutes = routes;
  else if (requireRoutes) errors.applicationRoutes = "請至少選一種可以接受的申請方式。";
  if (has(IF_NOT_FOUND_OPTIONS, input?.ifNotFound)) value.ifNotFound = input.ifNotFound;
  if (has(OTHER_AGENTS_OPTIONS, input?.otherAgents)) value.otherAgents = input.otherAgents;
  const note = cleanMultiline(input?.note, LIMITS.note);
  if (note) value.note = note;
  return { value, errors };
}

export function validateContactStep(input: any): {
  value: Pick<FindHomeSubmission, "nickname" | "contact" | "contactTimes">;
  errors: FieldErrors;
} {
  const errors: FieldErrors = {};
  const nickname = cleanText(input?.nickname, LIMITS.nickname);
  const channel: ContactChannel = has(CONTACT_CHANNEL_OPTIONS, input?.contact?.channel) ? input.contact.channel : "line";
  const contactValue = normalizeContact(channel, input?.contact?.value);
  if (!nickname) errors.nickname = "請填一個稱呼，綽號也可以。";
  if (!contactValue) {
    errors.contact = cleanText(input?.contact?.value, LIMITS.contact) ? CONTACT_ERROR[channel] : "請留下一種聯絡方式。";
  }
  if (input?.privacyAck !== true) errors.privacyAck = "請先勾選同意，我才能透過這些資料聯絡您。";
  return {
    value: { nickname, contact: { channel, value: contactValue }, contactTimes: pickMany(CONTACT_TIME_OPTIONS, input?.contactTimes) },
    errors,
  };
}

/** 整份問卷一次驗證（後端用；前端送出前也跑一次）。 */
export function validateSubmission(input: any): { ok: boolean; value?: FindHomeSubmission; errors?: FieldErrors } {
  const requirement = validateRequirement(input?.requirement);
  const decision = validateDecision(input?.decision, true, true);
  const contact = validateContactStep(input);
  const errors = { ...requirement.errors, ...decision.errors, ...contact.errors };
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      ...contact.value,
      requirement: requirement.value,
      decision: decision.value,
      privacyAck: true,
    },
  };
}

/** 欄位屬於哪一步：後端回傳錯誤時，前端跳回第一個有錯的步驟。 */
export const FIELD_STEP: Record<string, StepId> = {
  gender: 1, ageRange: 1, moveIn: 1, moveInDate: 1, residence: 1, visaType: 1, visaTypeOther: 1, nationality: 1, entryDate: 1, visa: 1, areas: 1, occupants: 1, layouts: 1, minAreaSqm: 1,
  rentIdealMan: 2, rentMaxMan: 2, initialCostMaxMan: 2, initialCostReady: 2, furnishing: 2, adjustable: 2, mustHaves: 2, top3: 2, petKinds: 2, petCounts: 2, petOther: 2,
  onMatch: 3, applicationRoutes: 3,
  nickname: 4, contact: 4, privacyAck: 4,
};

export function labelOf(options: readonly Option[], id: string | undefined): string {
  return options.find(option => option.id === id)?.label ?? (id || "—");
}

export function labelsOf(options: readonly Option[], ids: readonly string[] | undefined): string {
  if (!ids || ids.length === 0) return "—";
  return ids.map(id => labelOf(options, id)).join("、");
}

/** 來源標記白名單（網址 ?from= 或 ?source=）；其他字串一律記成 other，避免任意字串寫進資料。 */
export const LEAD_SOURCES = ["website", "line", "instagram", "threads", "facebook", "listing", "calculator", "ai", "wechat", "qr", "direct", "other"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export function normalizeLeadSource(value: unknown): LeadSource {
  if (typeof value !== "string" || !value.trim()) return "direct";
  const source = value.trim().toLowerCase();
  if (source === "ig") return "instagram";
  if (source === "fb") return "facebook";
  return (LEAD_SOURCES as readonly string[]).includes(source) ? (source as LeadSource) : "other";
}

export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  website: "官網", line: "LINE", instagram: "Instagram", threads: "Threads", facebook: "Facebook",
  listing: "圖紙分析", calculator: "費用試算", ai: "AI 顧問", wechat: "WeChat", qr: "QR Code", direct: "直接開啟", other: "其他",
};
