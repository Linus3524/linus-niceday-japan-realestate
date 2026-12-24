import {
resolveUncoveredNeeds,
resolveVisaCategory,
ROOM_TYPE_LABEL,
type RentRecommendation,
type RentSearchCriteria,
type VisaCategory
} from "../rentAnalysis.js";
import { fits, smallerLayout, WITHOUT_EQUIPMENT, WITHOUT_EXTRAS, type CombinationContext } from './combination.js';
import { MAX_MONTHLY_BUDGET } from './criteria.js';
import { hasKnownCommuteStations, man, manBudget, SEGMENT_SHOWCASE, yen } from './shared.js';
import { resolveSearchScope } from './rentScope.js';
import type { AxisVerdict, RentSegment, RequestedRentRange } from './types.js';


/* ── 各軸判斷 ───────────────────────────────────────────── */

export function budgetAxis(criteria: RentSearchCriteria, range: RequestedRentRange | null, outOfRange = false): AxisVerdict {
  const budget = criteria.maxBudget;
  const feeState = criteria.budgetIncludesFees;
  const detail = budget
    ? `${criteria.minBudget ? `${manBudget(criteria.minBudget)}～` : "上限 "}${manBudget(budget)}${feeState === true ? "（含管理費）" : feeState === false ? "（不含管理費）" : ""}`
    : null;

  if (!budget) {
    return {
      key: "budget", label: "預算", detail: null, status: "待確認",
      headline: outOfRange
        ? "月租上限超出合理範圍，這個數字沒有被採用。"
        : "還沒有月租上限，無法判斷這組條件找不找得到。",
      drivers: [],
      nextStep: outOfRange
        ? `請確認金額：月租上限最高只接受到 ${man(MAX_MONTHLY_BUDGET)}，是不是多打了幾個零？`
        : "補上每月可負擔的租金上限。",
      supplyImpact: 0,
      pendingReason: "missing-input"
    };
  }
  // 有提到地點，但從頭到尾沒有可辨識的地名（例如只寫「學校附近」）：該補的是地點，不是換地區。
  if (!range && criteria.livesNearDestination !== true && !resolveSearchScope(criteria).unresolvedLocations.length) {
    return {
      key: "budget", label: "預算", detail, status: "待確認",
      headline: "還無法確定想住的地區，暫時不能比對這個預算。",
      drivers: [], nextStep: "補上學校或公司的完整名稱，或直接填寫行政區、車站。",
      supplyImpact: 0,
      pendingReason: "location-unclear"
    };
  }
  if (!range) {
    return {
      key: "budget", label: "預算", detail, status: "待確認",
      headline: "指定範圍內沒有可用的行情資料，無法比對這個預算。",
      drivers: [], nextStep: "換一個地區或改指定車站，這一區目前沒有收錄行情。",
      supplyImpact: 0,
      pendingReason: "no-market-data"
    };
  }

  // 分布橫跨不同價位帶時，單一區間會產生對應不到任何地點的中間值，改成分段講。
  //
  // 只挑「與這個預算有關」的區來講，不是把所有區倒出來：
  // 未指定地點時關東就有 78 個區，全部串成一句話會變成幾百字的清單，
  // 讀的人反而找不到自己要的資訊。
  const describe = (seg: RentSegment) =>
    seg.low === seg.median ? `${seg.district}約 ${man(seg.median)}` : `${seg.district}約 ${man(seg.low)}～${man(seg.median)}`;
  const inBudget = budget ? range.segments.filter(seg => seg.low <= budget) : [];
  const spotlight = inBudget.length
    // 預算搆得到的區：取最貴的幾個——同樣付得起，當然先看條件較好的。
    ? inBudget.slice(-SEGMENT_SHOWCASE).reverse()
    // 都搆不到：取最便宜的幾個，讓使用者知道最低要抓多少。
    : range.segments.slice(0, SEGMENT_SHOWCASE);
  const omitted = (inBudget.length || range.segments.length) - spotlight.length;
  const segmentText = spotlight.map(describe).join("、") +
    (omitted > 0 ? `，另有 ${omitted} 個區在範圍內` : "");
  const drivers = range.spread
    ? [`${range.basis}在此條件下各區價差不小，${inBudget.length ? "預算內例如" : "行情較低的例如"}：${segmentText}`]
    : [`${range.basis}在此條件下，行情約 ${yen(range.low)}～${yen(range.high)}，中位約 ${yen(range.median)}`];
  if (feeState === false) drivers.push("管理費另計，實付會再高一些");
  const feeStep = feeState === null || feeState === undefined ? "順帶確認預算含不含管理費，這會直接影響可選範圍。" : undefined;

  // 只建議放寬使用者真的設過的條件，不能叫人放寬他沒提過的東西。
  const loosenable = [
    criteria.areaMin ? "面積" : null,
    criteria.buildingAgeMax ? "屋齡" : null,
    criteria.walkMinutes ? "徒步距離" : null
  ].filter(Boolean) as string[];

  // 預算構不到行情時，先看看是不是「某幾個區其實買得起」——
  // 只講一句「提高到 X 萬」而不說 X 萬對應哪裡，使用者照做仍然找不到房子。
  const affordable = range.segments.filter(seg => seg.low <= budget);
  // 這兩句先前直接把 affordable 全部串起來，未指定地點時會吐出五十個地名。
  // 與 drivers 用同一個上限，取最貴的幾個——同樣付得起就先看條件較好的。
  const affordableNames = (() => {
    const top = affordable.slice(-SEGMENT_SHOWCASE).reverse().map(seg => seg.district);
    const rest = affordable.length - top.length;
    return top.join("、") + (rest > 0 ? `等 ${affordable.length} 個區` : "");
  })();
  // 「起跳價」要講得出是哪一區的價位。range.low 是所有車站混在一起的第 15 百分位，
  // 價差大時不屬於任何一區，掛上區名就會寫出「足立區起跳價 12.9 萬」這種錯誤的句子
  // （足立區實際約 9.2 萬）。價差大時改用最便宜那一區自己的低端。
  const cheapest = range.segments.reduce((best, seg) => (seg.low < best.low ? seg : best), range.segments[0]);
  const floor = range.spread ? cheapest.low : range.low;

  if (range.median <= budget) {
    return {
      key: "budget", label: "預算", detail, status: "符合",
      headline: `預算落在行情中位以上，這個價位在指定範圍內找得到。`,
      drivers, nextStep: feeStep, supplyImpact: 0
    };
  }
  // 有區買得起就不能再說「低於起跳行情」，否則同一段話會同時講買得起與買不起。
  if (range.low <= budget || (range.spread && affordable.length)) {
    const span = Math.max(1, range.high - range.low);
    const share = Math.round(((budget - range.low) / span) * 100);
    return {
      key: "budget", label: "預算", detail, status: "部分符合",
      headline: range.spread && affordable.length
        ? `這個預算在${affordableNames}找得到，其他區要再往上加。`
        : `預算落在行情偏低端，約 ${Math.min(95, Math.max(10, share))}% 的物件在範圍內。`,
      drivers,
      nextStep: range.spread && affordable.length
        ? `把搜尋集中在${affordableNames}，其他區同條件約 ${man(range.median)}。`
        : loosenable.length
          ? `鎖定行情較低的車站，或放寬${loosenable.join("、")}。`
          : "往行情較低的車站找，可選數量會明顯增加。",
      supplyImpact: 1
    };
  }

  // 容差帶：行情本來就是估算，差幾個百分點屬於雜訊。
  // 沒有這段的話 ¥70,000 對上低端 ¥71,000 會被判「需調整」，還建議使用者
  // 「提高到 7.1 萬」——為了 1,000 円叫人改預算，只會讓整份評估看起來不可信。
  // 同時這也消掉 range.low 上的斷崖（¥71,000 部分符合 / ¥70,999 需調整）。
  const gapRatio = (floor - budget) / budget;
  if (gapRatio <= 0.05) {
    return {
      key: "budget", label: "預算", detail, status: "部分符合",
      headline: `預算幾乎貼齊行情低端，能找但選擇不多。`,
      drivers,
      nextStep: loosenable.length
        ? `優先找行情較低的車站，或放寬${loosenable.join("、")}就會鬆一些。`
        : "優先找行情較低的車站，可選數量會明顯增加。",
      supplyImpact: 1
    };
  }

  // 文案說的是「比行情低多少」，要以行情為分母；gapRatio 以預算為分母，只用來分級。
  const gapPercent = Math.round(((floor - budget) / floor) * 100);
  const withinReach = gapRatio <= 0.15;
  return {
    key: "budget", label: "預算", detail,
    status: withinReach ? "需調整" : "難度高",
    headline: range.spread
      ? `這個預算低於指定區域的起跳行情，目前最接近預算的是 ${cheapest.district}（約 ${man(cheapest.low)}～${man(cheapest.median)}）。`
      : `這個預算低於指定區域的起跳行情約 ${gapPercent}%。`,
    drivers,
    // 低端來自哪個區要講清楚。只說「提高到 X 萬」而不說那是哪裡的價位，
    // 使用者會以為加錢就能留在原本想住的地方。
    nextStep: withinReach
      ? `建議將月租上限微調至約 ${man(floor)}${range.spread ? `（${cheapest.district}一帶的起跳價）` : ""}，或是考量周邊行情更親民的區域。`
      : `若希望維持目前的預算，建議考慮調整搜尋區域；指定範圍內相對親民的起跳行情約為 ${man(floor)}${range.spread ? `（${cheapest.district}）` : ""}。`,
    supplyImpact: withinReach ? 2 : 3
  };
}

