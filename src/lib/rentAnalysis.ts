import { findLocalTransitRoute } from "./localTransitRoute.js";
import { getBudgetModifier, getBudgetModifierPrice, type BudgetModifierId } from "../data/rentGuideData.js";
import type { StationInfo } from "../data/stationData.js";
import { rentRates, districtStations } from "../data/housingMarket.js";
import { TAMA_CITIES } from "./calcRules.js";
import { toJapanesePlaceName, toJapaneseStationName } from "./transit.js";
import { matchRentDistricts, nearbyStationNames, normalizeRentLocations, normalizeRentPrefecture } from "./rentLocations.js";

export type RoomType = "r1" | "k1" | "ldk1" | "ldk2" | "ldk3";

/** 內部代碼 → 日本實際的格局群組簡寫。 */
export const ROOM_TYPE_LABEL: Record<RoomType, string> = {
  r1: "1R",
  k1: "1K",
  ldk1: "1LDK",
  ldk2: "2LDK",
  ldk3: "3LDK+"
};

/** 完整說明標籤 */
export const ROOM_TYPE_DETAIL_LABEL: Record<RoomType, string> = {
  r1: "1R",
  k1: "1K（包含 1DK）",
  ldk1: "1LDK（包含 2K、2DK）",
  ldk2: "2LDK（包含 3K、3DK）",
  ldk3: "3LDK+（代表 3LDK、4K、4DK；不混入 4LDK以上）"
};

/** 包含格局說明標籤 (Hover 顯示) */
export const ROOM_TYPE_INCLUDES_LABEL: Record<RoomType, string | null> = {
  r1: null,
  k1: "包含 1DK",
  ldk1: "包含 2K、2DK",
  ldk2: "包含 3K、3DK",
  ldk3: "代表 3LDK、4K、4DK"
};


export interface RentSearchCriteria {
  roomType: RoomType;
  areaMin?: number | null;
  minBudget?: number | null;
  maxBudget?: number | null;
  budgetIncludesFees?: boolean | null;
  district?: string | null;
  districts?: string[];
  station?: string | null;
  stations?: string[];
  line?: string | null;
  lines?: string[];
  walkMinutes?: number | null;
  commuteStation?: string | null;
  commuteStations?: string[];
  /** 進城方向可擇一，例如「所沢至池袋、生田至新宿」。 */
  commuteDestinationsAreAlternatives?: boolean;
  commuteMinutes?: number | null;
  /** 理想通勤時間；commuteMinutes 保留為最長可接受時間。 */
  commutePreferredMinutes?: number | null;
  /**
   * 距通勤目的地最多幾站，例如「池袋五六站就能到」＝ 6。
   *
   * 這是使用者很常講、但用時間或行政區都表達不出來的條件：一條線橫跨的行政區
   * 行情差距極大（西武池袋線從豐島區到所澤市），只用「沿線」當範圍會把 0 站的
   * 池袋本身與 20 站外的所澤一起算進行情，估出來的區間對應不到任何真實地點。
   */
  commuteMaxStations?: number | null;
  locationPreference?: string | null;
  nearbyAmenity?: string | null;
  amenityWalkMinutes?: number | null;
  buildingAgeMax?: number | null;
  visaType?: string | null;
  visaYears?: number | null;
  applicationChannel?: "domestic" | "overseas" | null;
  structure?: string | null;
  autoLock?: boolean;
  floorMin?: number | null;
  balcony?: boolean;
  gasBurnersMin?: number | null;
  freeInternet?: boolean;
  /** 招租條件明確為禮金 0。 */
  noKeyMoney?: boolean;
  /** 招租條件明確為敷金／押金 0。 */
  noDeposit?: boolean;
  lpGasAccepted?: boolean;
  cityGasRequired?: boolean;
  petsAllowed?: boolean;
  petType?: string | null;
  separateBath?: boolean;
  washbasin?: boolean;
  bidet?: boolean;
  elevator?: boolean;
  furnished?: boolean;
  furnishedPriority?: "required" | "preferred" | "uncertain" | null;
  buildingAgePriority?: "required" | "preferred" | "uncertain" | null;
  commuteDirectRequired?: boolean;
  /** 原文提到的學校、公司或地標全名。 */
  destinationPlace?: string | null;
  /** 由名稱查到的位置說明，顯示給使用者核對。 */
  destinationNote?: string | null;
  /** 希望住在學校或公司旁邊、走路可到；此時沒有搭車通勤的目的地。 */
  livesNearDestination?: boolean;
  unverifiedConditions?: string[];
  tower?: boolean;
  /** 希望入住的時間，例如「9月底」。日本物件多在入住前 1～2 個月才釋出，會影響開始看房的時機。 */
  moveInTiming?: string | null;
  /** 同住人數；影響格局建議與審查時的續柄資料。 */
  householdSize?: number | null;
  /** 原文列出多套替代方案（不同房型／預算）時的說明；只分析其中一套，需向使用者說明。 */
  multiPlanNote?: string | null;
  /** 目前在日本的居住地／住宿狀態，例如「千葉縣成田市（公司宿舍）」。 */
  currentResidence?: string | null;
  /** 入社或就業開始時間，例如「9/16 入社」。 */
  employmentStartTiming?: string | null;
  /** 初期費用上限，單位日圓。 */
  initialCostBudget?: number | null;
  /**
   * 使用者提到、但結構化欄位裝不下的需求。
   * 刻意限制為「短詞」而非 AI 自由句子——長句會把免責語氣帶回來。
   */
  otherNeeds?: string[];
  /** 模型用一兩句話說明它理解到的需求，顯示給使用者核對。 */
  understanding?: string | null;
  /** 沒有明說、但從生活情境看得出的需求；evidence 是原文片段，核對不到就不採用。 */
  impliedNeeds?: Array<{ need: string; evidence: string }>;
  /** 其他核心條件在原文中的必要程度；由規則層從原句判斷，避免全部當成硬條件。 */
  otherNeedPriorities?: Record<string, "required" | "preferred" | "uncertain">;
  /**
   * 知識表沒收錄的條件，交由模型補一句「市場供給現實與條件衝突」與難度判斷。
   * 常見條件仍以程式端知識表為準，模型只負責補漏，避免品質浮動。
   */
  otherNeedNotes?: Array<{
    condition: string;
    marketImpact: string;
    difficulty: "easy" | "normal" | "hard";
  }>;
}

export interface RentRecommendation {
  district: string;
  region: string;
  station: string | null;
  lines: string[];
  estimate: number;
  rangeLow: number;
  rangeHigh: number;
  budgetGap: number | null;
  fit: "預算內" | "接近預算" | "需調整" | "預算未定";
  recommendationType: "指定車站" | "指定範圍" | "通勤優先" | "預算替代";
  /** 指定範圍內沒有預算內車站時，由系統另外補上的範圍外方向。畫面與判斷都要和指定範圍分開。 */
  isBudgetAlternative?: boolean;
  reasons: string[];
  commuteFit: "直達線路" | "需轉乘" | "需確認轉乘" | "未指定通勤地";
  commuteTimeFit: "路線已查詢" | "時間未驗證" | "未指定時間";
  cautions: string[];
  commuteRoute?: CommuteRouteDetails | null;
}

export interface CommuteRouteSegment {
  /**
   * "wait" 是呈現用的節點（候車、轉乘等待），只由 buildDoorToDoorRoute 產生，
   * 不會出現在任何路線提供者的輸出裡。它存在的理由是：totalDurationMinutes 量的是
   * 牆鐘時間，若只畫乘車段，徽章加總永遠對不上卡片總時間。
   */
  type: "train" | "subway" | "rail" | "bus" | "walk" | "wait";
  lineName: string;
  lineShortName: string | null;
  lineColor: string;
  lineTextColor: string;
  operator: string | null;
  departureStop: string;
  arrivalStop: string;
  startStationNumber?: string | null;
  endStationNumber?: string | null;
  departureTime: string | null;
  arrivalTime: string | null;
  durationMinutes: number;
  stopCount: number | null;
  headsign: string | null;
}

export interface CommuteRouteDetails {
  source: "local_gtfs" | "transitous" | "web_grounded" | "ai_estimate" | "verified_cache" | "static_reference";
  originStation: string;
  destinationStation: string;
  totalDurationMinutes: number;
  transfers: number;
  departureTime: string | null;
  arrivalTime: string | null;
  referenceLabel: string;
  sourceLinks?: Array<{ title: string; url: string }>;
  segments: CommuteRouteSegment[];
}

/**
 * 地名比對用的正規化。
 *
 * 台灣讀者會打繁體（惠比壽、橫濱、學藝大學），資料與日本官方標示用的是日文漢字
 * （恵比寿、横浜、学芸大学）。先前這裡只手寫了 4 組替換（蔵／恵／黒／渋谷），
 * 於是「恵比寿」「横浜」「学芸大学」「浅草」「高円寺」通通對不到資料，
 * 使用者明明打對了站名卻像沒填一樣。
 *
 * 專案裡已經有完整的中日漢字對照（transit.ts 的 toJapanesePlaceName，五十餘組），
 * 這裡直接沿用：把兩邊都轉成同一套日文寫法再比對，繁簡與中日寫法就都能對上。
 */
const normalize = (value?: string | null) => toJapanesePlaceName(value || "")
  .toLowerCase()
  .replace(/[\s・･（）()\-]/g, "")
  .replace(/jr|東京地下鉄|都営|東急|京王|小田急/g, "");

/**
 * 從文字擷取車站時採較長名稱優先，避免「元住吉」同時誤中「住吉」。
 * 若短站名在別處另有獨立出現，因位置不重疊，仍會正常保留。
 */
const normalizeStationText = (value: string) => toJapanesePlaceName(value)
  .toLowerCase()
  .replace(/[\s・･（）()\-]/g, "");

// 站名轉換成本高、站名本身固定，結果留著重複使用。
const stationAliasCache = new Map<string, string[]>();
const stationEntityAliases = (stationName: string) => {
  const cached = stationAliasCache.get(stationName);
  if (cached) return cached;
  const aliases = [...new Set([
    normalizeStationText(stationName),
    normalizeStationText(toJapaneseStationName(stationName))
  ])].filter(name => name.length >= 2);
  if (stationAliasCache.size < 5000) stationAliasCache.set(stationName, aliases);
  return aliases;
};

