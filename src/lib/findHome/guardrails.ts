import { districtStations, rentRates } from "../../data/housingMarket.js";
import type { BudgetModifierId, RentRate } from "../../data/rentGuideData.js";
import { createRentEstimator } from "../calculator/rentEstimate.js";
import type { RoomType } from "../rentAnalysis.js";

/**
 * 租房找房問卷（/find-home）的溫和即時防呆（Soft Warning）規則。
 *
 * 設計原則：
 * - 只提醒、不阻擋送出；正常條件完全不回傳提示。
 * - 前台問卷（Step 1 / Step 2）與後台（LeadsAdmin）共用同一份判斷邏輯。
 * - 不引入重型交通路網資料（transit / localTransitRoute / opencc-js），保持 findHome bundle 輕量。
 */

export type GuardrailSeverity = "warn" | "strong";

export type GuardrailId =
  | "initial-cost-typo"
  | "initial-cost-tight"
  | "rent-below-market"
  | "age-or-structure-tight"
  | "furnished"
  | "must-haves-load"
  | "tight-with-keep"
  | "tight-with-viewing"
  | "visa-short-term"
  | "visa-not-applied"
  | "condition-summary";

export interface GuardrailNotice {
  id: GuardrailId;
  severity: GuardrailSeverity;
  message: string;
  /** 疑似誤填初期費用時，前台顯示一鍵留空按鈕的文字。 */
  actionLabel?: string;
}

export interface GuardrailTag {
  id: string;
  label: string;
  severity: GuardrailSeverity;
  detail: string;
}

export interface GuardrailInput {
  residence?: string;
  visaType?: string;
  visaTypeOther?: string;
  areas?: string;
  layouts?: readonly string[];
  occupants?: number | null;
  rentIdealMan?: string | number | null;
  rentMaxMan?: string | number | null;
  initialCostMaxMan?: string | number | null;
  ageMaxYears?: string | number | null;
  structure?: string;
  mustHaves?: readonly string[];
  adjustable?: readonly string[];
  /** 新版條件題：只有「一定要有」會限制房源，「有的話更好」不列入提醒。 */
  conditionFormat?: number;
  top3?: readonly string[];
  structureRank?: number;
  furnishing?: string;
  initialCostReady?: string;
  onMatch?: string;
}

export interface RentGuardrailsResult {
  visaOther: GuardrailNotice | null;
  initialCost: GuardrailNotice | null;
  rentMarket: GuardrailNotice | null;
  ageOrStructure: GuardrailNotice | null;
  furnished: GuardrailNotice | null;
  mustHavesLoad: GuardrailNotice | null;
  adjustableKeep: GuardrailNotice | null;
  viewingTight: GuardrailNotice | null;
  /** 問卷用的合併提醒：行情、結構、屋齡與設備整理成一則。 */
  summary: GuardrailNotice | null;
  /** 給後台列表與詳情頁一眼辨識的精簡條件提醒標籤。 */
  tags: GuardrailTag[];
  /** 是否命中至少一項偏緊或疑似誤填條件（用於判斷「維持原條件」與「先看房」提醒）。 */
  hasTightCondition: boolean;
}

type RateLayoutKey = "r1" | "k1" | "ldk1" | "ldk2";

const LAYOUT_TO_RATE_KEY: Record<string, RateLayoutKey> = {
  "1R": "r1",
  "1K": "k1",
  "1DK": "k1",
  "1LDK": "ldk1",
  "2K+": "ldk1",
  "2LDK+": "ldk2",
};

const SHORT_TERM_VISA_PATTERN = /觀光|光觀|旅遊|旅游|免簽|免签|短期/;
const VISA_NOT_APPLIED_PATTERN = /尚未申請|還沒申請|未申請|还没申请|尚未申请/;

/** 偵測客人在「想住哪裡」寫的是通勤時間／距離描述而非實際居住區（Step 1 提示與 Step 2 跳過行情共用）。 */
export const COMMUTE_AREA_DESCRIPTION_PATTERN =
  /(?:走路|徒步|步行|分鐘|分钟|分內|分内|分以內|分以内|小時|小时|車程|车程|開車|开车|有車|有车|搭車|搭车|通勤|通學|通学|直達|直达|轉車|转车|經過|经过|可達|可达|方便到|好到)/;

/** 偵測路線沿線或開放往外圍擴張的字眼：這類寫法不該拿單一核心區的高行情硬比。 */
const BROAD_OR_LINE_AREA_PATTERN =
  /(?:沿線|沿线|(?:線|线)(?:$|[\s、,，/／・;；])|近郊|郊區|郊区|周邊|周边|鄰近|邻近|附近[區区]?(?:皆可|都可|也可|也可以|區域|区域)?|皆可|都可|都可以|也可以|也可|都行|不限|便宜|其他區|其他区)/;