export function commuteAxis(criteria: RentSearchCriteria, allRecommendations: RentRecommendation[]): AxisVerdict {
  // 預算替代不在使用者指定的範圍內，不能拿來判斷他指定的範圍通勤行不行。
  const recommendations = allRecommendations.filter(item => !item.isBudgetAlternative);
  const target = criteria.commuteStation;
  const detail = [
    target ? `通勤至 ${target}` : null,
    criteria.commutePreferredMinutes ? `希望 ${criteria.commutePreferredMinutes} 分鐘內` : null,
    criteria.commuteMinutes ? `最長 ${criteria.commuteMinutes} 分鐘` : null,
    criteria.commuteDirectRequired ? "不換乘" : null,
    criteria.walkMinutes ? `車站徒步 ${criteria.walkMinutes} 分內` : null
  ].filter(Boolean).join("・") || null;

  if (!target && criteria.livesNearDestination) {
    const places = [...new Set([...(criteria.stations || []), ...(criteria.stations?.length ? [] : criteria.districts || [])])].slice(0, 3);
    return {
      key: "commute", label: "通勤", detail: detail || "希望住在學校或公司附近", status: "符合",
      headline: places.length
        ? `以${places.join("、")}周邊為主要搜尋範圍，符合住在學校或公司附近的需求。`
        : "以指定地區為主要搜尋範圍，符合住在學校或公司附近的需求。",
      drivers: ["實際步行時間依物件位置而異，可在取得物件地址後確認路線"], supplyImpact: 0
    };
  }

  if (!target) {
    return {
      key: "commute", label: "通勤", detail, status: "待確認",
      headline: "還沒有通勤目的地，無法排出可行的地點。",
      drivers: [], nextStep: "補上主要通勤地點（公司或學校車站）。", supplyImpact: 0
    };
  }

  const routed = recommendations.filter(item => item.commuteRoute);
  const limit = criteria.commuteMinutes;

  if (!routed.length) {
    if (!hasKnownCommuteStations(target, criteria.commuteStations || [])) {
      return {
        key: "commute", label: "通勤", detail, status: "待確認",
        headline: `無法辨識通勤地點「${target}」，目前不能判斷通勤範圍。`,
        drivers: [], nextStep: "請確認車站名稱，並盡量使用正式站名。", supplyImpact: 0
      };
    }
    // 使用者已經給了通勤地，只是路線服務沒回時間。這是系統端的缺口，
    // 不能因此把整份評估降級成「資料不足」而蓋掉其他真正的結論。
    const direct = recommendations.filter(item => item.commuteFit === "直達線路").length;
    return {
      key: "commute", label: "通勤", detail, status: "部分符合",
      headline: `${direct} 個方向與 ${target} 有共同線路，實際車程時間待取得。`,
      drivers: [], supplyImpact: criteria.commuteDirectRequired ? 1 : 0
    };
  }

  const times = routed.map(item => item.commuteRoute!.totalDurationMinutes);
  const shortest = Math.min(...times);
  const longest = Math.max(...times);
  const directCount = routed.filter(item => item.commuteRoute!.transfers === 0).length;
  const passing = limit ? routed.filter(item => item.commuteRoute!.totalDurationMinutes <= limit) : routed;
  const failing = routed.filter(item => !passing.includes(item));

  const drivers = [`最短 ${shortest} 分、最長 ${longest} 分，${directCount} 個直達`];
  if (failing.length) {
    drivers.push(`${failing.map(item => item.station || item.district).slice(0, 3).join("、")} 超過設定時間`);
  }

  if (!limit) {
    return {
      key: "commute", label: "通勤", detail, status: "符合",
      headline: `${routed.length} 個方向已算出實際車程，${directCount} 個直達。`,
      drivers, supplyImpact: 0
    };
  }
  if (passing.length === routed.length) {
    return {
      key: "commute", label: "通勤", detail, status: "符合",
      headline: `${routed.length} 個方向都在 ${limit} 分鐘內。`,
      drivers, supplyImpact: 0
    };
  }
  if (passing.length > 0) {
    const directFail = criteria.commuteDirectRequired && directCount === 0;
    return {
      key: "commute", label: "通勤", detail,
      status: directFail ? "需調整" : "部分符合",
      headline: `${passing.length} 個方向符合 ${limit} 分鐘，${failing.length} 個不符合。`,
      drivers,
      nextStep: directFail ? "目前沒有直達方向；放寬「不換乘」會多出可選車站。" : undefined,
      supplyImpact: directFail ? 2 : 1
    };
  }
  return {
    key: "commute", label: "通勤", detail, status: "難度高",
    headline: `沒有方向能在 ${limit} 分鐘內到 ${target}，最短是 ${shortest} 分。`,
    drivers,
    nextStep: `通勤上限放寬到約 ${shortest + 5} 分鐘，可選範圍會明顯增加。`,
    supplyImpact: 3
  };
}

