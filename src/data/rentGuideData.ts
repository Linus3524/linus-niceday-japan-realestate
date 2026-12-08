export interface InitialFeeItem {
  name: string;
  jpName?: string;
  description: string;
  warning?: string;
  keyPoints?: string[];
  category?: "fee" | "drawing" | "term" | "step";
}

export interface SpecialTermItem {
  name: string;
  jpName?: string;
  description: string;
  details?: string[];
  category?: "fee" | "drawing" | "term" | "step";
}

export interface ProcessStep {
  id: string;
  name: string;
  description: string;
  duration: string;
  details?: string[];
  /** 頁面中與此步驟一起呈現、但不直接存放在步驟文字裡的搜尋關鍵字 */
  searchKeywords?: string[];
}

export interface RentRate {
  region: string;
  district: string;
  r1: string; // 1R Average Rent (in万円)
  k1: string; // 1K/1DK Average Rent (in万円)
  ldk1: string; // 1LDK/2K/2DK Average Rent (in万円)
  ldk2: string; // 2LDK/3K/3DK Average Rent (in万円)
  ldk3?: string; // 3LDK/4K+ representative rent (in万円)
  areaGroup?: "北海道" | "東北" | "關東" | "中部" | "關西" | "中國" | "九州";
  sourceDate?: string;
  confidence?: "high" | "medium" | "limited";
  verificationStatus?: "verified_source" | "modeled_unverified" | "researched_limited";
  sourceNote?: string;
  sourceUrl?: string;
  includesManagementFee?: boolean | null;
}

/**
 * 加減價項目的穩定識別碼。
 *
 * 所有程式邏輯（估價、衝突防呆、供給壓力、UI 勾選狀態）一律以 id 參照，
 * 因此 budgetModifiers 的陣列順序只影響畫面呈現順序，不具任何語意。
 * 要新增、刪除或重排項目時，直接改陣列即可，不會牽動其他檔案。
 */
export type BudgetModifierLayout = "r1" | "k1" | "ldk1" | "ldk2" | "ldk3";

export type BudgetModifierId =
  | "washbasin_and_bidet" | "washbasin_only" | "bidet_only"
  | "compact_25sqm" | "compact_30sqm"
  | "ldk1_35sqm" | "ldk1_40sqm"
  | "ldk2_50sqm" | "ldk2_60sqm"
  | "autolock_elevator" | "age_within_5y" | "age_within_10y"
  | "major_station" | "minor_station" | "walk_within_5min" | "furnished"
  | "walk_11_15min" | "walk_15_20min"
  | "age_over_30y" | "age_over_40y"
  | "no_elevator_4f" | "first_floor" | "compact_15_18sqm"
  | "wooden" | "washitsu"
  | "tower" | "lp_gas" | "separate_bath" | "floor_2f_plus" | "renovated";

/**
 * 行情資料的來源標註。每一批資料都要能回答「哪來的、什麼時候的、有多可信」，
 * 否則過幾個月就沒人分得出哪些數字已經過時、該不該動。
 */
export interface RateProvenance {
  sourceDate: string;
  confidence: NonNullable<RentRate["confidence"]>;
  verificationStatus: NonNullable<RentRate["verificationStatus"]>;
  sourceNote: string;
}

/** 讓整批資料共用同一組來源標註；個別列自己寫的欄位優先。 */
const withProvenance = (provenance: RateProvenance, rates: RentRate[]): RentRate[] =>
  rates.map(rate => ({ ...provenance, ...rate }));

export interface BudgetModifier {
  /** 穩定識別碼，程式邏輯一律用它參照，不要用陣列索引。 */
  id: BudgetModifierId;
  text: string;
  price: number;
  type: "plus" | "minus";
  category: "equipment" | "building" | "location" | "subtraction" | "others";
  applicableLayouts?: string[];
  /**
   * 溢價會隨房型變動的項目寫在這裡（例如塔樓：2LDK 的溢價遠高於 1K）。
   * 查無對應房型時回退到 price。務必透過 getBudgetModifierPrice() 取值，
   * 不要直接讀 price——否則畫面與推薦引擎會各算各的。
   */
  priceByLayout?: Partial<Record<BudgetModifierLayout, number>>;
  /** 這個金額的訂定依據。留白代表沿用專案建立時的經驗值（見 budgetModifierMeta）。 */
  basis?: string;
}

export interface QAItem {
  id: string;
  question: string;
  summary?: string;
  answer: string;
  category: "initial" | "screening" | "visa" | "living";
}

export const rentKnowledgeMeta = {
  reviewedAt: "2026-07-14",
  scope: "日本住宅租賃的一般制度與首都圈仲介實務",
  notice: "本站整理之法令規範、契約實務與預估費用僅供參考。實際費用金額、審查文件與承租條件，均依各物件與管理公司的最新書面說明為準。",
  officialSources: [
    { label: "國土交通省｜民間賃貸住宅", url: "https://www.mlit.go.jp/jutakukentiku/house/jutakukentiku_house_tk3_000016.html" },
    { label: "國土交通省｜仲介報酬與消費者注意事項", url: "https://www.mlit.go.jp/totikensangyo/const/1_6_bf_000013.html" },
    { label: "國土交通省｜原狀回復指引", url: "https://www.mlit.go.jp/jutakukentiku/house/jutakukentiku_house_tk3_000021.html" },
    { label: "國土交通省｜賃貸住宅標準契約書", url: "https://www.mlit.go.jp/jutakukentiku/house/torikumi/keiyaku/kei01.html" },
    { label: "出入國在留管理廳｜住居地申報", url: "https://www.moj.go.jp/isa/applications/procedures/nyuukokukanri10_00021.html" }
  ]
};

export const initialFees: InitialFeeItem[] = [
  {
    name: "敷金",
    jpName: "押金",
    description: "一般所說的押金，主要作為擔保室內損壞或原狀回復用的。也有可能會使用在拖欠租金或違約。退租時扣除「退租清潔費」和「如是租客該負擔的原狀恢復費用」後，退還剩餘金額。",
    warning: "如果是沒有押金的物件，管理公司通常會在初期費用中「預先收取」退去清掃費。",
    category: "fee"
  },
  {
    name: "礼金",
    jpName: "謝禮",
    description: "作為給房東的一份謝禮，在契約結束後「不會退還」。越是熱門的市中心地段，物件有禮金的情況就越多。",
    category: "fee"
  },
  {
    name: "賃料",
    jpName: "租金",
    description: "物件的月租金。在初期費用中，通常會包含第一個月的不足月日割租金與第二個月的完整月租金。",
    category: "fee"
  },
  {
    name: "共益費",
    jpName: "管理費",
    description: "物件的月管理費。用於公共區域（電梯、照明、清潔等）的維護管理。",
    category: "fee"
  },
  {
    name: "日割賃料・共益費",
    jpName: "首月日割租金／管理費（按日計算）",
    description: "入住日起算的第一個月若不足整月，租金與共益費通常會依契約約定按日計算。",
    category: "fee"
  },
  {
    name: "火災保険料",
    jpName: "火災保險費",
    description: "在日本租屋時，管理公司一般會要求投保火災保險（通常為兩年一約，費用約 1.5～2 萬日圓）。除了保障您自己的家具與家電外，也涵蓋水災火災、漏水波及鄰居或損壞房屋時的賠償責任。",
    category: "fee"
  },
  {
    name: "鍵交換費",
    jpName: "更換鎖芯費（換鎖費）",
    description: "通常費用在 1-3 萬日圓左右，電子鎖通常還需要登錄費。若為新蓋好的成屋（新築）大多可免除換鎖費用。",
    category: "fee"
  },
  {
    name: "保証会社利用料（初回保証料）",
    jpName: "初回保證費",
    description: "在日本租屋多半會透過第三方保證公司來取代連帶保證人。首次入住時會收取一筆保證費（約月租金的 50%～100%），作為居住期間的信用擔保。請注意保證公司為擔保機構而非代付機構，若有代墊情況後續仍需向保證公司結算。",
    warning: "初回保證費屬於一次性信用擔保費用，退租時不會退還。多數物件由管理公司指定搭配方案，申請前先對照金額更安心。",
    category: "fee"
  },
  {
    name: "月額保証料・年間保証更新料",
    jpName: "月保證費／年度保證更新費",
    description: "除了初回保證費外，部分保證公司還會收取月保證費或年度保證更新費。月保證費通常為每月租金等合計的 1%～3% 左右，也可能設定固定或最低金額（例如 1,000 日圓）；年度保證更新費通常約為 10,000 日圓。多數方案擇一收取，但也有兩者皆收的情況，實際仍以審查結果與契約條件為準。",
    warning: "月保證費與年度更新費為維持信用擔保的固定開銷，退租時不會退還。",
    category: "fee"
  },
  {
    name: "連帯保証人",
    jpName: "連帶保證人",
    description: "用來保障租賃期間的履約信用。在日本，連帶保證人需負擔相同的清償責任；目前多數物件均已改用保證公司替代個人連帶保證人。",
    category: "term",
    keyPoints: [
      "通常要求：具備日本國籍或擁有永久居留權、具有穩定收入、與承租人為三親等內親屬關係。",
      "現況：因為找到符合條件的連帶保證人不易，目前市面上大部分的房東和管理公司都接受「使用保證公司來取代個人連帶保證人」制度。",
      "在日緊急聯絡人僅為緊急聯絡對象，不需負擔債務保證責任。"
    ]
  },
  {
    name: "緊急連絡先",
    jpName: "緊急聯絡人",
    description: "承租人聯絡不上，或發生漏水、火災、急病等狀況時，管理公司或保證公司會先聯絡的人。緊急聯絡人只負責聯絡與協助確認狀況，不是連帶保證人，不需要代付房租或賠償。外國人申請時，通常會分別請你填寫「在日」和「母國」兩位緊急聯絡人。",
    warning: "填寫前請先取得對方同意，保證公司審查時可能會打電話向本人確認。",
    category: "term",
    keyPoints: [
      "在日緊急聯絡人：多數物件要求至少一位住在日本、能用日語溝通的人。不一定要日本籍，持在留卡的朋友、同事、親戚或公司主管都可以。審查期間保證公司可能會打電話確認對方是否知情，所以請事先打好招呼。",
      "母國緊急聯絡人：外國籍申請者常會另外被要求填寫母國的家人，例如父母或兄弟姊妹，提供姓名、關係、電話與地址即可。這是為了真的聯絡不上本人時通知家屬，平常幾乎不會被聯絡。",
      "不是連帶保證人：連帶保證人與承租人負擔同等的清償責任，房租欠繳或修繕賠償都可能被直接求償。緊急聯絡人沒有這些法律義務，管理公司也不能要求緊急聯絡人代為付款。拜託別人時可以清楚說明這一點，對方會比較放心。"
    ]
  },
  {
    name: "決済サービス料・口座振替手数料",
    jpName: "付款服務費／帳戶扣款手續費",
    description: "租屋帳戶自動扣款產生的手續費，通常由租客負擔，費用大約在 220、330、550 日圓不等，依保證公司而定。",
    category: "fee"
  },
  {
    name: "退去清掃料",
    jpName: "退租清潔費",
    description: "退租時用於全室專業清潔的費用。依日本國土交通省規範，正常居住的自然磨損由房東負擔，而室內清潔費則多在簽約時以特約約定（預收或退租時自押金扣除，一般約 3～7 萬日圓）。",
    category: "fee",
    keyPoints: [
      "無押金物件：通常會在初期費用中預先收取，金額約 3 萬至 7 萬日圓不等，可能不包含冷氣機的專業清潔費。",
      "有押金物件：可能在退租檢查與後續精算後自押金扣除；建議索取項目、數量、單價及負擔理由清楚列示的明細。"
    ]
  },
  {
    name: "抗菌消臭料",
    jpName: "抗菌除臭費",
    description: "主要是指冷氣機或室內的抗菌與除臭清潔費，有些物件不一定包含在退去清掃費中，屬於管理公司加收的常見項目。",
    category: "fee"
  },
  {
    name: "仲介手数料",
    jpName: "仲介費",
    description: "仲介公司協助您尋找房源、聯繫管理公司並完成簽約的專業服務費。目前日本租屋市場多數物件習慣由租客負擔 1 個月租金加消費稅（上限為 1 個月＋稅）。申請前 Linus 都會為您提供完整的初期費用明細。",
    category: "fee",
    keyPoints: [
      "近年日本市場多數物件皆由承租人負擔 100% 仲介費，因此看到「仲介費一個月＋稅」屬於目前常見的市場條件，並非特定仲介公司自行決定的額外收費。"
    ]
  },
  {
    name: "事務手数料",
    jpName: "行政手續費",
    description: "管理公司或仲介公司收取的一筆處理契約文件等行政事務的費用，通常約在 1 - 2 萬日圓。",
    category: "fee"
  },
  {
    name: "入居者サポート費",
    jpName: "住戶支援服務費",
    description: "通常包含24小時緊急到府服務（例如鑰匙弄丟、水管堵塞）與多語言對應。有一次性繳納（例如兩年約 ¥16,500）或月繳方案（約 ¥1,000 多）。",
    category: "fee"
  },
  {
    name: "駐輪場代",
    jpName: "自行車停放費",
    description: "依照物件管理公司不同，可能是免費、月額約 100 - 500 日圓不等，或是一次性登記費、年繳。",
    category: "fee"
  },
  {
    name: "敷引・保証金償却",
    jpName: "押金／保證金不退還條款",
    description: "圖紙若標示『解約償却』或『敷引』，代表該筆金額在退租時為約定扣除項目，主要用於房屋折舊與屋況修復，餘額不予退還。",
    category: "fee"
  },
  {
    name: "契約更新料",
    jpName: "契約更新費",
    description: "日本普通租約通常每兩年續約一次。續約時常見會有一筆『更新料』（多為 1 個月租金），並同步辦理保險與保證公司的續保。只要按時繳納並遵守規約，租客享有繼續安心居住的優先續約權。",
    category: "fee"
  },
  {
    name: "再契約料・再契約手数料",
    jpName: "再簽約費／再契約手續費",
    description: "適用於「定期借家契約（定期租賃契約）」。由於定期租約期滿即告終止、法律上無自動更新制度，若房東與租客雙方合意繼續承租，須重新簽署一份新定期租約。此時收取的費用稱為『再契約料』或『再契約手数料』（通常約為 1 個月租金或特定手續費，並同步辦理保險與保證公司的續保）。",
    warning: "定期借家契約期滿時房東無義務保證續約；若雙方有意再契約，通常需在期滿前 6 個月至 1 年間確認。",
    keyPoints: [
      "與普通借家差異：普通借家期滿支付「契約更新料」即可續約；定期借家法律上屬於重新簽約，因此收取的是「再契約料／再契約手續費」。",
      "費用行情：常見約 0.5～1 個月租金，或固定金額的行政手續費，依圖紙招租條件與管理公司規定為準。"
    ],
    category: "fee"
  },
  {
    name: "短期解約違約金",
    jpName: "短期解約違約金",
    description: "管理公司常會設有居住期限約定（如未滿 1 年或未滿 2 年）。若提前解約可能產生 1～2 個月租金的違約金，常見居住滿 1 年後即可免除。",
    category: "fee"
  },
  {
    name: "退去精算料",
    jpName: "退租結算費",
    description: "部分管理公司在租客退租時，除了清潔費外，還會收取一筆行政結算或精算手續費用（約 ¥5,000 ~ ¥10,000 左右）。",
    category: "fee"
  },
  {
    name: "環境維持費",
    jpName: "環境維護費",
    description: "部分管理公司每月會固定收取的小額費用（約 ¥100 ~ ¥500 左右），用於社區垃圾場、公共區域走廊的日常清掃與環境維護。",
    category: "fee"
  },
  {
    name: "町会費",
    jpName: "町內會費",
    description: "居住地域的社區發展及地方自治會費用。通常每月幾百日圓，有些是租屋初期一次性收取一兩年約幾千日圓，用於社區活動、消防與地方公用設施。",
    category: "fee"
  },
  {
    name: "保証金",
    jpName: "保證金",
    description: "類似押金或禮金。部分高檔大樓或特定契約在入住時會收取保證金。若圖紙載明「保證金償却」，則代表退租時該筆金額為「固定不退還」，將直接用於折舊或屋況恢復。",
    category: "fee"
  }
];