const STANDALONE_PREFECTURE_KEYS = new Set([
  "東京", "東京都", "神奈川", "神奈川県", "埼玉", "埼玉県", "千葉", "千葉県",
  "茨城", "茨城県", "栃木", "栃木県", "群馬", "群馬県",
  "大阪", "大阪府", "京都", "京都府", "兵庫", "兵庫県", "奈良", "奈良県",
  "愛知", "愛知県", "福岡", "福岡県", "北海道", "宮城", "宮城県", "広島", "広島県",
  "静岡", "静岡県", "沖縄", "沖縄県",
]);

export function isCommuteAreaDescription(areas: string | undefined): boolean {
  if (!areas) return false;
  const stripped = areas.replace(/(?:\([^)]*\)|（[^）]*）)/g, "").trim();
  return COMMUTE_AREA_DESCRIPTION_PATTERN.test(stripped);
}

// 涵蓋 housingMarket 全部行政區與車站的繁體／簡體／日文新字體異體字對照表（僅 ~1.5 KB，不引入 opencc-js）
const CHAR_VARIANTS: Record<string, string> = {
  ノ: "の", 之: "の", ヶ: "の", ヵ: "の", が: "の",
  东: "東", 两: "両", 丰: "豊", 乌: "烏", 乐: "楽", 习: "習", 乡: "郷", 仓: "倉",
  來: "来", 俁: "俣", 儿: "児", 兒: "児", 內: "内", 兩: "両", 关: "関", 冈: "岡",
  冢: "塚", 冲: "沖", 别: "別", 动: "動", 势: "勢", 區: "区", 华: "華", 协: "協",
  厅: "庁", 厦: "廈", 县: "県", 参: "参", 參: "参", 叶: "葉", 后: "後", 哄: "鬨",
  园: "園", 圆: "円", 國: "国", 圓: "円", 圣: "聖", 场: "場", 增: "増", 壽: "寿",
  头: "頭", 姬: "姫", 孙: "孫", 學: "学", 实: "実", 宫: "宮", 實: "実", 寶: "宝",
  岁: "歳", 岛: "島", 嶋: "島", 嶽: "岳", 巌: "岩", 巢: "巣", 师: "師", 带: "帯",
  帶: "帯", 并: "並", 广: "広", 库: "庫", 应: "応", 廣: "広", 廳: "庁", 张: "張",
  彌: "弥", 德: "徳", 总: "総", 惠: "恵", 愿: "願", 應: "応", 戶: "戸", 户: "戸",
  护: "護", 摄: "摂", 攝: "摂", 斋: "斎", 无: "無", 曲: "麹", 會: "会", 机: "機",
  杂: "雑", 极: "極", 桥: "橋", 條: "条", 检: "検", 榮: "栄", 樂: "楽", 樱: "桜",
  橫: "横", 檢: "検", 櫻: "桜", 歲: "歳", 气: "気", 氣: "気", 汤: "湯", 沟: "溝",
  泽: "沢", 洼: "窪", 浓: "濃", 涩: "渋", 淺: "浅", 渊: "淵", 游: "遊", 满: "満",
  滨: "浜", 滩: "灘", 滿: "満", 澀: "渋", 澁: "渋", 澤: "沢", 濑: "瀬", 濱: "浜",
  瀨: "瀬", 灣: "湾", 热: "熱", 爱: "愛", 狹: "狭", 獨: "独", 當: "当", 盐: "塩",
  盘: "盤", 眞: "真", 种: "種", 稻: "稲", 穗: "穂", 站: "駅", 竝: "並", 竞: "競",
  筑: "築", 筿: "篠", 絲: "糸", 經: "経", 綠: "緑", 縣: "県", 總: "総", 繩: "縄",
  纪: "紀", 纲: "綱", 线: "線", 练: "練", 经: "経", 给: "給", 绫: "綾", 绳: "縄",
  绿: "緑", 胜: "勝", 臺: "台", 與: "与", 舍: "舎", 艺: "芸", 苏: "蘇", 荣: "栄",
  药: "薬", 莊: "庄", 莲: "蓮", 莺: "鶯", 萤: "蛍", 萬: "万", 藏: "蔵", 藝: "芸",
  藥: "薬", 蘆: "芦", 螢: "蛍", 见: "見", 讚: "讃", 调: "調", 豐: "豊", 贺: "賀",
  赞: "讃", 车: "車", 轩: "軒", 轮: "輪", 边: "辺", 迹: "蹟", 邊: "辺", 邻: "隣",
  鄉: "郷", 鄰: "隣", 鐮: "鎌", 鐵: "鉄", 钟: "鐘", 铁: "鉄", 铃: "鈴", 银: "銀",
  锦: "錦", 镰: "鎌", 长: "長", 關: "関", 门: "門", 间: "間", 阳: "陽", 难: "難",
  雙: "双", 雜: "雑", 霸: "覇", 靜: "静", 须: "須", 领: "領", 额: "額", 飞: "飛",
  饰: "飾", 馆: "館", 驛: "駅", 马: "馬", 驹: "駒", 驿: "駅", 體: "体", 鳍: "鰭",
  鸟: "鳥", 鸭: "鴨", 鸿: "鴻", 鹃: "鵑", 鹄: "鵠", 鹤: "鶴", 鹭: "鷺", 鹰: "鷹",
  鹽: "塩", 麴: "麹", 黑: "黒", 齊: "斉", 齋: "斎", 齐: "斉", 龍: "竜", 龙: "竜",
  龜: "亀", 龟: "亀", 蔘: "参",
};

