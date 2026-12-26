/**
 * 找房問卷與客戶需求後台的回歸測試（不連外部服務，用記憶體資料庫）。
 *   npm run test:find-home
 */
import assert from "node:assert/strict";
import { computeDimensions, diffRequirement, requirementLines, requirementPrompt, requirementText, toSummary } from "../src/lib/findHome/lead";
import { buildConditions, mustConditions, niceConditions } from "../src/lib/findHome/schema";
import { emptyFindHomeForm, upgradeFindHomeForm } from "../src/lib/findHome/draft";
import { evaluateRentGuardrails, REFERENCE_REGIONS, referenceRents, rentHint, isCommuteAreaDescription, matchAreaRates, normalizePlace, resolveAreaBenchmarkMan } from "../src/lib/findHome/guardrails";
import { districtStations, rentRates } from "../src/data/housingMarket";
import * as OpenCC from "opencc-js";
import { buildLeadEmail } from "../src/lib/leadNotify";
import { criteriaToFindHomeDraft, requirementToCriteria, takeCalculatorHandoff } from "../src/lib/findHome/calculatorBridge";
import { writeCalculatorHandoff } from "../src/lib/findHome/handoff";
import { APPLICATION_ROUTE_OPTIONS, CONTACT_CHANNEL_OPTIONS, REASON_LABEL_OPTIONS, REASON_OPTIONS, VISA_TYPE_OPTIONS, labelsOf, validateDecision, normalizeContact, normalizeLeadSource, validateRequirement, validateSubmission } from "../src/lib/findHome/schema";
import { RENT_VISA_OPTIONS } from "../src/lib/calculator/options";
import { applicationRoutes } from "../src/data/rentStaticSearchData";

// 搬家原因：同居→轉職、先看看→轉勤，想住更好排在轉勤後面；舊紀錄的「同居」「先看看」後台照樣顯示中文
assert.equal(REASON_OPTIONS.map(o => o.label).join("、"), "租約到期、通勤通學、赴日、轉職、轉勤、想住更好、其他");
assert.equal(labelsOf(REASON_LABEL_OPTIONS, ["living-together", "just-looking"]), "同居、先看看");
assert.deepEqual(validateRequirement({ reasons: ["just-looking", "transfer"] }, 1, true).value.reasons, ["transfer"], "新問卷不能再選舊選項");
import {
  MemoryBackend, deleteLead, getLead, listLeads, patchLead, purgeExpiredContacts, removeContact, setLeadBackendForTests, submitLead,
} from "../src/lib/leadStore";
import findHomeHandler from "../api/find-home";
import { planLeadRadar, setLeadRadarEnabledForTests } from "../src/lib/findHome/radar";
import { readRadarResult } from "../src/lib/radarWorkerRequest";
import { validateBuySubmission } from "../src/lib/findHome/buySchema";
import leadsHandler from "../api/leads";

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  try { await fn(); passed++; console.log(`  ✓ ${name}`); }
  catch (error) { console.error(`  ✗ ${name}`); throw error; }
}

const validInput = () => ({
  nickname: "小林",
  contact: { channel: "line", value: "@Kobayashi_01" },
  contactTimes: ["weekday-evening", "bogus"],
  privacyAck: true,
  requirement: {
    moveIn: "1m", reasons: ["commute"], residence: "overseas", entryDate: "2027-03-15", visa: "issued",
    visaType: "技術・人文知識・國際業務", nationality: "台灣", gender: "female", ageRange: "20s",
    areas: "中野、高圓寺", commuteTarget: "新宿站", occupants: 1, layouts: ["1K", "1DK"], minAreaSqm: "",
    rentIdealMan: "8.5", rentMaxMan: "10", initialCostMaxMan: "", mustHaves: ["separate-bath", "elevator"],
    top3: ["elevator", "autolock"], walkMaxMin: "10", ageMaxYears: "20", structure: "non-wood", adjustable: ["budget", "area"],
  },
  decision: { onMatch: "apply-asap", applicationRoutes: ["general", "advance-contract", "bogus"], ifNotFound: "adjust", note: "" },
});

function mockRes() {
  const res: any = { statusCode: 200, headers: {} as Record<string, string>, body: undefined as any };
  res.setHeader = (key: string, value: string) => { res.headers[key.toLowerCase()] = value; };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: any) => { res.body = body; return res; };
  res.send = (body: any) => { res.body = body; return res; };
  res.end = () => res;
  return res;
}

await test("簽證進度依種類分開問：文字版分別寫 COE 與護照簽證", () => {
  const textOf = (visaType: string, visa: string) => {
    const form = validInput();
    Object.assign(form.requirement, { visaType, visa, ...(visaType === "other" ? { visaTypeOther: "配偶簽證" } : {}) });
    const result = validateSubmission(form);
    assert.ok(result.value, JSON.stringify(result));
    return requirementText(null, result.value!.requirement);
  };
  assert.match(textOf("留學", "issued"), /COE（在留資格認定證明書）：已取得/);
  assert.match(textOf("技術・人文知識・國際業務", "applying"), /COE（在留資格認定證明書）：尚未取得（申請中）/);
  assert.match(textOf("打工度假", "issued"), /護照簽證：已貼簽證/);
  assert.match(textOf("打工度假", "not-yet"), /護照簽證：尚未貼簽（尚未申請）/);
  assert.match(textOf("other", "applying"), /簽證辦理進度：申請中/);
});

await test("房源雷達暫停時：收件不建立搜尋、Mac 拿不到工作、後台不能手動排隊", async () => {
  setLeadBackendForTests(new MemoryBackend());
  setLeadRadarEnabledForTests(false);
  const originalKey = process.env.LINUS_RADAR_WORKER_KEY;
  process.env.LINUS_RADAR_WORKER_KEY = "test-only-radar-worker-key-000000000";
  try {
    const form = validInput();
    form.requirement.areas = "目黑區";
    const submission = await submitLead(validateSubmission(form).value!, { source: "direct", idempotencyKey: "radar-paused" });
    assert.equal(submission.lead.radar, undefined);
    const queue = mockRes();
    await leadsHandler({ method: "GET", query: { task: "radar-worker" }, headers: { authorization: "Bearer test-only-radar-worker-key-000000000" } }, queue);
    assert.deepEqual(queue.body.jobs, []);
  } finally {
    if (originalKey === undefined) delete process.env.LINUS_RADAR_WORKER_KEY;
    else process.env.LINUS_RADAR_WORKER_KEY = originalKey;
    setLeadRadarEnabledForTests(null);
    setLeadBackendForTests(null);
  }
});

await test("工作台拉需求：雷達暫停也拿得到、只有綽號與需求、不含聯絡方式、要金鑰", async () => {
  setLeadBackendForTests(new MemoryBackend());
  setLeadRadarEnabledForTests(false);
  const originalKey = process.env.LINUS_RADAR_WORKER_KEY;
  const key = "test-only-radar-worker-key-000000000";
  process.env.LINUS_RADAR_WORKER_KEY = key;
  try {
    const form = validInput();
    form.requirement.areas = "目黑區、東京方便的地方";
    const submission = await submitLead(validateSubmission(form).value!, { source: "direct", idempotencyKey: "lead-sync" });
    const denied = mockRes();
    await leadsHandler({ method: "GET", query: { task: "lead-sync" }, headers: { authorization: "Bearer wrong" } }, denied);
    assert.equal(denied.statusCode, 401);
    const res = mockRes();
    await leadsHandler({ method: "GET", query: { task: "lead-sync" }, headers: { authorization: "Bearer " + key } }, res);
    assert.equal(res.body.leads.length, 1);
    const lead = res.body.leads[0];
    assert.equal(lead.refCode, submission.refCode);
    assert.equal(lead.nickname, submission.lead.nickname);
    assert.deepEqual(lead.criteria.regions, ["東京都目黒区"]);
    assert.ok(lead.unresolved.length >= 1, "認不出的地點要回報");
    const text = JSON.stringify(lead);
    assert.ok(!text.includes(submission.lead.contact!.value), "不能帶出聯絡方式");
    assert.equal("contact" in lead, false);
    assert.equal(submission.lead.radar, undefined, "拉需求不建立雷達搜尋");
  } finally {
    if (originalKey === undefined) delete process.env.LINUS_RADAR_WORKER_KEY;
    else process.env.LINUS_RADAR_WORKER_KEY = originalKey;
    setLeadRadarEnabledForTests(null);
    setLeadBackendForTests(null);
  }
});