export const specialTerms: SpecialTermItem[] = [
  {
    name: "入居可能日",
    jpName: "可入住日",
    description: "物件預計可辦理入住的時間。標示「即入居可（可立即入住）」時，通常在完成審查、簽約與付清初期費用後，即可迅速安排入住。",
    category: "term"
  },
  {
    name: "賃貸借契約",
    jpName: "租賃契約",
    description: "日本的租賃契約主要分為定期借家契約、普通借家契約與法人契約：",
    category: "term",
    details: [
      "定期租賃契約 (定期借家契約): 契約期限已事先確定。契約期滿時租約即告終止，原則上租客必須搬出（但若經房東與租客雙方同意，可協商重新簽約並支付『再契約料』繼續居住）。通常租金會比市場行情低一些，常見於屋主短期外派或未來有自用改建需求之物件。",
      "普通租賃契約 (普通借家契約): 契約期間常見為 2 年。期滿後只要正常繳納更新費即可順利續約；若房東要拒絕續約，法律規定須具備極嚴格的正當理由，對租客權益非常有保障。",
      "法人名義簽約 (法人契約): 由公司法人名義簽署契約。通常需要增加敷金或禮金，或需要法人連帶保證人。入住者必須是公司所有人或是其員工，除提交法人登記與財報材料外，入住者也須提交個人身分資料審查。"
    ]
  },
  {
    name: "間取り",
    jpName: "格局",
    description: "日本住宅格局由數字（代表房間數）與英文縮寫組合而成。下方提供標準 1LDK+S 的 CAD 互動平面圖，移動游標或點擊各區域即可預覽詳細空間說明與看房重點：",
    category: "drawing",
    // 依用途分四組排列：房型代號（會寫進 1LDK 這種標示）→ 衛浴 → 收納 → 設備位置。
    // 前四項刻意照 L→D→K→S 的順序，和物件標示的寫法一致。
    details: [
      "L (Living room): 客廳",
      "D (Dining room): 餐廳",
      "K (Kitchen): 廚房",
      "S (Service room): 納戶（沒有採光或照明、用作收納的小房間）",
      "WC (Water Closet): 廁所",
      "UB (Unit Bath): 整體浴室 (乾濕在一起的太空艙型浴室)",
      "CL (Closet): 衣櫥",
      "WIC (Walk-in Closet): 步入式衣帽間",
      "SB (Shoes Box): 鞋櫃",
      "W (Washing machine): 洗衣機放置處",
      "R (Refrigerator): 冰箱放置處",
      "AC (Air Conditioner): 冷氣"
    ]
  },
  {
    name: "建物種別",
    jpName: "建築類型",
    description: "日本房屋主要分成公寓（アパート）與大廈（マンション）：",
    category: "drawing",
    details: [
      "公寓 (アパート): 主要由木造、輕量鋼結構建造。通常層數較低（2-3層），建造成本相對經濟，但防火、隔音與抗震性能可能較大廈弱，租金較便宜。",
      "大廈 (マンション): 主要由鋼筋混凝土 (RC)、鋼骨鋼筋混凝土 (SRC) 建造。通常為高層大樓，結構堅固耐用，抗震性、隔音與防火性極佳，租金相對較高。",
      "一戶建（獨棟透天） (一戸建て): 獨立住宅，多為木造或混凝土構造，具有高隱私性和自由度，但維護成本與打掃等需自行負責。",
      "城鎮房屋 (タウンハウス): 連棟低層住宅，各單元共用牆壁，結合獨棟的私密性與公寓的經濟性；基地由全體住戶共同持有（土地為共有持分）。",
      "露台房屋 (テラスハウス): 同樣是共用牆壁的連棟低層住宅，但每戶的基地為各自單獨持有（土地為專有），土地處分的自由度較タウンハウス高。"
    ]
  },
  {
    name: "建築構造",
    jpName: "建築結構",
    description: "不同的結構材料會影響居住的防噪音、防寒、抗震與安全性：",
    category: "drawing",
    details: [
      "木造 (W造): 傳統木質結構，保溫性與透氣性好，但隔音與防火性較差，容易有樓上腳步聲、鄰居談話聲。",
      "2x4/2x6 木造 (枠組壁工法): 利用六面體（床、牆面、天井）面受力的美式單體構造，耐震、高氣密斷熱與防火隔音表現顯著提升，可興建配有電梯的 3~5 層中高層木造公寓。",
      "鋁製 (AL造): 輕量且防腐蝕，多見於部分特定組合屋或低層住宅，抗震性佳，但隔音與斷熱性中等。",
      "輕量/重量鋼骨結構 (S造): 鋼骨結構。輕鋼多用於公寓，隔音普通；重鋼用於高層，空間更寬敞且抗震耐久佳。",
      "鋼筋混凝土結構 (RC造): 鋼筋與混凝土，隔音、防火與抗震能力極佳，為日本中高檔大廈（マンション）的主流結構。",
      "壁式鋼筋混凝土 (壁式RC／W造): 以實心牆壁取代柱樑承重，室內完全無樑柱且隔音抗震極佳（無太鼓效應共振）；但格局承重牆無法拆除改裝，多用於 5 層樓以下低層住宅。",
      "鋼骨鋼筋混凝土 (SRC造): 結合鋼骨與鋼筋混凝土，結構強度最優，抗震防火極佳，通常用於超高階公寓與摩天大樓。",
      "混凝土充填鋼管結構 (CFT造): 鋼管內充填高強度混凝土，兼具鋼與混凝土雙重優點，多用於大跨度、高安全性要求的商業或超高層住商大樓。",
      "混凝土塊結構 (CB造): 使用空心混凝土塊加上鋼筋灌漿，防火耐火度好、隔音佳，多見於老式矮牆或倉庫改造房，防潮性能需特別注意。",
      "屋頂葺設構造 (～葺／ふき): 圖紙上的屋頂材質標示，常與結構連寫，例如「木造スレート葺2階建」。常見瓦葺（瓦頂）、スレート葺（石綿板）、亜鉛メッキ鋼板葺（鐵皮）。"
    ]
  },
  {
    name: "ガスの種類",
    jpName: "瓦斯類型",
    description: "日本的瓦斯系統分為都市天然氣與桶裝液化氣：",
    category: "drawing",
    details: [
      "都市瓦斯 (都市ガス): 埋設於道路底下的地下瓦斯管線，通常費用較為便宜且穩定。",
      "桶裝液化瓦斯 (LPガス／プロパンガス): 使用傳統的屋外瓦斯桶供氣，通常瓦斯費會比都市瓦斯貴 1.5 到 2 倍，且可能綁定指定的瓦斯業者。租屋時務必看清圖紙標示！"
    ]
  },
  {
    name: "主要採光面",
    jpName: "主要採光方向",
    description: "主要指陽台或大落地窗的朝向。朝南採光最佳最熱門；朝東晨光充沛；朝西午後採光好但夏季易有西曬；朝北日照較少但光線均勻穩定。",
    category: "drawing"
  },
  {
    name: "オール電化",
    jpName: "全電化系統",
    description: "指物件不使用任何天然氣瓦斯，所有熱水、廚房IH爐及暖氣均依賴電力運作。無瓦斯洩漏風險，安全性最高，省去了瓦斯的月租基本費，但要注意高電價時段的用電費率。",
    category: "drawing"
  },
  {
    name: "インターネット対応・ネット無料",
    jpName: "網路可申辦／免費網路",
    description: "網際網路開通狀態在圖紙上的重要標示：",
    category: "drawing",
    details: [
      "網路對應 (インターネット対応): 指光纖或主幹線路已拉到大樓公共區域，但從公共區拉到房間內需要自己預約電信公司到府開通施工（可能需支付開通工事費與簽約月費）。",
      "免費網路 (ネット無料): 房間內已經裝妥路由器或網路孔，入住當天插上網路線或連上 Wi-Fi 即可免費上網（省去每月 ¥4,000 的網路費）。"
    ]
  },
  {
    name: "テレビ端子（BS／CS／CATV）",
    jpName: "電視訊號端子",
    description: "日本電視訊號種類：",
    category: "drawing",
    details: [
      "衛星電視 (BS／CS): 支援衛星電視訊號（BS 代表廣播衛星，CS 代表通信衛星），若租客想觀看特定高畫質或海外電視頻道，需使用支援的電視並接上專用 BS/CS 端子插孔。",
      "有線電視 (CATV): 支援有線電視，有些公寓與特定有線電視台（如 J:COM）合作，租客可享專屬頻道或搭配折扣網路方案。"
    ]
  },
  {
    name: "フリーレント",
    jpName: "免租期",
    description: "免費入住活動。依管理公司促銷活動，可能免除 1 到 3 個月不等的月租金。免租日起算規則由管理公司決定，通常會有「未滿一定租期解約需補回免租金額」的限制條款。",
    category: "term"
  }
];