export function normalizePlace(value: string): string {
  let out = "";
  let prev = "";
  for (const ch of value.trim()) {
    const resolved = ch === "々" && prev ? prev : (CHAR_VARIANTS[ch] ?? ch);
    out += resolved;
    prev = resolved;
  }
  return out;
}

const RATE_BY_DISTRICT_KEY = new Map<string, RentRate>();
const CITY_AVG_BY_PREFIX = new Map<string, RentRate>();
for (const rate of rentRates) {
  const key = normalizePlace(rate.district);
  RATE_BY_DISTRICT_KEY.set(key, rate);
  if (key.endsWith("（市平均）")) {
    const city = key.replace("（市平均）", "");
    CITY_AVG_BY_PREFIX.set(city, rate);
    if (city.endsWith("市")) CITY_AVG_BY_PREFIX.set(city.slice(0, -1), rate);
  }
}

const STATION_TO_RATES = new Map<string, RentRate[]>();
for (const [district, stations] of Object.entries(districtStations)) {
  const rate = RATE_BY_DISTRICT_KEY.get(normalizePlace(district));
  if (!rate) continue;
  for (const station of stations) {
    const baseName = station.name.replace(/\s*(?:\([^)]*\)|（[^）]*）)/g, "").trim();
    const key = normalizePlace(baseName).replace(/駅$/, "");
    const list = STATION_TO_RATES.get(key) ?? [];
    if (!list.includes(rate)) list.push(rate);
    STATION_TO_RATES.set(key, list);
  }
}

const PREFECTURE_HINTS: Record<string, string> = {
  大阪: "大阪", 大阪市: "大阪", 大阪府: "大阪",
  京都: "京都", 京都市: "京都", 京都府: "京都",
  神戸: "兵庫", 神戸市: "兵庫", 兵庫: "兵庫",
  名古屋: "愛知", 名古屋市: "愛知", 愛知: "愛知",
  札幌: "北海道", 札幌市: "北海道", 北海道: "北海道",
  福岡: "福岡", 福岡市: "福岡",
  仙台: "宮城", 仙台市: "宮城", 宮城: "宮城",
  広島: "廣島", 広島市: "廣島",
  横浜: "神奈川", 横浜市: "神奈川", 川崎: "神奈川", 川崎市: "神奈川", 神奈川: "神奈川",
  埼玉: "埼玉", さいたま: "埼玉", 埼玉市: "埼玉",
  千葉: "千葉", 千葉市: "千葉",
};

const CITY_PREFIX_BY_REGION: Record<string, string> = {
  大阪: "大阪市",
  京都: "京都市",
  兵庫: "神戸市",
  愛知: "名古屋市",
  北海道: "札幌市",
  福岡: "福岡市",
  宮城: "仙台市",
  廣島: "広島市",
};

function parsePositiveNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(String(value).replace(/[,，\s]/g, ""));
  return Number.isFinite(num) && num > 0 ? num : null;
}

