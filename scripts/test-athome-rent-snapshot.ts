import assert from "node:assert/strict";
import { atHomeRentSnapshotMeta, atHomeRentSnapshots } from "../src/data/atHomeRentSnapshot.js";
import { rentRates } from "../src/data/housingMarket.js";
import { atHomeNationwideRentSnapshotMeta, atHomeNationwideRentSnapshots } from "../src/data/atHomeNationwideRentSnapshot.js";
import { getNationwideRentBenchmark } from "../src/data/nationwideRentMarket.js";

assert.equal(atHomeRentSnapshots.length, 210, "At Home snapshot must cover every site district");
assert.equal(new Set(atHomeRentSnapshots.map(row => `${row.region}|${row.district}`)).size, 210, "district keys must be unique");

assert.equal(atHomeRentSnapshotMeta.capturedAt, atHomeNationwideRentSnapshotMeta.capturedAt, "rent page and nationwide snapshot dates must match");
const nationwideByUrl = new Map(atHomeNationwideRentSnapshots.map(row => [row.sourceUrl, row]));

for (const row of atHomeRentSnapshots) {
  assert.match(row.sourceUrl, /^https:\/\/www\.athome\.co\.jp\/chintai\/souba\//);
  for (const layout of ["r1", "k1", "ldk1", "ldk2", "ldk3"] as const) {
    assert.ok(Number.isInteger(row[layout]) && row[layout] > 0, `${row.district} ${layout} must be a positive monthly rent`);
  }
  // 行情頁必須與每月更新的全國快照同步，避免只更新其中一份、日期停在舊資料。
  const source = nationwideByUrl.get(row.sourceUrl);
  for (const layout of ["r1", "k1", "ldk1", "ldk2", "ldk3"] as const) {
    if (row.fallbackLayouts?.includes(layout)) assert.ok(!source?.rents[layout], `${row.district} ${layout} fallback must be missing at source`);
    else assert.equal(row[layout], source?.rents[layout], `${row.district} ${layout} must match the nationwide snapshot`);
  }
}

const fallbacks = atHomeRentSnapshots.flatMap(row => (row.fallbackLayouts || []).map(layout => `${row.district}|${layout}`));
assert.ok(fallbacks.length <= 20, `too many At Home layout fallbacks: ${fallbacks.join("、")}`);
const limitedRows = atHomeRentSnapshots.filter(row => row.fallbackLayouts?.length).length;
assert.equal(rentRates.length, 210);
assert.equal(rentRates.filter(row => row.verificationStatus === "verified_source").length, 210 - limitedRows);
assert.equal(rentRates.filter(row => row.verificationStatus === "researched_limited").length, limitedRows);
assert.ok(rentRates.every(row => row.sourceDate === atHomeRentSnapshotMeta.capturedAt));
assert.ok(rentRates.every(row => [row.r1, row.k1, row.ldk1, row.ldk2, row.ldk3]
  .every(value => /^\d+(?:\.\d)?$/.test(value || ""))), "display rent values must use at most one decimal place");

assert.ok(atHomeNationwideRentSnapshots.length >= 1_150, "nationwide snapshot must retain broad municipality coverage");
assert.equal(atHomeNationwideRentSnapshots.length, atHomeNationwideRentSnapshotMeta.municipalityCount);
assert.equal(new Set(atHomeNationwideRentSnapshots.map(row => `${row.region}|${row.district}`)).size, atHomeNationwideRentSnapshots.length);
assert.equal(new Set(atHomeNationwideRentSnapshots.map(row => row.region)).size, 47);
assert.ok(atHomeNationwideRentSnapshotMeta.layoutValueCount >= 4_500);
for (const row of atHomeNationwideRentSnapshots) {
  assert.ok(Object.values(row.rents).some(value => value !== null), `${row.region}/${row.district} must have a source value`);
  for (const value of Object.values(row.rents)) assert.ok(value === null || (Number.isInteger(value) && value > 0));
}
const matsumoto = getNationwideRentBenchmark("長野", "松本市", "k1");
// 行情每月滾動更新，不寫死數值；只確認有值且落在地方都市 1K 的合理區間。
assert.ok(matsumoto && matsumoto.medianRentYen >= 30_000 && matsumoto.medianRentYen <= 80_000,
  `松本市 1K rent out of plausible range: ${matsumoto?.medianRentYen}`);
assert.match(matsumoto?.sourceUrl || "", /athome\.co\.jp\/chintai\/souba\/nagano\/matsumoto-city/);
assert.equal(getNationwideRentBenchmark("沖繩", "石垣市", "k1"), null);

console.log(`At Home rent: curated ${atHomeRentSnapshots.length} districts; nationwide ${atHomeNationwideRentSnapshotMeta.municipalityCount} municipalities / ${atHomeNationwideRentSnapshotMeta.layoutValueCount} layout values`);
