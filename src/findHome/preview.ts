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
      rentIdealMan: "8", rentMaxMan: "9.5", initialCostMaxMan: "48", walkMaxMin: "10", ageMaxYears: "20", structure: "non-wood",
      mustHaves: ["second-floor", "separate-bath", "autolock"], top3: ["second-floor", "separate-bath"], adjustable: ["age", "walk"],
    },
    decision: { onMatch: "view-first", applicationRoutes: ["general"], ifNotFound: "adjust", otherAgents: "no", note: "會帶一隻貓（範例）" },
    nickname: "小明（範例）",
    contact: { channel: "line", value: "example_line_id" },
    contactTimes: ["weekday-evening"],
    privacyAck: true,
  };
}

export const PREVIEW_PRESETS: { id: string; label: string; form: () => FindHomeFormState }[] = [
  { id: "japan-work", label: "人在日本・工作簽證", form: () => { const f = base(); f.requirement.residence = "japan"; f.requirement.visaType = "技術・人文知識・國際業務"; return f; } },
  { id: "overseas-wh", label: "人在海外・打工度假", form: () => {
    const f = base();
    Object.assign(f.requirement, { residence: "overseas", visaType: "打工度假", nationality: "台灣", entryDate: "2027-03-01", visa: "applying", reasons: ["moving-to-japan"] });
    return f;
  } },
  { id: "japan-student", label: "人在日本・留學（語言學校）", form: () => { const f = base(); Object.assign(f.requirement, { residence: "japan", visaType: "留學（日本語學校）" }); return f; } },
  {
    id: "guardrails-demo",
    label: "防呆提示範例（全套偏緊＋要看房）",
    form: () => {
      const f = base();
      Object.assign(f.requirement, {
        residence: "overseas",
        visaType: "other",
        visaTypeOther: "觀光簽證（還沒申請長簽）",
        nationality: "台灣",
        entryDate: "2027-04-01",
        visa: "not-yet",
        areas: "澀谷區、港區",
        layouts: ["1K"],
        occupants: 1,
        rentIdealMan: "6.5",
        rentMaxMan: "7.5",
        initialCostMaxMan: "10",
        ageMaxYears: "10",
        structure: "rc",
        mustHaves: ["furnished", "no-key-money", "no-deposit", "separate-bath", "autolock", "elevator"],
        top3: ["furnished", "no-key-money", "separate-bath"],
        adjustable: ["keep"],
      });
      f.decision.onMatch = "view-first";
      return f;
    },
  },
  {
    id: "guardrails-level-b",
    label: "防呆提示範例（初期偏低＋寵物低預算）",
    form: () => {
      const f = base();
      Object.assign(f.requirement, {
        residence: "japan",
        visaType: "技術・人文知識・國際業務",
        nationality: "台灣",
        areas: "新宿區",
        layouts: ["1K"],
        occupants: 1,
        rentIdealMan: "7.5",
        rentMaxMan: "8.5",
        initialCostMaxMan: "22",
        ageMaxYears: "20",
        structure: "rc",
        mustHaves: ["pets", "separate-bath", "autolock"],
        petKinds: ["cat"],
        petCounts: { cat: 1 },
        top3: ["pets", "separate-bath"],
        adjustable: ["keep"],
      });
      f.decision.onMatch = "view-first";
      return f;
    },
  },
];