/** 校名開頭的地名，例如「東京デザインテクノロジーセンター専門学校」的東京。 */
const SCHOOL_NAME_REST = /^(?!駅|站|附近|周辺|的|有|近|離|到|通)[^、,，。；;\n/／]{0,30}?(?:大学|学校|学院|学園)/;

function matchStationsInText(text: string): string[] {
  const normalizedText = normalizeStationText(text);
  const stations = [...new Map(
    Object.values(districtStations).flat().flatMap(station =>
      stationEntityAliases(station.name).map(alias => [`${alias}\u0000${station.name}`, { normalizedName: alias, stationName: station.name }] as const)
    )
  ).values()];
  const matches: Array<{ start: number; end: number; stationName: string | null }> = [];

  for (const station of stations) {
    let start = normalizedText.indexOf(station.normalizedName);
    while (start >= 0) {
      const end = start + station.normalizedName.length;
      // 「山手線」是路線，不能擷取成橫濱的「山手」站。
      // 「新宿區」「東京都」是行政區，由行政區比對處理，不能再擷取成新宿站、東京站。
      const rest = normalizedText.slice(end);
      const isSchoolName = normalizeRentPrefecture(station.stationName) !== null && SCHOOL_NAME_REST.test(rest);
      // 不是車站的也要佔住位置，「東京都心」去掉東京後才不會再切出「京都」。
      const isStation = !/^[線区都]/.test(rest) && !isSchoolName;
      matches.push({ start, end, stationName: isStation ? station.stationName : null });
      start = normalizedText.indexOf(station.normalizedName, start + 1);
    }
  }

  // 較長的名稱優先，「想住吉祥寺」才會認成吉祥寺，而不是先切出「住吉」。
  matches.sort((left, right) => (right.end - right.start) - (left.end - left.start) || left.start - right.start);
  const accepted: typeof matches = [];
  for (const match of matches) {
    if (accepted.some(existing => match.start < existing.end && match.end > existing.start)) continue;
    accepted.push(match);
  }
  return [...new Set(accepted.sort((left, right) => left.start - right.start)
    .map(match => match.stationName).filter((name): name is string => name !== null))];
}

/**
 * 把通勤目的地對到行情資料的車站：先找完全同名，再從整段文字擷取。
 * 不能用「互相包含」比對，否則「高田馬場」會連帶認成橫濱市港北區的「高田」。
 */
export function matchCommuteStationNames(targets: string[]): Set<string> {
  const all = Object.values(districtStations).flat();
  return new Set(targets.filter(target => normalize(target)).flatMap(target => {
    const names = stationEntityAliases(target.replace(/[駅站]$/, ""));
    const exact = all.filter(station => stationEntityAliases(station.name).some(alias => names.includes(alias)));
    if (exact.length) return exact.map(station => station.name);
    // 目的地沒有收錄行情（例如二子玉川）時，用鄰近車站的路線判斷沿線範圍。
    const nearby = nearbyStationNames(target);
    return nearby.length ? nearby : matchStationsInText(target);
  }));
}

/** 「走路上學」「學校附近」：要的是住在目的地旁邊，不是搭車通勤的沿線。 */
const WALK_TO_DESTINATION = /(?:走路|徒步|步行)\s*(?:就)?(?:能|可以|可)?\s*(?:去|到)?\s*(?:上學|上課|通學|上班|通勤|學校|学校|公司)|(?:走路|徒步|步行)\s*(?:就)?(?:能|可以|可)\s*(?:到|抵達)(?!\s*(?:車站|车站|最近|駅|站))/;
const NEAR_DESTINATION = /(?:學校|学校|大學|大学|學院|学院|公司|校區|校区|キャンパス)\s*[，,]?\s*(?:的)?\s*(?:附近|旁邊|周邊|周辺)/;

/** 使用者想住在學校或公司旁邊（沒有另外給搭車時間時，「附近」也算）。 */
export function wantsNearDestination(prompt: string, criteria: Pick<RentSearchCriteria, "commuteMinutes">): boolean {
  return WALK_TO_DESTINATION.test(prompt) || (NEAR_DESTINATION.test(prompt) && !criteria.commuteMinutes);
}

/** 原文中的學校全名；模型漏填 destinationPlace 時的備援。「我的學校」這類泛稱不算。 */
export function findNamedSchool(prompt: string): string | null {
  const match = prompt.match(/[^\s，,。、；;：:（）()「」]{2,40}?(?:専門学校|專門學校|日本語学校|日本語學校|語言學校|大学院|大學院|大学|大學)/);
  const name = match?.[0].replace(/^(?:且|因為|因为|目前|現在|想要|想|要|住|在|離|离|到|去|靠近|就讀|就读|讀|读|念|我的|我|學校是|学校是|是)+/, "") || "";
  return name.replace(/(?:専門学校|專門學校|日本語学校|日本語學校|語言學校|大学院|大學院|大学|大學)$/, "").length >= 2 ? name : null;
}

/** 使用者常見的否定寫法；命中就代表「明確不需要」，不可當成需求。 */
/** 推薦結果的安全上限；實際筆數會依候選符合度動態縮短，不會為了達到上限硬補。 */
export const RECOMMENDATION_LIMIT = 20;
const DISTRICT_QUOTA = 3;
const BUDGET_ALTERNATIVE_LIMIT = 3;
const BUDGET_ALTERNATIVE_DISTRICT_QUOTA = 2;

const NEGATION = /(?:不用|不需要|不必|不想|沒有需要|没有需要|無需|无需|不要)/;

/** 判斷某個關鍵詞在原文中是被「要求」還是被「否決」。 */
function mentionIntent(prompt: string, keyword: RegExp): "required" | "negated" | "absent" {
  const sentences = prompt.split(/[\n。；;，,]/).filter(part => keyword.test(part));
  if (!sentences.length) return "absent";
  return sentences.every(part => NEGATION.test(part)) ? "negated" : "required";
}

/**
 * 現居地的說法。這類句子講的是「現在住哪」，不是「想搬去哪」，
 * 掃描希望居住地區時必須整句排除，否則「現在住練馬區」會被當成想住練馬區。
 */
const CURRENT_RESIDENCE_CUE = /(?:目前居住地|目前居住於|目前居住于|目前住在|現在住在|現在住|现在住|现住|現居|现居|目前人在|已在日本)/;

/** 讓步語氣：「沒有也沒關係」「有更好」——條件是加分而非門檻。 */
const CONCESSIVE = /(?:沒有也|没有也|沒有沒關係|没有没关系|也沒關係|也没关系|也可以|也行|不強求|不强求|不一定要|不是必須|不是必须|可有可無|可有可无|有更好|有的話更好|有的话更好|加分)/;
/** 偏好語氣：想要但沒說是門檻。 */
const PREFERRED_TONE = /(?:希望|最好|最理想|理想|優先|优先|盡量|尽量|傾向|倾向)/;
/** 不確定語氣。 */
const UNCERTAIN_TONE = /(?:可能|也許|也许|不確定|不确定|再看看|再說|再说|\?|？)/;

/**
 * 判斷某條件是「必要」「希望」還是「不確定」。
 *
 * 讓步語氣常寫在下一句（「最理想是附家電。如果真的沒有也沒關係。」），
 * 只看關鍵詞所在的那一句會漏掉，因此改用關鍵詞前後的字元窗口判斷。
 */
function conditionPriority(prompt: string, keyword: RegExp): "required" | "preferred" | "uncertain" {
  const source = new RegExp(keyword.source, keyword.flags.replace("g", "") + "g");
  let window = "";
  for (const match of prompt.matchAll(source)) {
    const start = Math.max(0, (match.index ?? 0) - 30);
    window += prompt.slice(start, (match.index ?? 0) + 60) + " ";
  }
  if (!window) return "required";
  if (CONCESSIVE.test(window)) return "preferred";
  if (UNCERTAIN_TONE.test(window)) return "uncertain";
  if (PREFERRED_TONE.test(window)) return "preferred";
  return "required";
}

/**
 * otherNeeds 與結構化欄位重複時的對照表。
 *
 * 模型很常「兩邊都填」：既回傳 petsAllowed / petType，又在 otherNeeds 放一則「可養貓」。
 * 兩邊各自渲染的話，同一條需求會在畫面上出現兩次（條件標籤出現兩顆「可養貓」、
 * 條件計數也跟著多算一項）。設備類條件同樣會發生（陽台、獨立洗面台、免禮金…）。
 *
 * 判斷準則：該欄位真的有值時，otherNeeds 裡講同一件事的短詞就交給欄位顯示。
 * 欄位沒值時不過濾——那代表模型只填了 otherNeeds，濾掉會讓條件整個消失。
 */
const DEDICATED_NEED_PATTERNS: Array<[(criteria: RentSearchCriteria) => boolean, RegExp]> = [
  [criteria => /非木|RC|鋼|钢|鐵骨|鉄骨/i.test(criteria.structure || ""), /^(?:非|不要|排除|避開)?木造(?:房|屋|物件|結構)?(?:除外)?$/],
  [criteria => criteria.petsAllowed === true, /可養|能養|可养|能养|寵物|宠物|貓|猫|狗|犬|ペット/],
  [criteria => criteria.furnished === true, /家具|家電|家电/],
  [criteria => criteria.washbasin === true, /獨立洗面台|独立洗面台|洗面台|洗面所/],
  [criteria => criteria.bidet === true, /免治馬桶|免治马桶|溫水洗淨|温水洗净|溫水清淨|温水清净|ウォシュレット/],
  [criteria => criteria.separateBath === true, /乾濕分離|乾溼分離|衛浴分離|浴廁分離|浴室分離|バス・?トイレ別|風呂トイレ別|セパレート/],
  [criteria => criteria.autoLock === true, /自動門|自动门|オートロック/],
  [criteria => criteria.elevator === true, /電梯|电梯|エレベーター/],
  [criteria => criteria.balcony === true, /陽台|阳台|ベランダ|バルコニー/],
  [criteria => criteria.freeInternet === true, /免費網路|免费网络|網路免費|网络免费|ネット無料/],
  [criteria => criteria.tower === true, /塔樓|塔楼|タワー/],
  [criteria => criteria.noKeyMoney === true, /免禮金|免礼金|禮金\s*(?:0|零)|礼金\s*(?:0|ゼロ)/],
  [criteria => criteria.noDeposit === true, /免押金|免敷金|押金\s*(?:0|零)|敷金\s*(?:0|ゼロ)/],
  [criteria => criteria.cityGasRequired === true, /都市瓦斯|都市ガス/],
  [criteria => criteria.gasBurnersMin != null, /爐具|炉具|瓦斯爐|瓦斯炉|ガスコンロ|コンロ/],
  [criteria => criteria.floorMin != null, /樓以上|楼以上|階以上/]
];

