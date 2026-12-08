import { isBuyRequirement, BUY_MUST_HAVE_OPTIONS, type AnyRequirement } from "./buySchema.js";
import { MUST_HAVE_LABEL_OPTIONS, PET_COUNT_OPTIONS, PET_KIND_OPTIONS } from "./schema.js";
import { toJapanesePlaceName, toJapaneseStationName } from "../transit.js";
import { isGraphStation } from "../localTransitRoute.js";
import { normalizeRentPrefecture } from "../rentLocations.js";

/**
 * 房源雷達總開關。功能尚未完善，2026-12 先暫停：不建立搜尋、不交給 Mac、後台不顯示。
 * 程式與資料保留，改成 true 即可恢復。
 */
export const LEAD_RADAR_ENABLED = false;
let radarOverride: boolean | null = null;
export function leadRadarEnabled() {
  return radarOverride ?? LEAD_RADAR_ENABLED;
}
/** 只給測試用：在測試裡打開或關閉雷達。 */
export function setLeadRadarEnabledForTests(on: boolean | null) {
  radarOverride = on;
}

export interface RadarCriteria {
  mode: "sale" | "rent";
  kinds: string[];
  regions: string[];
  routes: string[];
  stations: string[];
  layouts: string[];
  required: string[];
  preferences: string[];
  maxPrice: number;
  maxMonthly?: number;
  minArea?: number;
  minFloor?: number;
  maxWalk?: number;
  maxAge?: number;
  minRooms?: number;
  maxDepositMonths?: number;
  maxKeyMonths?: number;
  ownershipOnly?: boolean;
  moveInBy?: string;
  commuteTo?: string;
}

export interface RadarResult {
  checkedAt: string;
  complete: boolean;
  sources: { name: string; status: string; count: number; message?: string }[];
  candidates: {
    name: string;
    address: string;
    source: string;
    status: string;
    price?: number;
    area?: number;
    layout?: string;
    needsReview: boolean;
    manager?: string;
    visa?: { level: "ok" | "ng" | "check"; label: string; reasons: string[] };
  }[];
}

export interface LeadRadar {
  revision: string;
  criteria: RadarCriteria;
  fingerprint: string;
  status: "queued" | "review" | "complete" | "partial" | "failed";
  updatedAt: string;
  review: string[];
  /** 問卷裡這輪沒辨識出來、沒有拿去搜尋的地點片段。有值代表結果只涵蓋已辨識範圍。 */
  unresolved?: string[];
  result?: RadarResult;
}

const requiredLabels: Record<string, string> = {
  pets: "ペット可", balcony: "陽台", autolock: "オートロック", elevator: "電梯",
  washbasin: "独立洗面台", bidet: "温水洗浄便座", "separate-bath": "バス・トイレ別",
  furnished: "家具家電付き", "free-internet": "インターネット無料", "two-burner": "コンロ二口以上",
  "city-gas": "都市ガス", "indoor-washer": "室内洗濯機置場", "south-facing": "南向き",
  parking: "駐車場", renovated: "特色翻新",
};
const kinds: Record<string, string> = { condo: "中古マンション", house: "一戸建て", land: "土地" };
const wards = /^(千代田|中央|港|新宿|文京|台東|墨田|江東|品川|目黒|大田|世田谷|渋谷|中野|杉並|豊島|北|荒川|板橋|練馬|足立|葛飾|江戸川)区$/;

/** 客人常寫「池袋車站或鄰近區域」「東京中央區為主」「千代田區 中央區」：先切開再去掉填充字。 */
/** 切成一個個地點；括號裡是客人的補充說明（例如「練馬區(方便到池袋、新宿)」），不在括號裡面切。 */
export function areaFragments(text: string) {
  const SEP = /[、,，。；;／/\n\s]|或者?|以及|及/y;
  const out: string[] = [];
  const src = text.normalize("NFKC");
  let depth = 0, cur = "";
  for (let i = 0; i < src.length;) {
    const ch = src[i];
    if (ch === "(" || ch === "[") depth++;
    else if ((ch === ")" || ch === "]") && depth > 0) depth--;
    if (depth === 0) {
      SEP.lastIndex = i;
      const m = SEP.exec(src);
      if (m) { out.push(cur); cur = ""; i += m[0].length; continue; }
    }
    cur += ch; i++;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}
const FILLER = /(?:為主|为主|為佳|尤佳|優先|优先|也可以|也可|皆可|都可以|都可|附近[區区]?|周邊|周边|周辺|[鄰隣邻]近(?:[區区]域)?|近[鄰隣]|一[帶帯带]|[區区]域|[地][區区]|左右|沿線|沿线|等)$/;
function stripFiller(text: string) {
  let place = text.trim();
  for (let i = 0; i < 5 && FILLER.test(place); i++) place = place.replace(FILLER, "").trim();
  return place;
}
export function cleanPlace(raw: string) {
  let place = stripFiller(toJapanesePlaceName(stripFiller(raw.normalize("NFKC"))));
  if (/^(?:東京)?(?:市区|市區|23区|23區)$/.test(place)) return "東京23区";
  // 「東京中央区」→「中央区」；「東京都」本身保留
  if (/^東京都?.+[区市]$/.test(place) && !/^東京都$/.test(place)) place = place.replace(/^東京都?/, "");
  // 「池袋車站」「中央林間站」→ 站名
  place = place.replace(/(?:車站|捷運站|地鐵站|車駅|駅|站)$/, "").trim();
  return place;
}
const BARE_PREFS = new Map([
  ["東京", "東京都"], ["神奈川", "神奈川県"], ["埼玉", "埼玉県"], ["千葉", "千葉県"],
  ["大阪", "大阪府"], ["京都", "京都府"], ["福岡", "福岡県"], ["愛知", "愛知県"], ["兵庫", "兵庫県"],
]);

function monthDeadline(at: Date, months: number) {
  const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  const [year, month, day] = localDate.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const monthEnd = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, monthEnd));
  return target.toISOString().slice(0, 10);
}