await test("房源雷達：收件排隊、只交接搜尋條件、舊結果不可覆蓋修改後條件", async () => {
  setLeadBackendForTests(new MemoryBackend());
  setLeadRadarEnabledForTests(true);
  const originalKey = process.env.LINUS_RADAR_WORKER_KEY;
  const workerKey = "test-only-radar-worker-key-000000000";
  process.env.LINUS_RADAR_WORKER_KEY = workerKey;
  try {
    const form = validInput();
    form.requirement.areas = "目黑區、田町駅";
    const checked = validateSubmission(form);
    assert.ok(checked.value);
    const meta = { source: "direct" as const, idempotencyKey: "radar-test-one-request" };
    const submission = await submitLead(checked.value, meta);
    const duplicate = await submitLead(checked.value, meta);
    assert.equal(duplicate.lead.radar?.revision, submission.lead.radar?.revision);
    const query = { task: "radar-worker" };
    const unauth = mockRes();
    await leadsHandler({ method: "GET", query, headers: {} }, unauth);
    assert.equal(unauth.statusCode, 401);

    const headers = { authorization: "Bearer " + workerKey };
    const queue = mockRes();
    await leadsHandler({ method: "GET", query, headers }, queue);
    assert.equal(queue.statusCode, 200);
    assert.equal(queue.body.jobs.length, 1);
    const job = queue.body.jobs[0];
    assert.equal(job.criteria.mode, "rent");
    assert.equal(job.criteria.maxMonthly, 100000);
    assert.ok(job.criteria.stations.includes("田町"));
    assert.doesNotMatch(JSON.stringify(job), /Kobayashi|小林|台灣|技術/);
    assert.deepEqual(job.applicant, { visa: "work", overseas: true }, "只送簽證大類與是否海外審查");

    const changed = await patchLead(submission.leadId, submission.lead.ver, {
      requirement: { ...checked.value.requirement, rentMaxMan: 12 },
    });
    assert.ok(typeof changed === "object" && changed.radar);
    const complete = mockRes();
    const result = { complete: true, sources: [{ name: "測試來源", status: "success_zero", count: 0, message: "未查詢：田町（車站搜尋尚未驗證）" }], candidates: [] };
    await leadsHandler({ method: "POST", query, headers, body: { leadId: job.leadId, revision: job.revision, result } }, complete);
    assert.equal(complete.statusCode, 200);
    assert.equal((await getLead(job.leadId))?.radar?.status, "queued");
    await leadsHandler({ method: "POST", query, headers, body: { leadId: job.leadId, revision: changed.radar.revision, result } }, mockRes());
    const saved = (await getLead(job.leadId))?.radar;
    assert.equal(saved?.status, "complete");
    assert.equal(saved?.result?.sources[0].message, "未查詢：田町（車站搜尋尚未驗證）");
    const parsed = readRadarResult({ complete: true, sources: [], candidates: [
      { name: "A", manager: "株式会社OneLife", visa: { level: "ok", label: "工作簽證・海外審查可", reasons: ["ITANDI業務專用清單"] } },
      { name: "B", visa: { level: "hacked", label: "x" } },
    ] });
    assert.equal(parsed?.candidates[0].visa?.level, "ok");
    assert.equal(parsed?.candidates[0].manager, "株式会社OneLife");
    assert.equal(parsed?.candidates[1].visa, undefined, "未知等級不接受");
  } finally {
    if (originalKey === undefined) delete process.env.LINUS_RADAR_WORKER_KEY;
    else process.env.LINUS_RADAR_WORKER_KEY = originalKey;
    setLeadRadarEnabledForTests(null);
    setLeadBackendForTests(null);
  }
});

await test("房源雷達：部分地點可辨識就先查已辨識範圍，全未知才待補", async () => {
  const rent = validateSubmission(validInput()).value!.requirement;
  const partial = planLeadRadar({ ...rent, areas: "目黑區、公司附近" });
  assert.equal(partial.status, "queued");
  assert.deepEqual(partial.criteria.regions, ["東京都目黒区"]);
  assert.deepEqual(partial.unresolved, ["公司附近"]);
  assert.ok(partial.review.some(note => note.includes("本輪先查已辨識範圍") && note.includes("公司附近") && note.includes("不代表完整需求")));
  assert.equal(partial.criteria.maxMonthly, 100000, "租房以含管理費月額上限換算万円");
  assert.doesNotMatch(JSON.stringify(partial.criteria), /公司/, "未辨識片段不能被當成搜尋範圍送到 Mac");

  const at = new Date("2027-01-30T15:00:00Z"); // January 31 in Tokyo.
  assert.equal(planLeadRadar({ ...rent, moveIn: "1m" }, undefined, false, at).criteria.moveInBy, "2027-02-28");
  assert.equal(planLeadRadar({ ...rent, moveIn: "2m" }, undefined, false, at).criteria.moveInBy, "2027-03-31");
  assert.equal(planLeadRadar({ ...rent, moveIn: "3m" }, undefined, false, at).criteria.moveInBy, "2027-04-30");
  assert.equal(planLeadRadar({ ...rent, moveIn: "flexible" }, undefined, false, at).criteria.moveInBy, undefined);

  const station = planLeadRadar({ ...rent, areas: "田町駅附近" });
  assert.deepEqual([station.criteria.stations, station.criteria.regions], [["田町"], []], "車站不能默默變成整個行政區");

  const unknown = planLeadRadar({ ...rent, areas: "公司附近、安靜一點" });
  assert.equal(unknown.status, "review");
  assert.deepEqual(unknown.unresolved, ["公司附近", "安靜一點"]);
  assert.deepEqual([unknown.criteria.regions, unknown.criteria.routes, unknown.criteria.stations], [[], [], []], "全未知不可只用租金做大範圍掃描");

  assert.equal(planLeadRadar({ ...rent, rentMaxMan: 0 }).status, "review", "沒有有效預算不排隊");
  assert.equal(planLeadRadar({ ...rent, areas: "目黑區" }).unresolved, undefined);
  // 「X線沿線（最遠到Y）」：整條路線先查，範圍留給人限縮
  const sara = planLeadRadar({ ...rent, areas: "京王線沿線（最遠到府中）、小田急線（最遠到新百合丘）、東急田園都市線" });
  assert.deepEqual([...sara.criteria.routes].sort(), ["京王線", "小田急線", "東急田園都市線"].sort());
  assert.equal(sara.unresolved, undefined);
  assert.ok(sara.review.some((r) => r.includes("京王線") && r.includes("最遠到府中")));
  assert.deepEqual(planLeadRadar({ ...rent, areas: "京濱東北線沿線" }).criteria.routes, ["京浜東北線"]);
  // 括號裡的「、」是補充說明，不能把地點切開；括號前面認得出來就先查
  const ashin = planLeadRadar({ ...rent, areas: "練馬區(方便到池袋、新宿的地方都可)" });
  assert.deepEqual(ashin.criteria.regions, ["東京都練馬区"]);
  assert.equal(ashin.unresolved, undefined, "括號內的說明不算認不出的地點");
  assert.ok(ashin.review.some((r) => r.includes("練馬区") && r.includes("方便到池袋、新宿")));
  assert.deepEqual(planLeadRadar({ ...rent, areas: "公司附近(走路10分)、目黑區" }).unresolved, ["公司附近(走路10分)"], "括號前面認不出時整段標出來");

  const buy = validateBuySubmission({
    dealType: "buy", nickname: "測試", contact: { channel: "line", value: "radar_buy" }, contactTimes: [], privacyAck: true,
    requirement: { kind: "buy", gender: "female", ageRange: "30s", residence: "japan", nationality: "台灣", visaType: "other", visaTypeOther: "x",
      funding: "cash", viewing: "in-person", purchaseTiming: "6m", budgetIdealMan: "3000", budgetMaxMan: "5000", budgetScope: "property",
      purpose: "own", propertyTypes: ["condo"], areas: "中野、老家旁邊", layouts: ["2LDK"], mustHaves: [], adjustable: [] },
    decision: { onMatch: "view-first", note: "", applicationRoutes: [] },
  }).value!.requirement;
  const sale = planLeadRadar(buy);
  assert.equal(sale.status, "queued");
  assert.equal(sale.criteria.mode, "sale");
  assert.equal(sale.criteria.maxPrice, 50000000, "買房 5000 万円換算");
  assert.deepEqual(sale.unresolved, ["老家旁邊"]);

  const same = planLeadRadar({ ...rent, areas: "目黑區、公司附近" }, partial);
  assert.equal(same, partial, "同條件重送不重排新一輪");
});