export const processSteps: ProcessStep[] = [
  {
    id: "1",
    name: "① 提出租屋申請 (申込)",
    description: "申請前先以仲介提供的物件圖紙確認租金、共益費、最快入住日、禮金／押金、保證公司費用與初期費用；圖紙未列出的細節可請仲介向管理公司確認。必要文件備齊後，仲介通常可在 1 個工作日內送件。",
    duration: "1 工作日",
    searchKeywords: [
      "一般申請",
      "先行申請",
      "先行契約",
      "先行",
      "尚未退租",
      "未退房",
      "未內見",
      "未內見同意書",
      "三種申請方式",
      "申請前確認流程"
    ],
    details: [
      "物件圖紙通常已列出大部分關鍵條件；不確定的設備、契約或費用項目，應在送件前請仲介向管理公司確認。",
      "申請資料與必要文件齊全後才能正式送出；熱門物件通常不接受以訂金長時間保留。"
    ]
  },
  {
    id: "2",
    name: "② 保證公司審查",
    description: "多數物件須先通過租賃保證公司審查。對方可能電話確認申請人、在日或海外緊急聯絡人資料，也可能只做文件審查。保證費細節與續約費用，在收到管理公司開立的正式精算書時，會為您一次對照整理；月額費用常見約為月租合計的 1～3%。",
    duration: "2 - 5 工作日",
    details: [
      "可能聯絡入住者本人、在日緊急聯絡人，部分案件也可能聯絡海外緊急聯絡人；沒有接到電話不代表審查未進行。",
      "初期保證費、月額保證費與年更新費可能因審查結果調整；常見月額費約為租金與共益費合計的 1～3%，年更新費約 1～1.5 萬日圓。"
    ]
  },
  {
    id: "3",
    name: "③ 確定契約條件",
    description: "確認入住日期區間、保證公司初期費用、自行車位、寵物追加押金、換鎖相關費用及短期解約等關鍵條件。希望調整禮金、押金或其他費用時，應由仲介在此階段前提出；熱門物件通常幾乎沒有交涉空間。",
    duration: "2 日左右",
    details: [
      "此階段確認的是入住日期、保證公司費用、停車／自行車位、寵物追加押金、換鎖費等關鍵條件，並非逐條確認完整契約書。",
      "想交涉禮金、押金或其他費用，應在條件確認前請仲介提出；東京熱門物件通常幾乎沒有談判空間。",
      "管理公司通知後常須在約 2 天內回覆是否接受條件。"
    ]
  },
  {
    id: "4",
    name: "④ 房東／管理公司審查",
    description: "保證公司通過後，部分物件仍會由房東或管理公司做最終確認。通常會綜合工作、收入、在留期間、入住人數與申請資料判斷；保證公司審查通過後，管理公司也會進行最後確認。全數核准後即可安排後續簽約事宜。",
    duration: "3 - 5 工作日",
    details: [
      "部分物件會在保證公司通過後，再進行房東最終確認；也可能依案件與入住日安排並行或依序處理。",
      "房東仍可能依職業、入住人數或個別條件決定是否承租；審查標準通常不對外公開。"
    ]
  },
  {
    id: "5",
    name: "⑤ 精算書與契約書發送",
    description: "管理公司會製作初期費用精算書，再發送紙本或電子契約文件。精算書開立後，會附上明確的匯款期限與專用帳戶，按步驟完成轉帳即可順利準備簽約。",
    duration: "2 - 5 工作日",
    details: [
      "精算書與契約書可能同時送達，也可能先收到精算書、後收到契約書；紙本或電子方式依管理公司而定。",
      "許多案件會要求在簽約前完成匯款；付款期限、繳款帳戶與文件送達順序應以通知為準。",
      "電子契約需留意信箱驗證碼時效，並於簽署前確認所有載明條款。"
    ]
  },
  {
    id: "6",
    name: "⑥ 繳交初期費用",
    description: "管理公司確認入帳後才會安排換鎖與入住準備。臨時取消可能產生書類製作費，已繳的保證公司初期費用也可能無法退還；海外匯款請預留銀行、週末與中轉行作業時間，並確認實際入帳金額足額。",
    duration: "1 - 2 日入帳",
    details: [
      "管理公司確認入帳後才會安排後續入住作業。若在此時取消，可能產生書類製作費，已繳的保證公司初期費用也可能不退。",
      "從海外匯款請提早數日辦理，特別留意週末、假日、中轉行手續費及實際入帳金額。"
    ]
  },
  {
    id: "7",
    name: "⑦ 簽訂契約 (重要事項說明)",
    description: "簽署《賃貸借契約書》、《重要事項說明書》、保證公司利用契約、個資同意與火災保險等文件，並支付仲介費。常見需備護照、在留卡、印章及依物件要求的住民票等；可在仲介公司、管理公司或線上完成，依個案通知準備。",
    duration: "1 日 (約 1-2 小時)",
    details: [
      "常見文件包括賃貸借契約書、重要事項說明書、防止紛爭條例相關文件、保證公司利用契約與火災保險；實際文件依管理公司而定。",
      "常見需備護照、在留卡、印章與依個案要求的住民票等；可在仲介公司、管理公司或以電子方式完成。",
      "若須前往管理公司且日語溝通有困難，通常可安排仲介陪同協助。"
    ]
  },
  {
    id: "8",
    name: "⑧ 領取鑰匙 (引渡)",
    description: "實體鑰匙通常只能在入住日前一天或當天，於仲介公司或管理公司憑身分證件簽收；有些案件須待契約文件寄回後才能寄送。電子鎖則常在入住日透過 App 發送密碼。拿到鑰匙前或契約生效日前，不可自行進入屋內。",
    duration: "1 日 (入住前一日或當日)",
    details: [
      "常見方式包括：鑰匙與契約書送達仲介公司、契約文件寄回管理公司後再寄鑰匙，或由仲介陪同到管理公司領取。",
      "電子鎖物件通常須先下載指定 App，入住日由系統發送密碼。領取實體鑰匙時，可能須簽收並出示身分證件與印章。",
      "即使提早拿到鑰匙，也不能在契約生效日前進屋放行李或入住。"
    ]
  },
  {
    id: "9",
    name: "⑨ 入住屋況檢查",
    description: "入住後依管理公司規定透過 App、網頁或紙本屋況表，檢查並拍下既有劃痕、髒污與設備狀態；常見期限為入住後 10～14 天，個案可能不同。請保留可辨識位置與日期的照片，作為日後退租精算的重要依據。",
    duration: "通常入住後 10 - 14 天內",
    details: [
      "常見方式為管理公司 App／網頁填寫並上傳照片，或在領鑰匙時收到紙本屋況表與回郵信封後寄回。",
      "期限可能是 10～14 天、1 個月或其他指定期間；請以管理公司規定為準，並完整保存照片與提交紀錄。"
    ]
  }
];

/**
 * 首都圈（東京／神奈川／埼玉／千葉）與關西各區的區級行情。
 *
 * 這批數字自專案建立（2026-07）以來沒有再校對過，當初也沒有留下對應的公開統計來源，
 * 屬於仲介實務經驗值。市場變動時，這批是最該優先重新盤點的資料——
 * 因此標記為 limited／researched_limited，讓 `npm run data:review` 能把它列出來。
 */
const METRO_PROVENANCE: RateProvenance = {
  sourceDate: "2026-07",
  confidence: "limited",
  verificationStatus: "researched_limited",
  sourceNote: "專案建立時的仲介實務經驗值，未對應單一公開統計來源，建議每年重新校對"
};