/** 單獨看不難、但與預算合看才有壓力時，把難度補上，並記下哪一部分來自預算。 */
function withBudgetPressure(axis: AxisVerdict, level: number, change: Partial<AxisVerdict>): AxisVerdict {
  if (axis.supplyImpact >= level) return axis;
  return {
    ...axis, ...change,
    status: level >= 2 ? "需調整" : "部分符合",
    supplyImpact: level,
    budgetLinkedImpact: level - axis.supplyImpact
  };
}

export function layoutAxis(criteria: RentSearchCriteria, context?: CombinationContext): AxisVerdict {
  const axis = layoutAxisAlone(criteria);
  if (!context || context.pressure !== "over") return axis;
  // 只看地點與房型就付得起時，問題出在附加條件，不該怪到房型上。
  if (fits(context, context.floorWith(WITHOUT_EXTRAS))) return axis;
  const smaller = smallerLayout(criteria, context);
  const room = ROOM_TYPE_LABEL[criteria.roomType];
  if (!smaller) {
    return withBudgetPressure(axis, 1, {
      headline: `${room} 已是較小的房型，預算落差主要來自地點行情。`
    });
  }
  return withBudgetPressure(axis, fits(context, smaller.floor) ? 2 : 1, {
    headline: `以目前的預算，${room} 在指定範圍內較難找到。`,
    drivers: [`同條件的 ${smaller.label} 約 ${man(smaller.floor)}起，${room} 約 ${man(context.floor!)}起`],
    nextStep: fits(context, smaller.floor) ? `若地點優先，可考慮改為 ${smaller.label}。` : undefined
  });
}

