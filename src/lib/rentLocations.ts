import { districtStations, rentRates } from "../data/housingMarket.js";
import { toJapanesePlaceName, toJapaneseStationName } from "./transit.js";
import { isGraphStation, stationsWithinHops } from "./localTransitRoute.js";
import type { RentSearchCriteria } from "./rentAnalysis.js";

const placeKey = (value: string) => toJapanesePlaceName(value).replace(/\s/g, "");
const stationKey = (value: string) => placeKey(toJapaneseStationName(value));
const districtNames = new Map(rentRates.map(rate => [placeKey(rate.district), rate.district]));
const stationLocations = new Map<string, { name: string; districts: Set<string> }>();
const lineKey = (value: string) => placeKey(value).replace(/^JR/i, "").replace(/沿線$/, "");
const lineNames = new Map(Object.values(districtStations).flatMap(stations => stations.flatMap(station =>
  station.lines.map(line => [lineKey(line), line] as const))));
for (const [district, stations] of Object.entries(districtStations)) {
  for (const station of stations) {
    const key = stationKey(station.name);
    const location = stationLocations.get(key) || { name: station.name, districts: new Set<string>() };
    location.districts.add(district);
    stationLocations.set(key, location);
  }
}

const NEARBY_STATION_HOPS = 3;

/**
 * 真實存在、但行情資料沒有收錄的車站（例如早稻田），改用最近的已收錄車站推估所在行政區。
 * 行情資料只收錄部分車站，少了這一步，一個沒收錄的站名就會讓整份評估沒有結果。
 * 已收錄、不存在的車站，以及行政區名稱都回傳空陣列。
 */
export function nearbyStationDistricts(input: string): string[] {
  return [...new Set(nearbyStationNames(input).flatMap(name => [...(stationLocations.get(stationKey(name))?.districts || [])]))];
}

const nearbyCache = new Map<string, string[]>();
/** 最近的已收錄車站；輸入本身已收錄或不存在時為空。 */
export function nearbyStationNames(input: string): string[] {
  const cached = nearbyCache.get(input);
  if (cached) return cached;
  const names = findNearbyStationNames(input);
  if (nearbyCache.size < 2000) nearbyCache.set(input, names);
  return names;
}

function findNearbyStationNames(input: string): string[] {
  const key = stationKey(input);
  if (!key || stationLocations.has(key) || /[都府県市区町村]$/.test(key) || !isGraphStation(input)) return [];
  for (let hops = 1; hops <= NEARBY_STATION_HOPS; hops += 1) {
    const names = [...stationsWithinHops(input, hops)]
      .flatMap(name => stationLocations.get(stationKey(name))?.name || []);
    if (names.length) return [...new Set(names)];
  }
  return [];
}

/** 都道府縣範圍不能被當成同名車站或市區，例如「東京、千葉皆可」。 */
const prefectures = [...new Set(rentRates.map(rate => rate.region))];
export function normalizeRentPrefecture(input: string): string | null {
  const key = placeKey(input).replace(/(?:皆可|均可|都可|都可以|都行|全域|全境|不限|一帶|一帯|周邊|周辺)$/g, "");
  return prefectures.find(region => {
    const name = placeKey(region);
    return key === name || key === name.replace(/[都府県縣]$/, "") || key.replace(/[県縣]$/, "") === name;
  }) || null;
}

/**
 * 把使用者寫的行政區對到行情資料的行政區。
 *
 * 完全相符一律優先：「北區」是東京的北區，不能連帶納入橫濱市港北區、名古屋市北區。
 * 其次才是省略「市」的寫法（大阪北區）與整個城市（橫濱市）。
 * 「中區」「西區」這類好幾個城市都有、東京卻沒有的名稱回傳空陣列，由畫面請使用者補上城市。
 */
export function matchRentDistricts(input: string): string[] {
  const key = placeKey(input);
  if (!key) return [];
  const exact = districtNames.get(key);
  if (exact) return [exact];
  const names = [...districtNames];
  const withoutCity = names.filter(([name]) => name.replace("市", "") === key).map(([, district]) => district);
  if (withoutCity.length) return withoutCity;
  // 前面多寫了都道府縣，例如「東京都新宿區」：取最長的相符名稱，避免「大阪府大阪市北區」被認成東京的北區。
  // 前面剩下的字必須是都道府縣或城市，「港北區」才不會被認成「港＋北區」。
  const embedded = names.filter(([name]) => {
    const prefix = key.slice(0, -name.length);
    return key.endsWith(name) && (/[都道府縣県市]$/.test(prefix) || normalizeRentPrefecture(prefix) !== null);
  }).sort((a, b) => b[0].length - a[0].length)[0];
  if (embedded) return [embedded[1]];
  const partial = names.filter(([name]) => name.includes(key));
  const cities = new Set(partial.map(([name]) => name.includes("市") ? name.slice(0, name.indexOf("市")) : name));
  if (/^.区$/.test(key) && cities.size > 1) return [];
  return partial.map(([, district]) => district);
}

/** 修正模型把車站放入行政區、合併多地點或使用日文漢字的情形；未知地點仍保留待確認。 */
export function normalizeRentLocations(criteria: RentSearchCriteria): RentSearchCriteria {
  const districts = new Set<string>();
  const stations = new Set<string>();
  const lines = new Set<string>([...(criteria.lines || []), criteria.line].filter((value): value is string => Boolean(value)));
  const tokens = (values: (string | null | undefined)[]) => values
    .filter((value): value is string => typeof value === "string")
    .flatMap(value => stationLocations.has(stationKey(value)) ? [value.trim()] : value.split(/[、,，/／|\s]+/).map(part => part.trim()).filter(part => Boolean(part) && !/^(?:皆可|均可|都可|都可以|不限)$/.test(part)));
  const addLine = (input: string) => {
    const line = lineNames.get(lineKey(input));
    if (!line) return false;
    lines.add(line);
    return true;
  };
  const addStation = (input: string) => {
    const location = stationLocations.get(stationKey(input));
    if (!location) {
      const nearby = nearbyStationDistricts(input);
      if (!nearby.length) return false;
      stations.add(input);
      // 推估結果只在使用者沒有指定附近行政區時採用，避免把範圍擴到沒選的區。
      if (!nearby.some(district => districts.has(district))) nearby.forEach(district => districts.add(district));
      return true;
    }
    stations.add(location.name);
    location.districts.forEach(district => districts.add(district));
    return true;
  };
  for (const input of tokens([...(criteria.districts || []), criteria.district])) {
    const region = normalizeRentPrefecture(input);
    if (region) { districts.add(region); continue; }
    const key = placeKey(input);
    const district = districtNames.get(key) || districtNames.get(`${key}区`) || districtNames.get(`${key}市`);
    if (district) districts.add(district);
    else if (!addLine(input) && !addStation(input)) districts.add(input);
  }
  for (const input of tokens([...(criteria.stations || []), criteria.station])) {
    if (!addLine(input) && !addStation(input)) stations.add(input);
  }
  return {
    ...criteria,
    district: [...districts][0] || null,
    districts: [...districts],
    station: criteria.station ? [...stations][0] || null : null,
    stations: [...stations],
    lines: [...lines],
  };
}
