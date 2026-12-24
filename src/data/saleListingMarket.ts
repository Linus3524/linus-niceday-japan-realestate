import type { LayoutCode } from "./housingMarket.js";
import { atHomeSaleSnapshotMeta, atHomeSaleSnapshots } from "./atHomeSaleSnapshot.js";
import { mlitBuySnapshots } from "./mlitBuySnapshot.js";
import { getReinsSaleListingBenchmark, type ReinsSaleListingBenchmark } from "./reinsSaleMarket.js";

export interface PublicSaleListingBenchmark {
  kind: "public_listing_average";
  market: string;
  period: string;
  averageListingPriceYen: number;
  sourceUrl: string;
  sourceLabel: string;
  scopeLabel: string;
}

export type SaleListingBenchmark = PublicSaleListingBenchmark | ReinsSaleListingBenchmark;

export const publicSaleMarketCrossChecks = [
  { label: "At Home", url: "https://www.athome.co.jp/mansion/chuko/souba/", role: "numeric_snapshot" as const },
  { label: "SUUMO", url: "https://suumo.jp/ms/chuko/soba/", role: "manual_cross_check" as const },
  { label: "LIFULL HOME'S", url: "https://www.homes.co.jp/mansion/chuko/price/", role: "manual_cross_check" as const },
];

/**
 * 刊登平均與同區同房型實際成交中位數的合理倍率。
 * 刊登件數少的市場，平均會被少數幾間拉走（例如名古屋市 2LDK 刊登 695 萬、成交 3,050 萬），
 * 拿去對照會讓客人看到錯誤的「高於在售行情」。
 */
export const LISTING_TO_TRADE_RATIO = { min: 0.6, max: 2 } as const;

export function isPlausibleListingPrice(listingPriceYen: number, tradeMedianYen: number | null | undefined): boolean {
  if (!tradeMedianYen || tradeMedianYen <= 0) return true;
  const ratio = listingPriceYen / tradeMedianYen;
  return ratio >= LISTING_TO_TRADE_RATIO.min && ratio <= LISTING_TO_TRADE_RATIO.max;
}

/** 刊登平均與實際成交差距過大時不採用，改用 REINS 開價比例；沒有 REINS 資料的地區回傳 null。 */
export function getSaleListingBenchmark(region: string, district: string, layout: LayoutCode): SaleListingBenchmark | null {
  const row = atHomeSaleSnapshots.find(item => item.region === region && item.district === district);
  const averageListingPriceYen = row?.askingPrices[layout] ?? null;
  const tradeMedianYen = mlitBuySnapshots.find(item =>
    item.region === region && item.district === district && item.layout === layout)?.medianTradePriceYen;
  if (row && averageListingPriceYen && averageListingPriceYen > 0 && isPlausibleListingPrice(averageListingPriceYen, tradeMedianYen)) {
    return {
      kind: "public_listing_average",
      market: `${district}・同房型群中古公寓`,
      period: atHomeSaleSnapshotMeta.capturedAt,
      averageListingPriceYen,
      sourceUrl: row.sourceUrl,
      sourceLabel: atHomeSaleSnapshotMeta.sourceLabel,
      scopeLabel: `${district}・格局別`,
    };
  }
  return getReinsSaleListingBenchmark(region);
}
