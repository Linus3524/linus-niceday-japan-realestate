// 副檔名不可省略：這支檔案現在也被 api/chat.ts 匯入，Vercel 的 ESM runtime
// 解析不到沒有 .js 的相對路徑（會出現 ERR_MODULE_NOT_FOUND）。
import { matchesAllTokens, tokenizeQuery } from "../lib/search.js";

export type RentStaticSectionId = "sop" | "documents" | "routes" | "reminders";

export interface ScreeningDocumentProfile {
  profile: string;
  documents: string[];
  availability: "多" | "一般" | "最少" | "不一定";
  notes?: string[];
}

export const overseasScreeningDocuments: ScreeningDocumentProfile[] = [
  {
    profile: "工作簽證",
    documents: ["護照照片頁", "在留資格認定證明書（COE）", "僱傭條件通知書或內定通知書*1", "銀行財力或餘額證明（非必備）*2", "家人海外送金證明（非必備）*2"],
    availability: "一般",
    notes: [
      "※1 僱傭條件通知書或內定通知書：需載明薪資待遇且蓋有公司社章。",
      "※2 銀行財力或餘額證明／家人海外送金證明：非必備。若想承租的物件月租超過月薪的三分之一（月薪未達租金 3 倍），建議附上，能讓審查方看到支付能力。"
    ]
  },
  {
    profile: "留學簽證",
    documents: ["護照照片頁", "在留資格認定證明書（COE）", "入學許可書", "銀行財力或餘額證明*1"],
    availability: "一般",
    notes: [
      "※1 銀行財力或餘額證明：建議餘額約需租金 15 個月份以上，可提供留學生本人或是雙親的證明。可接受形式包含：網銀截圖＋存摺封面副本、銀行正式申請的餘額證明、活期帳戶月結單。"
    ]
  },
  {
    profile: "打工度假／J-Find 簽證",
    documents: ["護照照片頁", "日本簽證貼紙", "銀行財力或餘額證明*1", "僱傭條件通知書或內定通知書（非必備）*2"],
    availability: "最少",
    notes: [
      "※1 銀行財力或餘額證明：建議餘額約需租金 15 個月份以上，需契約本人的證明，可接受形式包含：網銀截圖＋存摺封面副本、銀行正式申請的餘額證明、活期帳戶月結單。",
      "※2 僱傭條件通知書或內定通知書：若已有工作可附上，需載明薪資待遇且蓋有公司社章。"
    ]
  }
];