const metroMarketRates: RentRate[] = withProvenance(METRO_PROVENANCE, [
  // 東京都
  { region: "東京都", district: "千代田區", r1: "11.8", k1: "12.2", ldk1: "21.0", ldk2: "35.0" },
  { region: "東京都", district: "港區", r1: "12.5", k1: "12.8", ldk1: "24.5", ldk2: "40.0" },
  { region: "東京都", district: "中央區", r1: "11.2", k1: "11.5", ldk1: "19.8", ldk2: "30.0" },
  { region: "東京都", district: "澀谷區", r1: "11.5", k1: "12.0", ldk1: "22.5", ldk2: "36.0" },
  { region: "東京都", district: "目黑區", r1: "10.27", k1: "10.92", ldk1: "18.56", ldk2: "24.78", sourceDate: "2026-08", confidence: "high", verificationStatus: "verified_source", sourceNote: "At Home 目黑區刊登物件直近 3 個月平均", sourceUrl: "https://www.athome.co.jp/chintai/souba/tokyo/meguro-city/", includesManagementFee: null },
  { region: "東京都", district: "新宿區", r1: "9.2", k1: "10.8", ldk1: "18.0", ldk2: "28.0" },
  { region: "東京都", district: "台東區", r1: "9.0", k1: "10.5", ldk1: "16.8", ldk2: "23.0" },
  { region: "東京都", district: "江東區", r1: "8.9", k1: "9.8", ldk1: "15.0", ldk2: "21.0" },
  { region: "東京都", district: "品川區", r1: "9.2", k1: "10.4", ldk1: "17.2", ldk2: "24.0" },
  { region: "東京都", district: "文京區", r1: "8.9", k1: "10.2", ldk1: "17.5", ldk2: "24.0" },
  { region: "東京都", district: "墨田區", r1: "8.8", k1: "9.6", ldk1: "15.5", ldk2: "20.0" },
  { region: "東京都", district: "大田區", r1: "7.8", k1: "8.8", ldk1: "13.5", ldk2: "18.0" },
  { region: "東京都", district: "世田谷區", r1: "7.92", k1: "8.97", ldk1: "14.82", ldk2: "20.01", sourceDate: "2026-08", confidence: "high", verificationStatus: "verified_source", sourceNote: "At Home 世田谷區刊登物件直近 3 個月平均", sourceUrl: "https://www.athome.co.jp/chintai/souba/tokyo/setagaya-city/", includesManagementFee: null },
  { region: "東京都", district: "中野區", r1: "7.9", k1: "9.2", ldk1: "14.8", ldk2: "20.0" },
  { region: "東京都", district: "豐島區", r1: "8.2", k1: "9.6", ldk1: "15.2", ldk2: "22.0" },
  { region: "東京都", district: "北區", r1: "7.6", k1: "8.9", ldk1: "13.2", ldk2: "18.0" },
  { region: "東京都", district: "荒川區", r1: "8.0", k1: "8.9", ldk1: "13.0", ldk2: "17.5" },
  { region: "東京都", district: "杉並區", r1: "7.5", k1: "8.8", ldk1: "14.0", ldk2: "19.0" },
  { region: "東京都", district: "板橋區", r1: "7.2", k1: "8.4", ldk1: "12.0", ldk2: "15.5" },
  { region: "東京都", district: "練馬區", r1: "7.1", k1: "8.2", ldk1: "12.2", ldk2: "15.0" },
  { region: "東京都", district: "足立區", r1: "7.2", k1: "8.0", ldk1: "10.5", ldk2: "13.5" },
  { region: "東京都", district: "葛飾區", r1: "6.6", k1: "7.9", ldk1: "9.8", ldk2: "12.5" },
  { region: "東京都", district: "江戶川區", r1: "6.8", k1: "7.8", ldk1: "10.2", ldk2: "13.0" },
  
  // 東京都多摩市部
  { region: "東京都", district: "武藏野市", r1: "7.2", k1: "8.2", ldk1: "13.5", ldk2: "19.0" },
  { region: "東京都", district: "三鷹市", r1: "6.8", k1: "7.8", ldk1: "12.8", ldk2: "18.0" },
  { region: "東京都", district: "立川市", r1: "6.0", k1: "6.8", ldk1: "10.5", ldk2: "15.0" },
  { region: "東京都", district: "八王子市", r1: "4.8", k1: "5.5", ldk1: "8.5", ldk2: "12.0" },
  { region: "東京都", district: "日野市", r1: "4.5", k1: "5.2", ldk1: "8.0", ldk2: "11.5" },
  { region: "東京都", district: "府中市", r1: "5.8", k1: "6.5", ldk1: "10.0", ldk2: "14.2" },
  { region: "東京都", district: "調布市", r1: "6.2", k1: "7.0", ldk1: "11.0", ldk2: "16.0" },
  { region: "東京都", district: "町田市", r1: "5.2", k1: "6.0", ldk1: "9.2", ldk2: "13.0" },
  { region: "東京都", district: "西東京市", r1: "5.8", k1: "6.6", ldk1: "10.2", ldk2: "14.5" },
  { region: "東京都", district: "小平市", r1: "4.8", k1: "5.6", ldk1: "8.8", ldk2: "12.5" },
  { region: "東京都", district: "多摩市", r1: "4.6", k1: "5.3", ldk1: "8.2", ldk2: "11.8" },
  { region: "東京都", district: "狛江市", r1: "6.0", k1: "6.8", ldk1: "10.6", ldk2: "15.2" },
  
  // 神奈川
  { region: "神奈川", district: "橫濱市西區", r1: "7.5", k1: "8.5", ldk1: "14.0", ldk2: "20.0" },
  { region: "神奈川", district: "橫濱市中區", r1: "7.2", k1: "8.2", ldk1: "13.5", ldk2: "19.5" },
  { region: "神奈川", district: "橫濱市港北區", r1: "6.11", k1: "6.86", ldk1: "11.18", ldk2: "14.15", sourceDate: "2026-08", confidence: "high", verificationStatus: "verified_source", sourceNote: "At Home 橫濱市港北區刊登物件直近 3 個月平均", sourceUrl: "https://www.athome.co.jp/chintai/souba/kanagawa/yokohama_kohoku-city/", includesManagementFee: null },
  { region: "神奈川", district: "橫濱市神奈川區", r1: "7.0", k1: "7.8", ldk1: "12.5", ldk2: "18.0" },
  { region: "神奈川", district: "橫濱市青葉區", r1: "6.2", k1: "7.0", ldk1: "11.0", ldk2: "15.8" },
  { region: "神奈川", district: "橫濱市戶塚區", r1: "5.8", k1: "6.6", ldk1: "10.2", ldk2: "14.5" },
  { region: "神奈川", district: "橫濱市港南區", r1: "5.5", k1: "6.2", ldk1: "9.8", ldk2: "13.8" },
  { region: "神奈川", district: "川崎市川崎區", r1: "7.5", k1: "8.4", ldk1: "13.2", ldk2: "18.5" },
  { region: "神奈川", district: "川崎市中原區", r1: "7.19", k1: "7.71", ldk1: "12.69", ldk2: "16.53", sourceDate: "2026-08", confidence: "high", verificationStatus: "verified_source", sourceNote: "At Home 川崎市中原區刊登物件直近 3 個月平均", sourceUrl: "https://www.athome.co.jp/chintai/souba/kanagawa/kawasaki_nakahara-city/", includesManagementFee: null },
  { region: "神奈川", district: "川崎市高津區", r1: "7.0", k1: "7.8", ldk1: "12.2", ldk2: "17.0" },
  { region: "神奈川", district: "藤澤市", r1: "6.5", k1: "7.2", ldk1: "11.5", ldk2: "16.5" },
  { region: "神奈川", district: "鎌倉市", r1: "6.8", k1: "7.5", ldk1: "12.5", ldk2: "18.0" },
  
  // 埼玉
  { region: "埼玉", district: "埼玉市大宮區", r1: "6.5", k1: "7.4", ldk1: "11.8", ldk2: "16.5" },
  { region: "埼玉", district: "埼玉市浦和區", r1: "6.8", k1: "7.6", ldk1: "12.2", ldk2: "17.0" },
  { region: "埼玉", district: "埼玉市中央區", r1: "6.2", k1: "7.0", ldk1: "11.0", ldk2: "15.5" },
  { region: "埼玉", district: "川口市", r1: "6.4", k1: "7.2", ldk1: "11.2", ldk2: "15.8" },
  { region: "埼玉", district: "所澤市", r1: "5.4", k1: "6.2", ldk1: "9.5", ldk2: "13.5" },
  { region: "埼玉", district: "草加市", r1: "5.5", k1: "6.3", ldk1: "9.6", ldk2: "13.2" },
  { region: "埼玉", district: "越谷市", r1: "5.2", k1: "6.0", ldk1: "9.0", ldk2: "12.8" },
  { region: "埼玉", district: "朝霞市", r1: "5.8", k1: "6.6", ldk1: "10.2", ldk2: "14.5" },
  { region: "埼玉", district: "戶田市", r1: "6.0", k1: "6.8", ldk1: "10.5", ldk2: "15.0" },
  { region: "埼玉", district: "和光市", r1: "6.3", k1: "7.2", ldk1: "11.0", ldk2: "15.6" },
  { region: "埼玉", district: "八潮市", r1: "5.3", k1: "6.1", ldk1: "9.2", ldk2: "12.5" },
  { region: "埼玉", district: "三鄉市", r1: "5.0", k1: "5.8", ldk1: "8.8", ldk2: "12.0" },
  
  // 千葉
  { region: "千葉", district: "浦安市", r1: "7.2", k1: "8.0", ldk1: "12.8", ldk2: "18.0" },
  { region: "千葉", district: "市川市", r1: "6.6", k1: "7.5", ldk1: "11.5", ldk2: "16.5" },
  { region: "千葉", district: "船橋市", r1: "6.2", k1: "7.0", ldk1: "10.8", ldk2: "15.2" },
  { region: "千葉", district: "松戶市", r1: "5.6", k1: "6.4", ldk1: "9.8", ldk2: "13.8" },
  { region: "千葉", district: "千葉市中央區", r1: "5.8", k1: "6.6", ldk1: "10.2", ldk2: "14.5" },
  { region: "千葉", district: "千葉市美濱區", r1: "6.0", k1: "6.8", ldk1: "10.5", ldk2: "15.0" },
  { region: "千葉", district: "千葉市花見川區", r1: "5.0", k1: "5.6", ldk1: "8.5", ldk2: "11.8" },
  { region: "千葉", district: "柏市", r1: "5.5", k1: "6.3", ldk1: "9.6", ldk2: "13.5" },
  { region: "千葉", district: "習志野市", r1: "5.8", k1: "6.5", ldk1: "10.0", ldk2: "14.0" },
  { region: "千葉", district: "流山市", r1: "5.8", k1: "6.6", ldk1: "10.2", ldk2: "14.2" },
  { region: "千葉", district: "我孫子市", r1: "4.5", k1: "5.2", ldk1: "8.0", ldk2: "11.0" },
  { region: "千葉", district: "八千代市", r1: "4.8", k1: "5.5", ldk1: "8.5", ldk2: "12.0" },
  
  // 大阪
  { region: "大阪", district: "大阪市北區", r1: "7.5", k1: "8.2", ldk1: "13.2", ldk2: "20.0" },
  { region: "大阪", district: "大阪市中央區", r1: "7.3", k1: "8.0", ldk1: "12.8", ldk2: "19.5" },
  { region: "大阪", district: "大阪市西區", r1: "7.0", k1: "7.8", ldk1: "12.2", ldk2: "18.0" },
  { region: "大阪", district: "大阪市浪速區", r1: "6.5", k1: "7.2", ldk1: "11.2", ldk2: "16.5" },
  { region: "大阪", district: "大阪市淀川區", r1: "6.2", k1: "6.8", ldk1: "10.5", ldk2: "15.0" },
  { region: "大阪", district: "大阪市天王寺區", r1: "6.8", k1: "7.5", ldk1: "11.8", ldk2: "17.5" },
  { region: "大阪", district: "大阪市都島區", r1: "5.8", k1: "6.5", ldk1: "10.0", ldk2: "14.5" },
  { region: "大阪", district: "大阪市福島區", r1: "6.6", k1: "7.4", ldk1: "11.5", ldk2: "16.8" },
  { region: "大阪", district: "吹田市", r1: "6.0", k1: "6.8", ldk1: "10.2", ldk2: "15.0" },
  { region: "大阪", district: "豐中市", r1: "5.8", k1: "6.6", ldk1: "10.0", ldk2: "14.5" },
  { region: "大阪", district: "堺市堺區", r1: "5.4", k1: "6.0", ldk1: "9.2", ldk2: "13.0" },
  { region: "大阪", district: "東大阪市", r1: "4.8", k1: "5.4", ldk1: "8.2", ldk2: "11.5" },
  { region: "大阪", district: "箕面市", r1: "5.2", k1: "5.8", ldk1: "9.0", ldk2: "13.2" },
  { region: "大阪", district: "高槻市", r1: "5.3", k1: "6.0", ldk1: "9.2", ldk2: "13.5" },
  { region: "大阪", district: "枚方市", r1: "4.6", k1: "5.2", ldk1: "8.0", ldk2: "11.0" },
  { region: "大阪", district: "八尾市", r1: "4.5", k1: "5.1", ldk1: "7.8", ldk2: "10.8" }
]);

/**
 * 全國主要租屋城市第一階段。以 At Home 2026/03「賃料＋管理費・共益費」面積帶平均為基準。
 * 這批有明確公開來源，更新時直接換掉數字與 sourceDate 即可；
 * housingMarket.ts 的區級係數會自動跟著連動。
 */