/** 條件短詞比對用的正規化；地名專用的 normalize 會吃掉路線關鍵字，不適合拿來比條件。 */
const normalizeNeed = (value?: string | null) => (value || "")
  .toLowerCase()
  .replace(/[\s・･（）()、,，]/g, "");

/** 這個條件是否已由專屬結構化欄位負責呈現／評估。 */
export function isNeedCoveredByDedicatedField(criteria: RentSearchCriteria, condition: string): boolean {
  if (!condition?.trim()) return false;
  return DEDICATED_NEED_PATTERNS.some(([hasField, pattern]) => hasField(criteria) && pattern.test(condition));
}

/**
 * 取出「真的還沒被結構化欄位涵蓋」的其他需求，並去除重複短詞。
 * 條件標籤與需求評估都吃這個結果，兩邊才不會各自算出不同的條件數。
 */
export function resolveUncoveredNeeds(criteria: RentSearchCriteria, needs: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const need of needs) {
    const label = need?.trim();
    if (!label) continue;
    if (isNeedCoveredByDedicatedField(criteria, label)) continue;
    const key = normalizeNeed(label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(label);
  }
  return result;
}

/** 在留資格分類；文案分流以此為準，不再用零散的關鍵字判斷。 */
export type VisaCategory = "work" | "student" | "workingHoliday" | "family" | "longTerm" | "other" | "unknown";

const VISA_RULES: Array<[VisaCategory, RegExp, string]> = [
  ["student", /留學|留学|留学生|語言學校|语言学校|語学学校|就學|就学|學生簽|学生签/, "留學簽證"],
  ["work", /技人[國国]|技術[・·／/]?人文知識|人文知識|國際業務|国际业务|就[勞劳]|工作簽|工作签|正社員|轉職簽|经营管理|經營管理|高度人材|企業內轉勤|企业内转勤/, "技術・人文知識・國際業務簽證（技人國）"],
  ["workingHoliday", /打工度假|打工渡假|working\s*holiday|ワーホリ|ワーキングホリデー|j-?find|未來創造|未来創造/i, "打工度假／J-Find 簽證"],
  ["family", /家族滯在|家族滞在|家族滞留|配偶者|眷屬簽|眷属签|依親/, "家族滯在簽證"],
  ["longTerm", /永住|定住|歸化|归化|日本國籍|日本国籍|日本籍/, "永住・定住・日本籍"]
];

export function resolveVisaCategory(visaType?: string | null): VisaCategory {
  const value = (visaType || "").trim();
  if (!value) return "unknown";
  for (const [category, pattern] of VISA_RULES) {
    if (pattern.test(value)) return category;
  }
  return "other";
}

