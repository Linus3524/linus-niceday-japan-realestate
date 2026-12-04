import assert from "node:assert/strict";
import {
  parseEquipmentList,
  splitRenovationGroups,
  translateRenovationDetails,
  translateOccupancyStatus,
} from "../src/lib/equipmentParser";

const samples = [
  "バストイレ別,室内洗濯機置場,バルコニー,クローゼット,トランクルーム",
  "オートロック,プライベートトランクルーム,ペット可(細則有),2面採光,専用トランク,専用ポーチ,バルコニー",
  "24時間有人管理,多重セキュリティシステム,コンシェルジュサービス,ラウンジ,ゲストルーム,ジム,各フロアゴミ置き場有,24時間ゴミ出し対応,バルコニー,シューズインクローゼット(SIC),ウォークインクローゼット(WIC),バストイレ別,パウダールーム,独立洗面台",
  "駐輪スペース,防犯カメラ,宅配ボックス,光ファイバー,CATV,都市ガス,インターホン,下駄箱,エアコン(1基),ガスコンロ(1口),室内洗濯機置場",
  "オートロック,バルコニー洗置,クローゼット,1口IHコンロ,エアコン1基(設備:洋室),フローリング,バルコニー,駐輪場",
  "防犯カメラ,外壁タイル張り,分譲タイプ,エレベーター,24時間ゴミ出し可,風除室,敷地内ゴミ置き場,宅配BOX,集会所,システムキッチン,洋室(8.2畳),バルコニー",
  "オートロック,TVモニター付インターホン,対面式キッチン,システムキッチン,オートバス,宅配ボックス,都市ガス,給湯器,エレベーター,フローリング,ウォークインクローゼット,エアコン,ダウンライト,二重天井",
];

const parsed = samples.map(sample => parseEquipmentList(sample));
const names = parsed.flatMap(items => items.map(item => item.nameZh));

for (const expected of [
  "乾濕分離",
  "個人儲藏室",
  "玄關門廊",
  "雙面採光",
  "多重門禁保全系統",
  "化妝盥洗室",
  "自行車停放處",
  "光纖網路",
  "室內對講機",
  "收納鞋櫃",
  "陽台洗衣機置場",
  "住戶集會室",
  "西式房間（8.2 帖）",
  "1 口瓦斯爐",
  "開放式中島／吧檯廚房",
  "天花板嵌燈",
  "雙層降噪天花板",
]) {
  assert.ok(names.includes(expected), `missing Chinese equipment label: ${expected}`);
}

for (const items of parsed) {
  for (const item of items) {
    assert.doesNotMatch(item.nameZh, /[\u3040-\u30ff]/, `Japanese text leaked into visible label: ${item.nameZh}`);
    assert.ok(item.rawJa, `missing hover source text for ${item.nameZh}`);
  }
}

// 測試裝修翻新內容繁體中文化
const rawRenovation = "リフォーム内容（令和4年1月実施）：フローリング張替、壁・天井クロス貼替、ユニットバス交換、キッチン交換、給湯器交換、ダウンライト設置、エアコン設置。平成25年大規模修繕工事実施。";
const translatedReno = translateRenovationDetails(rawRenovation);

assert.doesNotMatch(translatedReno, /[\u3040-\u30ff]/, `Japanese kana leaked in renovation details: ${translatedReno}`);
assert.match(translatedReno, /2022年/);
assert.match(translatedReno, /更換木質地板/);
assert.match(translatedReno, /壁紙與天花板壁紙更新/);
assert.match(translatedReno, /整體衛浴設備更新/);
assert.match(translatedReno, /系統廚房更換/);
assert.match(translatedReno, /瓦斯熱水器更換/);
assert.match(translatedReno, /天花板嵌燈裝設/);
assert.match(translatedReno, /冷暖空調安裝/);
assert.match(translatedReno, /2013年/);
assert.match(translatedReno, /大樓大規模修繕工程實施/);

// 測試現況引渡條件繁體中文化
assert.equal(translateOccupancyStatus("居住中（相談）"), "現有屋主居住中（交屋期需協商）");
assert.equal(translateOccupancyStatus("空室"), "現況空室（可即刻交屋）");
assert.equal(translateOccupancyStatus("賃貸中（オーナーチェンジ）"), "出租中（帶租約買賣）");

console.log(`Equipment parser: ${parsed.length} sampled floor plans / ${names.length} visible labels passed`);
console.log(`Renovation & occupancy translation tests passed: "${translatedReno}"`);