function layoutAxisAlone(criteria: RentSearchCriteria): AxisVerdict {
  const roomLabel = ROOM_TYPE_LABEL[criteria.roomType];
  const detail = `${roomLabel}${criteria.areaMin ? `・${criteria.areaMin}㎡以上` : ""}`;
  // 原文列出多套方案時要講清楚只分析了哪一套，否則使用者會以為另一套也被評估過。
  const planNote = criteria.multiPlanNote?.trim();
  if (planNote) {
    return {
      key: "layout", label: "格局與面積", detail, status: "部分符合",
      headline: `原文有多套方案，目前以 ${roomLabel} 為分析基準。`,
      drivers: [planNote],
      nextStep: "想比較另一套方案，請分開送出各自的房型與預算。",
      supplyImpact: 1
    };
  }
  if (!criteria.areaMin) {
    return {
      key: "layout", label: "格局與面積", detail, status: "符合",
      headline: `以 ${roomLabel} 的常見面積估價，沒有額外限制。`,
      drivers: [], supplyImpact: 0
    };
  }
  const tight = { r1: 28, k1: 28, ldk1: 40, ldk2: 60, ldk3: 85 }[criteria.roomType];
  const roomy = { r1: 22, k1: 22, ldk1: 33, ldk2: 50, ldk3: 70 }[criteria.roomType];
  if (criteria.areaMin >= tight) {
    return {
      key: "layout", label: "格局與面積", detail, status: "需調整",
      headline: `${criteria.areaMin}㎡ 對 ${roomLabel} 偏大，會明顯減少房源。`,
      drivers: [`同預算下，面積每多 5㎡ 通常要往外一到兩站`],
      nextStep: `降到約 ${roomy}㎡ 可選範圍會大幅增加。`,
      supplyImpact: 2
    };
  }
  if (criteria.areaMin >= roomy) {
    return {
      key: "layout", label: "格局與面積", detail, status: "部分符合",
      headline: `${criteria.areaMin}㎡ 屬於 ${roomLabel} 的中上區間，供給還算充足。`,
      drivers: [], supplyImpact: 1
    };
  }
  // 這一段是「低於該房型的常見下限」，代表條件寬鬆、幾乎不篩掉房源。
  // 先前寫成「是常見面積」會誤導：1LDK 指定 25㎡ 其實偏小（常見落在 33㎡ 以上），
  // 說它是常見面積等於告訴使用者這個數字很標準，實際上他只是把門檻設得很低。
  return {
    key: "layout", label: "格局與面積", detail, status: "符合",
    headline: `${criteria.areaMin}㎡ 低於 ${roomLabel} 的常見下限，面積這一項不會限制選擇。`,
    drivers: [], supplyImpact: 0
  };
}

export function buildingAxis(criteria: RentSearchCriteria, context?: CombinationContext): AxisVerdict | null {
  const axis = buildingAxisAlone(criteria);
  if (!axis || !context || context.floor === null || (context.pressure !== "over" && context.pressure !== "tight")) return axis;
  const without = context.floorWith({ buildingAgeMax: null, floorMin: null, structure: null, tower: false });
  if (without === null || without >= context.floor) return axis;
  const level = context.pressure === "over" && fits(context, without) ? 2 : 1;
  return withBudgetPressure(axis, level, {
    headline: level === 2 ? "建物條件會讓租金超出目前的預算。" : "目前的預算較緊，建物條件會再縮小可選範圍。",
    drivers: [`不指定建物條件約 ${man(without)}起，指定後約 ${man(context.floor)}起`]
  });
}

function buildingAxisAlone(criteria: RentSearchCriteria): AxisVerdict | null {
  const parts = [
    criteria.structure,
    criteria.buildingAgeMax ? `屋齡 ${criteria.buildingAgeMax} 年內${criteria.buildingAgePriority === "preferred" ? "（希望）" : ""}` : null,
    criteria.floorMin ? `${criteria.floorMin} 樓以上` : null
  ].filter(Boolean);
  if (!parts.length) return null;

  const age = criteria.buildingAgeMax;
  // 用 != null 而非 truthy：屋齡 0 年（全新）是最嚴格的條件，不能被當成未指定。
  if (age != null && age <= 5) {
    const soft = criteria.buildingAgePriority === "preferred";
    return {
      key: "building", label: "建物條件", detail: parts.join("・"),
      status: soft ? "需調整" : "難度高",
      headline: `屋齡 ${age} 年內是這組條件中最限制房源的一項。`,
      drivers: ["築淺物件租金通常高出同區行情一到兩成"],
      nextStep: soft
        ? "已列為希望條件；放到 15 年內並看翻新狀況，可選數量會差很多。"
        : "改成 15 年內並比較翻新物件，是最有效的放寬方式。",
      supplyImpact: soft ? 2 : 3
    };
  }
  if (age != null && age <= 10) {
    return {
      key: "building", label: "建物條件", detail: parts.join("・"), status: "部分符合",
      headline: `屋齡 ${age} 年內會篩掉部分房源，但仍有選擇。`,
      drivers: [], supplyImpact: 1
    };
  }
  return {
    key: "building", label: "建物條件", detail: parts.join("・"), status: "符合",
    headline: "建物條件不會明顯限制房源。",
    drivers: [], supplyImpact: 0
  };
}

export function equipmentAxis(criteria: RentSearchCriteria, context?: CombinationContext): AxisVerdict | null {
  const axis = equipmentAxisAlone(criteria);
  // 家具家電標為希望或未確定時，不當成預算衝突處理。
  if (!axis || axis.status === "待確認" || !context || context.floor === null) return axis;
  if (context.pressure !== "over" && context.pressure !== "tight") return axis;
  const without = context.floorWith(WITHOUT_EQUIPMENT);
  const extra = without === null ? 0 : context.floor - without;
  if (without === null || extra <= 0) {
    // 陽台、瓦斯爐口數等沒有明確的租金差額，只有在預算不足時才會形成取捨。
    return context.pressure === "over"
      ? withBudgetPressure(axis, 1, { headline: "預算低於行情時可選物件較少，設備條件會進一步縮小範圍。" })
      : axis;
  }
  const over = context.pressure === "over";
  return withBudgetPressure(axis, over ? 2 : 1, {
    headline: !over
      ? "目前的預算較緊，這些設備需要有所取捨。"
      : fits(context, without)
        ? "這些設備是租金超出預算的主要原因。"
        : "以目前的預算，較難同時滿足這些設備。",
    drivers: [`指定這些設備約增加 ${man(extra)}：不指定約 ${man(without)}起，指定後約 ${man(context.floor)}起`],
    nextStep: "建議先保留最重視的一項，其餘改為希望條件。"
  });
}

