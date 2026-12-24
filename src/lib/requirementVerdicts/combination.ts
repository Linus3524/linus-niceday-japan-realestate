import { ROOM_TYPE_LABEL, type RentSearchCriteria } from "../rentAnalysis.js";
import { estimateRequestedRent } from "./rentScope.js";
import { man } from "./shared.js";
import type { AdjustmentOption, RequestedRentRange } from "./types.js";

/**
 * 條件之間的連動。
 *
 * 各軸單獨看時，「獨立洗面台」永遠是常見設備、1LDK 永遠沒有額外限制；但同一項設備在
 * 8 萬與 20 萬的預算下難度完全不同。這裡用同一組估價模型，把某些條件拿掉後重算，
 * 得到「這項條件在這組需求裡值多少錢、拿掉後預算夠不夠」，各軸再依此調整難度。
 */
export type BudgetPressure = "unknown" | "comfortable" | "tight" | "over";

/** 低於起跳價 5% 以內屬估算誤差，與預算軸的容差帶相同。 */
const TOLERANCE = 1.05;

export interface CombinationContext {
  budget: number | null;
  range: RequestedRentRange | null;
  /** 指定範圍內的起跳租金。 */
  floor: number | null;
  pressure: BudgetPressure;
  /** 套用變更後重新估算的起跳租金。 */
  floorWith: (patch: Partial<RentSearchCriteria>) => number | null;
}

/** 價差大時混合百分位不屬於任何一區，改用最便宜那一區自己的低端。 */
const floorOf = (range: RequestedRentRange) =>
  range.spread ? Math.min(...range.segments.map(segment => segment.low)) : range.low;

export function buildCombinationContext(
  criteria: RentSearchCriteria,
  range: RequestedRentRange | null = estimateRequestedRent(criteria)
): CombinationContext {
  const budget = criteria.maxBudget || null;
  const floor = range ? floorOf(range) : null;
  const pressure: BudgetPressure = !budget || !range || floor === null
    ? "unknown"
    : range.median <= budget ? "comfortable" : floor <= budget * TOLERANCE ? "tight" : "over";
  return {
    budget, range, floor, pressure,
    floorWith: patch => {
      const next = estimateRequestedRent({ ...criteria, ...patch });
      return next ? floorOf(next) : null;
    }
  };
}

/** 會影響估價的附加條件全部拿掉，只剩地點與房型。 */
export const WITHOUT_EXTRAS: Partial<RentSearchCriteria> = {
  areaMin: null, buildingAgeMax: null, walkMinutes: null, floorMin: null, structure: null,
  separateBath: false, washbasin: false, bidet: false, elevator: false, autoLock: false,
  furnished: false, tower: false
};
export const WITHOUT_EQUIPMENT: Partial<RentSearchCriteria> = {
  separateBath: false, washbasin: false, bidet: false, elevator: false, autoLock: false, furnished: false
};

export const fits = (context: CombinationContext, floor: number | null) =>
  Boolean(context.budget && floor !== null && floor <= context.budget * TOLERANCE);

const SMALLER_LAYOUT = { ldk3: "ldk2", ldk2: "ldk1", ldk1: "k1", k1: "r1" } as const;

/** 往下一級的房型，在估價上真的比較便宜時才回傳。 */
export function smallerLayout(criteria: RentSearchCriteria, context: CombinationContext) {
  const next = SMALLER_LAYOUT[criteria.roomType as keyof typeof SMALLER_LAYOUT];
  if (!next || context.floor === null) return null;
  const floor = context.floorWith({ roomType: next, areaMin: null });
  return floor !== null && floor < context.floor ? { label: ROOM_TYPE_LABEL[next], floor } : null;
}

/**
 * 逐項試算「只改這一項，起跳租金會到多少」。只列使用者真的設過的條件。
 * 改了就進得了預算的排前面，其中省最少的優先——代表犧牲最小；其餘依降幅排列。
 */
export function buildAdjustmentOptions(criteria: RentSearchCriteria, context = buildCombinationContext(criteria)): AdjustmentOption[] {
  if ((context.pressure !== "over" && context.pressure !== "tight") || context.floor === null) return [];
  const floor = context.floor;
  const candidates: Array<{ label: string; patch: Partial<RentSearchCriteria> } | null> = [
    criteria.furnished ? { label: "改租空屋，家具家電另外準備", patch: { furnished: false } } : null,
    criteria.separateBath ? { label: "不指定乾濕分離", patch: { separateBath: false } } : null,
    criteria.washbasin && criteria.bidet
      ? { label: "獨立洗面台與免治馬桶改為希望條件", patch: { washbasin: false, bidet: false } }
      : criteria.washbasin ? { label: "獨立洗面台改為希望條件", patch: { washbasin: false } }
        : criteria.bidet ? { label: "免治馬桶改為希望條件", patch: { bidet: false } } : null,
    criteria.elevator || criteria.autoLock
      ? { label: `不指定${[criteria.autoLock ? "自動門" : null, criteria.elevator ? "電梯" : null].filter(Boolean).join("與")}`, patch: { elevator: false, autoLock: false } } : null,
    criteria.tower ? { label: "不限塔樓", patch: { tower: false } } : null,
    criteria.buildingAgeMax != null && criteria.buildingAgeMax <= 10 ? { label: "屋齡放寬至 20 年內", patch: { buildingAgeMax: 20 } } : null,
    criteria.walkMinutes && criteria.walkMinutes <= 10 ? { label: "車站徒步放寬至 15 分鐘", patch: { walkMinutes: 15 } } : null,
    criteria.areaMin ? { label: "不指定最低面積", patch: { areaMin: null } } : null
  ];
  const options: AdjustmentOption[] = [];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const next = context.floorWith(candidate.patch);
    if (next === null || next >= floor) continue;
    options.push({ label: candidate.label, floor: next, saving: floor - next, withinBudget: fits(context, next) });
  }
  options.sort((a, b) => Number(b.withinBudget) - Number(a.withinBudget)
    || (a.withinBudget ? a.saving - b.saving : b.saving - a.saving));
  const top = options.slice(0, 3);
  // 改房型的犧牲最大，固定放最後；其他調整已經足夠時就不提。
  const layout = smallerLayout(criteria, context);
  if (layout && !top.some(option => option.withinBudget)) {
    top.push({ label: `房型改為 ${layout.label}`, floor: layout.floor, saving: floor - layout.floor, withinBudget: fits(context, layout.floor) });
  }
  return top;
}

/** 一句話講出預算卡在哪裡：是地點與房型本身，還是附加條件。 */
export function describeConflict(criteria: RentSearchCriteria, context = buildCombinationContext(criteria)): string | undefined {
  if (context.pressure !== "over" || context.floor === null || !context.budget) return undefined;
  const bare = context.floorWith(WITHOUT_EXTRAS) ?? context.floor;
  const room = ROOM_TYPE_LABEL[criteria.roomType] || "1K";
  const extras = context.floor - bare;
  if (extras > 0 && fits(context, bare)) {
    return `主要衝突在附加條件：指定範圍的 ${room} 約 ${man(bare)}起，加上您指定的條件後約 ${man(context.floor)}起，因此超出預算。`;
  }
  return extras > 0
    ? `主要衝突在地點與房型：指定範圍的 ${room} 約 ${man(bare)}起，已高於預算；加上其他條件後約 ${man(context.floor)}起。`
    : `主要衝突在地點與房型：指定範圍的 ${room} 約 ${man(context.floor)}起，高於預算。`;
}