const nationalCityRates: RentRate[] = [
  { region: "北海道", district: "札幌市（市平均）", r1: "4.2", k1: "4.4", ldk1: "6.4", ldk2: "9.8", areaGroup: "北海道", sourceDate: "2026-03", confidence: "high", sourceNote: "At Home 札幌市募集家賃（面積帶平均）", includesManagementFee: true },
  { region: "宮城", district: "仙台市（市平均）", r1: "5.0", k1: "5.2", ldk1: "8.1", ldk2: "10.1", areaGroup: "東北", sourceDate: "2026-03", confidence: "high", sourceNote: "At Home 仙台市募集家賃（面積帶平均）" },
  { region: "愛知", district: "名古屋市（市平均）", r1: "6.2", k1: "6.5", ldk1: "8.5", ldk2: "10.5", areaGroup: "中部", sourceDate: "2026-03", confidence: "high", sourceNote: "At Home 名古屋市募集家賃（面積帶平均）" },
  { region: "京都", district: "京都市（市平均）", r1: "5.6", k1: "5.9", ldk1: "9.1", ldk2: "12.4", areaGroup: "關西", sourceDate: "2026-03", confidence: "high", sourceNote: "At Home 京都市募集家賃（面積帶平均）" },
  { region: "兵庫", district: "神戶市（市平均）", r1: "6.0", k1: "6.3", ldk1: "8.2", ldk2: "9.9", areaGroup: "關西", sourceDate: "2026-03", confidence: "high", sourceNote: "At Home 神戶市募集家賃（面積帶平均）" },
  { region: "廣島", district: "廣島市（市平均）", r1: "4.5", k1: "4.8", ldk1: "6.7", ldk2: "8.4", areaGroup: "中國", sourceDate: "2026-03", confidence: "high", sourceNote: "At Home 廣島市募集家賃（面積帶平均）" },
  { region: "福岡", district: "福岡市（市平均）", r1: "6.2", k1: "6.6", ldk1: "9.3", ldk2: "13.7", areaGroup: "九州", sourceDate: "2026-03", confidence: "high", sourceNote: "At Home 福岡市募集家賃（面積帶平均）" }
];

export const rentRates: RentRate[] = [...metroMarketRates, ...nationalCityRates];

export const rentAreaGroups: Record<string, string[]> = {
  "北海道": ["北海道"],
  "東北": ["宮城"],
  "關東": ["東京都", "神奈川", "埼玉", "千葉"],
  "中部": ["愛知"],
  "關西": ["京都", "大阪", "兵庫"],
  "中國": ["廣島"],
  "九州": ["福岡"]
};

/**
 * 加減價係數的整體來源標註。
 *
 * 這些金額是專案建立時訂定的仲介實務經驗值，沒有對應到單一公開統計，
 * 個別項目若有明確依據會寫在該項的 basis 欄位。市場變動時整組都該重新檢視。
 */
export const budgetModifierMeta = {
  reviewedAt: "2026-07-14",
  confidence: "limited" as const,
  sourceNote: "仲介實務經驗值，未對應單一公開統計來源；個別依據見各項 basis 欄位"
};

export const budgetModifiers: BudgetModifier[] = [
  { id: "washbasin_and_bidet", text: "同時具備獨立洗面台與免治馬桶", price: 10000, type: "plus", category: "equipment" },
  { id: "washbasin_only", text: "僅有獨立洗面台 (無免治馬桶)", price: 3000, type: "plus", category: "equipment" },
  { id: "bidet_only", text: "僅有免治馬桶 (無獨立洗面台)", price: 3000, type: "plus", category: "equipment" },
  
  { id: "compact_25sqm", text: "1K房型 25平方米以上", price: 5000, type: "plus", category: "equipment", applicableLayouts: ["r1", "k1"] },
  { id: "compact_30sqm", text: "1K房型 30平方米以上", price: 10000, type: "plus", category: "equipment", applicableLayouts: ["r1", "k1"] },
  
  { id: "ldk1_35sqm", text: "1LDK房型 35平方米以上", price: 5000, type: "plus", category: "equipment", applicableLayouts: ["ldk1"] },
  { id: "ldk1_40sqm", text: "1LDK房型 40平方米以上", price: 10000, type: "plus", category: "equipment", applicableLayouts: ["ldk1"] },
  
  { id: "ldk2_50sqm", text: "2LDK房型 50平方米以上", price: 10000, type: "plus", category: "equipment", applicableLayouts: ["ldk2"] },
  { id: "ldk2_60sqm", text: "2LDK房型 60平方米以上", price: 20000, type: "plus", category: "equipment", applicableLayouts: ["ldk2"] },
  
  { id: "autolock_elevator", text: "附防盜自動門電梯大樓 (オートロック)", price: 5000, type: "plus", category: "building" },
  { id: "age_within_5y", text: "屋齡 5 年內新房", price: 10000, type: "plus", category: "building" },
  { id: "age_within_10y", text: "屋齡 5〜10 年內次新房", price: 5000, type: "plus", category: "building" },
  { id: "major_station", text: "熱門大站 (2條線路以上)", price: 10000, type: "plus", category: "location" },
  { id: "minor_station", text: "熱門小站 (1條線路)", price: 5000, type: "plus", category: "location" },
  { id: "walk_within_5min", text: "徒步車站 5 分鐘內", price: 5000, type: "plus", category: "location" },
  { id: "furnished", text: "附家具家電", price: 20000, type: "plus", category: "others" },
  
  { id: "walk_11_15min", text: "徒步車站 11〜15 分鐘", price: -5000, type: "minus", category: "subtraction" },
  { id: "walk_15_20min", text: "徒步車站 15〜20 分鐘", price: -10000, type: "minus", category: "subtraction" },
  { id: "age_over_30y", text: "屋齡 30 年以上", price: -5000, type: "minus", category: "subtraction" },
  { id: "age_over_40y", text: "屋齡 40 年以上", price: -10000, type: "minus", category: "subtraction" },
  { id: "no_elevator_4f", text: "4 樓以上無電梯", price: -5000, type: "minus", category: "subtraction" },
  { id: "first_floor", text: "房間位於一樓", price: -3000, type: "minus", category: "subtraction" },
  { id: "compact_15_18sqm", text: "室內空間 15〜18平米", price: -7000, type: "minus", category: "subtraction", applicableLayouts: ["r1", "k1"] },
  { id: "wooden", text: "木造建築", price: -10000, type: "minus", category: "subtraction" },
  { id: "washitsu", text: "和室 (有榻榻米的房間)", price: -5000, type: "minus", category: "subtraction" },
  {
    id: "tower", text: "塔樓建築", price: 15000, type: "plus", category: "building",
    // 塔樓的溢價與房型高度相關：單身房型的塔樓溢價有限，
    // 但 1LDK／2LDK 的塔樓多屬高階建案，溢價遠高於一般大樓。
    priceByLayout: { ldk1: 30000, ldk2: 50000 },
    basis: "原本僅寫在計算機 UI 內的房型加價，改置於資料層供估價與推薦共用"
  },
  { id: "lp_gas", text: "可接受 LP 瓦斯（租金折讓情境）", price: -3000, type: "minus", category: "subtraction" },
  // 以下兩項是台灣客人最常提、但先前完全沒有進價格模型的條件。
  // 沒有它們的話，指定「乾濕分離」的客人會被拿去對照含 3 點式衛浴的市場中位，
  // 判斷結果會比實際樂觀。
  //
  // 乾濕分離：東京 1K／單間，バス・トイレ別 相對 3 點式ユニットバス
  // 實務行情高約 7,000〜10,000 円，取中間值。
  { id: "separate_bath", text: "衛浴分離（乾濕分離・BT別）", price: 8000, type: "plus", category: "equipment", basis: "東京 1K／單間，バス・トイレ別 相對 3 點式ユニットバス 實務行情高約 7,000〜10,000 円，取中間值" },
  // 2 樓以上：同物件同格局，1 樓通常便宜約 3,000 円（多數物件落在 1,000〜5,000）。
  // 指定 2 樓以上等於把最便宜的那一層排除在外，但 1 樓只佔市場一部分，
  // 因此溢價取比 1 樓折讓小的 2,000 円，與既有的「房間位於一樓 −3000」互相呼應。
  { id: "floor_2f_plus", text: "指定 2 樓以上", price: 2000, type: "plus", category: "building", basis: "1 樓通常便宜約 3,000 円；指定 2 樓以上只排除最便宜的一層，故取小於該折讓的 2,000 円" },
  {
    id: "renovated",
    text: "全室現代化翻新 (リノベーション済み)",
    price: 8000,
    type: "plus",
    category: "building",
    basis: "室內水電管線與廚衛地板全面翻新，屋況與設備媲美新古屋，實務租金溢價約 5,000〜10,000 円"
  }
];

const budgetModifierById = new Map(budgetModifiers.map(modifier => [modifier.id, modifier]));

/**
 * 取得加減價項目在指定房型下的金額。
 *
 * 全站唯一的取價入口：畫面試算、條件小計與推薦引擎都必須用它，
 * 否則同一個條件會在不同地方算出不同金額（塔樓就曾經如此）。
 */
export function getBudgetModifierPrice(modifier: BudgetModifier, layout?: string): number {
  const byLayout = modifier.priceByLayout;
  if (byLayout && layout && layout in byLayout) {
    return byLayout[layout as BudgetModifierLayout] ?? modifier.price;
  }
  return modifier.price;
}

/** 以穩定 id 取用加減價項目。查無 id 時回傳 undefined，呼叫端需自行處理。 */
export function getBudgetModifier(id: BudgetModifierId): BudgetModifier | undefined {
  return budgetModifierById.get(id);
}

/** 開發期防呆：id 重複會讓查表默默少一筆，等於整條規則失效。 */
if (budgetModifierById.size !== budgetModifiers.length) {
  throw new Error("budgetModifiers 有重複的 id，請確認每個項目的 id 都是唯一的");
}