export function enrichRentCriteriaFromPrompt(criteria: RentSearchCriteria, prompt: string): RentSearchCriteria {
  const enriched = { ...criteria };
  const promptLines = prompt.split(/\n/);
  const promptClauses = prompt
    .replace(/(\d),(\d)/g, "$1__COMMA__$2")
    .split(/[。；;，,、\n]/)
    .map(value => value.replace(/__COMMA__/g, ",").trim())
    .filter(Boolean);
  if (enriched.commuteStation && /涉谷|澀谷|渋谷/.test(enriched.commuteStation)) enriched.commuteStation = enriched.commuteStation.replace(/涉谷|澀谷|渋谷/g, "渋谷");
  if (enriched.commuteStations?.length) enriched.commuteStations = enriched.commuteStations.map(station => station.replace(/涉谷|澀谷|渋谷/g, "渋谷"));

  // 預算：先抓區間，再抓單一上限。使用者常寫「20萬以下」「上限20萬」「不超過20萬」，
  // 舊版只認區間格式，導致明明寫了上限卻被當成未指定。
  const budgetRange = prompt.match(/(\d+(?:\.\d+)?)\s*[萬万]\s*(?:[~～〜－—\-]|至|到)\s*(\d+(?:\.\d+)?)\s*[萬万]/i);
  if (budgetRange) {
    enriched.minBudget = Math.round(Number(budgetRange[1]) * 10000);
    enriched.maxBudget = Math.round(Number(budgetRange[2]) * 10000);
  }
  const monthlyBudgetClause = promptClauses.find(clause => /月租|每月|租屋預算|租金預算|房租/.test(clause))
    || promptClauses.find(clause => /\d+(?:\.\d+)?\s*[萬万](?:円|圓|元|日圓|日元)?/.test(clause) && !/初期費用|初期费用/.test(clause));
  if (monthlyBudgetClause && !enriched.maxBudget) {
    const monthlyAmount = monthlyBudgetClause.match(/(\d+(?:\.\d+)?)\s*[萬万]\s*(?:(\d+)\s*[千仟])?/i)
      || monthlyBudgetClause.match(/(\d{1,3}(?:,\d{3})+|\d{5,7})\s*(?:日圓|日元|日幣|円|圓|yen)?/i);
    if (monthlyAmount?.[1]) {
      const val = Number(monthlyAmount[1].replace(/,/g, ""));
      enriched.maxBudget = val < 1000 ? Math.round(val * 10000) + Number(monthlyAmount[2] || 0) * 1000 : val;
    }
  }
  // 「公司補助一半，自己最多出 7 萬」：找得到的物件是總租金 14 萬，不是 7 萬。
  const ownShare = /(?:補助|补助|負擔|负担|出|付)\s*(?:一半|50\s*%|五成)/.test(prompt)
    ? prompt.match(/(?:自己|我)\s*(?:最多|大概|只能|可以|能)?\s*(?:出|付|負擔|负担)\s*(\d+(?:\.\d+)?)\s*[萬万]/) : null;
  // 「8 萬上下」以 8 萬為準，保留一成彈性由評估處理，不讓模型自行放大。
  const aroundBudget = prompt.match(/(\d+(?:\.\d+)?)\s*[萬万]\s*(?:円|圓|元|日圓|日幣|日元)?\s*(?:上下|左右)/);
  if (aroundBudget && !budgetRange && enriched.maxBudget && Math.abs(enriched.maxBudget - Number(aroundBudget[1]) * 10000) <= 10000) {
    enriched.maxBudget = Math.round(Number(aroundBudget[1]) * 10000);
    enriched.minBudget = null;
  }
  const idealBudget = prompt.match(/(?:理想|希望月租)\s*[¥￥]?\s*(\d+(?:\.\d+)?)\s*[萬万]/);
  if (idealBudget) enriched.minBudget = Math.round(Number(idealBudget[1]) * 10000);
  const promptWithoutInitialFees = promptClauses
    .filter(clause => !/初期費用|初期费用|禮金|礼金|押金|敷金|頭金/.test(clause))
    .join(" ");

  const mixedUnitCap = promptWithoutInitialFees.match(/(?:不超過|不超过|上限|最多)[^\n]{0,8}?(\d+)\s*[萬万]\s*(?:(\d+)\s*[千仟])?/i);
  if (mixedUnitCap?.[1]) {
    enriched.maxBudget = Number(mixedUnitCap[1]) * 10000 + Number(mixedUnitCap[2] || 0) * 1000;
  }
  if (ownShare) enriched.maxBudget = Math.round(Number(ownShare[1]) * 2 * 10000);
  // 只提到年收或薪水、沒有說月租時，模型給的預算是自行推算的，不採用。
  const withoutIncome = promptClauses.filter(clause => !/年收|年薪|月薪|薪水|收入|存款/.test(clause)).join(" ");
  if (/年收|年薪|月薪|薪水|收入|存款/.test(prompt) && !ownShare
    && !/[\d一二兩两三四五六七八九十]\s*[萬万]|\d{1,3},\d{3}|\d{5,}|(?:月租|房租|租金|預算|预算)[^\d]{0,6}\d/.test(withoutIncome)) {
    enriched.maxBudget = null;
    enriched.minBudget = null;
  }
  if (!/非木|RC|鋼|钢|鐵骨|鉄骨/i.test(enriched.structure || "") && /木造\s*(?:真的|就|是|也)?\s*(?:不行|不要|不可|不考慮|不考虑|不能|NG)|(?:不要|不想|不住|非|拒絕|拒绝)\s*(?:住)?\s*木造/i.test(prompt)) enriched.structure = "非木造";
  if (/含管理費|含管理费|管理費込み|管理费込み/i.test(prompt)) enriched.budgetIncludesFees = true;
  if (/不含管理費|不含管理费|管理費另計|管理费另计/i.test(prompt)) enriched.budgetIncludesFees = false;
  if (!enriched.maxBudget) {
    const cap = promptWithoutInitialFees.match(/(\d+(?:\.\d+)?)\s*[萬万](?:円|圓|元|日圓|日元|日幣|日弊)?\s*(?:以下|以內|以内|之內|之内|內|以下就好)/i)
      || promptWithoutInitialFees.match(/(?:上限|預算|预算|不超過|不超过|最多|最高)[^\n]{0,8}?(\d+(?:\.\d+)?)\s*[萬万]/i);
    if (cap?.[1]) enriched.maxBudget = Math.round(Number(cap[1]) * 10000);
  }
  // 使用者也常直接寫日圓整數（「65,000 日圓 / 月」「約 130,000 日圓」），
  // 上面的規則全部只認「萬」，會整個漏掉。這裡補抓，並排除初期費用等非月租金額。
  const plainYenAmounts = [...promptWithoutInitialFees.matchAll(/(\d{1,3}(?:,\d{3})+|\d{5,7})\s*(?:日圓|日元|日幣|円|圓|yen)/gi)]
    .map(match => Number(match[1].replace(/,/g, "")))
    .filter(amount => amount >= 20000 && amount <= 1000000);
  if (!enriched.maxBudget && plainYenAmounts.length) {
    enriched.maxBudget = Math.max(...plainYenAmounts);
    if (plainYenAmounts.length > 1) enriched.minBudget = Math.min(...plainYenAmounts);
  }

  // 在留資格：不再要求「簽證種類：」這種標籤格式，全文找關鍵詞。
  if (!enriched.visaType || resolveVisaCategory(enriched.visaType) === "unknown") {
    const matched = VISA_RULES.find(([, pattern]) => pattern.test(prompt));
    if (matched) enriched.visaType = matched[2];
    else {
      const visaLine = prompt.match(/(?:簽證種類|签证种类|在留資格|在留资格|簽證|签证)\s*[:：]?\s*([^\n，,；;]{2,20})/i);
      if (visaLine?.[1]?.trim()) enriched.visaType = visaLine[1].trim();
    }
  }
  if (!enriched.visaYears) {
    const nearbyYears = prompt.match(/(?:簽證|签证|在留(?:期間|期限)?)[^\n]{0,12}?(\d+(?:\.\d+)?)\s*年/i)
      || prompt.match(/(?:技人[國国]|技術[・·／/]?人文知識[・·／/]?(?:國際|国际|国際)業務)[^\n]{0,12}?(\d+(?:\.\d+)?)\s*年/i);
    if (nearbyYears?.[1]) enriched.visaYears = Number(nearbyYears[1]);
  }
  const catRequested = /(?:可養|可以養|能養)\s*(?:一隻|1隻|兩隻|2隻)?\s*[貓猫]|(?:養|饲养|飼養)\s*(?:一隻|1隻|兩隻|2隻)?\s*[貓猫]|[貓猫]\s*(?:可|ok)|ペット可[^\n]{0,12}(?:猫|ネコ)/i.test(prompt);
  const dogRequested = /(?:可養|可以養|能養)\s*(?:一隻|1隻|兩隻|2隻)?\s*[狗犬]|(?:養|饲养|飼養)\s*(?:一隻|1隻|兩隻|2隻)?\s*[狗犬]|[狗犬]\s*(?:可|ok)/i.test(prompt);
  const petRequested = /可養\s*寵物|寵物可|宠物可|ペット可/i.test(prompt);
  const petIntent = mentionIntent(prompt, /寵物|宠物|[貓猫]|[狗犬]|ペット/);
  if (petIntent === "negated") {
    enriched.petsAllowed = false;
    enriched.petType = null;
  } else if (catRequested || (petIntent === "required" && /[貓猫]/.test(prompt))) {
    enriched.petsAllowed = true;
    enriched.petType = "貓";
  } else if (dogRequested || (petIntent === "required" && /[狗犬]/.test(prompt))) {
    enriched.petsAllowed = true;
    enriched.petType = "狗";
  } else if (petRequested || petIntent === "required") {
    enriched.petsAllowed = true;
    if (!enriched.petType) enriched.petType = "寵物";
  } else if (petIntent === "absent" && !(enriched.petsAllowed && enriched.petType)) {
    // 模型同時指出寵物種類，代表原文有提到（柯基、毛小孩…），不能因為沒寫「狗」就清掉。
    enriched.petsAllowed = false;
    enriched.petType = null;
  }

  const commuteClause = promptClauses.find(clause => /通勤|車程|上班|工作地點|目的地/.test(clause));
  const commuteLineIndex = promptLines.findIndex(line => /通勤|車程|上班|工作地點|目的地|希望.*(?:分鐘|分內)/i.test(line));
  const rawCommuteLine = commuteClause || (commuteLineIndex >= 0
    ? [promptLines[commuteLineIndex], promptLines[commuteLineIndex + 1]].filter(Boolean).join(" ")
    : undefined);
  const commuteLine = rawCommuteLine;
  if (commuteLine) {
    const routeParts = commuteLine.split(/至|到|→/);
    const hasExampleRoutes = /例如|比如|(?:^|\s)如\s/.test(commuteLine) && routeParts.length > 1;
    const inferredDestinations = hasExampleRoutes
      ? [...new Set(routeParts.slice(1).flatMap((part, i, parts) => {
          const matches = matchStationsInText(part);
          return i === parts.length - 1 ? matches : matches.slice(0, 1);
        }))]
      : matchStationsInText(commuteLine);
    if (hasExampleRoutes && inferredDestinations.length) {
      enriched.commuteStations = inferredDestinations;
      enriched.commuteStation = inferredDestinations.join("／");
      enriched.commuteDestinationsAreAlternatives = true;
    }
    const displayDestinations = inferredDestinations.map(station => station.replace(/澀谷/g, "渋谷"));
    if (!(enriched.commuteStations || []).length && displayDestinations.length) enriched.commuteStations = displayDestinations;
    if (!enriched.commuteStation && displayDestinations.length) enriched.commuteStation = displayDestinations.join("／");
    if (!enriched.locationPreference) enriched.locationPreference = commuteLine.replace(/^\s*\d+[.、．]?\s*/, "").trim();
  }
  if (commuteLine) {
    const commuteMatches = [...commuteLine.matchAll(/(\d{1,3})\s*(?:分鐘|分)(?:鐘)?/gi)].filter(match => {
      const idx = match.index || 0;
      const prefix = commuteLine.slice(Math.max(0, idx - 8), idx);
      return !/(?:徒步|步行|走路|歩|距離車站|離車站|車站|駅)/.test(prefix);
    });
    const range = commuteLine.match(/(\d{1,3})\s*[~～〜－—-]\s*(\d{1,3})\s*(?:分鐘|分)/);
    const commuteValues = range ? [Number(range[1]), Number(range[2])] : commuteMatches.map(match => Number(match[1]));
    if (commuteValues.length >= 2) {
      enriched.commutePreferredMinutes = Math.min(...commuteValues);
      enriched.commuteMinutes = Math.max(...commuteValues);
    } else if (!enriched.commuteMinutes && commuteValues[0]) {
      enriched.commuteMinutes = commuteValues[0];
    }
  }
  enriched.commuteDirectRequired = /(?:一條線|一条线|(?:不用|不必|不想|不要|免)?(?:換乘|换乘|轉乘|转乘|換車|换车|轉車|转车)|直達|直达)/i.test(prompt)
    && !/(?:可以|可|能接受|接受)\s*(?:換乘|换乘|轉乘|转乘|換車|换车|轉車|转车)|(?:換乘|换乘|轉乘|转乘|換車|换车|轉車|转车)\s*(?:一次|1次|兩次|2次|也|沒關係|没关系|都可以|OK)/i.test(prompt);

  // 居住地區：直接拿熱力地圖用的同一份 rentRates／districtStations 去比對原文，
  // 不需要另建對照表。少了這一步，estimateRequestedRent 會退回全市場樣本，
  // 使得「港區 1LDK」被拿去跟含近郊的全國行情比較，報出誤導的低標價格。
  //
  // 有兩種句子必須排除，否則會把地名認成「想住的地方」：
  //   通勤句——「通勤到品川」不等於想住品川區；
  //   現居句——「現在住練馬區，準備更新簽證」講的是現在住哪，不是希望搬去哪。
  const currentResidenceLine = promptLines.find(line => CURRENT_RESIDENCE_CUE.test(line));
  const residenceText = [commuteLine, currentResidenceLine]
    .filter(Boolean)
    .reduce<string>((text, exclude) => text.split(exclude as string).join(" "), prompt);
  const areaDeclaration = prompt.match(/^\s*(?:期望地區|希望地區|希望地区|居住地區)\s*[:：]\s*([^\n]+)/m)?.[1];
  const declaredArea = areaDeclaration ? normalizeRentLocations({
    roomType: enriched.roomType, districts: [areaDeclaration], stations: [], lines: [],
  }) : null;
  // 明確的都縣欄位優先，不能讓 AI 將「東京」改成「千代田區」。
  const declaredPrefectures = (declaredArea?.districts || []).filter(value => normalizeRentPrefecture(value));
  if (declaredPrefectures.length) {
    enriched.districts = declaredArea!.districts;
    enriched.district = declaredArea!.district;
    enriched.stations = declaredArea!.stations;
    enriched.station = declaredArea!.station;
  }
  const normalizedResidence = normalize(residenceText);
  const matchedDistricts = [...new Set(
    rentRates
      .map(rate => rate.district)
      .filter(district => normalize(district).length >= 2 && normalizedResidence.includes(normalize(district)))
  )];
  enriched.districts = [...new Set([...(enriched.districts || []), enriched.district, ...matchedDistricts].filter(Boolean) as string[])];

  // 住在學校或公司附近：把目的地的車站改當成想住的範圍，不再以「可通往該站的沿線」擴大搜尋。
  if (wantsNearDestination(prompt, enriched)) {
    const destinations = [...(enriched.commuteStations || []), ...(enriched.commuteStation || "").split(/[、,，/／]/)].map(value => value.trim()).filter(Boolean);
    const nearby = [...new Set(destinations.flatMap(value => nearbyStationNames(value).length ? [value] : [...matchCommuteStationNames([value])]))];
    const hasArea = nearby.length || matchedDistricts.length || matchStationsInText(residenceText).length;
    if (hasArea) {
      enriched.stations = [...(enriched.stations || []), ...nearby];
      enriched.commuteStation = null;
      enriched.commuteStations = [];
      enriched.livesNearDestination = true;
    }
  }

  // 模型有時只截取站名的一部分（高田馬場→高田）或把校名、行政區當成車站（東京、新宿）。
  // 原文裡這幾個字若只出現在更長的名稱中，就不是使用者指定的車站，連同它帶出的行政區一起移除。
  const promptStationNames = new Set(matchStationsInText(prompt));
  const promptText = normalizeStationText(prompt);
  const embeddedNames = Object.values(districtStations).flat().map(station => station.name)
    .filter(name => !promptStationNames.has(name) && stationEntityAliases(name).some(alias => promptText.includes(alias)));
  const isEmbedded = (value?: string | null) => Boolean(value) && embeddedNames.some(name =>
    stationEntityAliases(name).some(alias => stationEntityAliases(value!.replace(/[駅站]$/, "")).includes(alias)));
  if (embeddedNames.length) {
    const keptStations = (enriched.stations || []).filter(station => !isEmbedded(station));
    const wrongDistricts = new Set([...(enriched.stations || []), enriched.station].filter(isEmbedded).flatMap(station =>
      Object.entries(districtStations).filter(([, stations]) => stations.some(item => stationEntityAliases(item.name)
        .some(alias => stationEntityAliases(station!).includes(alias)))).map(([district]) => district)));
    const keepDistrict = (district?: string | null) => !district || matchedDistricts.includes(district)
      || !(wrongDistricts.has(district) || isEmbedded(district));
    enriched.stations = keptStations;
    if (isEmbedded(enriched.station)) enriched.station = keptStations[0] || null;
    enriched.districts = (enriched.districts || []).filter(keepDistrict);
    if (!keepDistrict(enriched.district)) enriched.district = enriched.districts[0] || null;
  }

  const commuteNames = new Set([...(enriched.commuteStations || []), enriched.commuteStation]
    .filter(Boolean)
    .flatMap(station => stationEntityAliases(station)));
  const matchedStations = matchStationsInText(residenceText)
    .filter(station => !stationEntityAliases(station).some(alias => commuteNames.has(alias)))
    .filter(station => !declaredPrefectures.some(region => normalizeRentPrefecture(station) === region));
  const rawStationCandidates = [...(enriched.stations || []), enriched.station, ...matchedStations].filter(Boolean) as string[];
  const seenStationNorms = new Set<string>();
  enriched.stations = rawStationCandidates.filter(st => {
    const norm = toJapaneseStationName(st.replace(/[\(（].*?[\)）]/g, "").replace(/[駅站]$/, "").trim());
    if (seenStationNorms.has(norm)) return false;
    seenStationNorms.add(norm);
    return true;
  });

  const knownLines = [...new Set(Object.values(districtStations).flatMap(stations => stations.flatMap(station => station.lines)))];
  const matchedLines = knownLines.filter(line => {
    const normalizedLine = normalize(line);
    return normalizedLine.length >= 3 && normalizedResidence.includes(normalizedLine);
  });
  enriched.lines = [...new Set([...(enriched.lines || []), enriched.line, ...matchedLines].filter(Boolean) as string[])];

  // 家具家電：舊版只要全文出現「家具」就設為 true，連「不需要家具」也會中。
  // 改為判斷語氣，並在明確否定時清掉模型可能誤給的 true。
  const furnishedIntent = mentionIntent(prompt, /家具|家電|家电|拎包入住/);
  if (furnishedIntent === "negated") {
    enriched.furnished = false;
    enriched.furnishedPriority = null;
  } else if (furnishedIntent === "required") {
    enriched.furnished = true;
    enriched.furnishedPriority = conditionPriority(prompt, /家具|家電|家电|拎包入住/);
  } else if (!enriched.furnished) {
    // 使用者沒提到就必須是「未提出」，不能留下模型硬填的 false/true。
    enriched.furnished = false;
    enriched.furnishedPriority = null;
  }

  // 屋齡：舊版只在模型已給值時才判定寬鬆度，原文寫「屋齡大約5年左右」會整個漏掉。
  if (!enriched.buildingAgeMax) {
    const age = prompt.match(/(?:屋齡|屋龄|築年|筑年|房齡|房龄)[^\n]{0,8}?(\d{1,3})\s*年/i)
      || prompt.match(/(\d{1,3})\s*年[^\n]{0,4}(?:以內|以内|內|新|左右)[^\n]{0,6}(?:屋齡|屋龄|中古|物件)/i);
    if (age?.[1]) enriched.buildingAgeMax = Number(age[1]);
  }
  if (enriched.buildingAgeMax) {
    const ageLine = prompt.split(/\n/).find(line => /屋齡|屋龄|築年|筑年|房齡|房龄/i.test(line)) || "";
    enriched.buildingAgePriority = /(?:大約|大概|大约|左右|希望|最好|盡量|尽量)/i.test(ageLine) ? "preferred" : "required";
  }

  // 入住時間：舊版完全沒有擷取，但這是決定「什麼時候該開始看房」的關鍵。
  // 問卷的明確欄位優先，避免模型把「入境日期」誤填成「入住時間」。
  const declaredMoveIn = prompt.match(/^\s*入住時間\s*[:：]\s*([^\n。]+)/m);
  if (declaredMoveIn?.[1]) enriched.moveInTiming = declaredMoveIn[1].trim();
  else if (!enriched.moveInTiming) {
    const timingRange = prompt.match(/(\d{1,2})\s*月\s*(上旬|中旬|下旬|初|中|底)\s*(?:[~～〜－—\-]|至|到)\s*(上旬|中旬|下旬|初|中|底)/);
    const timing = prompt.match(/(\d{1,2})\s*月\s*(初|中|底|下旬|中旬|上旬)?/);
    if (timingRange) enriched.moveInTiming = `${timingRange[1]}月${timingRange[2]}～${timingRange[3]}`;
    else if (timing) enriched.moveInTiming = `${timing[1]}月${timing[2] || ""}`;
  }
  if (!enriched.householdSize) {
    // 使用者常直接貼填好的問卷，題目本身就含關鍵字（例如「是否為自己住/有無同居人：我和朋友共2人」）。
    // 只看題目會把「自己住」當成答案而判成 1 人，所以有冒號時一律只讀答案側。
    const answersOnly = prompt
      .split(/\n/)
      .map(line => (line.includes("：") || line.includes(":") ? line.split(/[：:]/).slice(1).join("：") : line))
      .join("\n");
    const explicitCount = answersOnly.match(/(?:共|總共|一共)?\s*(\d{1,2})\s*(?:個?人|名)/);
    const pairWording = /夫妻|情侶|兩人|2人|和朋友|與朋友|跟朋友/.test(answersOnly);
    if (explicitCount?.[1]) enriched.householdSize = Number(explicitCount[1]);
    else if (pairWording) enriched.householdSize = 2;
    else if (/獨居|独居|一人暮らし|自己住|自己居住|一個人/.test(answersOnly)) enriched.householdSize = 1;
  }
  if (!enriched.currentResidence) {
    const residence = prompt.match(new RegExp(`${CURRENT_RESIDENCE_CUE.source}\\s*[:：]?\\s*([^\\n。]+)`, "i"));
    if (residence?.[1]) enriched.currentResidence = residence[1].trim();
  }
  const residenceChannel = prompt.match(/(?:目前居住地|目前居住於|目前居住于|目前住在|目前人在|人在)\s*[:：]?\s*(海外|國外|国外|日本)/i);
  if (residenceChannel) enriched.applicationChannel = residenceChannel[1] === "日本" ? "domestic" : "overseas";
  else if (/(?:人)?(?:還在|还在|目前在|現在在|现在在|人在)\s*(?:台灣|台湾|臺灣|香港|澳門|澳门|中國|中国|馬來西亞|马来西亚|新加坡)/.test(prompt)) enriched.applicationChannel = "overseas";
  if (!enriched.employmentStartTiming) {
    const employment = prompt.match(/(?:預計)?\s*(\d{1,2}\s*[\/／.-]\s*\d{1,2})\s*(?:入社|到職|到职)/i);
    if (employment?.[1]) enriched.employmentStartTiming = `${employment[1].replace(/\s/g, "")} 入社`;
  }
  if (!enriched.initialCostBudget) {
    const initialCost = prompt.match(/初期費用[^\n]{0,12}?(\d+(?:\.\d+)?)\s*[萬万]/i);
    if (initialCost?.[1]) enriched.initialCostBudget = Math.round(Number(initialCost[1]) * 10000);
  }
  if (!enriched.floorMin) {
    const floor = prompt.match(/(?:希望)?\s*(\d{1,2})\s*樓以上/i);
    if (floor?.[1]) enriched.floorMin = Number(floor[1]);
  }
  // 乾濕分離的說法很多（乾濕分離／衛浴分離／浴廁分離／バストイレ別…），
  // 而且模型常把它丟進 otherNeeds 而不是填在欄位上。
  // 這裡從原文與 otherNeeds 兩邊補抓，確保它一定會進到價格模型；
  // 漏掉的話，這個條件對估價的影響就是零，判斷會偏樂觀。
  if (enriched.separateBath == null) {
    const SEPARATE_BATH = /乾濕分離|乾溼分離|衛浴分離|浴廁分離|浴室分離|バス・?トイレ別|風呂トイレ別|セパレート/i;
    const haystack = [prompt, ...(enriched.otherNeeds || []), ...(enriched.unverifiedConditions || [])].join(" ");
    if (SEPARATE_BATH.test(haystack)) enriched.separateBath = true;
  }
  // 使用者常一次列出多個可接受的房型，甚至是兩套替代方案
  // （例如「1K/1DK/1LDK 各一間」與「2K/2DK/2LDK 一間可 2 人合租」）。
  // 舊版只取第一個比對結果，會把方案 A 的房型配上方案 B 的預算，得出「1K 卻 13 萬」這種矛盾結果。
  // 這裡取「最大的房型」，與同樣取最大值的預算配成一組，確保房型與預算來自同一個方案。
  const ROOM_RANK: Array<[RegExp, RoomType]> = [
    [/\b(?:3LDK|4K|4DK|4LDK|5K)\b/i, "ldk3"],
    [/\b2LDK\b/i, "ldk2"],
    [/\b2DK\b|\b2K\b|\b1LDK\b/i, "ldk1"],
    [/\b1DK\b|\b1K\b/i, "k1"],
    [/\b1R\b/i, "r1"]
  ];
  const mentionedRoomTypes = ROOM_RANK.filter(([pattern]) => pattern.test(prompt)).map(([, type]) => type);
  if (mentionedRoomTypes.length) {
    enriched.roomType = mentionedRoomTypes[0];
    if (mentionedRoomTypes.length > 1) {
      // 多方案只比對月租金額，不能把初期費用、押金或禮金當成月租上限。
      // 上面的預算規則可能取到較小方案，因此在月租條件中取最高預算。
      const allAmounts = [
        ...[...promptWithoutInitialFees.matchAll(/(\d+(?:\.\d+)?)\s*[萬万]/gi)].map(match => Math.round(Number(match[1]) * 10000)),
        ...[...promptWithoutInitialFees.matchAll(/(\d{1,3}(?:,\d{3})+|\d{5,7})\s*(?:日圓|日元|日幣|円|圓)/gi)].map(match => Number(match[1].replace(/,/g, "")))
      ].filter(amount => amount >= 20000 && amount <= 1000000);
      if (allAmounts.length > 1) {
        enriched.maxBudget = Math.max(...allAmounts);
        enriched.minBudget = Math.min(...allAmounts);
      }
      enriched.multiPlanNote = `原文列出多種房型（${mentionedRoomTypes.map(type => ROOM_TYPE_LABEL[type]).join("、")}），目前以 ${ROOM_TYPE_LABEL[mentionedRoomTypes[0]]} 與最高預算為分析基準`;
    }
  }
  if (!enriched.areaMin) {
    const area = prompt.match(/(\d+(?:\.\d+)?)\s*(?:㎡|m2|平米|平方米|平方公尺)\s*(?:以上|以內|以内)?/i);
    if (area?.[1]) enriched.areaMin = Number(area[1]);
  }
  if (!enriched.structure && /RC|SRC|鋼筋混凝土|钢筋混凝土/i.test(prompt)) enriched.structure = /SRC/i.test(prompt) ? "SRC" : "RC";
  // 設備類條件同樣要看語氣：舊版是裸測試，「不用電梯」也會被設成 true。
  const equipmentIntents: Array<[keyof RentSearchCriteria, RegExp]> = [
    ["elevator", /電梯|电梯|エレベーター/],
    ["autoLock", /自動門|自动门|オートロック/],
    ["balcony", /陽台|阳台|ベランダ|バルコニー/],
    ["bidet", /免治馬桶|免治马桶|溫水洗淨|温水洗净|溫水清淨|ウォシュレット/],
    ["washbasin", /獨立洗面台|独立洗面台|洗面所獨立|獨立洗手台/],
    ["freeInternet", /免費網路|免费网络|ネット無料|網路免費/],
    ["noKeyMoney", /免禮金|免礼金|禮金\s*(?:0|零)|礼金\s*(?:0|ゼロ)/],
    ["noDeposit", /免押金|免敷金|押金\s*(?:0|零)|敷金\s*(?:0|ゼロ)/]
  ];
  for (const [field, pattern] of equipmentIntents) {
    const intent = mentionIntent(prompt, pattern);
    if (intent === "required") (enriched as any)[field] = true;
    else if (intent === "negated") (enriched as any)[field] = false;
  }
  // 問卷提供、但沒有專屬欄位的條件仍須保留，避免模型漏填 otherNeeds。
  for (const [pattern, label] of [[/室[內内]洗衣[機机]|室内洗濯機/, "室內洗衣機放置區"], [/朝南|南向[き]?/, "朝南"]] as const) {
    if (mentionIntent(prompt, pattern) === "required" && !(enriched.otherNeeds || []).some(need => pattern.test(need))) {
      enriched.otherNeeds = [...(enriched.otherNeeds || []), label];
    }
  }
  if (!enriched.walkMinutes) {
    // 必須真的出現「步行／徒步」字樣才算徒步時間。
    // 舊版把它設為選填，導致「通勤到東京車站30分鐘內」被當成「徒步 30 分」。
    const walk = prompt.match(/(?:距離車站|车站|車站|駅)[^\n]{0,12}?(?:步行|徒步|歩)\s*(\d{1,3})\s*分(?:鐘)?(?:以內|以内|內)?/i)
      || prompt.match(/(?:步行|徒步|歩)\s*(\d{1,3})\s*分(?:鐘)?(?:以內|以内|內)?/i);
    if (walk?.[1]) enriched.walkMinutes = Number(walk[1]);
  }

  const verificationRules: Array<[RegExp, string]> = [
    [/(?:治安|安全)/i, "治安與夜間環境"],
    [/(?:暗巷|偏僻)/i, "避免偏僻地點與暗巷"],
    [/(?:房間|室內)[^\n]{0,12}(?:對外窗|对外窗|窗戶|窗户)/i, "房間對外窗"],
    [/(?:採光|采光|明亮|光線充足|光线充足)/i, "室內採光"],
    [/(?:廁所|厕所|浴室)[^\n]{0,12}(?:對外窗|对外窗|窗戶|窗户|有窗)/i, "廁所對外窗"],
    [/(?:樑壓床|梁压床|橫樑|横梁)/i, "避免樑壓床"],
    [/(?:凶宅|事故屋|出事宅|心理瑕疵)/i, "排除事故屋／心理瑕疵物件"],
    [/(?:煮熱食|煮食|廚房|厨房)/i, "可煮食的廚房配置"]
    , [/(?:隔音|安靜|安静|噪音|太吵|很吵|超吵|怕吵|吵雜|吵杂)/i, "隔音與噪音環境"]
  ];
  enriched.unverifiedConditions = verificationRules.filter(([pattern]) => pattern.test(prompt)).map(([, label]) => label);
  const inferPriority = (sourceLine: string): "required" | "preferred" | "uncertain" => {
    if (/(?:如果可以|如果可以的話)/i.test(sourceLine)) return "preferred";
    if (/(?:一定|必須|必须|務必|务必|不可|不要|避免|排除|不能接受|硬性)/i.test(sourceLine)) return "required";
    if (/(?:可能|也許|也许|不確定|不确定|可有可無|可有可无)/i.test(sourceLine)) return "uncertain";
    if (/(?:希望|最好|優先|优先|盡量|尽量|偏好|好一點|好一点|如果可以|如果可以的話|會更好|都不是必要)/i.test(sourceLine)) return "preferred";
    return /都不是必要條件|都不是必要条件/i.test(prompt) ? "preferred" : "required";
  };
  const priorities: Record<string, "required" | "preferred" | "uncertain"> = {};
  for (const [pattern, label] of verificationRules) {
    const sourceLine = promptClauses.find(line => pattern.test(line));
    if (sourceLine) priorities[label] = inferPriority(sourceLine);
  }
  for (const need of enriched.otherNeeds || []) {
    if (priorities[need]) continue;
    const sourceLine = promptClauses.find(line => normalize(line).includes(normalize(need)));
    priorities[need] = inferPriority(sourceLine || need);
  }
  // 模型推論的言外之意必須附上原文依據；對不到原文就捨棄，且一律只當成偏好。
  const compactPrompt = prompt.replace(/\s/g, "");
  enriched.impliedNeeds = (enriched.impliedNeeds || []).filter(item => {
    const evidence = item?.evidence?.replace(/\s/g, "");
    // 已有專屬欄位的條件不重複列入。
    if (/爐|炉|㎡|m2|坪|屋齡|格局|預算|月租|木造|樓以上|樓層/i.test(item?.need || "")) return false;
    return Boolean(item?.need?.trim() && evidence && evidence.length >= 2 && compactPrompt.includes(evidence));
  }).slice(0, 4);
  for (const { need } of enriched.impliedNeeds) {
    if ((enriched.otherNeeds || []).includes(need)) continue;
    enriched.otherNeeds = [...(enriched.otherNeeds || []), need];
    priorities[need] = "preferred";
  }
  enriched.otherNeedPriorities = priorities;
  return normalizeRentLocations(enriched);
}