function equipmentAxisAlone(criteria: RentSearchCriteria): AxisVerdict | null {
  const equipment = [
    // 乾濕分離現在是獨立欄位（先前只會以自由文字落在 otherNeeds）。
    // 沒有列進來的話，它變成只影響估價、卻不影響「設備要求會篩掉多少房源」的判斷。
    criteria.separateBath ? "乾濕分離" : null,
    criteria.washbasin ? "獨立洗面台" : null,
    criteria.bidet ? "免治馬桶" : null,
    criteria.elevator ? "電梯" : null,
    criteria.autoLock ? "自動門" : null,
    criteria.balcony ? "陽台" : null,
    criteria.gasBurnersMin ? `瓦斯爐 ${criteria.gasBurnersMin} 口以上` : null,
    criteria.freeInternet ? "免費網路" : null,
    criteria.cityGasRequired ? "都市瓦斯" : null
  ].filter(Boolean) as string[];

  const wantsFurnished = criteria.furnished === true;
  if (!equipment.length && !wantsFurnished) return null;

  if (wantsFurnished) {
    const priority = criteria.furnishedPriority;
    const uncertain = priority === "uncertain";
    // 使用者說「沒有也沒關係」時，這是加分項而非門檻：不該壓低整體可行性，
    // 也不該叫他去比較家具租借的成本——他已經表明可以接受空屋。
    const optional = priority === "preferred";
    const priorityLabel = uncertain ? "尚未確定是否必要" : optional ? "有更好" : "必要";
    return {
      key: "equipment",
      label: "設備與家具家電",
      detail: [...equipment, `家具家電（${priorityLabel}）`].join("・"),
      status: uncertain ? "待確認" : optional ? "符合" : "需調整",
      headline: optional
        ? "附家具家電的房源較少，但已標記為無此需求亦可，不會因此縮小搜尋範圍。"
        : "日本長期租賃以空屋為主，附家具家電的房源相對少。",
      drivers: [
        optional
          ? "搜尋時把附家具家電的物件排在前面，空屋一併保留為選項"
          : "多集中在外國人向、短租或套裝管理物件，租金與初期費用通常較高",
        equipment.length ? `另有 ${equipment.join("、")} 需求` : ""
      ].filter(Boolean),
      nextStep: uncertain
        ? "先確認家具家電是必要還是加分；若只是希望，可選範圍會大很多。"
        : optional
          ? undefined
          : "可比較「空屋＋家具租借」或「空屋＋二手購入」的總成本。",
      supplyImpact: uncertain ? 1 : optional ? 0 : 2
    };
  }

  return {
    key: "equipment", label: "設備條件", detail: equipment.join("・"),
    status: equipment.length >= 4 ? "部分符合" : "符合",
    headline: equipment.length >= 4
      ? `${equipment.length} 項設備同時要求，會篩掉一部分房源。`
      : "這些設備在市場上算常見，不會明顯限制範圍。",
    drivers: [], supplyImpact: equipment.length >= 4 ? 1 : 0
  };
}

/**
 * 入住時間。日本物件多在入住前 1～2 個月才釋出募集，太早看只會看到不會留到那時的物件，
 * 太晚看則選擇已被挑過。這是模板文案給不出、但仲介一定會提醒的事。
 */
export function timingAxis(criteria: RentSearchCriteria): AxisVerdict | null {
  const timing = criteria.moveInTiming?.trim();
  const size = criteria.householdSize;
  const residence = criteria.currentResidence?.trim();
  const employment = criteria.employmentStartTiming?.trim();
  if (!timing && !size && !residence && !employment) return null;

  const detail = [timing ? `預計 ${timing} 入住` : null, size ? (size === 1 ? "獨居" : `${size} 人同住`) : null, residence ? `現居 ${residence}` : null].filter(Boolean).join("・");
  if (!timing) {
    return {
      key: "timing", label: "入住條件", detail, status: "符合",
      headline: `${size} 人同住，格局與審查資料會以此為準。`,
      drivers: size && size >= 2 ? ["兩人以上需確認物件是否接受同住（二人入居），並提供各自的親屬關係（續柄）與收入資料"] : [],
      supplyImpact: 0
    };
  }
  return {
    key: "timing", label: "入住條件", detail, status: "符合",
    headline: `${timing} 入住，建議在入住前約一個半月開始集中找房。`,
    drivers: [
      "日本物件多在入住前 1～2 個月才釋出募集，太早看到的多半留不到入住日",
      residence ? "目前已在日本居住，可走境內審查並安排實際看房" : "",
      employment ? `${employment}，申請時準備雇用契約或內定資料` : "",
      size && size >= 2 ? `${size} 人同住需確認物件是否接受多人合住（二人入居）` : ""
    ].filter(Boolean),
    supplyImpact: 0
  };
}