await test("房源雷達：客人常見寫法（站名加填充字、空白分隔、省略區／都）可辨識，真的查不了的保留待補", () => {
  const rent = validateSubmission(validInput()).value!.requirement;
  const plan = (areas: string) => planLeadRadar({ ...rent, areas });
  const where = (areas: string) => { const r = plan(areas); return [...r.criteria.regions, ...r.criteria.stations, ...r.criteria.routes]; };
  assert.deepEqual(where("池袋車站或鄰近區域"), ["池袋"]);
  assert.equal(plan("池袋車站或鄰近區域").unresolved, undefined, "填充字不算未辨識");
  assert.deepEqual(where("千代田區 中央區 港區"), ["東京都千代田区", "東京都中央区", "東京都港区"]);
  assert.deepEqual(where("東京中央區為主，附近區也可以"), ["東京都中央区"]);
  assert.deepEqual(where("中野、練馬、豐島"), ["東京都中野区", "東京都練馬区", "東京都豊島区"]);
  assert.deepEqual(where("東京 神奈川 埼玉 千葉皆可"), ["東京都", "神奈川県", "埼玉県", "千葉県"]);
  assert.deepEqual(where("京濱東北線"), ["京浜東北線"]);
  assert.deepEqual(where("中央林間站"), ["中央林間"]);
  assert.deepEqual(where("東京市區或近郊離車站10分內距離皆可"), ["東京23区"]);
  assert.equal(plan("車程40分鐘內").status, "review");
  assert.equal(plan("有車可達五反田").status, "review", "通勤描述不能被猜成車站");
});

console.log("find-home schema");

await test("合格的問卷通過驗證，未知選項與不在已選條件中的 top3 被剔除", () => {
  const result = validateSubmission(validInput());
  assert.equal(result.ok, true);
  assert.deepEqual(result.value!.contactTimes, ["weekday-evening"]);
  assert.deepEqual(result.value!.requirement.top3, ["elevator"]);
  assert.equal(result.value!.requirement.walkMaxMin, 10);
  assert.equal(result.value!.requirement.structure, "non-wood");
  assert.equal(result.value!.contact.value, "Kobayashi_01");
  assert.equal(result.value!.requirement.rentMaxMan, 10);
});

await test("海外必填入境日期與簽證；最高月租不能低於理想", () => {
  const input = validInput();
  delete (input.requirement as any).entryDate;
  input.requirement.rentMaxMan = "7";
  const result = validateSubmission(input);
  assert.equal(result.ok, false);
  assert.ok(result.errors!.entryDate);
  assert.ok(result.errors!.rentMaxMan);
});

await test("簽證種類必填；其他要自填；海外要國籍；日籍與永住者不問辦理進度", () => {
  const input = validInput();
  delete (input.requirement as any).visaType;
  delete (input.requirement as any).nationality;
  let result = validateSubmission(input);
  assert.ok(result.errors!.visaType && result.errors!.nationality);
  (input.requirement as any).visaType = "other";
  (input.requirement as any).nationality = "台灣";
  result = validateSubmission(input);
  assert.ok(result.errors!.visaTypeOther);
  (input.requirement as any).visaType = "永住者";
  delete (input.requirement as any).visa;
  result = validateSubmission(input);
  assert.equal(result.ok, true);
  assert.equal(result.value!.requirement.visa, undefined);
  // 國籍一律必填（人在日本也要填）
  const japan = validInput();
  japan.requirement.residence = "japan";
  delete (japan.requirement as any).nationality;
  assert.ok(validateSubmission(japan).errors!.nationality, "在日本也要填國籍");
  japan.requirement.nationality = "台灣";
  assert.equal(validateSubmission(japan).ok, true);
  // 可接受的申請方式、最不能妥協的條件都必填
  const noRoutes = validInput();
  noRoutes.decision.applicationRoutes = [];
  assert.ok(validateSubmission(noRoutes).errors!.applicationRoutes, "申請方式必填");
  const noTop = validInput();
  noTop.requirement.top3 = [];
  assert.ok(validateSubmission(noTop).errors!.top3, "最不能妥協必填");
  const noMust = validInput();
  noMust.requirement.mustHaves = []; noMust.requirement.top3 = [];
  assert.ok(validateSubmission(noMust).errors!.mustHaves, "想要的條件至少一項");
  // 勾「可養寵物」才問種類、數量，而且必填
  const pet = validInput();
  pet.requirement.mustHaves = [...pet.requirement.mustHaves, "pets"];
  const petErr = validateSubmission(pet).errors!;
  assert.ok(petErr.petKinds, "勾可養寵物要選種類");
  Object.assign(pet.requirement, { petKinds: ["cat", "small-dog", "other", "bogus"], petCounts: { cat: 1 } });
  const half = validateSubmission(pet).errors!;
  assert.ok(half.petCounts && half.petOther, "每一種都要選隻數；選其他要填是什麼動物");
  Object.assign(pet.requirement, { petCounts: { cat: 1, "small-dog": 2, other: 1 }, petOther: "兔子" });
  const petOk = validateSubmission(pet);
  assert.equal(petOk.ok, true);
  assert.deepEqual(petOk.value!.requirement.petCounts, { cat: 1, "small-dog": 2, other: 1 });
  assert.ok(requirementLines(petOk.value!.requirement).includes("寵物：貓 1 隻、小型犬 2 隻、其他（兔子）1 隻"));
  const noPet = validInput();
  Object.assign(noPet.requirement, { petKinds: ["cat"], petCounts: { cat: 1 } });
  assert.equal(validateSubmission(noPet).value!.requirement.petKinds, undefined, "沒勾可養寵物就不存寵物資料");
  assert.deepEqual(validateDecision({ onMatch: "apply-asap" }).errors, {}, "買房問卷與後台修改不要求申請方式");
  // 後台修改舊資料（沒有簽證種類）不會被擋
  const old = validInput().requirement as any;
  delete old.visaType; delete old.nationality;
  assert.deepEqual(validateRequirement(old, undefined, true).errors, {});
});

await test("需求清單文字：略過沒填的欄位、含參考碼、不含聯絡方式", () => {
  const value = validateSubmission(validInput()).value!;
  const text = requirementText("FH-TEST", value.requirement, value.decision);
  assert.ok(text.startsWith("【找房需求 FH-TEST】"));
  assert.ok(text.includes("簽證種類：工作簽證"));
  assert.ok(text.includes("徒步到車站：10 分內"));
  assert.ok(text.includes("建築結構：非木造（鐵骨造以上）"));
  assert.ok(text.includes("想要的條件：乾濕分離、電梯"));
  assert.ok(text.includes("國籍：台灣"));
  assert.ok(text.includes("最高月租：¥100,000"));
  assert.equal(text.includes("最小面積"), false);
  assert.equal(text.includes("Kobayashi"), false);
});

await test("通知信內文：完整需求、後台連結，不含稱呼與聯絡方式", () => {
  const value = validateSubmission(validInput()).value!;
  const lead: any = {
    id: "ABCDEFGHJKMNPQRS", refCode: "FH-TEST", createdAt: "2026-11-10T03:00:00Z", updatedAt: "2026-11-10T03:00:00Z",
    source: "line", nickname: "小林", contact: value.contact, requirement: value.requirement, decision: value.decision, revisions: [],
  };
  const mail = buildLeadEmail(lead, "new");
  assert.ok(mail.subject.includes("FH-TEST"));
  assert.ok(mail.text.includes("希望地區：中野、高圓寺"));
  assert.ok(mail.text.includes("找到合適物件時：想儘快申請"));
  assert.ok(mail.text.includes("/#admin/leads/ABCDEFGHJKMNPQRS"));
  assert.equal(mail.text.includes("小林"), false);
  assert.equal(mail.text.includes("Kobayashi"), false);
});