function districtScale(district: string) {
  const rate = rentRates.find(item => item.district === district) || rentRates[0];
  const baseScale = parseFloat(rate.k1) / 10;
  const isTama = TAMA_CITIES.includes(rate.district);
  if (rate.region === "東京都" && !isTama) return Math.max(0.75, Math.min(1.4, baseScale));
  if (rate.region === "東京都") return Math.max(0.4, Math.min(0.8, baseScale * 0.7));
  if (rate.region === "神奈川") return Math.max(0.45, Math.min(0.85, baseScale * 0.75));
  return Math.max(0.3, Math.min(0.7, baseScale * 0.5));
}

const adjustedModifier = (district: string, price: number) =>
  Math.round((price * districtScale(district)) / 1000) * 1000;

/** 把使用者的搜尋條件對應成加減價項目。回傳穩定 id，不是陣列索引。 */
export function getRentModifierIds(criteria: RentSearchCriteria): BudgetModifierId[] {
  const ids = new Set<BudgetModifierId>();
  if (criteria.washbasin && criteria.bidet) ids.add("washbasin_and_bidet");
  else if (criteria.washbasin) ids.add("washbasin_only");
  else if (criteria.bidet) ids.add("bidet_only");
  if (criteria.areaMin) {
    if (["r1", "k1"].includes(criteria.roomType)) {
      if (criteria.areaMin >= 30) ids.add("compact_30sqm");
      else if (criteria.areaMin >= 25) ids.add("compact_25sqm");
    }
    if (criteria.roomType === "ldk1") {
      if (criteria.areaMin >= 40) ids.add("ldk1_40sqm");
      else if (criteria.areaMin >= 35) ids.add("ldk1_35sqm");
    }
    if (criteria.roomType === "ldk2") {
      if (criteria.areaMin >= 60) ids.add("ldk2_60sqm");
      else if (criteria.areaMin >= 50) ids.add("ldk2_50sqm");
    }
  }
  if (criteria.elevator || criteria.autoLock) ids.add("autolock_elevator");
  if (criteria.buildingAgeMax != null && criteria.buildingAgeMax <= 5) ids.add("age_within_5y");
  else if (criteria.buildingAgeMax != null && criteria.buildingAgeMax <= 10) ids.add("age_within_10y");
  if (criteria.walkMinutes && criteria.walkMinutes <= 5) ids.add("walk_within_5min");
  else if (criteria.walkMinutes && criteria.walkMinutes >= 15) ids.add("walk_15_20min");
  else if (criteria.walkMinutes && criteria.walkMinutes >= 11) ids.add("walk_11_15min");
  // 「有更好」與「尚未確定」都不是必要條件，不應先把家具溢價灌進需求行情。
  // 未標優先級的 furnished=true 維持舊行為，視為必要條件。
  if (criteria.furnished && criteria.furnishedPriority !== "preferred" && criteria.furnishedPriority !== "uncertain") ids.add("furnished");
  if (criteria.tower) ids.add("tower");
  if (criteria.lpGasAccepted) ids.add("lp_gas");
  if (/(?:木造|wood)/i.test(criteria.structure || "")) ids.add("wooden");
  // 乾濕分離與 2 樓以上：先前這兩項完全沒有進價格模型，
  // 導致指定它們的人被拿去對照「含 3 點式衛浴、含 1 樓」的市場中位，
  // 個別條件都判「符合」，合起來卻找不到房——這正是綜合難度被低估的來源。
  if (criteria.separateBath) ids.add("separate_bath");
  if (criteria.floorMin != null && criteria.floorMin >= 2) ids.add("floor_2f_plus");
  return [...ids];
}