/** 辨識 areas 文字中對應到的行政區行情列；遇到通勤描述、路線沿線、大範圍縣市或開放字眼一律跳過，寧可漏報絕不誤判。 */
export function matchAreaRates(areas: string | undefined): RentRate[] {
  if (!areas || !areas.trim()) return [];
  // 先去掉括號內補充說明（如「練馬區(方便到池袋、新宿的地方都可)」），避免把括號內的通勤目標當成居住區
  const stripped = areas.replace(/(?:\([^)]*\)|（[^）]*）)/g, " ").trim();
  if (!stripped) return [];

  // Layer 1：偵測到通勤時間／距離描述（如「澀谷 走路10分鐘」「新宿、通勤30分內」）→ 跳過行情比對
  if (COMMUTE_AREA_DESCRIPTION_PATTERN.test(stripped)) return [];

  // Layer 2：含路線沿線、近郊、鄰近區域、皆可／不限等開放語意 → 不拿單一高價區硬比
  if (BROAD_OR_LINE_AREA_PATTERN.test(stripped)) return [];

  const tokens = stripped
    .split(/[、,，\s/／・;；「」【】]+/)
    .map(token => token.trim())
    .filter(Boolean);
  if (tokens.length === 0) return [];

  // 若整段文字明確提到特定城市（如「大阪、中央區」），優先嘗試組合成「大阪市中央區」
  let regionHint: string | null = null;
  for (const raw of tokens) {
    const norm = normalizePlace(raw).replace(/(?:周辺|一帯|付近|附近|為主|为主)$/, "");
    if (PREFECTURE_HINTS[norm]) {
      regionHint = PREFECTURE_HINTS[norm];
      break;
    }
  }

  const matched: RentRate[] = [];
  const pushRate = (rate: RentRate | undefined) => {
    if (rate && !matched.includes(rate)) matched.push(rate);
  };
  let hasBroadPrefecture = false;

  for (const raw of tokens) {
    const cleaned = normalizePlace(raw)
      .replace(/(?:周辺|一帯|付近|附近|為主|为主)$/, "")
      .trim();
    if (!cleaned) continue;

    const bare = cleaned.replace(/駅$/, "");
    const cityPrefix = regionHint ? CITY_PREFIX_BY_REGION[regionHint] : undefined;
    const candidates = [
      ...(cityPrefix ? [`${cityPrefix}${bare}`, `${cityPrefix}${bare}区`] : []),
      bare,
      `${bare}区`,
      `${bare}市`,
    ];

    const direct = candidates.map(c => RATE_BY_DISTRICT_KEY.get(c)).find(Boolean);
    if (direct) {
      pushRate(direct);
      continue;
    }

    // 若是單純的都道府縣名（如「澀谷、埼玉」「東京、千葉」），先標記起來；
    // 只有當該縣市純粹當作同組其他行政區的前綴（例如「大阪、中央區」→「大阪市中央區」）才不算寬泛範圍
    if (STANDALONE_PREFECTURE_KEYS.has(bare)) {
      const prefixRegion = PREFECTURE_HINTS[bare];
      const pairedWithSameRegionWard = Boolean(
        prefixRegion &&
          CITY_PREFIX_BY_REGION[prefixRegion] &&
          tokens.some(other => {
            if (other === raw) return false;
            const ob = normalizePlace(other).replace(/(?:周辺|一帯|付近|附近|為主|为主|駅)$/, "");
            const cp = CITY_PREFIX_BY_REGION[prefixRegion];
            return RATE_BY_DISTRICT_KEY.has(`${cp}${ob}`) || RATE_BY_DISTRICT_KEY.has(`${cp}${ob}区`);
          }),
      );
      if (!pairedWithSameRegionWard) hasBroadPrefecture = true;
      continue;
    }

    const cityAvg = CITY_AVG_BY_PREFIX.get(bare);
    if (cityAvg) {
      pushRate(cityAvg);
      continue;
    }

    // 只有在明確帶站名（如「高圓寺」「池袋」「吉祥寺站」）且剛好在車站表內時才回推行政區
    const stationRates = STATION_TO_RATES.get(bare);
    if (stationRates?.length) {
      const scoped = regionHint ? stationRates.filter(r => r.region === regionHint) : stationRates;
      for (const r of scoped.length ? scoped : stationRates) pushRate(r);
    }
  }

  // 若混填了寬泛縣市（如「澀谷、埼玉」），不拿澀谷單區行情去質疑客人預算
  if (hasBroadPrefecture) return [];

  return matched;
}

const RATE_KEY_LABEL: Record<RateLayoutKey, string> = {
  r1: "1R",
  k1: "1K／1DK",
  ldk1: "1LDK／2K",
  ldk2: "2LDK 以上",
};

export interface AreaBenchmark {
  benchmarkMan: number;
  areaLabel: string;
  layoutLabel: string;
}

/** 依已選地區與房型，取較親民的基準月租與對應區名（供透明顯示）；無法高信心辨識時回傳 null。 */
export function resolveAreaBenchmark(
  areas: string | undefined,
  layouts: readonly string[] | undefined,
): AreaBenchmark | null {
  const rates = matchAreaRates(areas);
  if (rates.length === 0) return null;

  const keys = (layouts ?? [])
    .map(layout => LAYOUT_TO_RATE_KEY[layout])
    .filter((key): key is RateLayoutKey => Boolean(key));
  const layoutKeys: RateLayoutKey[] = keys.length > 0 ? [...new Set(keys)] : ["k1"];

  let lowest = Infinity;
  let lowestKey: RateLayoutKey = layoutKeys[0];
  for (const rate of rates) {
    for (const key of layoutKeys) {
      const parsed = parseFloat(rate[key]);
      if (Number.isFinite(parsed) && parsed > 0 && parsed < lowest) {
        lowest = parsed;
        lowestKey = key;
      }
    }
  }
  if (!Number.isFinite(lowest)) return null;

  const uniqueNames = [...new Set(rates.map(r => r.district.replace("（市平均）", "")))];
  const areaLabel = uniqueNames.length <= 3
    ? uniqueNames.join("・")
    : `${uniqueNames.slice(0, 2).join("・")}等區`;
  const pickedLayouts = (layouts ?? []).filter(l => LAYOUT_TO_RATE_KEY[l] === lowestKey);
  const layoutLabel = pickedLayouts.length === 1 ? pickedLayouts[0] : RATE_KEY_LABEL[lowestKey];

  return { benchmarkMan: lowest, areaLabel, layoutLabel };
}

/** 依已選地區與房型，取較親民的基準月租（萬円）；無法辨識時回傳 null。 */
export function resolveAreaBenchmarkMan(
  areas: string | undefined,
  layouts: readonly string[] | undefined,
): number | null {
  return resolveAreaBenchmark(areas, layouts)?.benchmarkMan ?? null;
}