// Preserve the stated structure type without duplicating 新 or treating fire resistance as seismic resistance.
for (const [raw, expected] of [["新耐震", "新耐震結構"], ["新耐震基準", "新耐震結構"], ["新耐震構造", "新耐震結構"], ["新耐震結構", "新耐震結構"], ["耐震構造", "耐震結構"], ["耐火構造", "耐火結構"]]) {
  assert.deepEqual(parseEquipmentList(raw).map(item => item.nameZh), [expected]);
}

// 測試網路與寵物標籤
for (const raw of ["インターネット無料", "ネット無料", "Wi-Fi無料", "wifi無料", "無料wifi", "無料Wi-Fi", "インターネット使い放題", "高速ネット無料", "シーファイブ", "UCOM光"]) {
  const res = parseEquipmentList(raw);
  assert.ok(res.length > 0, `應解析出免費網路設備: ${raw}`);
  assert.equal(res[0].highlight, true, `免費網路必須具備 highlight: true: ${raw}`);
  assert.equal(res[0].category, "通訊網路");
}

for (const raw of ["ペット可", "ペット相談", "ペット飼育可", "ペット可(小型犬・猫1匹迄)"]) {
  const res = parseEquipmentList(raw);
  assert.ok(res.length > 0, `應解析出可養寵物標籤: ${raw}`);
  assert.equal(res[0].nameZh, "可飼養寵物");
  assert.equal(res[0].highlight, true);
}

// 測試禁止限制條款不可誤轉為設備
for (const raw of ["ペット不可", "事務所不可", "楽器等の使用不可", "室内禁煙"]) {
  const res = parseEquipmentList(raw);
  assert.equal(res.length, 0, `禁止限制條款不可被解析為設備標籤: ${raw}`);
}

console.log("Internet, Wi-Fi, Pet and negative restriction exclusion tests passed.");

// 裝修翻新內容條列：以「。」分段、「：」前為小標、「、」切項目，括號內的頓號不可切開
{
  const groups = splitRenovationGroups(
    "2026年2月室內裝修完工：整體衛浴（附浴室換氣乾燥與追焚功能）、獨立化妝盥洗台更新、溫水洗淨便座2座、系統廚房（附洗碗機、IH爐）。2013年大樓大規模修繕工程實施。"
  );
  assert.deepEqual(groups, [
    {
      heading: "2026年2月室內裝修完工",
      items: ["整體衛浴（附浴室換氣乾燥與追焚功能）", "獨立化妝盥洗台更新", "溫水洗淨便座2座", "系統廚房（附洗碗機、IH爐）"],
    },
    { heading: "", items: ["2013年大樓大規模修繕工程實施"] },
  ]);

  // 巢狀括號（和曆附註）與括號內冒號不可被誤判為小標或切開
  const nested = splitRenovationGroups(translatedReno);
  assert.equal(nested[0].heading, "翻新內容（2022年（令和4年）1月實施）");
  assert.ok(nested[0].items.includes("更換木質地板"));
  assert.ok(nested[0].items.length >= 5);
  assert.ok(nested.every((g) => g.items.every((i) => !/\u0000/.test(i))));

  assert.deepEqual(splitRenovationGroups(""), []);
  assert.deepEqual(splitRenovationGroups("全室翻新完成"), [{ heading: "", items: ["全室翻新完成"] }]);
}
console.log("Renovation bullet grouping tests passed.");


// 附家具家電、英文圖紙的核心設備也要打綠勾；沒附家具、套房內的洗面盆不算
{
  const hl = (raw: string, ai?: Array<{ ja: string; zh: string }>) =>
    parseEquipmentList(raw, ai).filter((i) => i.highlight).map((i) => i.nameZh);
  assert.ok(hl("家具家電付、冷蔵庫、ベッド").includes("附家具家電"));
  assert.ok(hl("Furnished, Bed, Microwave").includes("附家具家電"));
  assert.ok(!hl("Unfurnished").includes("附家具家電"));
  assert.ok(!hl("家具なし").includes("附家具家電"));
  const en = hl("Elevator, Independent washbasin, Washlet, Separate bath and toilet");
  for (const name of ["大樓電梯", "獨立洗面化妝台", "免治馬桶", "乾濕分離"]) assert.ok(en.includes(name), name);
  // 3 點式整體衛浴裡的洗面盆不是獨立洗面台
  assert.ok(!hl("Unit bath, Washbasin", [{ ja: "Washbasin", zh: "洗面台" }]).length);
  // AI 翻成中文的也照中文判斷
  assert.ok(hl("Warm toilet", [{ ja: "Warm toilet", zh: "免治馬桶" }]).includes("免治馬桶"));
}
console.log("Furnished & English highlight tests passed.");