const rentQAItems: QAItem[] = [
  {
    id: "q1",
    category: "initial",
    question: "初期費用預算大概該怎麼抓？",
    summary: "建議以「月租金 4～6 倍」做為初期費用預估基準（含押金、禮金、保證費、仲介費與首二月租金）。",
    answer: "日本租屋的初期費用，建議先以「月租金的 4～6 倍」估算。實際金額通常至少約 30 萬日圓以上，會依租金、物件條件與起租日期不同而變動。\n\n【初期費用通常包含】\n• 入住當月按日計算的租金與共益費。\n• 下一個月的完整租金與共益費。\n• 敷金（押金）與禮金。\n• 保證公司的初回保證費。\n• 仲介費。\n• 火災保險費。\n• 更換鎖芯費（換鎖費）、室內清潔費及管理公司規定的其他費用。\n\n【為什麼很難壓在租金 3 倍以下？】\n• 入住當月的按日租金加上下一個月完整租金，兩項合計就可能接近約 1.5～2 個月租金。\n• 再加上保證公司、仲介費、保險與換鎖等固定費用，很容易超過 3 倍。\n• 東京市中心與熱門車站附近的物件，通常更常收取禮金，初期費用也會較高。\n\n【哪些情況可能比較便宜？】\n• 物件同時免敷金、免禮金。\n• 不需要收取換鎖費，或有部分初期費用優惠。\n• 接近月底才起租，入住當月的按日租金較少。\n• 仲介費或首月租金有特別優惠。\n\n即使看到「敷金 0、禮金 0」，仍要查看保證費、清潔費、換鎖費與其他月額服務費。若預算抓得太緊，容易出現找到物件卻無法在期限內支付初期費用的情況。"
  },
  {
    id: "q2",
    category: "initial",
    question: "初期費用可以刷信用卡支付嗎？",
    summary: "大部分日本管理公司仍以銀行轉帳為主要付款方式，僅少數大型管理公司或指定合作件方可使用信用卡。",
    answer: "大部分日本管理公司仍以銀行轉帳作為初期費用的付款方式，並不接受一般信用卡付款。\n\n少數大型管理公司或合作品牌可能提供信用卡支付，例如指定合作的保證公司或信用卡（如 EPOS Card 等），但通常會限制適用物件、付款方式或申請資格，並非所有案件皆可使用。\n\n建議海外租客在來日前，先準備足夠的日圓資金，或確認自己是否有可進行海外匯款或提領日圓現金的銀行帳戶，以免影響簽約時程。"
  },
  {
    id: "q3",
    category: "initial",
    question: "海外審查通過後，要如何支付初期費用？",
    summary: "管理公司多未開放海外直接電匯，通常由在日親友代匯，或從海外國際電匯至 Linus 指定的日本當地銀行帳戶代轉。",
    answer: "大部分日本管理公司並未提供海外租客直接匯款至法人帳戶的付款機制，因此人在海外的租客通常會採用以下兩種方式完成付款：\n\n1. 日本境內親友代匯：請在日本的親朋好友協助，直接使用日本國內銀行帳戶轉帳給管理公司。\n2. 國際電匯至仲介的日本銀行帳戶（非台灣境內轉帳）：由您在台灣（或海外）銀行進行「國際電匯（海外送金）」，將款項匯入 Linus（或合作日本不動產仲介公司）指定的日本當地銀行帳戶。款項抵達日本後，再由我們以日本國內銀行轉帳方式代您支付給管理公司。\n\n這是日本租屋市場處理海外無日本帳戶租客的標準作業常態，並非 Linus 或個別仲介公司的特殊規定。\n\n【重要提醒：海外國際電匯說明】\n• 這是跨國匯款至「日本當地的銀行帳戶」，您需要到台灣（或海外）的銀行臨櫃或透過網路銀行進行「外匯海外電匯（SWIFT 電匯）」，並非台灣國內的一般轉帳。\n• 跨國電匯經過中轉行與日本受款行時會產生手續費。以本公司的作業流程為例：\n  1. 匯款人於台灣端銀行匯出時，只需自行支付台灣端銀行的單邊匯出手續費即可（無須勾選全額到付）。\n  2. 日本端銀行扣除的約 4,000 日圓入金收款手續費，會直接精算加在初期費用匯款總額中，入帳時由日本銀行自動扣抵。\n  3. 款項抵達日本後，仲介代為向管理公司進行日本國內轉帳時，通常另有約 220 日圓的日本國內轉帳手續費（實際金額依各銀行及案件而定）。"
  },
  {
    id: "q3b",
    category: "initial",
    question: "為什麼不能直接匯款給管理公司？",
    summary: "日本管理公司付款以國內轉帳為前提，未建立海外個人直匯機制，且電匯對帳成本高，故採國內轉帳為市場常態。",
    answer: "這是許多海外租客第一次在日本租屋時最常提出的疑問。\n\n大部分日本管理公司的付款流程都是以日本國內銀行轉帳為前提，並未建立海外個人直接匯款的收款機制，因此通常不會接受海外租客直接將初期費用匯入管理公司的法人帳戶。\n\n此外，海外匯款可能產生中轉銀行及收款銀行手續費、到帳時間較不固定，甚至因實際到帳金額與請求金額不同而增加財務對帳成本，因此多數管理公司仍以日本國內銀行轉帳作為標準付款方式，屬於日本租屋市場相當普遍的作業流程。"
  },
  {
    id: "q4",
    category: "screening",
    question: "日本可以先保留喜歡的物件，等入境或現場看完再簽約嗎？",
    summary: "日本無付訂金留房機制，唯有送出完整「申込（申請）」並通過審查才能暫時下架保留。",
    answer: "日本租屋市場講求即時申請，並沒有付訂金保留或預先佔位的作法。唯一保留房源的方式，是「遞交完整的申請書（申込）」並進入審查程序。一旦送出完整的申請資料，物件才會暫時下架並進入審查程序。在東京等熱門地段競爭極其激烈，看到中意的物件建議立刻動作！"
  },
  {
    id: "q5",
    category: "screening",
    question: "剛到日本還沒租到房，在留卡需要先登錄地址嗎？",
    summary: "是的，需先在在留卡登記住址（可暫借親友住址）才能進行正式租屋審查與申辦手機。",
    answer: "是的！除了法規規定入境 14 天內需辦理地址登記外，在留卡必須要有登錄地址，才能進行日本境內的正式租屋申請與辦理手機門號。\n\n實務上，如果您想先進行境內租屋審查，就必須先登錄一個地址（具體登錄在哪裡管理公司並不會干涉）。您可以先借用親友的日本住址進行登記，等順利租到物件之後，再向區役所辦理地址變更（轉出與轉入）即可！"
  },
  {
    id: "q6",
    category: "screening",
    question: "可以和朋友或多人一起合租嗎？",
    summary: "日本朋友合租（ルームシェア）極難通過審查，多數租約僅限單一主要簽約者與家人入住。",
    answer: "朋友合租在日本非常難找。即使物件寫著「二人入居可」，也只代表最多可住兩人，不代表任何兩個人都能一起申請。管理公司還會確認兩人的關係是夫妻、婚約者、親屬、同性伴侶或朋友；其中朋友合租（ルームシェア）最常被拒絕，因此 Linus 實務上也很難專門協助尋找朋友可共同申請的物件。\n\n【二人入居可，不等於朋友合租可】\n• 「二人入居可」代表物件在人數上可住兩人。\n• 是否接受申請，還要另外審查兩人的關係、在留資格、工作、收入與保證公司條件。\n• 朋友合租或同性伴侶通常需要逐間確認；若物件明確標示「ルームシェア可」，成功機會才會比較高。\n• 對外國人而言，物件必須同時接受外國籍、兩人入住及兩人的關係與條件，因此最後能選擇的房源會少很多。\n\n【日本租約通常不是兩人共同契約】\n• 日本大多數住宅租約採「一位契約者＋同居人」，很少讓兩位入住者共同成為契約者。\n• 真正簽約並負擔租金、原狀回復與違約責任的人，通常只有主要契約者。\n• 同居人原則上不是契約當事人，不會因為一起居住，就自動與契約者共同負擔所有租約義務。\n\n【為什麼仍要提供同居人資料？】\n管理公司確認同居人，主要是為了掌握入住風險與實際使用狀況：\n• 房屋內實際住了幾個人。\n• 發生火災、漏水或其他事故時，有哪些人在屋內。\n• 緊急狀況時的聯絡資訊。\n• 避免入住人數過多，增加公共區域與設備的管理成本。\n• 發生噪音或鄰居投訴時，可以確認實際入住者。\n\n【實務上後來才開始同住的情況】\n• 日本人也常有交往後開始同居、另一半後來搬入，卻沒有第一時間通知管理公司的情況。\n• 管理公司不會每天巡房，也很難持續確認每一戶實際住了誰。\n• 如果契約者本人仍住在屋內，生活正常，沒有噪音、事故、鄰居投訴或其他問題，管理公司實務上很多時候不會知道，也不會主動逐戶確認。\n• 因此，朋友可合租的物件真的很難找到時，現實中確實有人先由條件較好的一人承租，之後再一起生活。這是日本租屋市場常見的實際狀況，但仍需自行理解契約上未申報同居人的風險。\n\n【沒有申報同居人會怎麼樣？】\n• 主要屬於租賃契約問題，不會只因未通知管理公司，就直接影響在留資格。\n• 未申報可能構成租約違反，但通常屬於民事問題，不是單純因此就成立刑事犯罪或詐欺。\n• 管理公司發現後，實務上多半會先要求補交資料、補辦同居人申請或改善，不是發現後就能立刻把人趕走。\n• 每份契約及實際情況不同；若持續不改善、造成嚴重問題，仍可能面臨警告、解除契約或要求退租搬離。\n\n【哪些情況風險特別高？】\n• 契約者本人已經搬走，整間房交給另一個人使用。\n• 向實際入住者收取費用，形成未經同意的轉租或又貸。\n• 申請時故意使用假資料、假身分或隱瞞真正契約者。\n• 實際入住人數遠高於契約與房屋可容納人數。\n\n【住民登錄、租約與在留資格是三件事】\n• 外國人仍須依法把真正居住的地址登記在住民票與在留卡上。\n• 政府的地址登錄，不代表管理公司已完成同居人登記；兩者是不同制度。\n• 未向管理公司申報同居人，不等於地址不能依法登錄，也不等於簽證會因此自動取消。\n\nLinus 會依客人的實際條件說明朋友合租的困難、可申請房源數量，以及一人契約後共同生活可能產生的風險，讓客人自行評估最適合的方式。"
  },
  {
    id: "q7",
    category: "screening",
    question: "在日緊急聯絡人一定要日本籍嗎？找不到怎麼辦？",
    summary: "不強求日籍，只要是在日合法居住且能以日語溝通者即可；僅作為緊急連絡對象，無擔保責任。",
    answer: "大部分的管理公司不強求緊急聯絡人一定是日本國籍，只要是「在日本境內且能用日語溝通」的合法居住者（如持有在留卡、永住者）即可。建議在找房前先詢問日本當地的親朋好友。緊急聯絡人只是緊急狀況時的通知對象，不需要負擔任何債務清償責任。如果真的找不到，可懇請仲介公司協助提供諮詢。"
  },
  {
    id: "q8",
    category: "screening",
    question: "提出租屋申請後可以取消嗎？",
    summary: "正式簽約前取消無違約金，但審查通過後取消會在保證公司留下紀錄，恐影響未來租屋信用。",
    answer: "在尚未正式簽約前取消，原則上是不會產生法律費用或違約金的。但審查通過後，建議盡量避免取消申請。\n\n因為這除了會給房東、管理公司和仲介帶來困擾外，最重要的是可能會影響您未來的信用紀錄。特別是專門服務外國人的保證公司（例如 GTN 等），會留下取消紀錄，可能影響您之後在日租屋的審查難度。若因突發狀況需要取消，請第一時間與 Linus 聯繫，我們會協助向管理公司溝通說明，妥善處理以維護您的個人信用。"
  },
  {
    id: "q9",
    category: "screening",
    question: "可以只租半年 or 一年嗎？",
    summary: "主流為兩年約，未滿一年提前解約多有 1 個月違約金，且初期費用無法按比例退還，短租成本極高。",
    answer: "日本的租屋契約大部分都是兩年契約（普通借家 or 定期借家），如果不滿一年通常有違約金一個月。如果可以接受違約金的話當然可以短租，但您仍需要繳交完整的初期費用（禮金、換鑰匙費、仲介費等不會按比例退還），因此短租的實際成本攤下來相當高，整體費用效益較低。"
  },
  {
    id: "q10",
    category: "screening",
    question: "有日籍保證人，可以不要使用保證公司嗎？",
    summary: "絕大多數物件將保證公司列為強制簽約條件，連帶保證人多僅能作為備用緊急聯絡人。",
    answer: "多數情況下仍然必須使用保證公司。現在日本租屋市場的趨勢是將保證公司列為標準簽約條件，用以簡化管理流程並確保租金保障。\n\n即使您能提供條件非常優渥的日籍連帶保證人，管理公司通常也只會將其列為「備用緊急聯絡人」或要求「保證公司 + 連帶保證人」雙重擔保，而極少能直接免除保證公司的費用。具體方案在申請前，Linus 會為您確認該物件的募集條件。"
  },
  {
    id: "q11",
    category: "screening",
    question: "可以同時找很多仲介幫忙找房，等看到喜歡的物件再選和哪個仲介合作嗎？",
    summary: "不建議多方重複送件，日本房源連網高度重疊，重複申請會被系統判定惡意申請而直接遭到拒絕。",
    answer: "在海外找房想要多方比較是很自然的想法，不過日本實務上，不建議同時找多家仲介進行申請。\n\n1. 房源高度重疊：日本仲介所使用的資料庫（如 REINS 等）大多是全國連網的，只要物件公開，大家看到的都是相同的房源，換仲介並不會看到更多隱藏好房。\n2. 避免重複申請：若多個仲介同時為您向同一間管理公司送件，會被系統判定為惡意重複申請，甚至可能直接遭到拒絕受理。\n3. 尊重服務付出：仲介在簽約前的篩選、聯絡與帶看皆為無償服務，建議您可以先比較各仲介的回覆速度、費用透明度及外國人審查經驗，選擇一位最信任的房仲（例如 Linus ❀）作為主要窗口。若決定更換窗口，也請禮貌告知，以維持良好的申請信用。"
  },
  {
    id: "q12",
    category: "visa",
    question: "還沒拿到在留資格認定證明書 (COE) 或打工度假／J-Find 簽證，能租屋嗎？",
    summary: "正式簽證核發前無法審查長租；建議先以 Sharehouse、月租套房或合法民宿做過渡。",
    answer: "難度非常高，選項會非常受限。因為在留資格核發前，管理公司無法確認您是否能順利取得簽證，因此大多不予受理長期租屋審查。\n\n如果您正處於等待 COE 的過渡期，較實用的建議是：\n1. 先選擇免繁複審查的 Sharehouse、短期月租公寓（Monthly Mansion）或合法民宿過渡。\n2. 等正式取得在留資格或簽證後，再開始尋找一般的長租公寓。這樣選擇範圍會大幅增加，通過審查的機率也較高。"
  },
  {
    id: "q13",
    category: "visa",
    question: "為什麼持「打工度假／J-Find 簽證」能租的物件比較少？",
    summary: "打工度假與 J-Find 被視為收入與租期較不穩定，通常需提供 12～15 個月房租的海外銀行餘額證明來補強。",
    answer: "在房東與管理公司眼中，打工度假簽證（以及同樣以在日求職為主的 J-Find 未來創造人才簽證）屬於「收入與租期都不穩定」的類型。因為多數持有人入境才找工作，且停留期較短（打工度假 1 年、J-Find 最長 2 年），因此被認為違約風險較高。審查時，管理公司通常會高度依賴「海外的銀行個人餘額證明」（建議提供至少等值 12 至 15 個月房租的餘額證明）來評估償付能力。資料越充足，能租的物件範圍就越大。準備方式請參考下方「財力證明（銀行餘額證明）要怎麼準備」的說明。"
  },
  {
    id: "q13b",
    category: "screening",
    question: "財力證明（銀行餘額證明）要怎麼準備？需要英文版嗎？",
    summary: "大部分管理公司可接受網銀截圖或原文存摺影本，重點在於清楚辨識姓名、日期、幣別與餘額。",
    answer: "財力證明主要用於管理公司明確要求，或申請人尚未在日本穩定就業、屬於打工度假、J-Find 或海外審查等情況。已持工作簽證並有工作的申請人，通常先準備在職、雇用及收入資料，再依物件要求補充財力證明。\n\n【準備前先確認】\n• 請先由仲介向管理公司確認是否需要財力證明。\n• 確認可接受銀行正式餘額證明、網路銀行畫面、存摺影本或其他格式。\n• 確認是否指定開立日期、帳戶本人姓名、幣別或存款金額。\n\n【語言與金額】\n• 是否需要英文版依管理公司規定；許多案件可先提交能清楚辨識姓名、銀行、日期、幣別與餘額的原文資料。\n• 打工度假或尚未就業者，管理公司可能以可負擔數個月至一年以上房租的存款作為審查參考，實際金額仍依物件與保證公司要求。\n\n送件前先確認格式，可避免提供了資料卻因姓名、日期或畫面資訊不完整而需要重新補件。"
  },
  {
    id: "q14",
    category: "visa",
    question: "只有觀光簽證可以租屋嗎？",
    summary: "觀光簽證無法辦理住民登錄且無法通過保證公司審查，僅能選擇月租套房（Monthly）或合法民宿。",
    answer: "一般的兩年期長租公寓基本上是不可能的。因為短期停留（觀光簽證）無法辦理住民登錄，且保證公司通常無法提供擔保。\n\n如果您只有觀光簽證，建議考慮以下合法替代管道：\n1. 短租公寓／月租套房（如 Monthly Mansion）。\n2. 服務式住宅或合法民宿（如 Airbnb）。\n3. 尋找少數由華人房東直租、不需保證公司審查的短租或分租屋間。Linus 也可以根據您的需求提供相應建議！"
  },
  {
    id: "q15",
    category: "visa",
    question: "海外審查已匯款且入住日期已開始，人還沒入境日本可以嗎？",
    summary: "可以，起租日即開始計費，需先獲管理公司同意延後取鑰，入境當天至仲介處完成領鑰與簽署。",
    answer: "可以的，實際入住日晚於起租日（契約開始日）非常常見，但有以下重點需要特別注意與配合：\n\n1. 事先取得同意：起租日即為計租起點，雖然晚入境，但需依約支付租金，且須先獲得管理公司對於延後取鑰與入住的同意。\n2. 簽約與鑰匙交付：協助提前確認契約種類（如線上電子簽約或入境後補簽紙本契約書）。一般鑰匙會由仲介保管，入境當天請先到仲介公司完成手續並領取鑰匙。\n3. 初期租金支付：因尚未辦妥日本銀行帳戶自動扣繳，首幾個月的房租可能需要手動匯款或持超商帳單進行繳費，取得手機號碼與帳戶後，建議儘速申辦自動轉帳扣款。"
  },
  {
    id: "q16",
    category: "living",
    question: "日本租屋有附家具家電嗎？空房該怎麼辦？",
    summary: "日本以空房出租為主流，建議可利用家電租借服務按月租用，或購買中古店家包辦運送安裝的家電。",
    answer: "與台灣不同，日本租屋市場「空房是主流」。大部分物件在交屋時是不提供任何家具與家電的（日本人偏好全新物品）。附帶家具家電的物件極少，且租金通常會貴 2 成左右。\n\n空房的解決方式有兩種：\n1. 家電家具租借服務：網路上有許多針對留學生與外國人的租借方案，按月計費，期滿會有人回收。\n2. 二手商店（Recycle Shop）：日本二手家具家電品質通常極好，許多店家還提供免費運送與安裝。有需要也可以聯繫 Linus 推薦誠信的中古商合作。"
  },
  {
    id: "q17",
    category: "living",
    question: "仲介可以幫我免費開通水電、瓦斯和網路嗎？",
    summary: "可以，Linus 可免費協助預約公營水電瓦斯；開通瓦斯時承租人（或授權代為開門者）必須到場配合點火測試。",
    answer: "可以。Linus 可協助確認物件的供應條件，並預約公營水電瓦斯；實際供應公司仍依物件所在地與設備而定。\n\n【水電瓦斯申請】\n• 可協助預約東京電力、東京瓦斯與東京都水道局等公營服務。\n• 若尚未取得日本手機號碼，預約時可暫時使用 Linus 的電話；取得自己的日本號碼後，需再向各供應公司更新聯絡資料。\n\n【瓦斯開栓立會】\n• 無論是都市瓦斯或 LP 瓦斯，開通當天都需要由專人到府進行開栓作業。\n• 預約時段通常為 9:00～12:00、13:00～15:00 或 15:00～17:00，承租人或可代為開門者須在所選時段內留在家中等候。\n• 若是 LP 瓦斯，現場通常還需準備約 1 萬日圓押金及印章，以便繳交押金並簽訂契約；若委託他人代為開門，需預先與瓦斯公司確認授權與付款方式。\n\n【網路申請】\n• Linus 可協助確認建物既有線路，也可以介紹合作電信業者協助申辦家用網路，目前可諮詢 SoftBank 光方案。\n• 是否能使用集合住宅方案、是否需要到府施工，以及月費、工事費與優惠內容，須由合作業者依物件地址及建物線路確認。\n• 本人確認、付款設定及施工時間確認，仍需由承租人配合完成。"
  },
  {
    id: "q18",
    category: "living",
    question: "租屋處沒有免費網路怎麼辦？",
    summary: "可請 Linus 協助申請 SoftBank 光等家用光纖方案；拉線與施工需提早確認並取得管理公司同意。",
    answer: "先向建物管理公司確認大樓現有的光纖、CATV 或其他網路線路，以及房間內是否已完成配線。圖紙寫有「網路對應」通常只代表大樓可申辦，不等於房間已開通；「免費網路」才通常表示物件提供可使用的方案，但速度、設備與啟用方式仍需確認。\n\n沒有免費網路時可選擇：\n1. 由 Linus 介紹合作電信業者，協助確認並申辦 SoftBank 光；實際方案、月費、工事費優惠及可否施工，須依物件地址和建物線路確認。\n2. 申辦建物既有線路的集合住宅方案。\n3. 查詢大樓是否與 J:COM 等業者合作，確認是否有免費或住戶優惠方案。\n4. 在正式網路啟用前，先使用行動 Wi-Fi 或手機分享過渡。\n\n若指定尚未導入的業者，可能需要另外拉線或到府施工。任何打孔、固定設備或外牆拉線工程，都應事先取得管理公司或房東同意。從申請到正式啟用通常需要等待，搬家旺季更容易排隊，建議提早確認。"
  },
  {
    id: "q19",
    category: "living",
    question: "在日本準備解約退租時，有哪些需要注意的事項？",
    summary: "須提前 1～2 個月書面提出解約，搬空清潔並拍照備份，並主動辦理公用事業解約與退租屋況點交（退去立會）。",
    answer: "退租時有四大重點需要注意：\n\n1. 依約提前申請解約：必須依照契約規定的期限（通常為 1 或 2 個月前）書面或透過官方系統提交解約申請，口頭告知無效，且務必留存受理記錄。\n2. 完成清掃與拍照留存：搬空後請對全室、設備及鑰匙拍照備份。雖然自然耗損不需負責，但若抽菸焦痕、廚房嚴重油污或浴室水垢未清理，可能會被加收清潔費。搬空後會進行「退租屋況點交（退去立會）」，若有扣押金，記得索取明細。\n3. 申辦公用事業解約：主動提前辦理水、電、瓦斯、網路的解約，並辦理郵政信件轉寄。部分公寓的瓦斯關栓也需要專人到場立會開門。\n4. 火災保險退費：火災保險應另行致電保險公司辦理解約，通常可依剩餘天數比例退還部分保費。"
  },
  {
    id: "q20",
    category: "living",
    question: "入住時為什麼一定要拍照？要拍哪些地方？",
    summary: "屋況照片是退租時區分「既有損傷」與「租期新增損壞」的核心憑證，需保留原始日期並按時提交。",
    answer: "入住屋況紀錄能區分原有損傷與租期內新增損傷。建議拍攝牆面、地板、門窗、廚衛、冷氣、家電、排水、發霉或異味來源及所有既有刮痕；照片需能辨識位置並保留原始日期。應在管理公司指定期限內，連同屋況確認表以可留存紀錄的方式提交。"
  },
  {
    id: "q21",
    category: "living",
    question: "正常耗損和租客需要負擔的損壞怎麼區分？",
    summary: "自然日照與設備老化由房東承擔；煙焦痕、未清理的嚴重油污/水垢與寵物抓傷由租客負擔。",
    answer: "一般而言，日照造成的壁紙變色、家具正常放置痕跡與設備自然老化，屬於時間經過或通常使用造成的損耗；抽菸焦痕、未妥善清理造成的嚴重油污水垢、寵物抓傷或疏忽造成的破損，較可能由租客負擔。實際仍須依損傷原因、使用年限、契約特約及國土交通省原狀回復指引判斷。"
  },
  {
    id: "q22",
    category: "living",
    question: "看房時除了租金和格局，還要確認什麼？",
    summary: "需確認採光噪音、手機訊號、網路配線、垃圾場規範，以及合約中關於禁菸、寵物與解約的特約條款。",
    answer: "建議確認採光與噪音、手機訊號、網路線路、垃圾規則、收納與家具尺寸、冷氣年份、插座位置、垃圾場位置等。簽約前另應閱讀禁菸、寵物、樂器、同住人、轉租、短期解約及退租費用條款。"
  },
  {
    id: "q23",
    category: "living",
    question: "水電、瓦斯開通後要怎麼繳費？可以使用信用卡或自動扣款嗎？",
    summary: "初期可持便利商店單據繳費，收到第一期帳單後可變更為日本銀行帳戶自動扣款或信用卡支付。",
    answer: "剛開通時，水、電與瓦斯通常會先將帳單或繳費單寄到租屋地址，可持單至便利商店付款。\n\n【帳單與繳費方式】\n• 收到契約編號或第一期帳單後，可依供應公司的官網、申請表或客服指示，改成日本銀行帳戶自動扣款或信用卡付款。\n• 房租的自動扣款不包含水電瓦斯費，各項付款方式仍需另外設定。\n\n【電力＋瓦斯合併帳單】\n• Linus 協助開通的電力與瓦斯，通常會選擇同一家公司的組合方案。\n• 例如東京電力的「電力＋瓦斯」方案，或東京瓦斯的「電力＋瓦斯」方案，電力與瓦斯帳單通常會合併計費。\n• 水費則由水道局另行計費與寄送帳單。\n\n【聯絡資料與逾期處理】\n• 若開通時暫用 Linus 的電話號碼，取得自己的日本號碼後，請先更新聯絡資料，再辦理付款方式變更。\n• 帳單尚未收到或已超過繳費期限時，應直接聯絡帳單上記載的供應公司確認補繳方式，避免服務被停止。"
  },
  {
    id: "q24",
    category: "living",
    question: "每月房租怎麼繳？銀行帳戶還沒綁定完成怎麼辦？",
    summary: "房租多由保證公司自動扣款；若尚未綁定完成，應依通知改以銀行轉帳或超商單據按時繳納。",
    answer: "多數使用保證公司的租賃契約，會從指定的日本銀行或郵局帳戶自動扣除房租。\n\n【通常一併扣除的費用】\n• 租金與共益費。\n• 契約約定的其他月額費用。\n• 扣款手續費通常由承租人負擔。\n\n【帳戶尚未綁定完成】\n• 第一期或第二期租金可能改用銀行匯款、便利商店繳費單或保證公司指定方式支付。\n• 請依管理公司或保證公司寄送的通知辦理，不要自行匯到初期費用帳戶。\n• 尚未開始自動扣款不代表不必繳費。\n\n【完成設定後】\n• 確認首次扣款日、扣款金額及帳戶餘額。\n• 若扣款失敗，可能另產生催繳或再次扣款費用。"
  },
  {
    id: "q25",
    category: "living",
    question: "瓦斯開栓或退租關栓時，一定要有人在家嗎？",
    summary: "入住開栓需到場檢測一律要人在場；退租關栓若瓦斯表位於戶外則無需人在場。",
    answer: "【入住開栓（需要立會）】\n• 瓦斯開始使用時，工作人員必須進入室內進行設備安全檢測與點火確認。\n• 無論都市瓦斯或 LP 瓦斯，入住開栓「一律需要人在場」（承租人或可代為開門者須在預約時段內陪伴）。\n\n【退租關栓（視瓦斯表位置而定）】\n• 若瓦斯表位於戶外或無門禁走廊，工作人員可自行前往關閉，則不需人在場。\n• 若瓦斯表在室內或大樓設有 Auto-lock 門禁無法進入，則仍需有人在場協助開門。\n\n【搬家前提醒】\n• 應分別向水、電、瓦斯供應公司申請停止服務並確認最後一期帳單。\n• 只向管理公司提出退租，不代表公用服務已完成解約。"
  },
  {
    id: "q26",
    category: "screening",
    question: "護照、COE、雇用契約或入學資料的姓名拼音不同，會影響租屋審查嗎？",
    summary: "姓名拼音或順序不一致會拖延審查，送件前應先確認一致性，無法更正時須預先備妥同一人說明文件。",
    answer: "有可能。管理公司與保證公司會用護照姓名核對在留資格、工作或入學資料及申請書；若英文拼音、姓名順序或中間名不一致，可能被要求補件或說明，嚴重時會拖延審查。\n\n送件前應逐一確認護照、COE／簽證、在留卡、雇用契約、內定通知書、入學許可書及財力資料上的姓名。若文件由學校或公司製作且無法立即更正，請先準備由發行單位出具的更正文件或同一人說明，並在申請前讓仲介向管理公司確認可接受的格式。不要自行修改正式文件。"
  },
  {
    id: "q27",
    category: "screening",
    question: "抵達日本後才看房，需要先預留多久的臨時住宿？",
    summary: "從看房、審查、簽約到交鑰匙約需時間，建議抵日後才找房者至少預留兩週臨時住宿緩衝。",
    answer: "建議不要把抵達日直接當成正式租屋入住日。從看房、提出申請、審查、契約、付款到交鑰匙都需要時間；空屋還可能安排清掃或設備確認。若抵達日本後才開始看房，實務上建議至少預留約兩週的飯店、合法民宿、Sharehouse 或月租住宅作為緩衝，旺季或需要補件時可能更久。\n\n臨時住宿應選擇可依法居住並能配合自身行程的方案。預留兩週只是規劃基準，不是保證一定能在期限內租到房。"
  },
  {
    id: "q28",
    category: "screening",
    question: "海外審查時，應該先訂機票還是先確定租屋入住日？",
    summary: "建議先確定物件可申請的起租日與交鑰匙安排後再訂機票，避免起租日無法配合而空付租金。",
    answer: "若行程仍可調整，建議先確認可申請的物件、預計契約開始日與交鑰匙方式，再安排機票。日本租屋的起租日通常不能為配合已購買的機票而任意延後；先訂死行程，可能出現起租後尚未入境而空付租金，或已抵達但房屋尚未能入住、必須另住臨時住宿的情況。\n\n若機票已購買，申請前就應把入境日告知仲介，讓管理公司確認簽約、付款、取鑰匙及實際入住安排。機票日期不代表管理公司一定接受相同的起租日。"
  },
  {
    id: "q29",
    category: "living",
    question: "退租前火災保險要怎麼處理？租期內發生過損壞怎麼辦？",
    summary: "退租須另致電保險公司解約退餘額；租期內事故應即時報備留存憑證，勿等到退租才申請理賠。",
    answer: "租屋解約不會自動終止火災保險，應依保單或保險公司指示另行辦理解約；若保險期間尚未屆滿，是否退還部分保費及計算方式依保單而定。\n\n若租期內曾發生漏水、失火、意外造成設備或第三人財物損害等事故，應儘快通知管理公司與保險公司，依指示保存照片、事故經過、修繕估價及報案資料。是否承保由事故原因、發生時間與保單條款判斷，不能等到退租後才假設一定可以理賠，也不要為了申請理賠而誇大或補造事故。已有未結案件時，先向保險公司確認後續程序，再辦理解約。"
  },
  {
    id: "q30",
    category: "screening",
    question: "日本租屋養寵物需要提交哪些申請資料？",
    summary: "需提交寵物申請書（品種/體重）、近照、狂犬病與混合疫苗證明、去勢結紮證明及晶片登記影本。",
    answer: "在申請或簽署「可養寵物（ペット可／相談）」物件時，管理公司與房東通常會要求提交以下寵物審查資料：\n\n1. 寵物基本資料申請書（飼育届）：記載品種、毛色、年齡/生日、體重 (kg)、體長與肩高，以及是否已完成去勢/絕育手術。\n2. 寵物全身近照：需提供近 1～2 個月內清晰的彩色全身照（確認種類與實際體型，部分管理公司甚至會要求附尺規對照）。\n3. 預防針與疫苗證明：\n• 狗狗：狂犬病預防注射證明（狂犬病予防注射済証，法律強制要求）＋ 混合疫苗證明（混合ワクチン）。\n• 貓咪：貓咪混合疫苗證明（三合一以上）。\n4. 去勢／絕育手術證明書：貓咪特別常見（防止發情期夜間叫聲、噴尿標記與破壞壁紙，多數物件強制要求結紮）。\n5. 寵物晶片登記證明：配合環境省《犬貓晶片登記制度》，越來越多物件要求提供晶片號碼影本。\n6. 寵物飼育誓約書：簽署遵守大樓公約（公共區域需抱著不可落地、做好防噪衛生、退租時負擔寵物造成的損害修復費用）。\n\n各管理公司的詳細規定可能略有不同，建議在送件前先透過仲介確認物件的具體資料清單。"
  },
  {
    id: "q31",
    category: "living",
    question: "目前還沒養寵物，可以先租「可養寵物」的公寓，等日後要養時再提出申請嗎？",
    summary: "可以，但絕不能擅自飼養；日後要養時須向管理公司提出補申請並補繳 1 個月寵物追加押金。",
    answer: "可以，但必須特別注意「不能擅自直接飼養」，且建議在簽約前就先向房東或管理公司報備未來有養寵物的計畫。\n\n【關鍵注意事項與流程】\n1. 事先報備與後續補申請：即使入住的是「ペット可」物件，契約成立時若填寫「無寵物」，日後想飼養時必須主動向管理公司提出「寵物飼育補申請」，並補交寵物照片、疫苗證明等審查資料。未經同意擅自飼養屬於重大違約行為，可能面臨罰款或要求解約退租。\n2. 補繳寵物追加押金（敷金積增）：自開始飼養寵物的當月起，通常需要依約補繳 1 個月（或約定金額）的寵物追加押金。有些物件的月租金或管理費也可能依特約略有調整。\n3. 種類與數量限制：物件雖然「可養寵物」，但通常有嚴格的規約限制（例如：僅限 1 隻小型犬或貓）。若您日後打算飼養中型犬以上或多隻寵物，即使是寵物可物件也可能無法通過審查，因此尋找物件時務必先確認規約上限。"
  }
];