function formatMan(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** 預算不夠時，會明顯推高租金或減少房源的條件。 */
const HARD_CONDITION_LABEL: Record<string, string> = {
  "non-wood": "非木造", rc: "RC 造", elevator: "電梯", autolock: "一樓門禁", washbasin: "獨立洗面台",
};

/** 把行情、結構、屋齡與設備整理成一則提醒，最多點名兩項需要取捨的條件；沒有需要取捨的就不提醒。 */
function buildConditionSummary({ input, mustHaves, structure, ageMax, benchmark, budgetTight, rentMarket, ageOrStructure }: {
  input: GuardrailInput; mustHaves: readonly string[]; structure?: string; ageMax: number | null; benchmark: AreaBenchmark | null;
  budgetTight: boolean; rentMarket: GuardrailNotice | null; ageOrStructure: GuardrailNotice | null;
}): GuardrailNotice | null {
  const ordered = mustHaves.filter(id => id !== "furnished");
  if (structure && structure !== "any") ordered.splice((input.structureRank ?? 1) - 1, 0, structure);
  const isAge = ageMax !== null && ageMax <= 15;
  const hard = [
    ...ordered.filter(id => HARD_CONDITION_LABEL[id] && (budgetTight || (id === "rc" && ageOrStructure))),
    ...(isAge && (budgetTight || ageOrStructure) ? ["age"] : []),
  ].slice(0, 2);
  const label = (id: string) => `「${id === "age" ? `屋齡 ${ageMax} 年內` : HARD_CONDITION_LABEL[id]}」`;

  const parts: string[] = [];
  if (hard.length === 2) parts.push(`${label(hard[0])}與${label(hard[1])}會讓選擇明顯變少，建議先保留較在意的一項。`);
  else if (hard[0] === "age") parts.push(`${label("age")}會讓選擇明顯變少；若能放寬到 20 年內，選擇會較多。`);
  else if (hard[0] === "rc") parts.push(`${label("rc")}會讓選擇明顯變少；若能接受鐵骨造，選擇會較多。`);
  else if (hard[0]) parts.push(`${label(hard[0])}會讓選擇明顯變少；若這項最重要，建議提高預算或擴大地區。`);
  if (budgetTight && ordered.includes("pets")) parts.push("「可養寵物」的房源較少，押金也可能增加，建議提高預算或擴大地區。");
  if (ordered.includes("no-key-money") && ordered.includes("no-deposit")) parts.push("同時指定免禮金與免押金，選擇會較有限；若主要想降低初期費用，可先保留其中一項。");
  if (mustHaves.includes("furnished")) parts.push("附家具家電的房源較少，租金也常較高；若能接受空屋，可改用租借或購買二手。");
  else if (budgetTight && ordered.includes("free-internet")) parts.push("「免費網路」多數情況可在入住後自行申辦，不一定要列為必要條件。");
  else if (budgetTight && ordered.includes("bidet")) parts.push("「免治馬桶」可在取得房東同意後自行加裝，不一定要列為必要條件。");

  let opening = "";
  if (rentMarket && benchmark) {
    const start = Math.ceil(benchmark.benchmarkMan * 0.78 * 2) / 2;
    opening = `以「${benchmark.areaLabel}」的 ${benchmark.layoutLabel} 來看，目前市場常見起跳約 ${formatMan(start)} 萬円，高於您的月租上限。`;
    if (!parts.length) parts.push("建議提高預算，或一併考慮鄰近地區與沿線較外圍的車站。");
  } else if (budgetTight && benchmark && parts.length) {
    opening = `以「${benchmark.areaLabel}」的 ${benchmark.layoutLabel} 來看，您的月租上限接近或低於行情，條件越多，符合的房源會越少。`;
  }
  if (!parts.length) return null;
  const lead = hard.length ? (opening ? "其中" : "以目前的月租上限，") : "";
  return { id: "condition-summary", severity: rentMarket?.severity ?? "warn", message: `${opening}${lead}${parts.join("")}` };
}

export interface ReferenceRentRow { district: string; r1: number; k1: number; ldk1: number }
export const TOKYO_WARDS = "東京 23 區";
/** 收合時先列的主要地區；沒列到的縣市取租金最高的六個。 */
const FEATURED: Record<string, readonly string[]> = {
  [TOKYO_WARDS]: ["新宿區", "豐島區", "中野區", "板橋區", "練馬區", "足立區"],
  神奈川: ["橫濱市西區", "橫濱市中區", "橫濱市神奈川區", "橫濱市港北區", "川崎市中原區", "川崎市川崎區"],
  大阪: ["大阪市北區", "大阪市中央區", "大阪市西區", "大阪市浪速區", "大阪市天王寺區", "大阪市淀川區"],
};
const REFERENCE_GROUPS = new Map<string, (typeof rentRates)[number][]>();
for (const rate of rentRates) {
  if (![rate.r1, rate.k1, rate.ldk1].every(value => parseFloat(value) > 0)) continue;
  const group = rate.region === "東京都" ? (rate.district.endsWith("區") ? TOKYO_WARDS : "東京 市部") : rate.region;
  REFERENCE_GROUPS.set(group, [...(REFERENCE_GROUPS.get(group) ?? []), rate]);
}
export const REFERENCE_MAIN_REGIONS: readonly string[] = [TOKYO_WARDS, "神奈川", "大阪"];
export const REFERENCE_REGIONS: readonly string[] = [...REFERENCE_GROUPS.keys()];

/**
 * 刊登平均視為「15～30 年、非木造」；其他選項沿用租屋健檢的加減價，兩邊金額才會一致。
 * 15 年內：5 年內 +1 萬、5～10 年 +5 千、10～15 年 0，取中間的 +5 千。
 */
export const REFERENCE_AGES = [
  { id: "within15", label: "15 年內", mods: ["age_within_10y"] },
  { id: "from15to30", label: "15～30 年", mods: [] },
  { id: "over30", label: "30 年以上", mods: ["age_over_30y"] },
] as const satisfies readonly { id: string; label: string; mods: readonly BudgetModifierId[] }[];
export const REFERENCE_STRUCTURES = [
  { id: "wood", label: "木造", mods: ["wooden"] },
  { id: "non-wood", label: "非木造", mods: [] },
  { id: "elevator", label: "非木造＋電梯", mods: ["autolock_elevator"] },
] as const satisfies readonly { id: string; label: string; mods: readonly BudgetModifierId[] }[];

/** 參考行情（萬円），依 1K 由高到低。 */
export function referenceRents(region: string = TOKYO_WARDS, all = true, age = "from15to30", structure = "non-wood"): ReferenceRentRow[] {
  const calcModifiers = [
    ...(REFERENCE_AGES.find(option => option.id === age)?.mods ?? []),
    ...(REFERENCE_STRUCTURES.find(option => option.id === structure)?.mods ?? []),
  ];
  const man = (calcDistrict: string, calcRoomType: RoomType) =>
    createRentEstimator({ calcDistrict, calcRoomType, calcModifiers, calcStation: "none" }).getCalculatedRent() / 10000;
  const rows = (REFERENCE_GROUPS.get(region) ?? [])
    .map(({ district }) => ({ district, r1: man(district, "r1"), k1: man(district, "k1"), ldk1: man(district, "ldk1") }))
    .sort((a, b) => b.k1 - a.k1);
  if (all) return rows;
  const featured = FEATURED[region];
  return featured ? rows.filter(row => featured.includes(row.district)) : rows.slice(0, 6);
}
export const referenceRentDate = (region: string) =>
  (REFERENCE_GROUPS.get(region) ?? []).map(rate => rate.sourceDate ?? "").sort().at(-1) ?? "";

/** 月租欄位旁的一句行情：認得出地區就用該區，認不出就用三個參考地區。 */
export function rentHint(areas: string | undefined, layouts: readonly string[] | undefined): string {
  const benchmark = resolveAreaBenchmark(areas, layouts);
  if (benchmark) {
    const many = matchAreaRates(areas).length > 1;
    return `參考行情：${benchmark.areaLabel}的 ${benchmark.layoutLabel}，平均月租${many ? "較低的一區" : ""}約 ${formatMan(benchmark.benchmarkMan)} 萬円。`;
  }
  const picked = (layouts ?? []).map(layout => LAYOUT_TO_RATE_KEY[layout]);
  const key = picked.includes("r1") ? "r1" : picked.includes("k1") || !picked.length ? "k1" : "ldk1";
  const rows = referenceRents().filter(row => ["新宿區", "中野區", "足立區"].includes(row.district));
  return `參考行情（${RATE_KEY_LABEL[key]} 平均月租）：${rows.map(row => `${row.district}約 ${formatMan(row[key])} 萬円`).join("、")}。`;
}

/** 評估租房問卷所有即時防呆條件，回傳前台提示與後台標籤。 */
export function evaluateRentGuardrails(
  input: GuardrailInput,
  decision?: { onMatch?: string; applicationRoutes?: readonly string[] },
): RentGuardrailsResult {
  const rentIdeal = parsePositiveNumber(input.rentIdealMan);
  const rentMax = parsePositiveNumber(input.rentMaxMan);
  const initialCost = parsePositiveNumber(input.initialCostMaxMan);
  const ageMax = parsePositiveNumber(input.ageMaxYears);
  const isNewFormat = Boolean(input.conditionFormat);
  const mustHaves = isNewFormat
    ? [...(input.top3 ?? []).filter(id => id !== "furnished"), ...(input.furnishing === "required" ? ["furnished"] : [])]
    : input.mustHaves ?? [];
  const structure = isNewFormat && !input.structureRank ? undefined : input.structure;
  const adjustable = input.adjustable ?? [];
  const onMatch = decision?.onMatch ?? input.onMatch;
  const monthlyRef = rentMax ?? rentIdeal;

  const tags: GuardrailTag[] = [];

  // 5. 第 1 步「其他簽證」觀光／未申請即時提醒
  let visaOther: GuardrailNotice | null = null;
  if (input.visaType === "other" && SHORT_TERM_VISA_PATTERN.test(input.visaTypeOther || "")) {
    const message =
      "觀光、免簽等短期停留身分，通常無法申請一般長期租約，可考慮月租公寓或 Share House。送出後，我會依您的情況說明可行方案。";
    visaOther = { id: "visa-short-term", severity: "warn", message };
    tags.push({ id: "visa-short-term", label: "特殊簽證", severity: "warn", detail: message });
  } else if (input.visaType === "other" && VISA_NOT_APPLIED_PATTERN.test(input.visaTypeOther || "")) {
    const message = "簽證尚未申請時，也可以先了解行情與流程；正式申請租屋時，通常需要提供簽證或 COE 的辦理進度。";
    visaOther = { id: "visa-not-applied", severity: "warn", message };
    tags.push({ id: "visa-not-applied", label: "簽證未申請", severity: "warn", detail: message });
  }

  if (input.initialCostReady === "reduce") {
    tags.push({ id: "initial-cost-reduce", label: "初期想壓低", severity: "warn", detail: "客人希望壓低初期費用，可優先找免禮金、免押金的物件。" });
  }

  // 1. 初期費用即時防呆（維持 < 月租 4 倍為第二級門檻）
  let initialCostNotice: GuardrailNotice | null = null;
  if (initialCost !== null && monthlyRef !== null) {
    if (initialCost < monthlyRef * 2) {
      const low = Math.round(monthlyRef * 4);
      const high = Math.round(monthlyRef * 6);
      const message =
        `日本租屋初期費用包含首月租金、保證費、火災險與仲介費等，一般約為月租的 4～6 倍（約 ${low}～${high} 萬円）。您填的金額低於一般入住開銷，如果是誤填單位或不確定，可以先清除留空。`;
      initialCostNotice = {
        id: "initial-cost-typo",
        severity: "strong",
        message,
        actionLabel: "先留空（不設上限）",
      };
      tags.push({ id: "initial-cost-typo", label: "初期疑誤填", severity: "strong", detail: message });
    } else if (initialCost < monthlyRef * 4) {
      const threshold = Math.round(monthlyRef * 4);
      const message =
        `這個上限低於月租 4 倍（約 ${threshold} 萬円），實務上大多只能找免禮金／免押金方案，可選房源會大幅縮小。`;
      initialCostNotice = {
        id: "initial-cost-tight",
        severity: "warn",
        message,
      };
      tags.push({ id: "initial-cost-tight", label: "初期偏低", severity: "warn", detail: message });
    }
  }

  // 2. 月租 × 地區 × 屋齡 × 建築結構 即時行情防呆
  const benchmark = resolveAreaBenchmark(input.areas, input.layouts);
  const benchmarkMan = benchmark?.benchmarkMan ?? null;

  let rentMarket: GuardrailNotice | null = null;
  if (benchmark !== null && benchmarkMan !== null && rentMax !== null && rentMax < benchmarkMan * 0.78) {
    // 以 0.5 萬円為單位無條件進位，確保顯示的市場起跳價高於目前輸入的月租上限
    const floorStartMan = Math.ceil(benchmarkMan * 0.78 * 2) / 2;
    const isFarBelow = rentMax < benchmarkMan * 0.65;
    const severity: GuardrailSeverity = isFarBelow ? "strong" : "warn";
    const message =
      `以您填寫的「${benchmark.areaLabel}」（${benchmark.layoutLabel}）來看，目前市場常見起跳約 ${formatMan(floorStartMan)} 萬円左右；如果也接受鄰近區域或沿線較外圍的車站，選擇會多很多。`;
    rentMarket = { id: "rent-below-market", severity, message };
    tags.push({
      id: "rent-below-market",
      label: isFarBelow ? "預算過低" : "預算偏緊",
      severity,
      detail: message,
    });
  }

  let ageOrStructure: GuardrailNotice | null = null;
  if (rentMax !== null) {
    const ageTight =
      ageMax !== null &&
      ageMax <= 15 &&
      (benchmarkMan !== null ? rentMax <= benchmarkMan : rentMax <= 8.5);
    const rcTight =
      structure === "rc" &&
      (benchmarkMan !== null ? rentMax <= benchmarkMan * 0.9 : rentMax <= 8.5);

    if (ageTight || rcTight) {
      const message = ageTight
        ? `指定屋齡 ${ageMax} 年內，租金通常比同區中古高出約 1～2 成；搭配目前月租上限會大幅縮小房源。若能放寬到 20 年內，選擇會較多。`
        : "指定鋼筋混凝土（RC／SRC 造）的租金通常比同區一般物件高出約 1～2 成；搭配目前月租上限會大幅縮小房源。若願意考慮「非木造（鐵骨造以上）」或稍放寬預算，選擇會多很多。";
      ageOrStructure = { id: "age-or-structure-tight", severity: "warn", message };
      tags.push({
        id: "age-or-structure-tight",
        label: ageTight ? "築淺低預算" : "RC 低預算",
        severity: "warn",
        detail: message,
      });
    }
  }

  // 3. 勾選「家具家電」即時提醒
  let furnished: GuardrailNotice | null = null;
  if (mustHaves.includes("furnished")) {
    const message =
      "日本一般長期租賃以空屋為主，指定「附家具家電」會大幅縮小可選房源，租金也常偏高；若能接受空屋搭配租借或二手家電，選擇會多很多。";
    furnished = { id: "furnished", severity: "warn", message };
    tags.push({ id: "furnished", label: "家具家電", severity: "warn", detail: message });
  }

  // 4a. 雙免（免禮金＋免押金）或條件過多（>= 6 項）合併提示
  const hasDoubleZero = mustHaves.includes("no-key-money") && mustHaves.includes("no-deposit");
  const hasManyMustHaves = mustHaves.length >= 6;
  let mustHavesLoad: GuardrailNotice | null = null;
  if (hasDoubleZero || hasManyMustHaves) {
    const message =
      hasDoubleZero && hasManyMustHaves
        ? "同時指定免禮金、免押金並勾選多項條件會大幅縮小可選房源，建議在下方「最不能妥協」先排好最在意的 3 項。"
        : hasDoubleZero
          ? "同時要求免禮金與免押金會篩掉不少房源，熱門區域的選擇會更有限。"
          : "目前勾選的條件較多，同時全部符合的房源會偏少，建議在下方「最不能妥協」標出最優先的 3 項。";
    mustHavesLoad = { id: "must-haves-load", severity: "warn", message };
    if (hasDoubleZero) tags.push({ id: "double-zero", label: "雙免", severity: "warn", detail: message });
    if (hasManyMustHaves) tags.push({ id: "many-must-haves", label: "條件多", severity: "warn", detail: message });
  }

  // 4b. 偏緊條件＋「維持原條件」
  const petsTight =
    mustHaves.includes("pets") &&
    rentMax !== null &&
    (benchmarkMan !== null ? rentMax <= benchmarkMan : rentMax <= 8.5);

  // 新版：預算不高於行情時，「一定要有」裡會推高租金的條件也算偏緊。
  const budgetTight = benchmarkMan !== null && rentMax !== null && rentMax <= benchmarkMan;
  const summary = isNewFormat
    ? buildConditionSummary({ input, mustHaves, structure, ageMax, benchmark, budgetTight, rentMarket, ageOrStructure })
    : null;
  const mustTight = isNewFormat && budgetTight && Boolean(summary);

  const hasTightCondition = Boolean(
    mustTight ||
    initialCostNotice ||
      rentMarket ||
      ageOrStructure ||
      furnished ||
      mustHavesLoad ||
      petsTight,
  );

  // Step 3 看房提醒聚焦於真正「條件緊／競爭高」的情況，排除單純把初期費用單位打錯（< 2x）時的誤觸
  const hasCompetitiveTightCondition = Boolean(
    mustTight ||
    initialCostNotice?.id === "initial-cost-tight" ||
      rentMarket ||
      ageOrStructure ||
      furnished ||
      mustHavesLoad ||
      petsTight,
  );

  let adjustableKeep: GuardrailNotice | null = null;
  if (hasTightCondition && adjustable.includes("keep")) {
    const message =
      "若選擇「維持原條件」，可能需要較長時間等待。勾選 1～2 項可調整的方向，會較容易找到合適物件。";
    adjustableKeep = { id: "tight-with-keep", severity: "warn", message };
    tags.push({ id: "tight-with-keep", label: "維持原條件", severity: "warn", detail: message });
  }

  // 6. Step 3：希望先看房，但人在海外、預算條件偏緊或條件很多時提醒
  let viewingTight: GuardrailNotice | null = null;
  const conditionCount = mustHaves.length + (structure ? 1 : 0) + (isNewFormat ? (input.mustHaves ?? []).filter(id => id !== "furnished").length : 0);
  const overseas = input.residence === "overseas";
  const competitive = hasCompetitiveTightCondition || (isNewFormat && budgetTight);
  if (onMatch === "view-first" && (overseas || competitive || conditionCount >= 6)) {
    const reasons = [
      overseas ? "人在海外時，較難配合實際看房的時間。" : "",
      competitive ? "以目前的預算與條件，符合的物件較少，競爭也較激烈。" : conditionCount >= 6 ? "條件較多時，符合的物件較少，競爭也較激烈。" : "",
    ].join("");
    const accepted = ["advance-application", "advance-contract"].every(id => decision?.applicationRoutes?.includes(id));
    const message = `${reasons}條件好的物件常在前房客退租前，就以先行申請或先行契約成交，不一定有機會先看房。${accepted ? "" : "若可以接受，建議在下方一併勾選這兩種申請方式。"}`;
    viewingTight = { id: "tight-with-viewing", severity: "warn", message };
    tags.push({ id: "tight-with-viewing", label: overseas && !competitive ? "海外要看房" : "偏緊要看房", severity: "warn", detail: message });
  }

  return {
    visaOther,
    initialCost: initialCostNotice,
    rentMarket,
    ageOrStructure,
    furnished,
    mustHavesLoad,
    adjustableKeep,
    viewingTight,
    summary,
    tags,
    hasTightCondition,
  };
}
