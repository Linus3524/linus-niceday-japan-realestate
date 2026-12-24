/**
 * 口語需求的 AI 理解實測。會呼叫真實模型，不納入 CI。
 * 用法：npx tsx scripts/eval-colloquial-rent-prompts.ts [模型名稱,模型名稱]
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { enrichRentCriteriaFromPrompt, resolveVisaCategory, type RentSearchCriteria } from "../src/lib/rentAnalysis.js";
import { resolveSearchScope } from "../src/lib/requirementVerdict.js";

type Check = [label: string, pass: (c: RentSearchCriteria) => boolean];
const scope = (c: RentSearchCriteria) => [...resolveSearchScope(c).districts];
const text = (c: RentSearchCriteria) => JSON.stringify(c);
const commute = (c: RentSearchCriteria, name: string) => [c.commuteStation, ...(c.commuteStations || [])].some(v => v?.includes(name));

const cases: { prompt: string; checks: Check[] }[] = [
  { prompt: "留學生\n\n那如果是只有一個爐子\n房子約25m2。房間大小7.3左右\n非404號房。非木造房有電梯\n且在東京デザインテクノロジーセンター専門学校附近（新宿區高田馬場 早稻田）、二樓以上\n房租+管理費8萬日幣以內\n1DK 屋齡10年內\n-\n以這樣的條件再幫我找找可以嗎",
    checks: [["只住新宿區", c => scope(c).join() === "新宿區"], ["含管理費8萬", c => c.maxBudget === 80000 && c.budgetIncludesFees === true], ["留學", c => resolveVisaCategory(c.visaType) === "student"], ["不是搭車通勤", c => !c.commuteStation], ["2樓以上", c => c.floorMin === 2], ["非木造", c => /非木|RC|鐵骨|鉄骨/.test(c.structure || "")], ["一口爐可接受", c => (c.gasBurnersMin ?? 1) <= 1]] },
  { prompt: "我女友也會一起住，兩個人預算大概12左右吧，她在新宿上班我在品川，不想搭車搭太久最好半小時內，木造真的不行之前住過超吵",
    checks: [["2人", c => c.householdSize === 2], ["12萬", c => c.maxBudget === 120000], ["兩個通勤地", c => commute(c, "新宿") && commute(c, "品川")], ["30分", c => c.commuteMinutes === 30], ["不要木造", c => /非木|RC|鐵骨|鉄骨/.test(c.structure || "")], ["在意隔音", c => /隔音|安靜|噪音/.test(text(c))]] },
  { prompt: "下個月要去打工度假，人還在台灣，錢不多希望一開始不要花太多，房間小沒關係，最好家具都有直接拎包入住，池袋或上野那邊",
    checks: [["打工度假", c => resolveVisaCategory(c.visaType) === "workingHoliday"], ["人在海外", c => c.applicationChannel === "overseas"], ["家具", c => c.furnished === true], ["池袋上野", c => scope(c).includes("豐島區") && scope(c).includes("台東區")], ["壓低初期費用", c => c.noKeyMoney === true || c.noDeposit === true || /初期費用/.test(text({ ...c, initialCostBudget: null } as any).replace("initialCostBudget", ""))]] },
  { prompt: "想找可以養我家毛小孩的，柯基一隻，三房左右小孩要上小學，月租抓20，近車站但不要太吵",
    checks: [["養狗", c => c.petsAllowed === true && /狗|犬|柯基/.test(c.petType || "")], ["3LDK", c => c.roomType === "ldk3"], ["20萬", c => c.maxBudget === 200000], ["學校需求", c => /小學|學區|学校|學校/.test(text(c))]] },
  { prompt: "公司在六本木 房租公司補助一半 我自己最多出7萬 1LDK 新一點的",
    checks: [["總租金14萬", c => c.maxBudget === 140000], ["六本木通勤", c => commute(c, "六本木")], ["1LDK", c => c.roomType === "ldk1"]] },
  { prompt: "我怕黑又一個女生住，希望不要一樓，回家路上熱鬧一點，有那種要刷卡才能進的大門，中野附近8萬上下",
    checks: [["2樓以上", c => c.floorMin === 2], ["門禁", c => c.autoLock === true], ["中野區", c => scope(c).includes("中野區")], ["8萬", c => c.maxBudget! >= 80000 && c.maxBudget! <= 85000], ["1人", c => c.householdSize === 1], ["夜路安全", c => /治安|安全|明亮|熱鬧|夜/.test(text(c))]] },
  { prompt: "現在住練馬房東要漲價想搬，不想離現在太遠，上班在大手町，9萬以內，浴室廁所要分開，洗衣機要能放室內",
    checks: [["練馬區附近", c => scope(c).includes("練馬區")], ["大手町", c => commute(c, "大手町")], ["9萬", c => c.maxBudget === 90000], ["衛浴分離", c => c.separateBath === true], ["室內洗衣機", c => /洗衣機/.test(text(c))]] },
  { prompt: "語言學校在新大久保，走路能到就好，不能太貴大概六萬多，跟陌生人合租也可以",
    checks: [["住新宿區", c => scope(c).includes("新宿區")], ["不是搭車", c => !c.commuteStation], ["6萬多", c => (c.maxBudget ?? 0) >= 60000 && (c.maxBudget ?? 0) <= 70000], ["可合租", c => /合租|共居|分租|シェア|雅房/.test(text(c))]] },
  { prompt: "東京都心以外都行，川崎或蒲田那種，通勤到新橋30分內，1K 7萬上下，有陽台可以曬衣服，不要頂樓夏天太熱",
    checks: [["川崎與大田", c => scope(c).some(d => d.includes("川崎")) && scope(c).includes("大田區") && !scope(c).some(d => d.includes("京都市"))], ["新橋", c => commute(c, "新橋")], ["30分", c => c.commuteMinutes === 30], ["7萬", c => c.maxBudget! >= 70000 && c.maxBudget! <= 75000], ["陽台", c => c.balcony === true], ["不要頂樓", c => /頂樓|最上階/.test(text(c))]] },
  { prompt: "房租十萬以內可以接受到十一萬如果真的很好，1LDK 或大一點的1K，車站走路10分，不要鐵皮屋那種的，隨便哪一區只要到澀谷不用轉車",
    checks: [["上限11萬", c => c.maxBudget === 110000], ["理想10萬", c => c.minBudget === 100000], ["徒步10分", c => c.walkMinutes === 10], ["澀谷直達", c => (commute(c, "渋谷") || commute(c, "澀谷")) && c.commuteDirectRequired === true], ["沒誤加地區", c => !(c.districts || []).length]] },
  { prompt: "技人國剛換工作還沒滿一年，年收大概350，想問這樣能租多少的，想住吉祥寺或三鷹，一房就好",
    checks: [["工作簽", c => resolveVisaCategory(c.visaType) === "work"], ["武藏野三鷹", c => scope(c).includes("武藏野市") && scope(c).includes("三鷹市") && scope(c).length === 2], ["沒有自行編預算", c => !c.maxBudget], ["保留年收", c => /350/.test(text(c))]] },
  { prompt: "爸媽偶爾會來住所以要有客廳，自己會煮飯瓦斯爐兩口以上，冬天怕冷不要太舊，最好十五年內，橫濱線或東橫線，13萬含管",
    checks: [["1LDK以上", c => /^ldk/.test(c.roomType)], ["兩口爐", c => c.gasBurnersMin === 2], ["15年內", c => c.buildingAgeMax === 15], ["兩條路線", c => /橫濱線|横浜線/.test((c.lines || []).join()) && /東橫線|東横線/.test((c.lines || []).join())], ["13萬含管", c => c.maxBudget === 130000 && c.budgetIncludesFees === true]] },
  // 以下六則是調整規則時沒有參考過的句子，用來確認改善不是只對前面的題目有效。
  { prompt: "先生外派東京大概待兩年，公司在丸之內，帶一個三歲的，預算25萬公司會付，希望附近日本人媽媽多一點公園也多",
    checks: [["丸之內通勤", c => /丸|東京|大手町/.test([c.commuteStation, ...(c.commuteStations || [])].join())], ["25萬", c => c.maxBudget === 250000], ["3人", c => c.householdSize === 3], ["公園或育兒", c => /公園|育兒|親子|小孩|幼/.test(text(c))]] },
  { prompt: "我養兩隻英短，在家上班所以網路要快，要有一個空間可以放工作桌，下北澤那種感覺的地方，15萬",
    checks: [["養貓", c => c.petsAllowed === true && /貓|猫/.test(c.petType || "")], ["網路或工作空間", c => /網路|工作/.test(text(c))], ["世田谷區", c => scope(c).includes("世田谷區")], ["15萬", c => c.maxBudget === 150000]] },
  { prompt: "日文不太好怕被騙，專門學校在代代木 坐車20分鐘以內可以，7萬5，乾淨就好老房子也沒差",
    checks: [["代代木通勤", c => commute(c, "代代木") || commute(c, "代々木")], ["20分", c => c.commuteMinutes === 20], ["7.5萬", c => c.maxBudget === 75000], ["不限屋齡", c => !c.buildingAgeMax], ["中文服務", c => /中文|外國人|語言|日文/.test(text(c))]] },
  { prompt: "晚上十二點才下班，在歌舞伎町那邊，最好計程車回家不要超過兩千，自己住，10萬可以再加一點點",
    checks: [["新宿通勤", c => commute(c, "新宿") || scope(c).includes("新宿區")], ["10萬", c => c.maxBudget! >= 100000 && c.maxBudget! <= 110000], ["深夜回家", c => /深夜|夜|末班|計程車|晚歸/.test(text(c))], ["1人", c => c.householdSize === 1]] },
  { prompt: "媽媽膝蓋不好要跟我們一起住，所以不能爬樓梯，兩房一廳，20萬以下，浦和或大宮",
    checks: [["電梯或一樓", c => c.elevator === true || /電梯|一樓|1樓|無障礙|樓梯/.test(text(c))], ["2LDK", c => c.roomType === "ldk2"], ["20萬", c => c.maxBudget === 200000], ["埼玉市", c => scope(c).length > 0 && scope(c).every(d => /埼玉|浦和|大宮/.test(d))]] },
  { prompt: "上一間隔壁講電話都聽得到，這次想換好一點的，還有衣服超多，1K就好 9萬 在高圓寺附近上班走路能到最好",
    checks: [["隔音", c => /隔音|噪音|安靜/.test(text(c))], ["收納", c => /收納|衣/.test(text(c))], ["9萬", c => c.maxBudget === 90000], ["住杉並區", c => scope(c).includes("杉並區")]] },
];

const models = (process.argv[2] || "gemini-3.1-flash-lite,gemini-3.8-flash").split(",");
const { extractRentCriteria } = await import("../api/rent-analysis.js");
const results = await Promise.all(models.map(async model => {
  const rows = await Promise.all(cases.map(async (item, index) => {
    const started = Date.now();
    try {
      const criteria = enrichRentCriteriaFromPrompt(await extractRentCriteria(item.prompt, model), item.prompt);
      return { index, seconds: (Date.now() - started) / 1000, total: item.checks.length, missed: item.checks.filter(([, pass]) => !pass(criteria)).map(([label]) => label), criteria };
    } catch (error: any) {
      return { index, seconds: (Date.now() - started) / 1000, total: item.checks.length, missed: item.checks.map(([label]) => label), error: String(error?.message || error).slice(0, 200) };
    }
  }));
  return { model, rows };
}));
for (const { model, rows } of results) {
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const missed = rows.reduce((sum, row) => sum + row.missed.length, 0);
  const seconds = rows.map(row => row.seconds).sort((a, b) => a - b);
  console.log(`\n${model}：${total - missed}/${total}，中位 ${seconds[Math.floor(seconds.length / 2)].toFixed(1)} 秒，最慢 ${seconds.at(-1)!.toFixed(1)} 秒`);
  for (const row of rows) if (row.missed.length) console.log(`  ${row.index + 1}. 漏：${row.missed.join("、")}${"error" in row ? `（${row.error}）` : ""}`);
  if (process.argv.includes("--verbose")) for (const row of rows) console.log(row.index + 1, JSON.stringify(row, (_, v) => v === null || v === false || (Array.isArray(v) && !v.length) ? undefined : v));
}