type RateRow = (typeof rentRates)[number];

/** 行政區基準價 → 疊加使用者實際提出的條件 → 車站等級微調。判斷與推薦共用同一組估價。 */
export function computeStackedEstimate(
  rate: RateRow,
  station: StationInfo | null,
  mods: BudgetModifierId[],
  roomType: RoomType
) {
  // roomType 可能是 undefined 或模型吐出的無效值（例如 "castle"），
  // 直接取用會讓 parseFloat(undefined) 變成 NaN，整條推薦的估價、
  // 價格區間與預算差額全部帶著 NaN 進到畫面上。
  // 需求可行性那邊已經有同樣的回退，這裡補齊，兩邊行為才一致。
  const safeRoomType: RoomType = rate[roomType] ? roomType : "k1";
  let estimate = parseFloat(rate[safeRoomType]) * 10000;
  for (const id of mods) {
    const mod = getBudgetModifier(id);
    // 用共用取價函式，塔樓等「溢價隨房型變動」的項目才不會與畫面算出不同金額。
    if (mod) estimate += adjustedModifier(rate.district, getBudgetModifierPrice(mod, safeRoomType));
  }
  if (station) {
    estimate += adjustedModifier(rate.district, station.type === "major" ? 10000 : station.type === "regular" ? 5000 : -5000);
  }
  return Math.max(20000, Math.round(estimate / 1000) * 1000);
}