await test("性別與年齡層必填；「還不確定」不再是簽證選項", () => {
  const input = validInput() as any;
  delete input.requirement.gender;
  input.requirement.ageRange = "teen";
  const result = validateSubmission(input);
  assert.ok(result.errors!.gender && result.errors!.ageRange);
  assert.equal((VISA_TYPE_OPTIONS as readonly { id: string }[]).some(item => item.id === "unsure"), false);
  const ok = validateSubmission(validInput()).value!;
  assert.ok(requirementText(null, ok.requirement).includes("性別：女性\n年齡層：20–29 歲"));
});

await test("可接受申請方式：只收三種，顯示中文，說明文字對得到租屋指南", () => {
  const value = validateSubmission(validInput()).value!;
  assert.deepEqual(value.decision.applicationRoutes, ["general", "advance-contract"]);
  assert.ok(requirementText(null, value.requirement, value.decision).includes("可接受申請方式：一般申請、先行契約"));
  for (const option of APPLICATION_ROUTE_OPTIONS) {
    assert.ok(applicationRoutes.some(route => route.title === option.label), option.label);
  }
});

await test("簽證清單與費用試算共用：費用試算的每個身分問卷都有", () => {
  for (const option of RENT_VISA_OPTIONS.filter(item => item.value)) {
    assert.ok(VISA_TYPE_OPTIONS.some(item => item.id === option.value), option.value);
  }
});

await test("後台修改舊資料：舊版條件代號保留、顯示中文", () => {
  const old = { ...validInput().requirement, mustHaves: ["near-station", "elevator"], top3: ["near-station"] };
  const { value } = validateRequirement(old, undefined, true);
  assert.deepEqual(value.mustHaves, ["near-station", "elevator"]);
  assert.ok(requirementText(null, value).includes("車站 10 分內"));
  assert.deepEqual(validateRequirement(old).value.mustHaves, ["elevator"]);
});

await test("「維持原條件」與其他可調整項目互斥", () => {
  const input = validInput();
  input.requirement.adjustable = ["budget", "keep"];
  assert.deepEqual(validateRequirement(input.requirement).value.adjustable, ["keep"]);
});

await test("缺稱呼、無效聯絡方式、沒勾同意都會被擋", () => {
  const result = validateSubmission({ ...validInput(), nickname: " ", contact: { channel: "email", value: "not-an-email" }, privacyAck: false });
  assert.equal(result.ok, false);
  assert.ok(result.errors!.nickname && result.errors!.contact && result.errors!.privacyAck);
});

await test("聯絡方式正規化", () => {
  assert.equal(normalizeContact("email", " Foo@Example.COM "), "foo@example.com");
  assert.equal(normalizeContact("whatsapp", "886 912-345-678"), "+886912345678"); // 舊資料用
  assert.equal(CONTACT_CHANNEL_OPTIONS.some(option => (option.id as string) === "whatsapp"), false);
  assert.equal(normalizeContact("line", "有空白 的 id"), "");
  assert.equal(normalizeLeadSource("IG"), "instagram");
  assert.equal(normalizeLeadSource("<script>"), "other");
  assert.equal(normalizeLeadSource(undefined), "direct");
});

await test("三個維度：急迫看入住、準備看找到時的打算、維持原條件彈性低", () => {
  const { value } = validateRequirement(validInput().requirement);
  const dims = computeDimensions(value, { onMatch: "apply-asap" }, new Date("2026-11-10T00:00:00Z"));
  assert.equal(dims.urgency, "high");
  assert.equal(dims.readiness, "high");
  assert.equal(dims.flexibility, "high"); // 預算差 17%、可調整 2 項
  const keep = computeDimensions({ ...value, moveIn: "flexible", adjustable: ["keep"] }, { onMatch: "market-only" });
  assert.deepEqual([keep.urgency, keep.readiness, keep.flexibility], ["low", "low", "low"]);
  assert.equal(dims.reasons.length, 3);
});

await test("需求差異以顯示文字呈現前後值", () => {
  const { value } = validateRequirement(validInput().requirement);
  const changes = diffRequirement(value, { ...value, rentMaxMan: 11 });
  assert.deepEqual(changes, [{ field: "rentMaxMan", label: "最高月租", before: "¥100,000", after: "¥110,000" }]);
});

console.log("calculator bridge");

await test("問卷需求 → 費用試算條件：地區辨識、預算換算、設備旗標、簽證代號", () => {
  const { value } = validateRequirement(validInput().requirement);
  const criteria = requirementToCriteria({ ...value, areas: "中野、高圓寺、中央線" });
  assert.ok(criteria.districts!.includes("中野區"), JSON.stringify(criteria.districts));
  assert.ok(criteria.stations!.includes("高圓寺"));
  assert.deepEqual(criteria.lines, ["中央線"]);
  assert.equal(criteria.maxBudget, 100000);
  assert.equal(criteria.minBudget, 85000);
  assert.equal(criteria.roomType, "k1");
  assert.equal(criteria.walkMinutes, 10);
  assert.equal(criteria.structure, "鐵骨造");
  assert.equal(criteria.elevator, true);
  assert.equal(criteria.separateBath, true);
  assert.equal(criteria.visaType, "技術・人文知識・國際業務");
  assert.equal(criteria.applicationChannel, "overseas");
});

await test("問卷 1DK 使用 1K／1DK 計價群組，不會誤用 1LDK", () => {
  const { value } = validateRequirement({ ...validInput().requirement, layouts: ["1DK"] });
  assert.equal(requirementToCriteria(value).roomType, "k1");
});

await test("費用試算條件 → 問卷草稿：可直接通過第 2 步驗證的欄位都帶入", () => {
  const draft = criteriaToFindHomeDraft({
    roomType: "ldk1", districts: ["中野区"], stations: ["高円寺"], minBudget: 120000, maxBudget: 140000, areaMin: 30,
    walkMinutes: 8, buildingAgeMax: 12, structure: "RC造", autoLock: true, floorMin: 2, applicationChannel: "domestic",
    visaType: "留學", petsAllowed: true,
  });
  const req = draft.form.requirement;
  assert.equal(draft.prefilledFrom, "calculator");
  assert.equal(req.areas, "中野区、高円寺");
  assert.deepEqual(req.layouts, ["1LDK"]);
  assert.equal(req.rentIdealMan, "12");
  assert.equal(req.rentMaxMan, "14");
  assert.equal(req.walkMaxMin, "10");
  assert.equal(req.ageMaxYears, "15");
  assert.equal(req.structure, "rc");
  assert.deepEqual(req.mustHaves.sort(), ["autolock", "pets", "second-floor"]);
  assert.equal(req.residence, "japan");
  assert.equal(req.visaType, "留學");
  // 帶入的欄位要能通過問卷驗證（第 2 步只差「可以調整」「最不能妥協」「寵物種類與數量」由客人自己選）
  const step2 = validateRequirement({ ...req, furnishing: "own", initialCostReady: "ok", adjustable: ["budget"], top3: ["autolock"], petKinds: ["cat"], petCounts: { cat: 1 } }, 2);
  assert.deepEqual(step2.errors, {});
});

await test("問卷完成頁 → 費用試算：交接資料放問卷格式，費用試算端轉換；過期就丟掉", () => {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); },
  };
  const { value } = validateRequirement({ ...validInput().requirement, areas: "中野" });
  assert.equal(writeCalculatorHandoff({ requirement: value, label: "您的找房需求 FH-TEST" }), true);
  const peeked = takeCalculatorHandoff(true);
  assert.ok(peeked && peeked.criteria.maxBudget === 100000 && peeked.criteria.districts!.includes("中野區"));
  assert.ok(takeCalculatorHandoff());
  assert.equal(takeCalculatorHandoff(), null); // 讀過就刪
  store.set("linus-calculator-handoff", JSON.stringify({ requirement: value, label: "x", createdAt: Date.now() - 10 * 60 * 1000 }));
  assert.equal(takeCalculatorHandoff(), null); // 過期
  delete (globalThis as any).localStorage;
});