export function planLeadRadar(requirement: AnyRequirement, old?: LeadRadar, force = false, at = new Date()): LeadRadar {
  const buy = isBuyRequirement(requirement);
  const regions = new Set<string>();
  const routes = new Set<string>();
  const stations = new Set<string>();
  const review: string[] = [];
  const unresolved: string[] = [];
  /** 認得出來就加進市區／路線／車站，回傳 true。 */
  const addPlace = (place: string) => {
    const pref = normalizeRentPrefecture(place);
    const station = toJapaneseStationName(place);
    if (/^(?:東京23区|東京市部)$/.test(place)) regions.add(place);
    else if (pref && /[都道府県]$/.test(place)) regions.add(pref);
    else if (BARE_PREFS.has(place)) regions.add(BARE_PREFS.get(place)!);
    else if (wards.test(place)) regions.add("東京都" + place);
    else if (wards.test(place + "区")) regions.add("東京都" + place + "区");
    else if (/^(?:東京都|北海道|.{2,4}[県府])[^\s\d]{1,16}[区市町村]$/.test(place)) regions.add(place);
    else if (/^(?:横浜|川崎)市$/.test(place)) regions.add("神奈川県" + place);
    else if (/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}A-Za-z0-9・]{1,24}線$/u.test(place)) routes.add(place);
    else if (isGraphStation(station)) stations.add(station);
    else return false;
    return true;
  };
  for (const raw of areaFragments(requirement.areas)) {
    // 「京王線沿線（最遠到府中）」：整條路線先查，括號裡的範圍留給人限縮車站
    const lineScope = raw.normalize("NFKC").trim().match(/^(.{1,24}?線)(?:沿線|沿い|一帶|一带)?\s*(?:\((.{1,40})\))?$/);
    if (lineScope) {
      const line = cleanPlace(lineScope[1]);
      if (/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}A-Za-z0-9・]{1,24}線$/u.test(line)) {
        routes.add(line);
        if (lineScope[2]) review.push(`${line}：客人寫「${lineScope[2]}」，這輪先查整條線，請在工作台限縮車站。`);
        continue;
      }
    }
    const place = cleanPlace(raw);
    if (!place) continue; // 只有「附近也可以」「皆可」之類的填充字，不算地點
    if (addPlace(place)) continue;
    // 「練馬區(方便到池袋、新宿的地方都可)」：括號前面認得出來就先查，括號裡的話留給人看
    const noted = raw.normalize("NFKC").trim().match(/^([^()]{1,30}?)\s*\(([^()]{1,80})\)\s*([^()]{0,20})$/);
    if (noted) {
      const base = cleanPlace(noted[1] + noted[3]) || cleanPlace(noted[1]);
      if (base && addPlace(base)) {
        review.push(`${base}：客人補充「${noted[2]}」，請確認範圍。`);
        continue;
      }
    }
    if (!unresolved.includes(raw)) unresolved.push(raw);
  }
  const located = regions.size + routes.size + stations.size > 0;
  const quoted = unresolved.map(x => `「${x}」`).join("、");
  if (!located) review.push(unresolved.length
    ? `希望地點${quoted}無法辨識，請改成正式市區、路線或車站名稱後再搜尋。`
    : "請補上可查詢的地點。");
  else if (unresolved.length) review.push(`本輪先查已辨識範圍；${quoted}無法辨識，沒有包含在這輪搜尋，結果不代表完整需求。`);
  // 可養寵物的房子常限種類、大小、數量，搜尋只能篩「ペット可」，細節留給人確認
  if (!buy && requirement.petKinds?.length) {
    const kinds = requirement.petKinds.map(id => PET_KIND_OPTIONS.find(o => o.id === id)?.label ?? id).join("、");
    const count = PET_COUNT_OPTIONS.find(o => o.id === String(requirement.petCount))?.label;
    review.push(`客人養${kinds}${count ? `・${count}` : ""}，請確認物件的寵物限制（種類、大小、數量）。`);
  }

  const criteria: RadarCriteria = {
    mode: buy ? "sale" : "rent",
    kinds: buy ? requirement.propertyTypes.flatMap(kind => kinds[kind] ? [kinds[kind]] : []) : [],
    regions: [...regions], routes: [...routes], stations: [...stations],
    layouts: requirement.layouts.flatMap(layout => layout === "2K+" ? ["2K", "2DK"] : layout.endsWith("+") ? [] : [layout]),
    required: [], preferences: [],
    maxPrice: Math.round((buy ? requirement.budgetMaxMan : requirement.rentMaxMan) * 10000),
    minArea: requirement.minAreaSqm || undefined,
    maxWalk: requirement.walkMaxMin || undefined,
    maxAge: requirement.ageMaxYears || undefined,
  };
  if (requirement.layouts.some(layout => layout.endsWith("LDK+"))) {
    review.push("「以上」格局需要核對，搜尋會保留可能的格局。");
    criteria.layouts = [];
  }
  if (requirement.structure && requirement.structure !== "any") review.push("建築結構需核對。");

  const labels = buy ? BUY_MUST_HAVE_OPTIONS : MUST_HAVE_LABEL_OPTIONS;
  for (const item of requirement.mustHaves) {
    if (item === "second-floor") criteria.minFloor = 2;
    else if (item === "near-station") criteria.maxWalk = Math.min(criteria.maxWalk ?? 10, 10);
    else if (item === "newer-building") criteria.maxAge = Math.min(criteria.maxAge ?? 20, 20);
    else if (item === "freehold") criteria.ownershipOnly = true;
    else if (item === "no-key-money") criteria.maxKeyMonths = 0;
    else if (item === "no-deposit") criteria.maxDepositMonths = 0;
    else if (requiredLabels[item]) criteria.required.push(requiredLabels[item]);
    else review.push(`${labels.find(option => option.id === item)?.label ?? "特殊條件"}需核對。`);
  }
  if (buy) {
    criteria.minFloor = requirement.floorMin || undefined;
    if (requirement.budgetScope !== "property") review.push("購屋費用另行計算，須核對總預算。");
    if (requirement.propertyTypes.includes("building")) {
      criteria.kinds = [];
      review.push("整棟物件的種類需人工核對。");
    }
  } else {
    criteria.maxMonthly = criteria.maxPrice;
    if (requirement.moveIn === "date") criteria.moveInBy = requirement.moveInDate;
    else if (requirement.moveIn === "1m" || requirement.moveIn === "2m" || requirement.moveIn === "3m")
      criteria.moveInBy = monthDeadline(at, Number(requirement.moveIn[0]));
    if (requirement.commuteTarget?.trim()) review.push("通勤目的地留在官網，可用物件健檢查路線。");
    if (requirement.initialCostMaxMan) review.push("初期費用上限需依實際費目核對。");
    if (requirement.occupants > 1) review.push("入住人數與契約條件需核對。");
  }
  const budgeted = Number.isFinite(criteria.maxPrice) && criteria.maxPrice > 0;
  if (!budgeted) review.push("請補上有效的預算上限。");
  const fingerprint = JSON.stringify([criteria, review]);
  if (!force && old?.fingerprint === fingerprint) return old;
  return {
    revision: globalThis.crypto.randomUUID(),
    criteria, fingerprint, review,
    ...(unresolved.length ? { unresolved } : {}),
    status: located && budgeted ? "queued" : "review",
    updatedAt: at.toISOString(),
  };
}