export const domesticScreeningDocuments: ScreeningDocumentProfile[] = [
  {
    profile: "尚未入職",
    documents: ["護照照片頁", "在留卡正反面", "僱傭條件通知書或內定通知書*1", "銀行財力或餘額證明（非必備）*2", "家人海外送金證明（非必備）*2"],
    availability: "多",
    notes: [
      "※1 僱傭條件通知書或內定通知書：需載明薪資待遇且蓋有公司社章。",
      "※2 銀行財力或餘額證明／家人海外送金證明：非必備。若想承租的物件月租超過月薪的三分之一（月薪未達租金 3 倍），建議附上，能讓審查方看到支付能力。"
    ]
  },
  {
    profile: "入職未滿三個月",
    documents: ["在留卡正反面", "護照照片頁", "日本保險證正反面", "已有的薪資明細", "僱傭條件通知書或契約書*1", "銀行財力或餘額證明（非必備）*2", "家人海外送金證明（非必備）*2"],
    availability: "多",
    notes: [
      "※1 僱傭條件通知書或契約書：需載明薪資待遇且蓋有公司社章。",
      "※2 銀行財力或餘額證明／家人海外送金證明：非必備。若想承租的物件月租超過月薪的三分之一（月薪未達租金 3 倍），建議附上，能讓審查方看到支付能力。"
    ]
  },
  {
    profile: "入職三個月以上",
    documents: ["在留卡正反面", "護照照片頁", "日本保險證正反面", "現有公司源泉票", "三個月薪資明細", "僱傭條件通知書或契約書*1", "銀行財力或餘額證明（非必備）*2", "家人海外送金證明（非必備）*2"],
    availability: "多",
    notes: [
      "※1 僱傭條件通知書或契約書：需載明薪資待遇且蓋有公司社章。",
      "※2 銀行財力或餘額證明／家人海外送金證明：非必備。若想承租的物件月租超過月薪的三分之一（月薪未達租金 3 倍），建議附上，能讓審查方看到支付能力。"
    ]
  },
  {
    profile: "轉職中",
    documents: ["在留卡正反面", "護照照片頁", "新公司僱傭條件通知書或內定通知書*1", "舊公司三個月薪資明細（視個案）", "銀行財力或餘額證明（非必備）*2", "家人海外送金證明（非必備）*2"],
    availability: "多",
    notes: [
      "※1 僱傭條件通知書或內定通知書：需載明薪資待遇且蓋有公司社章。",
      "※2 銀行財力或餘額證明／家人海外送金證明：非必備。若想承租的物件月租超過月薪的三分之一（月薪未達租金 3 倍），建議附上，能讓審查方看到支付能力。"
    ]
  },
  {
    profile: "留學簽證",
    documents: ["護照照片頁", "在留卡正反面", "學生證", "銀行財力或餘額證明*1", "家人海外送金證明（非必備）*2"],
    availability: "一般",
    notes: [
      "※1 銀行財力或餘額證明：建議餘額約需租金 15 個月份以上，可提供留學生本人或是雙親的證明。可接受形式包含：網銀截圖＋存摺封面副本、銀行正式申請的餘額證明、活期帳戶月結單。",
      "※2 家人海外送金證明：非必備。有家人定期匯款的話請附上；沒有的話，以財力證明為主。"
    ]
  },
  {
    profile: "打工度假／J-Find 簽證",
    documents: ["護照照片頁", "在留卡正反面", "銀行財力或餘額證明*1", "僱傭條件通知書或內定通知書（非必備）*2"],
    availability: "最少",
    notes: [
      "※1 銀行財力或餘額證明：建議餘額約需租金 15 個月份以上，需契約本人的證明，可接受形式包含：網銀截圖＋存摺封面副本、銀行正式申請的餘額證明、活期帳戶月結單。",
      "※2 僱傭條件通知書或內定通知書：若已有工作可附上，需載明薪資待遇且蓋有公司社章。"
    ]
  },
  {
    profile: "法人契約（社員入住）",
    documents: [
      "公司登記簿謄本（履歴事項全部証明書）*1",
      "公司決算書影本*2",
      "公司印鑑證明書",
      "代表者印鑑證明書（非必備）*3",
      "入住者在留卡與護照",
      "社員證或在職證明書",
      "公司簡介或官網資料"
    ],
    availability: "不一定",
    notes: [
      "※1 公司登記簿謄本：通常需為發行日起 3 個月內之證明。",
      "※2 公司決算書：新設立法人若尚無決算書，可改提供事業計畫書或公司帳戶銀行餘額證明。",
      "※3 代表者印鑑證明書：非必備項目，通常僅在代表者需擔任連帶保證人或管理公司要求個人保證時才需提供。"
    ]
  }
];

export const domesticScreeningNotice =
  "境內申請前必須準備：已登錄地址的在留卡、日本保險證、本人日本電話、姓名一致的印章、母國及在日緊急聯絡人資料，以及不記載個人編號的住民票。";

export const screeningDocumentDisclaimer =
  "以上是我整理的一般準備清單；不同管理公司與保證公司會依您的簽證與工作條件微調，送件前我都會先幫您核對最新需求。";

export const overseasSop = {
  badge: "海外審查",
  title: "飛日前提前申請流程",
  description:
    "適合已取得《在留資格認定證明書》(COE) 或打工度假／J-Find 簽證貼紙，人尚未入境日本的人。可省去入境後的找房等待期，抵達日本即可入住。",
  steps: [
    "領取在留資格認定證明書／打工度假・J-Find 簽證貼紙",
    "開始找房",
    "遞交個人資料",
    "提出租屋申請",
    "審查",
    "繳交初期費用",
    "入境日本（在海關那邊領取在留卡）",
    "簽約",
    "等入住日簽收鑰匙",
    "區役所登入地址",
    "辦日本門號",
    "申請日本郵局銀行帳戶",
    "綁定自動扣款"
  ]
};

export const domesticSop = {
  badge: "入境審查",
  title: "抵達日本境內申請流程",
  description:
    "適合人已在日本，擁有登記過原臨時地址在留卡、日本電話與個人印章的人。可安排實體內見看房，能挑選的房源物件範圍是最多的。",
  steps: [
    "入境領取在留卡",
    "區役所登錄地址並申請住民票＆辦保險證",
    "辦日本門號",
    "開始找房",
    "遞交個人資料",
    "提出租屋申請",
    "審查",
    "繳交初期費用",
    "簽約",
    "等入住日簽收鑰匙",
    "轉出轉入新地址",
    "申請郵局銀行帳戶",
    "綁定自動扣款"
  ]
};