await test("帶進「描述需求」的文字依範例分行，保留所有找房條件", () => {
  const { value } = validateRequirement({ ...validInput().requirement, areas: "中野、高圓寺", commuteTarget: "新宿", minAreaSqm: "20" });
  assert.equal(
    requirementPrompt(value),
    ["簽證種類：工作簽證", "期望預算：¥10萬以下（含管理費，理想 ¥8.5萬）", "期望地區：中野、高圓寺", "期望車站：車站徒步 10 分鐘內", "房型設備：1K或1DK、非木造（鐵骨造以上）、20平米以上、乾濕分離、電梯", "通勤地點：新宿", "其他條件：屋齡 20 年內、1 人住", "入住時間：1 個月內", "目前居住地：海外，2027-03-15 入境"].join("\n"),
  );
});

console.log("lead store");
const db = new MemoryBackend();
setLeadBackendForTests(db);
const base = new Date("2026-11-10T03:00:00Z");
const submission = validateSubmission(validInput()).value!;

let leadId = "";
await test("建立一筆需求：參考碼格式、初始狀態、同意紀錄", async () => {
  const result = await submitLead(submission, { source: "line", idempotencyKey: "key-aaaaaaaaaaaaaaaa" }, base);
  assert.match(result.refCode, /^FH-[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(result.lead.admin.status, "new");
  assert.equal(result.lead.consents.length, 1);
  assert.equal(result.lead.notify.status, "pending");
  leadId = result.leadId;
});

await test("同一次填寫重送不會產生第二筆", async () => {
  const again = await submitLead(submission, { source: "line", idempotencyKey: "key-aaaaaaaaaaaaaaaa" }, base);
  assert.equal(again.duplicate, true);
  assert.equal(again.leadId, leadId);
  assert.equal((await listLeads(base)).length, 1);
});

await test("同一聯絡方式再填一次：併入原本那筆並記下變更", async () => {
  const changed = { ...submission, requirement: { ...submission.requirement, rentMaxMan: 11 } };
  const merged = await submitLead(changed, { source: "website", idempotencyKey: "key-bbbbbbbbbbbbbbbb" }, new Date(base.getTime() + 3600_000));
  assert.equal(merged.merged, true);
  assert.equal(merged.leadId, leadId);
  assert.equal(merged.lead.revisions[0].by, "client");
  assert.equal(merged.lead.revisions[0].changes[0].after, "¥110,000");
  assert.equal((await listLeads(base)).length, 1);
});

await test("後台修改：版本不符回 conflict，符合則寫入並記變更", async () => {
  const lead = (await getLead(leadId))!;
  assert.equal(await patchLead(leadId, lead.ver - 1, { status: "active" }), "conflict");
  const updated = await patchLead(leadId, lead.ver, { status: "to-contact", feasibility: "feasible", requirement: { ...lead.requirement, areas: "中野" } });
  assert.ok(typeof updated === "object");
  assert.equal(updated.admin.status, "to-contact");
  assert.equal(updated.revisions[0].by, "admin");
  assert.equal(updated.events[0].text, "狀態改為「待聯絡」");
});

await test("已聯絡上：刪除聯絡方式，之後同一聯絡方式再填會開新的一筆", async () => {
  const lead = (await getLead(leadId))!;
  const removed = await removeContact(leadId, "contacted", lead.ver);
  assert.ok(typeof removed === "object");
  assert.equal(removed.contact, null);
  assert.equal(removed.admin.status, "clarifying");
  assert.equal(JSON.stringify(removed).includes("Kobayashi_01"), false);
  const fresh = await submitLead(submission, { source: "line", idempotencyKey: "key-cccccccccccccccc" }, base);
  assert.notEqual(fresh.leadId, leadId);
  await deleteLead(fresh.leadId);
});

await test("送出滿 30 天未聯絡上：自動刪除聯絡方式", async () => {
  const other = { ...submission, contact: { channel: "email" as const, value: "late@example.com" } };
  const created = await submitLead(other, { source: "direct", idempotencyKey: "key-dddddddddddddddd" }, base);
  assert.equal(await purgeExpiredContacts(new Date(base.getTime() + 29 * 86_400_000)), 0);
  assert.equal(await purgeExpiredContacts(new Date(base.getTime() + 31 * 86_400_000)), 1);
  const after = (await getLead(created.leadId))!;
  assert.equal(after.contact, null);
  assert.equal(after.contactRemovedReason, "expired");
});

await test("刪除整筆資料", async () => {
  const before = (await listLeads(base)).length;
  assert.equal(await deleteLead(leadId), true);
  assert.equal((await listLeads(base)).length, before - 1);
  assert.equal(await getLead(leadId), null);
});

console.log("api handlers");

await test("POST /api/find-home：honeypot 與太快送出回假成功、不寫入", async () => {
  const before = (await listLeads()).length;
  const res = mockRes();
  await findHomeHandler({ method: "POST", headers: {}, body: { ...validInput(), idempotencyKey: "key-eeeeeeeeeeeeeeee", website: "spam" } }, res);
  assert.equal(res.statusCode, 201);
  const res2 = mockRes();
  await findHomeHandler({ method: "POST", headers: {}, body: { ...validInput(), idempotencyKey: "key-ffffffffffffffff", startedAt: Date.now() } }, res2);
  assert.equal(res2.statusCode, 201);
  assert.equal((await listLeads()).length, before);
});

await test("POST /api/find-home：欄位錯誤回 400 fieldErrors；成功回參考碼且不回傳內部判斷", async () => {
  const bad = mockRes();
  await findHomeHandler({ method: "POST", headers: {}, body: { ...validInput(), nickname: "", idempotencyKey: "key-gggggggggggggggg" } }, bad);
  assert.equal(bad.statusCode, 400);
  assert.ok(bad.body.fieldErrors.nickname);
  const ok = mockRes();
  await findHomeHandler({ method: "POST", headers: {}, body: { ...validInput(), contact: { channel: "wechat", value: "wx_tester" }, idempotencyKey: "key-hhhhhhhhhhhhhhhh", startedAt: Date.now() - 60_000 } }, ok);
  assert.equal(ok.statusCode, 201);
  assert.deepEqual(Object.keys(ok.body), ["refCode"]);
});

await test("/api/leads：沒密碼 401；有密碼可列表、CSV 不含聯絡方式", async () => {
  process.env.LEADS_ADMIN_TOKEN = "test-token-123";
  const denied = mockRes();
  await leadsHandler({ method: "GET", headers: { "x-admin-token": "wrong" }, query: {} }, denied);
  assert.equal(denied.statusCode, 401);
  const list = mockRes();
  await leadsHandler({ method: "GET", headers: { "x-admin-token": "test-token-123" }, query: {} }, list);
  assert.equal(list.statusCode, 200);
  assert.ok(list.body.leads.some((lead: any) => lead.contactChannel === "wechat"));
  assert.equal(JSON.stringify(list.body).includes("wx_tester"), false);
  const csv = mockRes();
  await leadsHandler({ method: "GET", headers: { "x-admin-token": "test-token-123" }, query: { export: "csv" } }, csv);
  assert.equal(csv.statusCode, 200);
  assert.equal(String(csv.body).includes("wx_tester"), false);
  assert.ok(String(csv.body).includes("保留中（未匯出）"));
});

await test("/api/leads?task=purge 需要 CRON_SECRET", async () => {
  delete process.env.CRON_SECRET;
  const res = mockRes();
  await leadsHandler({ method: "GET", headers: {}, query: { task: "purge" } }, res);
  assert.equal(res.statusCode, 401);
  process.env.CRON_SECRET = "cron-secret";
  const ok = mockRes();
  await leadsHandler({ method: "GET", headers: { authorization: "Bearer cron-secret" }, query: { task: "purge" } }, ok);
  assert.equal(ok.statusCode, 200);
});

await test("/api/leads：沒設 LEADS_ADMIN_TOKEN 時沿用 ANALYTICS_TOKEN", async () => {
  delete process.env.LEADS_ADMIN_TOKEN;
  process.env.ANALYTICS_TOKEN = "stats-token-456";
  const res = mockRes();
  await leadsHandler({ method: "GET", headers: { "x-admin-token": "stats-token-456" }, query: {} }, res);
  assert.equal(res.statusCode, 200);
});

await test("沒設 CRON_SECRET：只接受 Vercel Cron，且一小時內只跑一次", async () => {
  delete process.env.CRON_SECRET;
  const outsider = mockRes();
  await leadsHandler({ method: "GET", headers: { "user-agent": "curl/8" }, query: { task: "purge" } }, outsider);
  assert.equal(outsider.statusCode, 401);
  const first = mockRes();
  await leadsHandler({ method: "GET", headers: { "user-agent": "vercel-cron/1.0" }, query: { task: "purge" } }, first);
  assert.equal(first.statusCode, 200);
  assert.equal(first.body.skipped, undefined);
  const second = mockRes();
  await leadsHandler({ method: "GET", headers: { "user-agent": "vercel-cron/1.0" }, query: { task: "purge" } }, second);
  assert.equal(second.body.skipped, true);
});

console.log("find-home guardrails");

await test("防呆：正常條件完全不觸發任何提示與後台標籤", () => {
  const normal = evaluateRentGuardrails({
    visaType: "技術・人文知識・國際業務",
    areas: "中野、高圓寺、中央線",
    layouts: ["1K", "1DK"],
    rentIdealMan: "8",
    rentMaxMan: "9.5",
    initialCostMaxMan: "40",
    ageMaxYears: "20",
    structure: "non-wood",
    mustHaves: ["second-floor", "separate-bath", "autolock"],
    adjustable: ["age", "walk"],
  });
  assert.equal(normal.visaOther, null);
  assert.equal(normal.initialCost, null);
  assert.equal(normal.rentMarket, null);
  assert.equal(normal.ageOrStructure, null);
  assert.equal(normal.furnished, null);
  assert.equal(normal.mustHavesLoad, null);
  assert.equal(normal.adjustableKeep, null);
  assert.equal(normal.hasTightCondition, false);
  assert.deepEqual(normal.tags, []);
});

await test("防呆：初期費用 < 2x（含一鍵留空）、2x～4x、>= 4x、留空", () => {
  const typo = evaluateRentGuardrails({ rentIdealMan: "8", rentMaxMan: "10", initialCostMaxMan: "10" });
  assert.equal(typo.initialCost?.id, "initial-cost-typo");
  assert.equal(typo.initialCost?.severity, "strong");
  assert.equal(typo.initialCost?.actionLabel, "先留空（不設上限）");
  assert.match(typo.initialCost!.message, /40～60 萬円/);

  const tight = evaluateRentGuardrails({ rentIdealMan: "8", rentMaxMan: "10", initialCostMaxMan: "30" });
  assert.equal(tight.initialCost?.id, "initial-cost-tight");
  assert.equal(tight.initialCost?.severity, "warn");
  assert.equal(tight.initialCost?.actionLabel, undefined);
  assert.match(tight.initialCost!.message, /40 萬円/);

  const boundary = evaluateRentGuardrails({ rentIdealMan: "8", rentMaxMan: "10", initialCostMaxMan: "40" });
  assert.equal(boundary.initialCost, null);

  const blank = evaluateRentGuardrails({ rentIdealMan: "8", rentMaxMan: "10", initialCostMaxMan: "" });
  assert.equal(blank.initialCost, null);

  // 只填理想月租時也以理想月租作基準
  const idealOnly = evaluateRentGuardrails({ rentIdealMan: "8", rentMaxMan: "", initialCostMaxMan: "10" });
  assert.equal(idealOnly.initialCost?.id, "initial-cost-typo");
});

await test("防呆：地區＋房型低於行情 vs. 正常行情 vs. 真實客人自由文字不誤報", () => {
  assert.ok(matchAreaRates("澀谷區、港區").length === 2);
  assert.equal(matchAreaRates("大阪、中央區").map(r => r.district).join(","), "大阪市中央區");
  assert.equal(matchAreaRates("練馬區(方便到池袋、新宿的地方都可)").map(r => r.district).join(","), "練馬區");

  // 明確指定高價區＋低預算 → 分兩級：遠低於行情（< 65%）亮暖橘「預算過低」、略低於起跳（65%～78%）用米暖「預算偏緊」
  const farLow = evaluateRentGuardrails({ areas: "澀谷區、港區", layouts: ["1K"], rentMaxMan: "8" });
  assert.equal(farLow.rentMarket?.id, "rent-below-market");
  assert.equal(farLow.rentMarket?.severity, "strong");
  assert.ok(farLow.tags.some(t => t.label === "預算過低" && t.severity === "strong"));
  assert.match(farLow.rentMarket!.message, /澀谷區・港區/);
  assert.match(farLow.rentMarket!.message, /市場常見起跳約/);

  const mildLow = evaluateRentGuardrails({ areas: "新宿區", layouts: ["1K"], rentMaxMan: "8.5" });
  assert.equal(mildLow.rentMarket?.id, "rent-below-market");
  assert.equal(mildLow.rentMarket?.severity, "warn");
  assert.ok(mildLow.tags.some(t => t.label === "預算偏緊" && t.severity === "warn"));

  const ok = evaluateRentGuardrails({ areas: "澀谷區", layouts: ["1K"], rentMaxMan: "12" });
  assert.equal(ok.rentMarket, null);

  // 純車站名（繁中／日文漢字／疊字「々」／が・ヶ・ノ／簡體）自動對應所屬行政區行情；不在表內的冷門站跳過不誤報
  assert.equal(matchAreaRates("高圓寺").map(r => r.district).join(","), "杉並區");
  assert.equal(matchAreaRates("高円寺駅").map(r => r.district).join(","), "杉並區");
  assert.equal(matchAreaRates("惠比壽").map(r => r.district).join(","), "澀谷區");
  assert.equal(matchAreaRates("恵比寿").map(r => r.district).join(","), "澀谷區");
  assert.equal(matchAreaRates("表参道").map(r => r.district).join(","), "港區");
  assert.equal(matchAreaRates("五反田站").map(r => r.district).join(","), "品川區");
  assert.equal(matchAreaRates("心斎橋").map(r => r.district).join(","), "大阪市中央區");
  assert.equal(matchAreaRates("自由が丘").map(r => r.district).join(","), "目黑區");
  assert.equal(matchAreaRates("代々木上原").map(r => r.district).join(","), "澀谷區");
  assert.equal(matchAreaRates("御茶ノ水").map(r => r.district).join(","), "千代田區");
  assert.equal(matchAreaRates("涩谷区、丰岛区").map(r => r.district).join(","), "澀谷區,豐島區");
  assert.equal(matchAreaRates("广岛市、横滨市西区").map(r => r.district).join(","), "廣島市（市平均）,橫濱市西區");
  assert.equal(matchAreaRates("龟户、曲町").map(r => r.district).join(","), "江東區,千代田區");
  assert.equal(matchAreaRates("不存在的新車站").length, 0);
  const stationLow = evaluateRentGuardrails({ areas: "恵比寿、六本木", layouts: ["1K"], rentMaxMan: "8" });
  assert.equal(stationLow.rentMarket?.id, "rent-below-market");
  assert.match(stationLow.rentMarket!.message, /澀谷區・港區/);

  // 全表覆蓋驗證：housingMarket 內所有行政區與所有車站，轉成簡體與日文新字體後都 100% 正規化為同一鍵
  const tw2cn = OpenCC.Converter({ from: "tw", to: "cn" });
  const tw2jp = OpenCC.Converter({ from: "tw", to: "jp" });
  for (const rate of rentRates) {
    assert.equal(normalizePlace(tw2cn(rate.district)), normalizePlace(rate.district), `簡體行政區漏字：${rate.district}`);
    assert.equal(normalizePlace(tw2jp(rate.district)), normalizePlace(rate.district), `日文行政區漏字：${rate.district}`);
  }
  for (const stations of Object.values(districtStations)) {
    for (const st of stations) {
      assert.equal(normalizePlace(tw2cn(st.name)), normalizePlace(st.name), `簡體車站漏字：${st.name}`);
      assert.equal(normalizePlace(tw2jp(st.name)), normalizePlace(st.name), `日文車站漏字：${st.name}`);
    }
  }

  // 真實客人常見通勤描述、路線沿線、大縣市、開放字眼 → 全部不可誤判「預算低於行情」
  const noFalsePositiveInputs = [
    "澀谷車站走路十分鐘",
    "澀谷 走路10分鐘",
    "新宿、通勤30分內",
    "到澀谷方便即可",
    "新宿、中央線沿線",
    "澀谷、埼玉",
    "東京 神奈川 埼玉 千葉皆可",
    "池袋車站或鄰近區域",
    "澀谷區為主，附近區也可以",
    "到新宿搭車20分",
    "公司附近、安靜一點",
  ];
  for (const areas of noFalsePositiveInputs) {
    assert.equal(matchAreaRates(areas).length, 0, `不應誤抓單區行情：${areas}`);
    assert.equal(resolveAreaBenchmarkMan(areas, ["1K"]), null, `基準價應為 null：${areas}`);
    const res = evaluateRentGuardrails({ areas, layouts: ["1K"], rentMaxMan: "6" });
    assert.equal(res.rentMarket, null, `不應誤報預算偏緊：${areas}`);
  }

  // Step 1 通勤描述引導：走路／通勤／搭車／分鐘都會溫和提示寫到通勤地點，但括號補充不算
  assert.equal(isCommuteAreaDescription("澀谷車站走路十分鐘"), true);
  assert.equal(isCommuteAreaDescription("澀谷 走路10分鐘"), true);
  assert.equal(isCommuteAreaDescription("到新宿搭車20分"), true);
  assert.equal(isCommuteAreaDescription("練馬區(方便到池袋、新宿的地方都可)"), false);
  assert.equal(isCommuteAreaDescription("中野、高圓寺、中央線"), false);
});

await test("防呆：屋齡 ≤ 15 年／RC 造搭配低預算 vs. 充裕預算", () => {
  const newTight = evaluateRentGuardrails({ areas: "中野區", layouts: ["1K"], rentMaxMan: "9.5", ageMaxYears: "10" });
  assert.equal(newTight.ageOrStructure?.id, "age-or-structure-tight");
  assert.ok(newTight.tags.some(t => t.label === "築淺低預算"));

  const newGenerous = evaluateRentGuardrails({ areas: "中野區", layouts: ["1K"], rentMaxMan: "14", ageMaxYears: "10" });
  assert.equal(newGenerous.ageOrStructure, null);

  const rcTight = evaluateRentGuardrails({ areas: "澀谷區", layouts: ["1K"], rentMaxMan: "11", structure: "rc" });
  assert.equal(rcTight.ageOrStructure?.id, "age-or-structure-tight");

  const rcGenerous = evaluateRentGuardrails({ areas: "澀谷區", layouts: ["1K"], rentMaxMan: "15", structure: "rc" });
  assert.equal(rcGenerous.ageOrStructure, null);

  // 未知地區時以 8.5 萬円作為門檻
  const unknownTight = evaluateRentGuardrails({ areas: "到澀谷方便即可", layouts: ["1K"], rentMaxMan: "8", ageMaxYears: "15" });
  assert.equal(unknownTight.ageOrStructure?.id, "age-or-structure-tight");
  const unknownOk = evaluateRentGuardrails({ areas: "到澀谷方便即可", layouts: ["1K"], rentMaxMan: "10", ageMaxYears: "15", structure: "rc" });
  assert.equal(unknownOk.ageOrStructure, null);
});

await test("防呆：家具家電、雙免、條件 ≥ 6 項、偏緊條件＋維持原條件", () => {
  const furnished = evaluateRentGuardrails({ mustHaves: ["furnished"] });
  assert.equal(furnished.furnished?.id, "furnished");
  assert.equal(furnished.mustHavesLoad, null);

  const doubleZero = evaluateRentGuardrails({ mustHaves: ["no-key-money", "no-deposit"] });
  assert.equal(doubleZero.mustHavesLoad?.id, "must-haves-load");
  assert.match(doubleZero.mustHavesLoad!.message, /同時要求免禮金與免押金/);

  const sixItems = evaluateRentGuardrails({
    mustHaves: ["second-floor", "washbasin", "bidet", "autolock", "elevator", "separate-bath"],
  });
  assert.equal(sixItems.mustHavesLoad?.id, "must-haves-load");
  assert.match(sixItems.mustHavesLoad!.message, /目前勾選的條件較多/);

  const combined = evaluateRentGuardrails({
    mustHaves: ["no-key-money", "no-deposit", "washbasin", "bidet", "autolock", "elevator"],
    adjustable: ["keep"],
  });
  assert.match(combined.mustHavesLoad!.message, /同時指定免禮金、免押金並勾選多項條件/);
  assert.equal(combined.adjustableKeep?.id, "tight-with-keep");

  // 正常條件選「維持原條件」不應誤報
  const keepNormal = evaluateRentGuardrails({
    areas: "中野區",
    layouts: ["1K"],
    rentMaxMan: "12",
    mustHaves: ["separate-bath", "autolock"],
    adjustable: ["keep"],
  });
  assert.equal(keepNormal.adjustableKeep, null);

  // 可養寵物＋低預算＋維持原條件也會觸發維持原條件提醒
  const petKeep = evaluateRentGuardrails({
    areas: "中野區",
    layouts: ["1K"],
    rentMaxMan: "8",
    mustHaves: ["pets"],
    adjustable: ["keep"],
  });
  assert.equal(petKeep.adjustableKeep?.id, "tight-with-keep");
});

await test("防呆：其他簽證填觀光／光觀／尚未申請觸發提醒，配偶簽證不觸發", () => {
  for (const text of ["尚未申請", "配偶簽證，還沒申請"]) {
    const hit = evaluateRentGuardrails({ visaType: "other", visaTypeOther: text });
    assert.equal(hit.visaOther?.id, "visa-not-applied", text);
    assert.doesNotMatch(hit.visaOther!.message, /觀光/);
  }
  for (const text of ["觀光簽", "光觀簽證", "旅遊免簽", "觀光簽證（還沒申請長簽）"]) {
    const hit = evaluateRentGuardrails({ visaType: "other", visaTypeOther: text });
    assert.equal(hit.visaOther?.id, "visa-short-term", text);
    assert.ok(hit.tags.some(t => t.label === "特殊簽證"), text);
  }
  const ok = evaluateRentGuardrails({ visaType: "other", visaTypeOther: "配偶簽證" });
  assert.equal(ok.visaOther, null);
});

await test("防呆：偏緊條件＋勾選希望先看房（內見），正常預算或想儘快申請不觸發", () => {
  const soloTightView = evaluateRentGuardrails(
    { areas: "澀谷區", layouts: ["1K"], occupants: 1, rentMaxMan: "8" },
    { onMatch: "view-first" },
  );
  assert.equal(soloTightView.viewingTight?.id, "tight-with-viewing");
  assert.match(soloTightView.viewingTight!.message, /先行申請或先行契約/);
  assert.ok(soloTightView.tags.some(t => t.label === "偏緊要看房"));

  const multiTightView = evaluateRentGuardrails(
    { areas: "澀谷區", layouts: ["1LDK"], occupants: 2, rentMaxMan: "12" },
    { onMatch: "view-first" },
  );
  assert.equal(multiTightView.viewingTight?.id, "tight-with-viewing");

  const normalView = evaluateRentGuardrails(
    { areas: "中野區", layouts: ["1K"], occupants: 1, rentMaxMan: "12" },
    { onMatch: "view-first" },
  );
  assert.equal(normalView.viewingTight, null);

  const tightApply = evaluateRentGuardrails(
    { areas: "澀谷區", layouts: ["1K"], occupants: 1, rentMaxMan: "8" },
    { onMatch: "apply-asap" },
  );
  assert.equal(tightApply.viewingTight, null);

  // 人在海外、或條件很多時，預算充裕也要提醒；已勾選兩種申請方式就不再建議勾選
  const easy = { conditionFormat: 2, areas: "中野區", layouts: ["1K"], occupants: 1, rentMaxMan: "15", top3: ["elevator"], mustHaves: [] as string[] };
  assert.equal(evaluateRentGuardrails(easy, { onMatch: "view-first" }).viewingTight, null);
  const overseasView = evaluateRentGuardrails({ ...easy, residence: "overseas" }, { onMatch: "view-first" });
  assert.match(overseasView.viewingTight!.message, /人在海外.*建議在下方一併勾選/);
  assert.ok(overseasView.tags.some(t => t.label === "海外要看房"));
  assert.match(evaluateRentGuardrails({ ...easy, mustHaves: ["autolock", "balcony", "south-facing", "separate-bath", "second-floor"] }, { onMatch: "view-first" }).viewingTight!.message, /^條件較多時/);
  assert.doesNotMatch(evaluateRentGuardrails({ ...easy, residence: "overseas" }, { onMatch: "view-first", applicationRoutes: ["advance-application", "advance-contract"] }).viewingTight!.message, /建議在下方/);

  // 月租充裕、僅初期費用誤填（< 2x）時，不誤觸 Step 3 競爭激烈看房提醒
  const typoOnlyView = evaluateRentGuardrails(
    { areas: "中野區", layouts: ["1K"], occupants: 1, rentMaxMan: "13", initialCostMaxMan: "10" },
    { onMatch: "view-first" },
  );
  assert.equal(typoOnlyView.initialCost?.id, "initial-cost-typo");
  assert.equal(typoOnlyView.viewingTight, null);
});

const newForm = (patch: Record<string, unknown> = {}) => {
  const form = validInput();
  Object.assign(form.requirement, { conditionFormat: 2, furnishing: "own", initialCostReady: "ok", ageMaxYears: "",
    ...buildConditions(["non-wood", "free-internet"], ["elevator"], false), ...patch });
  return form;
};

await test("新版條件題：一定要有最多 3 項、家具與初期費用必填，文字版分開列出", () => {
  const value = validateSubmission(newForm()).value!.requirement;
  assert.deepEqual(mustConditions(value), ["non-wood", "free-internet"]);
  assert.deepEqual(niceConditions(value), ["elevator"]);
  const text = requirementText(null, value);
  assert.match(text, /一定要有：非木造（鐵骨造以上）、免費網路/);
  assert.match(text, /有的話更好：電梯/);
  assert.match(text, /能否接受空屋：可以，家具家電自行準備/);
  assert.match(text, /初期費用：可以準備（理想約 34～51、最高約 40～60 萬円）/);
  assert.doesNotMatch(text, /最不能妥協|想要的條件/);

  const four = validateSubmission(newForm({ top3: ["elevator", "autolock", "pets"], mustHaves: ["elevator", "autolock", "separate-bath"], structure: "rc", structureRank: 1 })).value!.requirement;
  assert.ok(mustConditions(four).length <= 3);
  const missing = validateSubmission(newForm({ furnishing: undefined, initialCostReady: undefined, top3: [], structureRank: undefined })).errors!;
  assert.ok(missing.furnishing && missing.initialCostReady && missing.top3);
  assert.ok(validateSubmission(newForm({ furnishing: "required" })).value!.requirement.mustHaves.includes("furnished"), "費用試算與雷達仍讀得到家具條件");
  const only = validateSubmission(newForm(buildConditions(["rc"], [], false))).value!.requirement;
  assert.deepEqual(mustConditions(only), ["rc"], "只選建築結構也能送出");
});

await test("改版相容：舊頁面仍可送出、舊資料顯示不變、舊草稿可以接著填", () => {
  const old = validateSubmission(validInput()).value!.requirement;
  assert.equal(old.conditionFormat, undefined);
  assert.match(requirementText(null, old), /想要的條件：.*\n?/);
  assert.match(requirementText(null, old), /最不能妥協：電梯/);
  const draft = emptyFindHomeForm();
  Object.assign(draft.requirement, { conditionFormat: undefined, mustHaves: ["furnished", "elevator", "pets"], top3: ["furnished", "elevator"], structure: "rc" });
  const next = upgradeFindHomeForm(draft).requirement;
  assert.equal(next.furnishing, "required");
  assert.deepEqual(mustConditions(next), ["elevator"]);
  assert.deepEqual(niceConditions(next), ["rc", "pets"]);
});

await test("合併提醒：低預算點名非木造、網路給替代做法；加分條件與寬裕預算不提醒", () => {
  const run = (rentMaxMan: string, must: string[], nice: string[] = [], extra = {}) =>
    evaluateRentGuardrails({ conditionFormat: 2, areas: "新宿區", layouts: ["1K"], rentMaxMan, ...buildConditions(must, nice, false), ...extra });
  const tight = run("10", ["non-wood", "free-internet"]);
  assert.equal(tight.rentMarket, null);
  assert.match(tight.summary!.message, /接近或低於行情.*其中「非木造」.*「免費網路」多數情況可在入住後自行申辦/);
  assert.match(run("8", ["non-wood"]).summary!.message, /常見起跳約 10 萬円，高於您的月租上限/);
  assert.equal(run("10", ["second-floor"], ["non-wood", "free-internet"]).summary, null, "有的話更好不算限制");
  assert.equal(run("16", ["non-wood", "elevator", "free-internet"]).summary, null);
  const age = run("12", ["second-floor"], [], { ageMaxYears: "10" }).summary!.message;
  assert.match(age, /屋齡 10 年內.*放寬到 20 年內/);
  assert.doesNotMatch(age, /RC/);
  const three = run("9", ["rc", "elevator", "autolock"], [], { ageMaxYears: "10" }).summary!.message;
  assert.match(three, /「RC 造」與「電梯」/);
  assert.doesNotMatch(three, /一樓門禁|屋齡/, "最多點名兩項");
  assert.equal(run("9", ["non-wood"], [], { areas: "中央線沿線" }).summary, null, "只寫路線時沒有行情可比");
  assert.match(rentHint("中央線沿線", ["1K"]), /新宿區約.*中野區約.*足立區約/);
  assert.match(rentHint("練馬區", ["1K"]), /練馬區的 1K/);
  assert.equal(referenceRents().length, 23, "23 區都要列出");
  assert.equal(referenceRents(undefined, false).length, 6);
  for (const region of REFERENCE_REGIONS) {
    const rows = referenceRents(region);
    assert.ok(rows.length > 0 && rows.every((row, index) => index === 0 || row.k1 <= rows[index - 1].k1), region);
    assert.ok(rows.every(row => [row.r1, row.k1, row.ldk1].every(value => value > 0)), region);
  }
  for (const region of ["東京 23 區", "神奈川", "大阪"]) assert.equal(referenceRents(region, false).length, 6, region);
  // 屋齡、構造沿用租屋健檢的加減價：中野區係數 1，正好等於原始金額
  const nakano = (age?: string, structure?: string) => referenceRents(undefined, true, age, structure).find(row => row.district === "中野區")!.k1;
  assert.deepEqual([nakano(), nakano("within15"), nakano("over30"), nakano("from15to30", "wood"), nakano("within15", "elevator")].map(value => value.toFixed(1)),
    ["10.0", "10.5", "9.5", "9.0", "11.0"]);
});

await test("後台摘要自動帶出租房條件標籤，買房不產生", () => {
  const tightRent = validInput();
  tightRent.requirement.areas = "澀谷區";
  tightRent.requirement.layouts = ["1K"];
  tightRent.requirement.rentIdealMan = "7";
  tightRent.requirement.rentMaxMan = "8";
  tightRent.requirement.initialCostMaxMan = "10";
  tightRent.requirement.mustHaves = ["furnished", "no-key-money", "no-deposit"];
  tightRent.requirement.top3 = ["furnished"];
  tightRent.requirement.adjustable = ["keep"];
  tightRent.decision.onMatch = "view-first";
  const val = validateSubmission(tightRent).value!;
  const summary = toSummary({
    id: "TESTLEADGUARD001", refCode: "FH-GRD1", ver: 1,
    createdAt: "2026-12-19T00:00:00Z", updatedAt: "2026-12-19T00:00:00Z",
    source: "line", dealType: "rent", nickname: "測試", contact: null, contactTimes: [],
    requirement: val.requirement, decision: val.decision,
    admin: { status: "new", feasibility: "unknown", tags: [], notes: "" },
    dims: computeDimensions(val.requirement, val.decision),
    notify: { status: "sent" }, revisions: [], events: [], consents: [],
  });
  const labels = (summary.guardrailTags ?? []).map(t => t.label);
  assert.ok(labels.includes("初期疑誤填"));
  assert.ok(labels.includes("預算過低"));
  assert.ok(labels.includes("家具家電"));
  assert.ok(labels.includes("雙免"));
  assert.ok(labels.includes("維持原條件"));
  assert.ok(labels.includes("偏緊要看房"));
});

console.log(`\n${passed} passed`);