const visaGroups: Record<string, ApplicantProfile["visa"]> = {
  "日本籍": "japanese", "永住者": "permanent", "技術・人文知識・國際業務": "work", "高度人才": "work",
  "留學": "student", "留學（日本語學校）": "language_student", "打工度假": "working_holiday",
  "家族滯在": "family", "經營管理": "business",
};
export interface ApplicantProfile {
  visa: "japanese" | "permanent" | "work" | "student" | "language_student" | "working_holiday" | "family" | "business" | "other";
  overseas: boolean;
}
/** 只給 Mac 簽證大類與是否海外審查，用來對照管理公司條件；不含國籍、姓名等個資。 */
export function applicantProfile(requirement?: AnyRequirement): ApplicantProfile | undefined {
  if (!requirement || isBuyRequirement(requirement) || !requirement.visaType) return undefined;
  return { visa: visaGroups[requirement.visaType] ?? "other", overseas: requirement.residence === "overseas" };
}

// Only fixed, navigational identifiers and search fields leave the website.
export function radarWorkerPayload(lead: { id: string; refCode: string; radar?: LeadRadar; requirement?: AnyRequirement }) {
  const radar = lead.radar;
  if (!radar || radar.status !== "queued") return null;
  const applicant = applicantProfile(lead.requirement);
  return { leadId: lead.id, refCode: lead.refCode, revision: radar.revision, criteria: radar.criteria, ...(applicant ? { applicant } : {}) };
}