const rentQAOrder = [
  // 初期費用與付款
  "q1", "q2", "q3", "q3b", "q24",
  // 找房、看房與申請
  "q11", "q4", "q22", "q8", "q9", "q30",
  // 簽證、審查與入住資格
  "q12", "q13", "q13b", "q14", "q26", "q5", "q6", "q7", "q10", "q28", "q27", "q15",
  // 入住準備與生活服務
  "q16", "q17", "q25", "q23", "q18", "q20", "q31",
  // 屋況責任與退租
  "q21", "q29", "q19"
];

const rentQAOrderIndex = new Map(rentQAOrder.map((id, index) => [id, index]));
export const otherQA = [...rentQAItems].sort(
  (a, b) => (rentQAOrderIndex.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rentQAOrderIndex.get(b.id) ?? Number.MAX_SAFE_INTEGER)
);

export const linusContact = {
  name: "Linus Chang (張先生)",
  title: "株式會社世嘉 Seika 營業係長",
  lineId: "linus0922",
  wechatId: "linus352410",
  threads: "https://www.threads.com/@linus3524",
  facebook: "https://www.facebook.com/r352410/",
  portfolio: "https://www.google.com",
  email: "r352410@gmail.com",
  companyName: "株式会社世嘉 Seika",
  licenseNo: "東京都知事免許（１）第１１１９４０号",
  postalCode: "101-0031",
  address: "〒101-0031 東京都千代田區東神田 ２−６−２ タカラビル ９ 階",
  workingHours: "10:30～18:00",
  closedDays: "水曜日・日曜日",
  phone: "090-7222-5965",
  companyPhone: "03-5829-5881",
  fax: "03-5829-5882",
  memberships: [
    "（公社）東京都宅地建物取引業協会会員",
    "（公社）首都圏不動産公正取引協議会加盟"
  ],
  guaranteeAssociation: "（公社）全国宅地建物取引業保証協会",
  stations: [
    "JR山手線／秋葉原駅 徒歩11分",
    "JR山手線／神田駅 徒歩約13分",
    "JR総武本線／馬喰町駅 徒歩6分",
    "JR総武本線／浅草橋駅 徒歩7分",
    "都営新宿線／岩本町駅 徒歩6分",
    "都営浅草線／東日本橋駅 徒歩8分",
    "東京メトロ日比谷線／小伝馬町駅 徒歩9分"
  ]
};
