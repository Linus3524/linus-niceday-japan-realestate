import { districtStations, rentRates } from "../data/housingMarket.js";
import type { BudgetModifierId } from "../data/rentGuideData.js";
import { computeStackedEstimate, getRentModifierIds, ROOM_TYPE_LABEL, type RentRecommendation, type RentSearchCriteria } from "./rentAnalysis.js";

/**
 * 推薦圖卡的租金拆解與「只改一項」的差額試算。
 *
 * 全部用 computeStackedEstimate 重算，不在估價上再乘一次固定百分比：
 * 使用者已指定屋齡 5 年內時，估價早就含了那筆加價，再加一次會重複計算。
 */
export interface RentAlternative {
  label: string;
  estimate: number;
  /** 與目前估價的差額；負值代表比較便宜。 */
  difference: number;
  current: boolean;
  /** 使用者沒有指定這項條件時，估價採用的一般情況。 */
  assumed?: boolean;
}
export interface RentAlternativeGroup { key: "layout" | "age" | "walk" | "building" | "equipment"; title: string; items: RentAlternative[] }
export interface RentBreakdown {
  roomLabel: string;
  estimate: number;
  districtAverage: number;
  stationAdjustment: number;
  conditionAdjustment: number;
  groups: RentAlternativeGroup[];
}

type RoomType = RentSearchCriteria["roomType"];

export function buildRentBreakdown(item: Pick<RentRecommendation, "district" | "station">, criteria: RentSearchCriteria): RentBreakdown | null {
  const rate = rentRates.find(entry => entry.district === item.district);
  if (!rate) return null;
  const station = (districtStations[item.district] || []).find(entry => entry.name === item.station) || null;
  // 與 computeStackedEstimate 相同的回退：無效房型以 1K 估價。
  const roomType: RoomType = rate[criteria.roomType] ? criteria.roomType : "k1";
  const base = { ...criteria, roomType };
  const estimateWith = (patch: Partial<RentSearchCriteria>) => {
    const next = { ...base, ...patch };
    return computeStackedEstimate(rate, station, getRentModifierIds(next), next.roomType);
  };
  const estimate = estimateWith({});
  const districtAverage = computeStackedEstimate(rate, null, [], roomType);
  const withStation = computeStackedEstimate(rate, station, [], roomType);
  const option = (label: string, patch: Partial<RentSearchCriteria>, current: boolean): RentAlternative => {
    const value = current ? estimate : estimateWith(patch);
    return { label, estimate: value, difference: value - estimate, current };
  };

  // 屋齡、徒步與建物類型各自只會有一種狀態：先拿掉同類的加減價，再換上要比較的那一種。
  const mods = getRentModifierIds(base);
  const swap = (label: string, family: BudgetModifierId[], id: BudgetModifierId | null, current: boolean, specified: boolean): RentAlternative => {
    const value = current ? estimate
      : computeStackedEstimate(rate, station, [...mods.filter(mod => !family.includes(mod)), ...(id ? [id] : [])], roomType);
    return { label, estimate: value, difference: value - estimate, current, assumed: current && !specified };
  };
  const age = criteria.buildingAgeMax;
  const walk = criteria.walkMinutes;
  const ageBand = age == null ? "any" : age <= 5 ? "5" : age <= 10 ? "10" : "any";
  const walkBand = !walk ? "10" : walk <= 5 ? "5" : walk >= 15 ? "20" : walk >= 11 ? "15" : "10";
  const ageFamily: BudgetModifierId[] = ["age_within_5y", "age_within_10y", "age_over_30y", "age_over_40y"];
  const walkFamily: BudgetModifierId[] = ["walk_within_5min", "walk_11_15min", "walk_15_20min"];
  const buildingFamily: BudgetModifierId[] = ["wooden", "autolock_elevator", "tower"];
  const building = mods.includes("tower") ? "tower" : mods.includes("wooden") ? "wooden" : mods.includes("autolock_elevator") ? "autolock" : "standard";
  const buildingSpecified = building !== "standard" || Boolean(criteria.structure);
  const equipment: Array<{ on: boolean; name: string; add: Partial<RentSearchCriteria>; remove: Partial<RentSearchCriteria> }> = [
    { on: Boolean(criteria.separateBath), name: "乾濕分離", add: { separateBath: true }, remove: { separateBath: false } },
    { on: Boolean(criteria.washbasin), name: "獨立洗面台", add: { washbasin: true }, remove: { washbasin: false } },
    { on: mods.includes("furnished"), name: "家具家電", add: { furnished: true, furnishedPriority: "required" }, remove: { furnished: false } }
  ];

  const groups: RentAlternativeGroup[] = [
    {
      key: "layout", title: "房型",
      // 換房型時不沿用原本的面積下限：40㎡ 對 1LDK 是加價條件，對 1K 沒有意義。
      items: (["r1", "k1", "ldk1", "ldk2", "ldk3"] as const).filter(type => rate[type]).map(type =>
        option(ROOM_TYPE_LABEL[type], { roomType: type, areaMin: null }, type === roomType))
    },
    {
      key: "age", title: "屋齡",
      items: [
        swap("5 年內", ageFamily, "age_within_5y", ageBand === "5", true),
        swap("6～10 年", ageFamily, "age_within_10y", ageBand === "10", true),
        swap("11～30 年", ageFamily, null, ageBand === "any", age != null),
        swap("31～40 年", ageFamily, "age_over_30y", false, true),
        swap("40 年以上", ageFamily, "age_over_40y", false, true)
      ]
    },
    {
      key: "walk", title: "車站徒步",
      items: [
        swap("5 分內", walkFamily, "walk_within_5min", walkBand === "5", true),
        swap("6～10 分", walkFamily, null, walkBand === "10", Boolean(walk)),
        swap("11～14 分", walkFamily, "walk_11_15min", walkBand === "15", true),
        swap("15～20 分", walkFamily, "walk_15_20min", walkBand === "20", true)
      ]
    },
    {
      key: "building", title: "建物類型",
      items: [
        swap("木造", buildingFamily, "wooden", building === "wooden", true),
        swap("一般鐵骨或 RC", buildingFamily, null, building === "standard", buildingSpecified),
        swap("附自動門電梯", buildingFamily, "autolock_elevator", building === "autolock", true),
        swap("塔樓", buildingFamily, "tower", building === "tower", true)
      ]
    },
    {
      key: "equipment", title: "設備",
      items: equipment.map(entry => option(entry.on ? `取消${entry.name}` : `加上${entry.name}`, entry.on ? entry.remove : entry.add, false))
    }
  ];
  return {
    roomLabel: ROOM_TYPE_LABEL[roomType], estimate, districtAverage,
    stationAdjustment: withStation - districtAverage,
    conditionAdjustment: estimate - withStation,
    groups
  };
}