export function initialCostAxis(criteria: RentSearchCriteria): AxisVerdict | null {
  const cap = criteria.initialCostBudget;
  if (!cap) return null;
  const monthly = criteria.maxBudget || 0;
  const multiple = monthly ? cap / monthly : null;
  const tight = multiple !== null && multiple < 4.5;
  return {
    key: "initialCost", label: "初期費用", detail: `上限 ${yen(cap)}`,
    status: tight ? "需調整" : "部分符合",
    headline: tight
      ? `${yen(cap)} 約是月租上限的 ${multiple!.toFixed(1)} 倍，預算偏緊但仍有機會。`
      : "初期費用上限有機會達成，但要避開高禮金與高保證費物件。",
    drivers: ["優先找零禮金、低仲介費及保證費較低的物件"],
    nextStep: tight ? "把零禮金列為優先條件，申請前先取得完整初期費用明細。" : undefined,
    supplyImpact: tight ? 1 : 0
  };
}

export function initialFeePreferenceAxis(criteria: RentSearchCriteria): AxisVerdict | null {
  const conditions = [criteria.noKeyMoney ? "免禮金" : null, criteria.noDeposit ? "免押金" : null]
    .filter(Boolean) as string[];
  if (!conditions.length) return null;
  const both = conditions.length === 2;
  return {
    key: "initialFeePreference",
    label: "初期費用條件",
    detail: conditions.join("・"),
    status: "部分符合",
    headline: both
      ? "同時指定免禮金與免押金可降低初期費用，但會明顯縮小可選房源。"
      : `${conditions[0]}能降低初期費用，但不是所有物件都有此募集條件。`,
    drivers: [
      criteria.noDeposit ? "免押金物件仍可能預收退租清潔費或定額償卻費" : "",
      criteria.noKeyMoney ? "熱門地區與熱門車站附近的免禮金物件通常更少" : ""
    ].filter(Boolean),
    nextStep: both ? "若結果太少，建議先保留免禮金，押金則確認可退還條件後再比較。" : undefined,
    supplyImpact: both ? 2 : 1
  };
}

export function petAxis(criteria: RentSearchCriteria): AxisVerdict | null {
  if (criteria.petsAllowed !== true) return null;
  const petLabel = `可養${criteria.petType || "寵物"}`;
  return {
    key: "pet", label: "特殊條件", detail: petLabel, status: "難度高",
    headline: `${petLabel}會直接縮小可申請的房源範圍。`,
    drivers: [
      `${petLabel}物件供給較少，常增加敷金或退租清潔費`,
      // LIFULL HOME'S 刊登資料，2025 年 3 月全國 19.3%。
      "全國刊登的租屋物件中，可養寵物的約占兩成（LIFULL HOME'S，2025 年 3 月）",
      ["student", "workingHoliday"].includes(resolveVisaCategory(criteria.visaType)) || criteria.applicationChannel === "overseas"
        ? "須同時符合寵物與簽證審查條件，可申請的物件會再減少" : ""
    ].filter(Boolean),
    nextStep: "從一開始就以可養寵物物件篩選，避免找到後才被管理規約排除。",
    supplyImpact: 3
  };
}

/**
 * 各條件在日本租屋市場的實際難度。
 * impact：0＝一般物件本來就滿足、1＝要靠圖面或現場篩選、2＝會明顯減少可選物件。
 * 沒有對應知識的條件不給樣板句——四行一樣的「待確認：逐項核對」等於沒講。
 */
export const CONDITION_KNOWLEDGE: Array<{ pattern: RegExp; advice: string; impact: 0 | 1 | 2 }> = [
  { pattern: /室[內内]洗衣[機机]|室内洗濯機/, advice: "確認間取り図的洗衣機置場位於室內，並核對可容納的機身尺寸。", impact: 0 },
  { pattern: /朝南|南向/, advice: "以募集圖紙確認主採光面朝向，實際採光仍需考量樓層及前方遮蔽物。", impact: 1 },
  {
    pattern: /獨立出入口|单独出入口|單獨出入口|房中房|必經通道|必经通道|各室獨立|完全獨立房間/,
    advice: "看間取り図確認每個房間是否各自對走廊開門。2K／2DK／2LDK 有不少是「続き間（二間続き）」，房間相連、要穿過其中一間才能進另一間，這類要直接排除。",
    impact: 2
  },
  {
    pattern: /私人衛浴|獨立衛浴|专用卫浴|專用衛浴|自己的衛浴/,
    advice: "一般賃貸物件本來就是專用衛浴，排除シェアハウス後這項不會再縮小範圍。",
    impact: 0
  },
  {
    pattern: /非合租|不合租|不考慮合租|sharehouse|シェアハウス|share\s*house|ルームシェア/i,
    advice: "搜尋時排除シェアハウス與ルームシェア類物件即可，一般賃貸都符合。",
    impact: 0
  },
  { pattern: /隔音|噪音|安靜|安静/, advice: "優先 RC／SRC、角部屋及遠離鐵道或幹道的物件，內見時確認牆面與環境聲音。", impact: 1 },
  { pattern: /採光|采光|明亮/, advice: "先看朝向、前方遮蔽物與窗戶尺寸，再於實際時段看採光。", impact: 1 },
  { pattern: /治安|暗巷|偏僻|夜間/, advice: "比較車站至物件的夜間動線、街燈、商店與人流。", impact: 1 },
  { pattern: /事故屋|心理瑕疵|凶宅/, advice: "搜尋與申請前確認告知事項及管理公司回覆。", impact: 1 },
  { pattern: /對外窗|窗戶|窗户/, advice: "先看募集圖紙與室內照片，內見時確認窗外遮蔽物。", impact: 1 },
  { pattern: /樑壓床|梁压床|橫樑|横梁/, advice: "用格局圖與內見確認床位上方結構。", impact: 1 },
  { pattern: /廚房|厨房|煮食/, advice: "確認爐具形式、料理空間與排煙設備。", impact: 1 }
];

