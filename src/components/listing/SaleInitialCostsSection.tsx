import { CostSummary } from "../ui/CostSummary";
import { informationStyle } from "../../lib/ui/informationStyles";
import { DetailsToggle } from "../ui/DetailsToggle";
import {
Info,
Wallet
} from "lucide-react";
import type { ListingHealthCheckModel } from '../../hooks/useListingHealthCheckController';
import { formatYen } from '../../lib/listing/formatters';

interface SaleInitialCostsSectionProps {
  model: Pick<
    ListingHealthCheckModel,
    | "saleInitialCosts"
    | "isSpecialSale"
    | "taxEstimationSummary"
    | "showSaleCostsDetails"
    | "setShowSaleCostsDetails"
    | "specialSale"
    | "acquisitionTaxAssessment"
  >;
}

export function SaleInitialCostsSection({ model }: SaleInitialCostsSectionProps) {
  const {
    saleInitialCosts,
    isSpecialSale,
    taxEstimationSummary,
    showSaleCostsDetails,
    setShowSaleCostsDetails,
    specialSale,
    acquisitionTaxAssessment,
  } = model;
  return (<>{saleInitialCosts && (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#00A174]">
          <Wallet className="h-4 w-4 text-[#00A174]" />
          <span>買方交屋諸費用試算</span>
        </div>
        <span className={informationStyle.source}>
          {isSpecialSale ? "土地建物與營業用途需逐項核對" : "日本中古大樓諸費用常態約佔房價 5%～7%"}
        </span>
      </div>

      {/* 總額預估 Banner */}
      <CostSummary action={<DetailsToggle expanded={showSaleCostsDetails} onToggle={() => setShowSaleCostsDetails(!showSaleCostsDetails)} />}>
          <p className="text-xs font-bold text-[#00A174]">{isSpecialSale ? "已列交屋費用小計（部分項目需另行確認）" : "買方交屋諸費用預估總額"}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <p className={`flex flex-wrap items-center gap-1.5 ${informationStyle.amount}`}>
              <span className="text-sm font-semibold leading-none text-[#66736C]">約</span>
              <span className="leading-none tabular-nums">{formatYen(saleInitialCosts.total)}</span>
            </p>
            <span className="border border-[#9EE2CF] bg-[#E6F6F1] px-2 py-0.5 text-xs font-bold text-[#00A174]">
              約佔物件總價 {typeof saleInitialCosts?.percentageOfPrice === "number" && !isNaN(saleInitialCosts.percentageOfPrice) ? saleInitialCosts.percentageOfPrice.toFixed(1) : "—"}%
            </span>
          </div>
          <p className={`mt-2.5 ${informationStyle.note}`}>
            {isSpecialSale ? "先依已列項目估算，取得稅需確認登記用途後另計；仲介費先以法定上限估算。" : "依日本常見標準估算仲介費、印紙稅、固都稅日割與管修預繳；"}
            {taxEstimationSummary
              ? `稅費先依圖紙推算（${taxEstimationSummary}），簽約前再以正式文件核對。`
              : "稅費先依圖紙推算，簽約前再以正式文件核對。"}
          </p>
      </CostSummary>

      {/* 項目逐筆拆解表格。同租賃那張表：手機上用左右滑動看完整，不把欄位擠成一個字一行。 */}
      {showSaleCostsDetails && (
        <div className="reveal-in mt-4 overflow-x-auto border border-[#DDE3DF]">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className={informationStyle.tableHead}>
              <tr>
                <th className="p-2.5 font-bold whitespace-nowrap">費用項目</th>
                <th className="p-2.5 text-right font-bold whitespace-nowrap w-[110px]">預估金額</th>
                <th className="p-2.5 font-bold min-w-[360px]">計算標準與法定依據</th>
              </tr>
            </thead>
            <tbody className={informationStyle.tableBody}>
              {saleInitialCosts.items.filter(item => (!isSpecialSale || item.id !== "managementPrepayment") && (specialSale.kind !== "land" || item.id !== "insurance")).map(item => (
                <tr key={item.id} className="hover:bg-[#F5F8F6]">
                  <td className="p-2.5 font-bold text-[#1A2A22] whitespace-nowrap">{item.name}</td>
                  <td className={informationStyle.detailAmount}>
                    {item.id === "acquisitionTax" && acquisitionTaxAssessment?.amount == null ? "待核對，未計入" : formatYen(item.amount)}
                  </td>
                  <td className={`p-2.5 ${informationStyle.note}`}>{item.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {showSaleCostsDetails && (
        <p className="mt-2 text-[11px] leading-relaxed text-[#66736C] md:hidden">※ 表格可左右滑動，查看預估金額與計算依據。</p>
      )}

      <div className={`mt-4 ${informationStyle.caution}`}>
        <div className={`mb-2 ${informationStyle.cautionTitle}`}>
          <Info className="h-4 w-4 text-[#854D0E]" />
          <span>買方交屋初期費用試算說明與資金準備：</span>
        </div>
        <ul className="space-y-1.5 text-xs leading-relaxed text-[#854D0E]">
          <li className="flex items-start gap-1.5">
            <span className="font-bold text-[#854D0E]">•</span>
            <span>
              <strong className="text-[#1A2A22]">固都稅日割：</strong>
              目前先以<strong>今天到年底的天數</strong>估算；正式成交時會由司法書士依實際交屋日按日結算。
            </span>
          </li>
          <li className="flex items-start gap-1.5">
            <span className="font-bold text-[#854D0E]">•</span>
            <span>
              <strong className="text-[#1A2A22]">{isSpecialSale ? "建物維護與預備金：" : "管理費與修繕金預繳："}</strong>
              {specialSale.kind === "land" ? "土地另外需要評估拆除、整地或建築預算，沒有大樓管修預繳項目。" : isSpecialSale ? "整棟或透天需要自行預留屋頂、外牆與設備維護預算，沒有大樓管修預繳項目。" : "中古大樓交屋時通常會先預繳約 3 個月的管理費與修繕積立金，實際期數依管理組合通知確認。"}
            </span>
          </li>
          <li className="flex items-start gap-1.5">
            <span className="font-bold text-[#854D0E]">•</span>
            <span>
              <strong className="text-[#1A2A22]">稅費參考說明：</strong>
              登記免許稅、不動產取得稅與固都稅先依圖紙條件與法定稅率估算，之後會再對照賣方提供的固定資產評價證明書確認精確金額。
            </span>
          </li>
        </ul>
      </div>
    </div>
  )}</>);
}