export const applicationRoutes = [
  {
    title: "一般申請",
    condition: "已退租・已內見",
    body: "看過屋況後送件，走標準審查與契約流程，通常不需要簽未內見同意書。",
    note: "最能掌握實際屋況",
    availability: "房源較少，多為已空出、別人挑剩的物件",
    example: "房子已經空出來、可以先看房：看過屋況再送件，審查通過就走一般的簽約流程。",
    steps: ["內見，親眼確認屋況", "送件申請", "管理公司與保證公司審查", "簽約、入住"],
    market: "市面上隨時能約看的現成空屋，多半是其他租客挑選後剩下的物件；只有極少數管理公司會規定一定要實體看完房才允許送件。"
  },
  {
    title: "先行申請",
    condition: "未退租・未內見",
    body: "少數管理公司可先送審；通過後待退租再內見，確認屋況後才決定是否繼續契約流程。",
    note: "內見後仍有決定空間",
    availability: "房源最少，開放的物件不多",
    example: "房子還有人住、暫時看不到：先送審查，通過後等退租再去內見，滿意再決定要不要簽。",
    steps: ["先送件審查", "審查通過", "退租後內見", "確認屋況後，再決定是否簽約"],
    market: "可先提出申請保留順位，看房後若不滿意仍可取消，是兼顧安全與速度的流程；但也因為房東承擔的空窗風險較大，市場上開放先行申請的物件並不多見。"
  },
  {
    title: "先行契約",
    condition: "未退租・未內見",
    body: "多數管理公司優先採用。審查通過後即進入簽約，通常須簽未內見同意書，入住前未必能再看房。",
    note: "簽約前建議確認能接受未看房就簽約",
    availability: "房源最多，熱門物件多半用這種方式租出",
    example: "房子還有人住、不能先看：審查通過就直接簽約，並簽未內見同意書。",
    steps: ["送件審查", "審查通過", "簽未內見同意書、簽約", "入住前未必能再看房"],
    market: "租金合理、地段良好的熱門物件，往往在現有租客退租前就已被先行契約租走；如果非看過實體空屋不可，能挑選到的優質物件範圍會非常有限。"
  }
];

export const processReminders = [
  "不內見找房建議於預計入住日前約 1.5 個月開始；若需要內見，建議確定入住日期後，於入住前 1 個月內開始找房即可。因為日本房源基本上是無法付訂金保留的，熱門物件一上架便會很快被租走。",
  "若在留卡首次登錄的地址只是暫時住所，建議等入住正式租屋處並完成住址變更後，再辦理郵局或銀行帳戶，可避免後續因地址變更而需重新辦理相關手續。",
  "審查期間收到水電、瓦斯或網路代辦業者的電話、簡訊或 Email，通常是管理公司合作的生活服務代辦，和仲介未必有關；不需要時直接婉拒即可，部分物件若有指定合作供應商，再依房源規定配合即可。",
  "初期費用試算表是依當下條件估的金額；保證公司費用、月費或火災保險等項目，審查通過後可能略有調整，最後以正式契約與帳單為準。",
  "第一次房租自動扣款若來不及扣到，可能改由保證公司通知匯款，或寄送帳單至住處超商繳費；收到通知後請在期限內處理。"
];

function joinProfiles(profiles: ScreeningDocumentProfile[]) {
  return profiles.flatMap(profile => [
    profile.profile,
    profile.availability,
    ...profile.documents,
    ...(profile.notes ?? [])
  ]);
}

const staticSearchSections: Array<{ id: RentStaticSectionId; text: string }> = [
  {
    id: "sop",
    text: [
      "日本租屋正式申請與交屋流程 SOP",
      overseasSop.badge,
      overseasSop.title,
      overseasSop.description,
      ...overseasSop.steps,
      domesticSop.badge,
      domesticSop.title,
      domesticSop.description,
      ...domesticSop.steps
    ].join(" ")
  },
  {
    id: "documents",
    text: [
      "審查所需資料與準備文件對照",
      "依海外 日本境內審查與目前身份 查看建議先準備的文件",
      ...joinProfiles(overseasScreeningDocuments),
      ...joinProfiles(domesticScreeningDocuments),
      domesticScreeningNotice,
      screeningDocumentDisclaimer
    ].join(" ")
  },
  {
    id: "routes",
    text: [
      "申請前 先確認是哪一種流程",
      "是否已退租 能否內見 會直接影響申請後還有沒有改變決定的空間",
      "三種申請方式",
      ...applicationRoutes.flatMap(route => [route.title, route.condition, route.body, route.note, route.market])
    ].join(" ")
  },
  {
    id: "reminders",
    text: ["Linus 實務小提醒", ...processReminders].join(" ")
  }
];

export function hasMinimumKnowledgeSearchLength(query: string) {
  return Array.from(query.trim()).length >= 2;
}

export function getRentStaticMatches(query: string, category: string): RentStaticSectionId[] {
  if (!hasMinimumKnowledgeSearchLength(query) || (category !== "all" && category !== "steps")) return [];
  const queryTokens = tokenizeQuery(query);
  return staticSearchSections
    .filter(section => matchesAllTokens(section.text, queryTokens))
    .map(section => section.id);
}