const lineMatches = (left: string, right: string) => {
  const normalizeLine = (value: string) => value.toLowerCase()
    .replace(/[\s・･（）()\-]/g, "")
    .replace(/各停|急行|快速|特急/g, "");
  const a = normalizeLine(left);
  const b = normalizeLine(right);
  return Boolean(a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a)));
};

export function buildRentRecommendations(criteria: RentSearchCriteria): RentRecommendation[] {
  criteria = normalizeRentLocations(criteria);
  const mods = getRentModifierIds(criteria);
  const districtQueries = [...(criteria.districts || []), criteria.district].filter(Boolean).map(value => normalize(value));
  const matchedDistricts = new Set([...(criteria.districts || []), criteria.district].filter((value): value is string => Boolean(value)).flatMap(matchRentDistricts));
  const regionQueries = new Set(districtQueries.filter(query => rentRates.some(rate => normalize(rate.region) === query)));
  const wantedStations = [...(criteria.stations || []), criteria.station].filter(Boolean).map(value => normalize(value));
  const wantedLines = [...(criteria.lines || []), criteria.line]
    .filter((value): value is string => Boolean(value?.trim()));
  const commuteTargets = [...(criteria.commuteStations || []), ...(criteria.commuteStation?.split(/[、,，/／或|・]/) || [])]
    .map(value => normalize(value)).filter(Boolean);
  const commuteStationNames = matchCommuteStationNames(commuteTargets);
  const commuteStations = commuteTargets.length
    ? Object.values(districtStations).flat().filter(station => commuteStationNames.has(station.name))
    : [];

  const candidates = rentRates.flatMap(rate => {
    const stations = districtStations[rate.district] || [];
    return (stations.length ? stations : [null]).map(station => ({ rate, station }));
  });

  const ranked = candidates.map(({ rate, station }) => {
    const estimate = computeStackedEstimate(rate, station, mods, criteria.roomType);
    const gap = criteria.maxBudget ? estimate - criteria.maxBudget : null;
    const stationName = normalize(station?.name);
    const exactStation = Boolean(station && wantedStations.some(wanted => stationName === wanted));
    const normalizedDistrict = normalize(rate.district);
    const exactDistrictMatch = districtQueries.some(query => normalizedDistrict === query);
    const districtMatch = exactDistrictMatch || matchedDistricts.has(rate.district) || regionQueries.has(normalize(rate.region));
    const matchedRequestedLine = station
      ? wantedLines.find(wantedLine => station.lines.some(line => lineMatches(line, wantedLine))) || null
      : null;
    const requestedLineMatch = Boolean(matchedRequestedLine);
    const directCommute = Boolean(station && commuteStations.some(destination =>
      station.lines.some(line => destination.lines.some(destinationLine => lineMatches(line, destinationLine)))
    ));
    const budgetScore = criteria.maxBudget
      ? Math.max(0, 30 - Math.abs(estimate - (regionQueries.size && criteria.minBudget ? criteria.minBudget : criteria.maxBudget)) / 10000 * 3)
      : Math.max(0, 20 - estimate / 20000);
    const score = (exactStation ? 120 : 0) + (exactDistrictMatch ? 80 : districtMatch ? 45 : 0) + (requestedLineMatch ? 50 : 0) + (directCommute ? 35 : 0) + budgetScore;
    const recommendationType: RentRecommendation["recommendationType"] = exactStation
      ? "指定車站"
      : districtMatch || requestedLineMatch
        ? "指定範圍"
        : directCommute
          ? "通勤優先"
          : "預算替代";
    const reasons = [
      exactStation ? "使用者明確指定的車站" : null,
      districtMatch ? "位於指定行政區範圍" : null,
      requestedLineMatch ? `符合指定的 ${matchedRequestedLine}` : null,
      directCommute ? `與 ${criteria.commuteStation} 有共同線路` : criteria.commuteStation ? `前往 ${criteria.commuteStation} 的轉乘需另行確認` : null,
      gap !== null ? (gap <= 0 ? "估算中心值在預算內" : gap <= Math.max(10000, criteria.maxBudget! * .1) ? "估算接近預算上限" : "需要調整條件或預算") : "依條件估算市場租金"
    ].filter(Boolean) as string[];
    // 沒有預算資料時不得判為「預算內」，否則沒填預算會被當成所有方向全部可行。
    const fit: RentRecommendation["fit"] = gap === null
      ? "預算未定"
      : gap <= 0
        ? "預算內"
        : gap <= Math.max(10000, criteria.maxBudget! * 0.1)
          ? "接近預算"
          : "需調整";
    const commuteFit: RentRecommendation["commuteFit"] = !criteria.commuteStation ? "未指定通勤地" : directCommute ? "直達線路" : "需確認轉乘";
    const commuteTimeFit: RentRecommendation["commuteTimeFit"] = criteria.commuteMinutes ? "時間未驗證" : "未指定時間";
    const cautions = [
      criteria.commuteMinutes ? `${criteria.commuteMinutes} 分鐘上限尚未以實際班次驗證` : null,
      criteria.furnished ? "附家具家電房源供給較少" : null,
      criteria.buildingAgeMax && criteria.buildingAgeMax <= 5 ? "屋齡 5 年內會明顯縮小範圍" : null,
      ...(criteria.unverifiedConditions || []).map(condition => `${condition}需逐屋確認`)
    ].filter(Boolean) as string[];
    return {
      district: rate.district,
      region: rate.region,
      station: station?.name || null,
      lines: (station?.lines || []).flatMap(line => line.split(/[/／]/)).map(l => l.trim()).filter(Boolean),
      estimate,
      rangeLow: Math.round((estimate * 0.9) / 1000) * 1000,
      rangeHigh: Math.round((estimate * 1.1) / 1000) * 1000,
      budgetGap: gap,
      fit,
      recommendationType,
      reasons,
      commuteFit,
      commuteTimeFit,
      cautions,
      score,
      lineMatch: requestedLineMatch,
      directCommute
    };
  });
  // 地理範圍＝「指定的行政區」聯集「指定的車站」。
  //
  // 先前只用行政區做硬篩選，車站僅在分數上加 120 分——但分數是在篩選之後才排序的，
  // 被篩掉的候選根本進不了排序。使用者同時填「目黑區／世田谷區」與
  // 「元住吉、日吉」（東急東橫線往神奈川那側）時，指定的車站會整批消失，
  // 六個結果全是目黑區，看起來像系統無視了他填的車站。
  //
  // 兩者都是使用者明確講出的地點，取聯集才不會擅自丟掉其中一半；
  // 排序仍由分數決定，指定車站的 120 分本來就會排在指定行政區的 80 分前面。
  const inDistrict = districtQueries.length
    ? ranked.filter(item => districtQueries.some(query => normalize(item.district) === query))
    : [];
  const atStation = wantedStations.length
    ? ranked.filter(item => item.station && wantedStations.some(wanted => normalize(item.station!) === wanted))
    : [];
  const inRegion = regionQueries.size ? ranked.filter(item => regionQueries.has(normalize(item.region))) : [];
  const requested = [...inRegion, ...inDistrict, ...atStation.filter(item => !inDistrict.includes(item))];
  // 指定的地點排前面，其餘候選留在後面備用。
  // 不能只留 requested：使用者只指定兩個車站時，清單就只剩兩筆，
  // 反而比不填任何地點得到的資訊還少。後面的候選會標成「預算替代」等類型，
  // 使用者看得出哪些是他指定的、哪些是系統補的。
  const geographicPool = requested.length
    ? regionQueries.size ? requested : [...requested, ...ranked.filter(item => !requested.includes(item))]
    : ranked;
  const directCandidates = criteria.commuteDirectRequired && criteria.commuteStation
    ? geographicPool.filter(item => item.commuteFit === "直達線路")
    : geographicPool;
  const pool = directCandidates.length ? directCandidates : geographicPool;
  // 不再固定湊滿九筆。先保留與地點、路線或通勤條件真正相關的候選，再以第四名
  // 的符合度作為品質基準；後面的車站若落差太大便停止列入。沒有地理條件時，
  // 才以預算相近度提供最多六個起始方向。
  const sorted = pool
    .sort((a, b) => {
      if (regionQueries.size && criteria.maxBudget) {
        const gap = Math.max(0, a.estimate - criteria.maxBudget) - Math.max(0, b.estimate - criteria.maxBudget);
        if (gap) return gap;
      }
      return b.score - a.score || a.estimate - b.estimate;
    })
    .filter((item, index, all) => all.findIndex(candidate =>
      candidate.station === item.station && candidate.district === item.district) === index);

  // 都縣皆可的搜尋沒有指定市區；先排除已知超過通勤上限的方向，再選前幾名。
  // 多套進城例子是擇一目的地，不能只算清單第一站、把其他方向的近郊排掉。
  if (regionQueries.size && criteria.commuteMinutes && commuteTargets.length) {
    for (let i = sorted.length - 1; i >= 0; i--) {
      const item = sorted[i];
      if (!item.station || (criteria.maxBudget && item.estimate > criteria.maxBudget * 1.2)) continue;
      const destinations = criteria.commuteDestinationsAreAlternatives ? commuteTargets : commuteTargets.slice(0, 1);
      const routes = destinations.map(destination => findLocalTransitRoute(item.station!, destination, `${item.region} ${item.district}`)).filter(Boolean);
      if (routes.length && Math.min(...routes.map(route => route!.totalDurationMinutes)) > criteria.commuteMinutes) sorted.splice(i, 1);
    }
  }

  const hasGeographicSignals = Boolean(
    districtQueries.length || wantedStations.length || wantedLines.length || commuteTargets.length
  );
  let adaptiveCandidates: typeof sorted;
  if (hasGeographicSignals) {
    const relevant = sorted.filter(item => item.recommendationType === "指定車站" || item.score >= 45);
    const rankedRelevant = relevant.length ? relevant : sorted.slice(0, 1);
    const anchor = rankedRelevant[Math.min(3, rankedRelevant.length - 1)]?.score || 0;
    const qualityFloor = Math.max(40, anchor * 0.7);
    adaptiveCandidates = rankedRelevant
      .filter((item, index) => index < 3 || item.score >= qualityFloor)
      .slice(0, RECOMMENDATION_LIMIT);
  } else {
    adaptiveCandidates = sorted.slice(0, Math.min(6, RECOMMENDATION_LIMIT));
  }

  // 使用者明確點名的車站，以及每個明確選取行政區的最佳候選，是不可靜默省略的核心結果。
  // 先放進核心候選，再由符合度相近的結果補足；總數仍受安全上限控制。
  //
  // 有預算時，同一區先挑預算內或最接近預算的車站，再用符合度決定同價位的先後。
  // 只看分數的話，路線與直達的加分遠大於預算，同區 12.9 萬的車站會輸給 17.2 萬的車站。
  const overBudget = (item: typeof sorted[number]) =>
    criteria.maxBudget ? Math.max(0, item.estimate - criteria.maxBudget) : 0;
  const budgetFirst = (a: typeof sorted[number], b: typeof sorted[number]) =>
    overBudget(a) - overBudget(b) || b.score - a.score;
  const pickWithinDistrict = (items: typeof sorted) => {
    if (!criteria.maxBudget) return items.slice(0, 1);
    const top = [...items].sort(budgetFirst).slice(0, DISTRICT_QUOTA);
    // 使用者選了路線，就至少留一站在線上，否則該區的結果會看起來像沒理會他選的路線。
    if (wantedLines.length && !top.some(item => item.lineMatch)) {
      const onLine = [...items].sort(budgetFirst).find(item => item.lineMatch);
      if (onLine) top[top.length - 1] = onLine;
    }
    return top;
  };
  const essentialCandidates = sorted.filter(item => item.recommendationType === "指定車站");
  const districtPicks = districtQueries.map(districtQuery =>
    pickWithinDistrict(sorted.filter(item => normalize(item.district) === districtQuery)));
  // 先放每區第一名再放其餘，區數很多被總數上限截斷時，每一區仍至少有一站。
  for (const item of [...districtPicks.map(picks => picks[0]), ...districtPicks.flatMap(picks => picks.slice(1))]) {
    if (item && !essentialCandidates.includes(item)) essentialCandidates.push(item);
  }
  const regionPicks = [...regionQueries].flatMap(region => {
    const best = sorted.find(item => normalize(item.region) === region && (!criteria.maxBudget || item.estimate <= criteria.maxBudget));
    return best ? [best] : [];
  });
  adaptiveCandidates = [...new Set([
    ...essentialCandidates,
    ...regionPicks,
    ...adaptiveCandidates.filter(item => !essentialCandidates.includes(item))
  ])].slice(0, RECOMMENDATION_LIMIT);

  const perDistrict = new Map<string, number>();
  const picked: typeof sorted = [];
  // 沒有指定地點時，每區最多兩站，讓起始結果至少能比較三個區；有明確地點時
  // 則允許同區三站，方便比較該行政區內的不同車站。
  const hasExplicitResidenceSignals = Boolean(districtQueries.length || wantedStations.length || wantedLines.length);
  const districtQuota = hasExplicitResidenceSignals ? DISTRICT_QUOTA : 2;
  // 名額有限時先給核心候選，其餘依預算先後；決定完再還原原本的排列順序。
  const pickOrder = criteria.maxBudget
    ? [...adaptiveCandidates].sort((a, b) => {
      const aEssential = essentialCandidates.includes(a);
      const bEssential = essentialCandidates.includes(b);
      if (aEssential || bEssential) return Number(bEssential) - Number(aEssential);
      return budgetFirst(a, b);
    })
    : adaptiveCandidates;
  for (const item of pickOrder) {
    const used = perDistrict.get(item.district) || 0;
    if (item.recommendationType === "指定車站" || used < districtQuota) {
      perDistrict.set(item.district, used + 1);
      picked.push(item);
    }
  }
  const primary = adaptiveCandidates.filter(item => picked.includes(item));

  // 指定範圍內一站都不在預算內時，另外補幾個預算內的方向，不混進指定範圍。
  // 只看同地區，且選過路線或通勤地時必須同線或可直達，才不會推薦到通勤不到的地方。
  const alternatives: typeof sorted = [];
  if (criteria.maxBudget && requested.length && !primary.some(item => item.estimate <= criteria.maxBudget!)) {
    const regions = new Set(requested.map(item => item.region));
    const needsTransitLink = wantedLines.length > 0 || commuteTargets.length > 0;
    const usedByDistrict = new Map<string, number>();
    for (const item of sorted) {
      if (alternatives.length >= BUDGET_ALTERNATIVE_LIMIT) break;
      if (!item.station || requested.includes(item) || item.estimate > criteria.maxBudget) continue;
      if (!regions.has(item.region) || (needsTransitLink && !item.lineMatch && !item.directCommute)) continue;
      const used = usedByDistrict.get(item.district) || 0;
      if (used >= BUDGET_ALTERNATIVE_DISTRICT_QUOTA) continue;
      usedByDistrict.set(item.district, used + 1);
      alternatives.push(item);
    }
  }

  const strip = ({ score: _score, lineMatch: _lineMatch, directCommute: _directCommute, ...item }: typeof sorted[number]) => item;
  return [
    ...primary.map(strip),
    ...alternatives.map(item => ({
      ...strip(item),
      recommendationType: "預算替代" as const,
      isBudgetAlternative: true,
      reasons: ["指定範圍內沒有預算內車站，列為替代方向", ...item.reasons]
    }))
  ].slice(0, RECOMMENDATION_LIMIT);
}

