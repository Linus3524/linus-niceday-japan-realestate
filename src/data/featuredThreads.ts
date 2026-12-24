// LINUS Threads 文章分類
// 分類與貼文順序依照 Linus 提供的清單維護；網址僅保留永久連結，移除分享追蹤參數。

export interface FeaturedThread {
  url: string;
  theme?: "light" | "dark";
  keywords?: string[];
}

export interface ThreadCategory {
  label: string;
  threads: FeaturedThread[];
}

// 這兩個分類名同時是「情境曝光規則」的依據（見 threadSearch.ts 的 isContextMatch）：
// 買房情境只撈得到這兩類，其餘一律視為租屋。改名時改這裡即可，不要另外寫死字串。
export const BUY_CATEGORY_LABEL = "日本買房";
export const CROSS_CATEGORY_LABEL = "Linus 知識系列";

export const threadCategories: ThreadCategory[] = [
  {
    label: CROSS_CATEGORY_LABEL,
    threads: [
      { url: "https://www.threads.com/@linus3524/post/DMwXuccSd40" },
      { url: "https://www.threads.com/@linus3524/post/DOxJh3zkq2V" },
      { url: "https://www.threads.com/@linus3524/post/DP0yW9REpWJ" },
      { url: "https://www.threads.com/@linus3524/post/DQUgTZpkj74" },
      { url: "https://www.threads.com/@linus3524/post/DRNI70GEip4" },
      { url: "https://www.threads.com/@linus3524/post/DTU4R1lkgy1" },
      { url: "https://www.threads.com/@linus3524/post/DVGCxEhEtt5" },
      { url: "https://www.threads.com/@linus3524/post/DWGh7Fyk6ag" },
      { url: "https://www.threads.com/@linus3524/post/DW09dktEx81" },
      { url: "https://www.threads.com/@linus3524/post/DXRInxEk55A" },
      { url: "https://www.threads.com/@linus3524/post/DYwX2kyk97_" },
      { url: "https://www.threads.com/@linus3524/post/DZt6_hKEymN" },
      { url: "https://www.threads.com/@linus3524/post/DaJ5NIDkww9" },
      {
        url: "https://www.threads.com/@linus3524/post/DdqnAJrk31t",
        keywords: [
          "木造",
          "木造迷思",
          "木造公寓",
          "W造",
          "木構造",
          "建物構造",
          "建築結構",
          "隔音",
          "防火",
          "不耐用"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/Ded3bL6E19G",
        keywords: [
          "墓園",
          "墓地",
          "寺院",
          "納骨堂",
          "城市觀察"
        ]
      },
    ],
  },
  {
    label: "申請流程圖解",
    threads: [
      { url: "https://www.threads.com/@linus3524/post/DHG4OI9yVw5" },
      { url: "https://www.threads.com/@linus3524/post/DKYkqrQyLcL" },
      { url: "https://www.threads.com/@linus3524/post/DLrGoG_SzVO" },
    ],
  },
  {
    label: "東京租金行情",
    threads: [
      { url: "https://www.threads.com/@linus3524/post/C7bnBQnvAzp" },
      { url: "https://www.threads.com/@linus3524/post/C7bpZlyvbnO" },
      { url: "https://www.threads.com/@linus3524/post/C7bsZDWvqi2" },
      { url: "https://www.threads.com/@linus3524/post/C71et8bvjxe" },
      { url: "https://www.threads.com/@linus3524/post/C8g5z8mv6gT" },
      { url: "https://www.threads.com/@linus3524/post/C97bNhJzvhO" },
      { url: "https://www.threads.com/@linus3524/post/C-w6FjuzCOc" },
      { url: "https://www.threads.com/@linus3524/post/C_vZ9-AveQs" },
      { url: "https://www.threads.com/@linus3524/post/DEozQGBTP4E" },
      { url: "https://www.threads.com/@linus3524/post/DFC34p4zNId" },
      { url: "https://www.threads.com/@linus3524/post/DFNOWSzTnYg" },
      { url: "https://www.threads.com/@linus3524/post/DWVdbguk44F" },
      {
        url: "https://www.threads.com/@linus3524/post/DeJS224kaIX",
        keywords: [
          "東京新築",
          "新築租屋",
          "2LDK",
          "格局縮水",
          "面積縮水",
          "小坪數兩房",
          "冰箱尺寸",
          "雙薪家庭",
          "都心租金",
          "屋齡取捨",
          "淺築"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DhJ_oTUiruy",
        keywords: [
          "旺季",
          "三四月搬家",
          "提早準備資料",
          "被搶房",
          "8萬預算"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DfbeVCrmTPD",
        keywords: [
          "房價",
          "投報率",
          "表面利回り",
          "房東收益",
          "換房東"
        ]
      },
    ],
  },
  {
    label: "寶藏車站",
    threads: [
      { url: "https://www.threads.com/@linus3524/post/DF44HWSSBGE" },
      { url: "https://www.threads.com/@linus3524/post/DF7pdh0SYGR" },
      { url: "https://www.threads.com/@linus3524/post/DGASNBLy7Xu" },
      { url: "https://www.threads.com/@linus3524/post/DGUty9wyfwm" },
      { url: "https://www.threads.com/@linus3524/post/DTuikgVkt8U" },
      {
        url: "https://www.threads.com/@linus3524/post/DdLh2qyk9aN",
        keywords: [
          "寶藏車站",
          "辻堂",
          "つじどう",
          "藤澤市",
          "藤澤",
          "神奈川",
          "湘南",
          "湘南海岸",
          "辻堂海浜公園",
          "テラスモール湘南",
          "海邊生活",
          "江之島",
          "鎌倉"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DfOeTBSk1U3",
        keywords: [
          "寶藏車站",
          "設計住宅",
          "設計師公寓",
          "清水模",
          "中延",
          "東高円寺",
          "東高圓寺",
          "武蔵小山",
          "武藏小山",
          "品川區",
          "杉並區"
        ]
      },
    ],
  },
  {
    label: "租屋潛規則",
    threads: [
      { url: "https://www.threads.com/@linus3524/post/C6T8Ra6vI3b" },
      { url: "https://www.threads.com/@linus3524/post/C6VhduEOnaa" },
      { url: "https://www.threads.com/@linus3524/post/C6P-oE4Pimc" },
      { url: "https://www.threads.com/@linus3524/post/C8D8aOgvNlx" },
      { url: "https://www.threads.com/@linus3524/post/C8JKO4SvPcB" },
      { url: "https://www.threads.com/@linus3524/post/C8pMuGMPWZ1" },
      { url: "https://www.threads.com/@linus3524/post/C9v5BrPTP-f" },
      { url: "https://www.threads.com/@linus3524/post/C981PBZzGvE" },
      { url: "https://www.threads.com/@linus3524/post/C_RuLyOTn3M" },
      { url: "https://www.threads.com/@linus3524/post/DHxJwStynj7" },
      { url: "https://www.threads.com/@linus3524/post/DO5bWnjkg7X" },
      { url: "https://www.threads.com/@linus3524/post/DSUd9NVEj_-" },
      { url: "https://www.threads.com/@linus3524/post/DScQxQskoZp" },
      { url: "https://www.threads.com/@linus3524/post/DV0Sb5mk42D" },
      { url: "https://www.threads.com/@linus3524/post/DWDufWpk4Vl" },
      { url: "https://www.threads.com/@linus3524/post/DZCj-s5EzU6" },
      { url: "https://www.threads.com/@linus3524/post/DZCsK8TE8JS" },
      { url: "https://www.threads.com/@linus3524/post/DaR-TnYk_lu" },
      { url: "https://www.threads.com/@linus3524/post/DaVEYlVE1qp" },
      { url: "https://www.threads.com/@linus3524/post/Dcz1JlXAWOX" },
      {
        url: "https://www.threads.com/@linus3524/post/DdBP-eek-ds",
        keywords: [
          "租屋文化",
          "立ち退き",
          "立退料",
          "逼退",
          "退去要求",
          "退去費用",
          "房東換人",
          "オーナーチェンジ",
          "普通借家契約",
          "定期借家契約",
          "借地借家法",
          "租金調漲",
          "賃料増額",
          "契約條件變更",
          "敷金全額退還",
          "原狀回復免除",
          "法律諮詢"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DeI0bg6kcPY",
        keywords: [
          "日本仲介",
          "房東住樓上",
          "惡房東",
          "訂金不退",
          "簽約前取消",
          "預約金",
          "取消退款",
          "生活規則",
          "提前解約",
          "宅建法"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DeHLzwKEzxE",
        keywords: [
          "外國籍條件",
          "外國人租屋",
          "日本企業",
          "代表取締役",
          "管理公司審查",
          "入居條件",
          "在日企業",
          "租客條件",
          "外國籍相談"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DhIEsNoipBu",
        keywords: [
          "高齢者",
          "高齡",
          "年齡限制",
          "孤獨死",
          "退休",
          "老後"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DetEiMIE5s7",
        keywords: [
          "レオパレス",
          "Leopalace",
          "レオネクスト",
          "レオパ"
        ]
      },
    ],
  },
  {
    label: "台日大不同",
    threads: [
      { url: "https://www.threads.com/@linus3524/post/C_hoZuVTW4G" },
      { url: "https://www.threads.com/@linus3524/post/C_mQriiTjHF" },
      { url: "https://www.threads.com/@linus3524/post/DDM-hCDTlMi" },
      { url: "https://www.threads.com/@linus3524/post/DEFAwpwzVFx" },
      { url: "https://www.threads.com/@linus3524/post/DFU8NLNzth0" },
      { url: "https://www.threads.com/@linus3524/post/DGYkdTdSM4D" },
      { url: "https://www.threads.com/@linus3524/post/DIQ5WIDySKl" },
      { url: "https://www.threads.com/@linus3524/post/DI3RtzDSM-d" },
      { url: "https://www.threads.com/@linus3524/post/DJ8c20qynYf" },
      { url: "https://www.threads.com/@linus3524/post/DLhKNliycEi" },
      { url: "https://www.threads.com/@linus3524/post/DL2kYj0yWOe" },
      { url: "https://www.threads.com/@linus3524/post/DNn6aNGS0DR" },
      { url: "https://www.threads.com/@linus3524/post/DN8d7bAEjav" },
      { url: "https://www.threads.com/@linus3524/post/DSR1VDDkjC1" },
      { url: "https://www.threads.com/@linus3524/post/DTrz3swEpPs" },
      { url: "https://www.threads.com/@linus3524/post/DUcrNhikpBh" },
      { url: "https://www.threads.com/@linus3524/post/DVqkRG6E4eo" },
      { url: "https://www.threads.com/@linus3524/post/DW6Y-n-ky51" },
      { url: "https://www.threads.com/@linus3524/post/DYd73ZcEa0h" },
      { url: "https://www.threads.com/@linus3524/post/DZB-BOuE5EN" },
      { url: "https://www.threads.com/@linus3524/post/Dac20-VExtv" },
      { url: "https://www.threads.com/@linus3524/post/DauNyUnk2z5" },
      {
        url: "https://www.threads.com/@linus3524/post/DegfiqoEy3A",
        keywords: [
          "台日大不同",
          "婚約者",
          "情侶申請",
          "情侶租房",
          "情侶入居",
          "申請身分",
          "契約者變更"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/Dee6K3qE3Ew",
        keywords: [
          "火葬場",
          "嫌惡設施",
          "斎場",
          "桐ヶ谷斎場",
          "不動前",
          "周邊環境"
        ]
      },
    ],
  },
  {
    label: "審查與申請",
    threads: [
      { url: "https://www.threads.com/@linus3524/post/C6SdDiFPDAs" },
      { url: "https://www.threads.com/@linus3524/post/C6vnRuWvCd1" },
      { url: "https://www.threads.com/@linus3524/post/C7Q39JiOlZh" },
      { url: "https://www.threads.com/@linus3524/post/C7q2j7BupuX" },
      { url: "https://www.threads.com/@linus3524/post/C-ccO2fTkf3" },
      { url: "https://www.threads.com/@linus3524/post/DTQHfS7EicD" },
      { url: "https://www.threads.com/@linus3524/post/DUkBCbOksVf" },
      { url: "https://www.threads.com/@linus3524/post/DZW8KoBk-YZ" },
      { url: "https://www.threads.com/@linus3524/post/DZ4HQmGE4SC" },
      {
        url: "https://www.threads.com/@linus3524/post/DcflRvNE6gd",
        keywords: [
          "租屋審查",
          "外國人審查",
          "外國人租屋",
          "東京租屋",
          "租屋預算",
          "條件取捨",
          "屋齡設備",
          "通勤距離",
          "車站距離",
          "新築",
          "低租金",
          "七八萬円"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DcjDF7jk_Fc",
        keywords: [
          "租屋審查",
          "同時申請",
          "重複申請",
          "多家仲介",
          "審查通過",
          "取消申請",
          "初期費用",
          "初期費用退款",
          "海外匯款",
          "退款",
          "管理公司",
          "保證公司",
          "募集資訊不符",
          "房仲誠信"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DfZAJ3nmbHy",
        keywords: [
          "申込書",
          "取消申請",
          "同時申請",
          "複數申請",
          "安易な申込"
        ]
      },
    ],
  },
  {
    label: "入住與退租",
    threads: [
      { url: "https://www.threads.com/@linus3524/post/DAC5lsMzfYy" },
      { url: "https://www.threads.com/@linus3524/post/DAF3hvRTKEA" },
      { url: "https://www.threads.com/@linus3524/post/DArxwa9zYeG" },
      { url: "https://www.threads.com/@linus3524/post/DArz_7szNeg" },
      { url: "https://www.threads.com/@linus3524/post/DCWdbZRTZWh" },
      { url: "https://www.threads.com/@linus3524/post/DDDr42uzend" },
      { url: "https://www.threads.com/@linus3524/post/DDbAi2pzsLd" },
      { url: "https://www.threads.com/@linus3524/post/DFktS04Ttg2" },
      { url: "https://www.threads.com/@linus3524/post/DGDWduZSpEm" },
      { url: "https://www.threads.com/@linus3524/post/DGP9d_hyVVU" },
      { url: "https://www.threads.com/@linus3524/post/DHAiFz6yLpc" },
      { url: "https://www.threads.com/@linus3524/post/DJJBdxjym4o" },
      { url: "https://www.threads.com/@linus3524/post/DLcBEMeOFwp" },
      { url: "https://www.threads.com/@linus3524/post/DLj01-nyFbR" },
      { url: "https://www.threads.com/@linus3524/post/DPSm8oOEiLz" },
      { url: "https://www.threads.com/@linus3524/post/DTuKzYqEuTS" },
      { url: "https://www.threads.com/@linus3524/post/DUXvU3ZEjYa" },
      { url: "https://www.threads.com/@linus3524/post/DU4bd-yEuHQ" },
      { url: "https://www.threads.com/@linus3524/post/DVfqKaXkzSa" },
      { url: "https://www.threads.com/@linus3524/post/DV_T53FE3qK" },
      { url: "https://www.threads.com/@linus3524/post/Dafi2AHEyfF" },
      { url: "https://www.threads.com/@linus3524/post/Dawytmfk4Ot" },
      {
        url: "https://www.threads.com/@linus3524/post/DfRiLgMk953",
        keywords: [
          "入住與退租",
          "漲租怎麼談",
          "管理公司通知漲租",
          "退房費用",
          "退房被收費",
          "退房不用付",
          "日文回信範本",
          "攻略指南",
          "租屋20頁攻略"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DgPEDAvE2dp",
        keywords: [
          "東京ポイント",
          "東京都點數",
          "個人番號卡",
          "マイナンバーカード",
          "區役所",
          "PayPay",
          "11000點"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/Dfb1yxbmd06",
        keywords: [
          "通信費漲價",
          "NURO",
          "SoftBank光",
          "auひかり"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/Den_UiME58M",
        keywords: [
          "換屋",
          "搬家時間",
          "租約到期",
          "年底搬家",
          "新舊重疊",
          "提早找房"
        ]
      },
    ],
  },
  {
    label: "打工度假",
    threads: [
      { url: "https://www.threads.com/@linus3524/post/C6yPC6avlLb" },
      { url: "https://www.threads.com/@linus3524/post/C7bvacLPaZ6" },
      { url: "https://www.threads.com/@linus3524/post/DTckzVCEsK9" },
      { url: "https://www.threads.com/@linus3524/post/DUDOmFhErWU" },
      { url: "https://www.threads.com/@linus3524/post/DUktauiEvnr" },
      { url: "https://www.threads.com/@linus3524/post/DaC_GzlkxfU" },
      {
        url: "https://www.threads.com/@linus3524/post/DbUvfzpE5IH",
        keywords: [
          "打工度假",
          "Working Holiday",
          "赴日前準備",
          "先找房再買機票",
          "海外審查",
          "入境日期",
          "入住日期",
          "機票時間",
          "落地入住"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DhUIvByiu-A",
        keywords: [
          "打工度假",
          "ワーホリ",
          "在留期間一年",
          "兩年契約",
          "空房很多"
        ]
      },
    ],
  },
  {
    label: BUY_CATEGORY_LABEL,
    threads: [
      { url: "https://www.threads.com/@linus3524/post/C6VMV8mvR6F" },
      { url: "https://www.threads.com/@linus3524/post/C93p-ZTzge9" },
      { url: "https://www.threads.com/@linus3524/post/C-AT1BWP2Di" },
      { url: "https://www.threads.com/@linus3524/post/DBBSQk-z-3w" },
      { url: "https://www.threads.com/@linus3524/post/DBkoecbTD9x" },
      { url: "https://www.threads.com/@linus3524/post/DBsKR0ITnxk" },
      { url: "https://www.threads.com/@linus3524/post/DBxq1eJT_Zu" },
      { url: "https://www.threads.com/@linus3524/post/DCWWRfqTpv8" },
      { url: "https://www.threads.com/@linus3524/post/DCZZBXzzIb9" },
      { url: "https://www.threads.com/@linus3524/post/DEGwdshTVtM" },
      { url: "https://www.threads.com/@linus3524/post/DEHS1gZTDDf" },
      { url: "https://www.threads.com/@linus3524/post/DEHditRzhrQ" },
      { url: "https://www.threads.com/@linus3524/post/DE71sO1znme" },
      { url: "https://www.threads.com/@linus3524/post/DGepjl-S1bu" },
      { url: "https://www.threads.com/@linus3524/post/DIa74CESmBY" },
      { url: "https://www.threads.com/@linus3524/post/DJcQxPbz6Cw" },
      { url: "https://www.threads.com/@linus3524/post/DKJH92RyUkB" },
      { url: "https://www.threads.com/@linus3524/post/DKqW9wVyGRo" },
      { url: "https://www.threads.com/@linus3524/post/DLPznIhyc4H" },
      { url: "https://www.threads.com/@linus3524/post/DL6r4qGysFK" },
      { url: "https://www.threads.com/@linus3524/post/DMILMV-yiAe" },
      { url: "https://www.threads.com/@linus3524/post/DMrzFaiStSy" },
      { url: "https://www.threads.com/@linus3524/post/DN0W_nI5JIx" },
      { url: "https://www.threads.com/@linus3524/post/DQRKTuVkiYx" },
      { url: "https://www.threads.com/@linus3524/post/DSjn0dWknJf" },
      { url: "https://www.threads.com/@linus3524/post/DUpxf86Ek5I" },
      { url: "https://www.threads.com/@linus3524/post/DU8EcPjkkj4" },
      { url: "https://www.threads.com/@linus3524/post/DZ2VD2sE2Ay" },
      { url: "https://www.threads.com/@linus3524/post/DaKY3lnE-NX" },
      { url: "https://www.threads.com/@linus3524/post/Da5ZFqrkyIZ" },
      { url: "https://www.threads.com/@linus3524/post/Da79czTE8H1" },
      {
        url: "https://www.threads.com/@linus3524/post/DeY0AVlkx2i",
        keywords: [
          "連棟住宅",
          "テラスハウス",
          "リムテラス",
          "透天厝",
          "一戶建",
          "中古公寓",
          "マンション",
          "大田區",
          "大森",
          "自住買房",
          "修繕分攤"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/De1Ese-jPhi",
        keywords: [
          "日本買房",
          "新橫濱",
          "新横浜",
          "車站步行",
          "站名陷阱",
          "新築",
          "中古新房",
          "新築折價",
          "買房選地點",
          "新幹線",
          "工業區"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DhFKpvREpBZ",
        keywords: [
          "房貸利率",
          "升息",
          "日銀升息",
          "住宅ローン",
          "新築公寓行情",
          "房市降溫"
        ]
      },
    ],
  },
  {
    label: "房仲日常",
    threads: [
      { url: "https://www.threads.com/@linus3524/post/C68g6rxP8-H" },
      { url: "https://www.threads.com/@linus3524/post/C7ON5H3O7CS" },
      { url: "https://www.threads.com/@linus3524/post/C7djHKFv3BI" },
      { url: "https://www.threads.com/@linus3524/post/C8O22OkvWa7" },
      { url: "https://www.threads.com/@linus3524/post/C8tdyA6Oqgb" },
      { url: "https://www.threads.com/@linus3524/post/C862Skuvjal" },
      { url: "https://www.threads.com/@linus3524/post/C9tcGNozgOh" },
      { url: "https://www.threads.com/@linus3524/post/C-6qsB2zPgn" },
      { url: "https://www.threads.com/@linus3524/post/DATRTeazF_G" },
      { url: "https://www.threads.com/@linus3524/post/DBnM_18zS4U" },
      { url: "https://www.threads.com/@linus3524/post/DC4ZchLTWdb" },
      { url: "https://www.threads.com/@linus3524/post/DFWcd6lTATk" },
      { url: "https://www.threads.com/@linus3524/post/DGcUXl_yAfg" },
      { url: "https://www.threads.com/@linus3524/post/DHkrXTvSlIF" },
      { url: "https://www.threads.com/@linus3524/post/DIK63t3SuMQ" },
      { url: "https://www.threads.com/@linus3524/post/DOiFEu4EvjZ" },
      { url: "https://www.threads.com/@linus3524/post/DQqdTXMklf-" },
      { url: "https://www.threads.com/@linus3524/post/DRRgn3PkiiQ" },
      { url: "https://www.threads.com/@linus3524/post/DUXEgGxknN3" },
      { url: "https://www.threads.com/@linus3524/post/DUrni63Ek7T" },
      { url: "https://www.threads.com/@linus3524/post/DXPEpkKk11-" },
      { url: "https://www.threads.com/@linus3524/post/DXgRQ81E6QW" },
      { url: "https://www.threads.com/@linus3524/post/DZmdPV7E0V2" },
      { url: "https://www.threads.com/@linus3524/post/DZugcCDk3UZ" },
      { url: "https://www.threads.com/@linus3524/post/DbKT2aJk7ag" },
      {
        url: "https://www.threads.com/@linus3524/post/Dcbl2qjk_jE",
        keywords: [
          "仲介趣事",
          "日本租屋",
          "租屋申請",
          "物件申請",
          "同時申請",
          "多重申請",
          "重複申請",
          "雙重申請",
          "取消申請",
          "多家仲介",
          "管理公司",
          "入居申込"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DeTWuNhEwUb",
        keywords: [
          "心理測驗",
          "居住人格診斷",
          "適合住哪",
          "東京分區",
          "區域推薦",
          "人格測驗",
          "吉祥寺",
          "東京生活",
          "測驗"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DfKX-4hE4tD",
        keywords: [
          "房仲日常",
          "仲介為什麼不接",
          "條件太多",
          "客人條件",
          "仲介費減免",
          "成交才有收入",
          "同時找多個仲介",
          "篩選客人"
        ]
      },
      {
        url: "https://www.threads.com/@linus3524/post/DetlP-KkyO6",
        keywords: [
          "陽台出租",
          "屋頂陽台",
          "池尻大橋"
        ]
      },
    ],
  },
];