export function otherCoreNeedsAxis(criteria: RentSearchCriteria): AxisVerdict | null {
  // 已有專屬評估軸的結構化條件不能再落入「其他核心條件」。
  // AI 常會同時回傳 petsAllowed / petType 與 otherNeeds: ["可養貓"]；
  // 若不排除，同一條需求會在「特殊條件」與此處各顯示一次。
  // 過濾規則與條件標籤共用 resolveUncoveredNeeds，兩邊才不會各自算出不同的條件集合。
  const unverified = resolveUncoveredNeeds(criteria, [
    ...(criteria.unverifiedConditions || []),
    ...(criteria.otherNeeds || [])
  ]);
  if (!unverified.length) return null;

  const priorityOf = (condition: string) => criteria.otherNeedPriorities?.[condition] || "required";
  const priorityLabel = { required: "必要", preferred: "希望", uncertain: "尚未確定" } as const;

  // 常見條件一律以程式端知識表為準（品質穩定、不會每次跑出不同說法）；
  // 知識表沒有的長尾條件才用模型補的判讀，避免整個交給模型導致品質浮動。
  const DIFFICULTY_IMPACT = { easy: 0, normal: 1, hard: 2 } as const;
  const BANNED_TONE = /不代表|不能只以|尚未確認|仍需逐屋確認|不得視為|建議再核對|視情況而定/;
  const noteOf = (condition: string) => criteria.otherNeedNotes?.find(note => note.condition === condition);
  const knowledgeOf = (condition: string): { advice: string; impact: number } | null => {
    const table = CONDITION_KNOWLEDGE.find(entry => entry.pattern.test(condition));
    if (table) return { advice: table.advice, impact: table.impact };
    const note = noteOf(condition);
    // 模型若仍寫出免責語氣就整句捨棄，寧可不顯示也不要污染文案。
    if (note?.marketImpact && !BANNED_TONE.test(note.marketImpact)) {
      return { advice: note.marketImpact.trim(), impact: DIFFICULTY_IMPACT[note.difficulty] ?? 1 };
    }
    return null;
  };

  const detail = unverified.map(condition => `${condition}（${priorityLabel[priorityOf(condition)]}）`).join("・");

  // 只對「有東西可講」的條件產出說明，其餘不填樣板句。
  const drivers = unverified
    .map(condition => {
      const knowledge = knowledgeOf(condition);
      if (!knowledge) return null;
      const advice = knowledge.advice.trim();
      return advice.startsWith(condition) ? advice : `${condition}｜${advice}`;
    })
    .filter(Boolean) as string[];

  const required = unverified.filter(condition => priorityOf(condition) === "required");
  const uncertain = unverified.filter(condition => priorityOf(condition) === "uncertain");
  const hardest = unverified
    .filter(condition => priorityOf(condition) !== "preferred")
    .map(condition => ({ condition, impact: knowledgeOf(condition)?.impact ?? 1 }))
    .sort((a, b) => b.impact - a.impact)[0];
  const freeConditions = required.filter(condition => knowledgeOf(condition)?.impact === 0);

  // 供給壓縮取「最難的那一項」，而不是條件數量——三個一般物件都符合的條件疊起來仍然不難。
  const supplyImpact = hardest?.impact ?? 0;

  const headline = hardest && hardest.impact >= 2
    ? `${hardest.condition}是這組條件裡最難找的一項，會明顯減少可選物件。`
    : uncertain.length
      ? `${uncertain.join("、")}是否為必要條件還沒確定，先不作硬性排除。`
      : freeConditions.length === required.length && required.length
        ? `${required.join("、")}在一般賃貸物件多半已經滿足，不會縮小搜尋範圍。`
        : required.length
          // 不寫死確認方式：有的條件下方計算機就能勾、有的只能看圖面、有的要到現場，
          // 各自的做法留給下面每一條說明，標題只講「這些是必要篩選」。
          ? `${required.join("、")}會作為必要篩選。`
          : `這些只作排序加分，不會縮小基本搜尋範圍。`;

  return {
    key: "otherCoreNeeds", label: "其他核心條件", detail,
    status: hardest && hardest.impact >= 2 ? "需調整" : uncertain.length ? "待確認" : supplyImpact === 0 ? "符合" : "部分符合",
    headline,
    drivers,
    nextStep: hardest && hardest.impact >= 2
      ? "搜尋時先用間取り図篩掉房間相連的物件，可以省下大量無效帶看。"
      : undefined,
    supplyImpact
  };
}

/* ── 在留資格文案（依分類分流，不再把留學生文案套給所有外國人） ── */

export const VISA_COPY: Record<VisaCategory, { headline: string; drivers: string[] }> = {
  work: {
    headline: "工作簽證可正常申請一般長期租賃。",
    drivers: ["審查看的是任職公司、雇用狀態與年收入", "需要一位日本國內的緊急聯絡人"]
  },
  student: {
    headline: "留學身分可正常申請，但要挑選接受留學生的物件。",
    drivers: ["常備資料是入學證明、在留卡與財力證明", "通常會加入保證公司，並需要一位日本國內的緊急聯絡人"]
  },
  workingHoliday: {
    headline: "打工度假／J-Find 可申請長期租賃，但需篩選接受該簽證的管理公司。",
    drivers: [
      "若尚未在日找到工作，審查通常需準備銀行餘額證明（財力證明）",
      "市場上接受的長期物件較少，需提前由仲介鎖定可申請的物件"
    ]
  },
  family: {
    headline: "家族滯在可申請一般租賃，審查會一併看扶養者。",
    drivers: ["通常需要扶養者的在職與收入證明", "契約人可能被要求為扶養者本人"]
  },
  longTerm: {
    headline: "永住或定住資格在審查上與日本人幾乎相同。",
    drivers: ["房源不受在留期間限制"]
  },
  other: {
    headline: "這個在留資格可申請租賃，實際文件依管理公司要求。",
    drivers: ["審查通常會看在留期間、收入與緊急聯絡人"]
  },
  unknown: {
    headline: "還沒有在留資格資料，無法判斷可申請的房源範圍。",
    drivers: []
  }
};