export type CriteriaSummaryCategory = "layout" | "equipment" | "transport" | "special" | "budget";

export interface CriteriaSummaryItem {
  label: string;
  category: CriteriaSummaryCategory;
}

export function criteriaSummary(criteria: RentSearchCriteria): CriteriaSummaryItem[] {
  const labels: CriteriaSummaryItem[] = [{ label: ROOM_TYPE_LABEL[criteria.roomType], category: "layout" }];
  if (criteria.areaMin) labels.push({ label: `${criteria.areaMin}㎡以上`, category: "layout" });

  // 摘要不逐項重複表單內容：設備再多也只佔一個標籤。
  const equipment = [
    criteria.washbasin && "獨立洗面台",
    criteria.bidet && "免治馬桶",
    criteria.elevator && "電梯",
    criteria.autoLock && "自動門",
    criteria.balcony && "陽台",
    criteria.furnished && "家具家電",
    criteria.freeInternet && "免費網路",
    criteria.lpGasAccepted && "可接受LP瓦斯",
    criteria.cityGasRequired && "都市瓦斯指定"
  ].filter(Boolean) as string[];
  if (equipment.length === 1) labels.push({ label: equipment[0], category: "equipment" });
  if (equipment.length === 2) labels.push({ label: equipment.join("・"), category: "equipment" });
  if (equipment.length > 2) labels.push({ label: `${equipment[0]}等 ${equipment.length} 項設備`, category: "equipment" });
  if (criteria.structure) labels.push({ label: criteria.structure, category: "layout" });

  if (criteria.noKeyMoney) labels.push({ label: "免禮金", category: "special" });
  if (criteria.noDeposit) labels.push({ label: "免押金", category: "special" });

  // 地點與交通各自最多一個標籤，複選時只顯示代表項目與數量。
  const requestedDistricts = Array.from(new Set([...(criteria.districts || []), criteria.district].filter(Boolean) as string[]));
  const requestedLines = Array.from(new Set([...(criteria.lines || []), criteria.line].filter(Boolean) as string[]));
  const locationParts: string[] = [];
  if (requestedDistricts.length === 1) locationParts.push(requestedDistricts[0]);
  if (requestedDistricts.length > 1) locationParts.push(`${requestedDistricts[0]}等 ${requestedDistricts.length} 個地區`);
  if (requestedLines.length === 1) locationParts.push(requestedLines[0]);
  if (requestedLines.length > 1) locationParts.push(`${requestedLines[0]}等 ${requestedLines.length} 條線`);
  if (locationParts.length) labels.push({ label: locationParts.join("・"), category: "transport" });

  const requestedStations = Array.from(new Set([...(criteria.stations || []), criteria.station].filter(Boolean) as string[]));
  const transportParts: string[] = [];
  if (requestedStations.length === 1) transportParts.push(`${requestedStations[0].replace(/[駅站]$/, "")}站`);
  if (requestedStations.length > 1) transportParts.push(`指定 ${requestedStations.length} 站`);
  if (criteria.walkMinutes) transportParts.push(`步行 ${criteria.walkMinutes} 分內`);
  if (criteria.commuteStation) {
    const commuteName = criteria.commuteStation.replace(/[駅站]$/, "");
    transportParts.push(criteria.commuteMinutes ? `${commuteName}通勤 ${criteria.commuteMinutes} 分內` : `通勤至${commuteName}`);
  }
  if (transportParts.length) labels.push({ label: transportParts.join("・"), category: "transport" });

  // 特殊與預算條件
  if (criteria.petsAllowed) labels.push({ label: criteria.petType ? `可養${criteria.petType}` : "可養寵物", category: "special" });
  if (criteria.maxBudget) {
    labels.push({
      label: criteria.minBudget
        ? `${(criteria.minBudget / 10000).toFixed(1)}～${(criteria.maxBudget / 10000).toFixed(1)}萬円`
        : `上限 ${(criteria.maxBudget / 10000).toFixed(1)}萬円`,
      category: "budget"
    });
  }

  return labels;
}
