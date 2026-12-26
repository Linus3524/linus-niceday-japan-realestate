import { buildConditions } from "../lib/findHome/schema";
import { emptyFindHomeForm, type FindHomeFormState } from "../lib/findHome/draft";

/**
 * 找房問卷預覽模式（/find-home?type=rent#preview）：給 Linus 看畫面用。
 * 每一頁先填好假資料，可以直接跳頁、切換範例；送出只在畫面上模擬，不會呼叫伺服器，也不存草稿。
 */
export const PREVIEW_HASH = "#preview";
export const isPreview = () => typeof window !== "undefined" && window.location.hash === PREVIEW_HASH;

function base(): FindHomeFormState {
  const f = emptyFindHomeForm();
  return {
    ...f,
    requirement: {
      ...f.requirement,
      gender: "female", ageRange: "20s", nationality: "台灣", moveIn: "2m", reasons: ["commute"],
      areas: "中野、高圓寺、中央線", commuteTarget: "新宿站", occupants: 1, layouts: ["1K", "1DK"], minAreaSqm: "20",
      rentIdealMan: "8", rentMaxMan: "9.5", initialCostReady: "ok", walkMaxMin: "10", ageMaxYears: "20", furnishing: "own",
      ...buildConditions(["second-floor", "separate-bath"], ["non-wood", "autolock"], false), adjustable: ["age", "walk"],
    },
    decision: { onMatch: "view-first", applicationRoutes: ["general"], ifNotFound: "adjust", otherAgents: "no", note: "會帶一隻貓（範例）" },
    nickname: "小明（範例）",
    contact: { channel: "line", value: "example_line_id" },
    contactTimes: ["weekday-evening"],
    privacyAck: true,
  };
}

/** 在基本假資料上改幾個欄位；must／nice 是「一定要有」與「有的話更好」。 */
function scenario(patch: Partial<FindHomeFormState["requirement"]>, must: string[], nice: string[] = [], onMatch = "compare"): FindHomeFormState {
  const f = base();
  const furnishing = patch.furnishing ?? "own";
  Object.assign(f.requirement, { ageMaxYears: "0", residence: "japan", visaType: "技術・人文知識・國際業務", petKinds: undefined, petCounts: undefined }, patch, { furnishing }, buildConditions(must, nice, furnishing === "required"));
  f.decision.onMatch = onMatch;
  f.decision.note = "";
  return f;
}
const overseas = { residence: "overseas", nationality: "台灣", entryDate: "2027-04-01", reasons: ["moving-to-japan"] };

/** 假資料範例：每個都是虛構組合，不是真實客人。 */
export const PREVIEW_PRESETS: { id: string; label: string; form: () => FindHomeFormState }[] = [
  { id: "empty", label: "空白問卷", form: emptyFindHomeForm },
  { id: "normal", label: "預算充裕（不提醒）", form: () => scenario({ areas: "中野", layouts: ["1K"], rentIdealMan: "11", rentMaxMan: "13" }, ["second-floor", "separate-bath"], ["non-wood", "free-internet"]) },
  { id: "tight-non-wood", label: "10 萬・非木造＋網路", form: () => scenario({ areas: "新宿區", layouts: ["1K"], rentIdealMan: "8", rentMaxMan: "10" }, ["non-wood", "free-internet"], ["second-floor"]) },
  { id: "low-non-wood", label: "8 萬・非木造＋網路", form: () => scenario({ areas: "新宿區", layouts: ["1K"], rentIdealMan: "7", rentMaxMan: "8" }, ["non-wood", "free-internet"], ["second-floor"]) },
  { id: "nice-only", label: "同樣 10 萬，非木造改為加分", form: () => scenario({ areas: "新宿區", layouts: ["1K"], rentIdealMan: "8", rentMaxMan: "10" }, ["second-floor"], ["non-wood", "free-internet"]) },
  { id: "extreme", label: "低預算・全部都要", form: () => scenario({ ...overseas, visaType: "留學（日本語學校）", visa: "applying", areas: "新宿區", layouts: ["1R", "1K"], rentIdealMan: "5", rentMaxMan: "6.5", ageMaxYears: "10", walkMaxMin: "5", furnishing: "required", initialCostReady: "reduce", adjustable: ["keep"] }, ["rc", "elevator", "no-deposit"], ["no-key-money", "free-internet", "autolock", "balcony"], "view-first") },
  { id: "double-zero", label: "免禮金＋免押金", form: () => scenario({ areas: "板橋區", layouts: ["1K"], rentIdealMan: "8", rentMaxMan: "10", initialCostReady: "reduce" }, ["no-key-money", "no-deposit"]) },
  { id: "pets", label: "養貓・預算偏低", form: () => scenario({ areas: "練馬區", layouts: ["1K"], rentIdealMan: "7", rentMaxMan: "8", petKinds: ["cat"], petCounts: { cat: 1 } }, ["pets", "separate-bath"]) },
  { id: "new-building", label: "屋齡 10 年內・預算接近行情", form: () => scenario({ areas: "中野區", layouts: ["1K"], rentIdealMan: "8", rentMaxMan: "9", ageMaxYears: "10" }, ["second-floor"]) },
  { id: "line-only", label: "地區只寫路線", form: () => scenario({ areas: "中央線沿線", layouts: ["1K"], rentIdealMan: "7", rentMaxMan: "9" }, ["non-wood", "free-internet"]) },
  { id: "overseas-wh", label: "海外・打工度假・要附家具", form: () => scenario({ ...overseas, visaType: "打工度假", visa: "applying", areas: "板橋區", layouts: ["1R", "1K"], rentIdealMan: "8", rentMaxMan: "10", furnishing: "required", initialCostReady: "unsure" }, ["second-floor"], ["free-internet"]) },
  { id: "tourist", label: "其他簽證・觀光", form: () => scenario({ ...overseas, visaType: "other", visaTypeOther: "觀光簽證", visa: "not-yet" }, ["second-floor"]) },
  { id: "spouse", label: "其他簽證・配偶還沒申請", form: () => scenario({ ...overseas, visaType: "other", visaTypeOther: "配偶簽證，還沒申請", visa: "not-yet" }, ["second-floor"]) },
];