/** 留學與打工度假的月租達此金額時，審查通常會更重視資金來源。 */
const HIGH_RENT_FOR_LIMITED_INCOME = 150_000;

export function visaAxis(criteria: RentSearchCriteria, context?: CombinationContext): AxisVerdict {
  const axis = visaAxisAlone(criteria);
  const category = resolveVisaCategory(criteria.visaType);
  if (!context || category === "unknown" || category === "longTerm") return axis;
  const limitedIncome = category === "student" || category === "workingHoliday";
  const short = context.pressure === "over" || context.pressure === "tight";
  const highRent = (context.budget || 0) >= HIGH_RENT_FOR_LIMITED_INCOME;
  if (limitedIncome && short && !highRent) {
    return {
      ...withBudgetPressure(axis, 2, { headline: category === "student" ? "留學身分搭配低於行情的預算，可申請的物件會明顯減少。" : axis.headline }),
      drivers: ["低租金物件的房東與管理公司，接受此類簽證的比例通常較低", ...axis.drivers]
    };
  }
  if (limitedIncome && highRent) {
    return {
      ...withBudgetPressure(axis, 2, { headline: category === "student" ? "留學身分申請較高租金的物件，審查會更重視資金來源。" : axis.headline }),
      budgetLinkedImpact: 0,
      drivers: ["建議提前準備可負擔全年租金的存款證明，或家人的收入與匯款證明", ...axis.drivers]
    };
  }
  if (context.pressure === "over") {
    return withBudgetPressure(axis, 1, {
      headline: "簽證本身可以申請，但目前的預算低於行情，可選物件較少。",
      drivers: axis.drivers
    });
  }
  return axis;
}

function visaAxisAlone(criteria: RentSearchCriteria): AxisVerdict {
  const category = resolveVisaCategory(criteria.visaType);
  const copy = VISA_COPY[category];
  const isOverseas = criteria.applicationChannel === "overseas";
  const channelLabel = isOverseas ? "海外審查" : criteria.applicationChannel === "domestic" ? "境內審查" : null;
  const detailParts = [
    criteria.visaType ? `${criteria.visaType}${criteria.visaYears ? `・在留 ${criteria.visaYears} 年` : ""}` : null,
    channelLabel
  ].filter(Boolean);
  const detail = detailParts.length ? detailParts.join("・") : null;

  const drivers = [...copy.drivers];
  if (isOverseas) {
    if (category === "workingHoliday") {
      drivers.push("打工度假／J-Find 走海外審查的門檻較高：需要挑選接受 1～2 年簽證且支援海外送件的物件");
      drivers.push("審查通常會看 12～15 個月房租以上的銀行存款證明");
    } else if (category === "student") {
      drivers.push("留學生海外審查：需挑選接受未入境留學生的管理公司，並備妥入學許可與 COE");
    } else if (category === "longTerm") {
      drivers.push("持有日本籍或永住資格，審查不受在留資格限制，主要配合線上簽約與匯款手續");
    } else {
      drivers.push("海外審查：需挑選支援線上重要事項說明與 COE 審查的管理公司，可選房源會比境內少一些");
    }
  }

  let nextStep: string | undefined;
  if (category === "unknown") {
    nextStep = isOverseas
      ? "人在海外申請時，管理公司會先確認您的簽證類型；請補上在留資格。"
      : "補上在留資格與剩餘期間。";
  } else if (category === "workingHoliday") {
    nextStep = isOverseas
      ? "先準備 15 個月房租以上的銀行餘額證明，建議等審查通過、確認起租日後再購買赴日機票。"
      : "提前準備銀行餘額證明（預金殘高證明），能更順利篩選可申請的長期物件。";
  } else if (category === "student" && isOverseas) {
    nextStep = "先備妥入學許可書與 COE，方便提早鎖定對留學生友善的海外審查房源。";
  } else if (isOverseas) {
    nextStep = "建議先備妥護照、COE 與財力文件，由我幫您直接挑選支援海外審查的物件。";
  }

  const overseasImpact = !isOverseas ? 0 : category === "longTerm" ? 1 : category === "workingHoliday" ? 3 : 2;
  // 等級依合作管理公司的簽證受理規則整理：工作簽證多數可受理，留學次之，
  // 留學加海外審查約減半，打工度假最少。只用來排難易度，不對外顯示比例。
  const baseImpact = category === "workingHoliday" ? 2 : category === "student" && !isOverseas ? 1 : 0;
  const supplyImpact = baseImpact + overseasImpact;

  let headline = copy.headline;
  if (isOverseas) {
    if (category === "unknown") {
      headline = "人在海外申請需先確認您的在留資格，才能安排對應的審查流程。";
    } else if (category === "workingHoliday") {
      headline = "打工度假／J-Find 走海外審查的門檻較高，需要特別挑選接受短簽且支援海外送件的管理公司。";
    } else {
      headline = `${copy.headline}（海外審查）`;
    }
  }

  return {
    key: "visa",
    label: "在留與審查",
    detail,
    status: category === "unknown" ? "待確認" : (category === "workingHoliday" && isOverseas) ? "需調整" : category === "workingHoliday" || baseImpact > 0 ? "部分符合" : "符合",
    headline,
    drivers,
    nextStep,
    supplyImpact
  };
}
