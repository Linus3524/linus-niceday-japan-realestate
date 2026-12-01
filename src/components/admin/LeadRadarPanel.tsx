import { ArrowUpRight, RefreshCw } from "lucide-react";
import type { LeadRadar } from "../../lib/findHome/radar";

export const RADAR_LABEL: Record<LeadRadar["status"], string> = {
  queued: "等待搜尋", review: "待補條件", complete: "搜尋完成", partial: "部分來源完成", failed: "搜尋未完成",
};
const SOURCE_LABEL: Record<string, string> = {
  login_required: "需重新登入", skipped: "未查詢", config_required: "尚未接通",
  success: "完成", success_zero: "完成 · 0 件", incomplete: "結果不完整", failed: "查詢失敗",
};
const VISA_STYLE = { ok: "border-[#9EE2CF] bg-[#F0FAF6] text-[#007755]", ng: "border-[#F5B5B5] bg-[#FEF2F2] text-[#B42318]", check: "border-[#FDE047] bg-[#FEF9C3] text-[#854D0E]" } as const;
const VISA_ICON = { ok: "✓", ng: "✕", check: "?" } as const;
const yen = (value?: number) => value === undefined ? "待確認" : "¥" + value.toLocaleString("ja-JP");

export function LeadRadarPanel({ radar, online, busy, stopped, onQueue, onRefresh, onEditArea }: {
  radar?: LeadRadar;
  online: boolean;
  busy: boolean;
  stopped: boolean;
  onQueue: () => void;
  onRefresh: () => void;
  onEditArea?: () => void;
}) {
  const unresolved = radar?.unresolved ?? [];
  const partialScope = unresolved.length > 0;
  const criteria = radar?.criteria;
  const result = radar?.result;
  const facts = criteria ? [
    [criteria.mode === "rent" ? "每月含管理費上限" : "搜尋價格上限", yen(criteria.maxMonthly ?? criteria.maxPrice)],
    ["地區／車站／路線", [...criteria.regions, ...criteria.stations, ...criteria.routes].join("、") || "待補"],
    ...(partialScope ? [["未納入搜尋", unresolved.join("、")]] : []),
    ["物件種類", criteria.kinds.join("、") || "不限"],
    ["格局", criteria.layouts.join("、") || "依問卷核對"],
    ["面積", criteria.minArea ? criteria.minArea + " ㎡起" : "不限"],
    ["步行", criteria.maxWalk ? criteria.maxWalk + " 分內" : "不限"],
    ["屋齡", criteria.maxAge ? criteria.maxAge + " 年內" : "不限"],
    ["設備", criteria.required.join("、") || "不限"],
  ] : [];

  return (
    <section aria-label="房源雷達" className="space-y-4 border border-[#DDE3DF] bg-white p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-lg font-bold">房源雷達</h3>
          <p className="mt-1 text-xs text-[#3F5147]">{stopped ? "案件暫停搜尋" : radar ? RADAR_LABEL[radar.status] : "尚未建立條件"} ・ {online ? "Mac 最近已連線" : "等待 Mac 上線"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onRefresh} disabled={busy} className="inline-flex min-h-10 items-center gap-1.5 border border-[#DDE3DF] px-3 text-xs font-bold text-[#3F5147] hover:border-[#00A174] disabled:opacity-50">
            <RefreshCw className="h-3.5 w-3.5" /> 更新
          </button>
          <button type="button" onClick={onQueue} disabled={busy || stopped || radar?.status === "queued"} className="min-h-10 bg-[#1A2A22] px-3 text-xs font-bold text-white hover:bg-[#00A174] disabled:opacity-50">
            {radar ? "依問卷重新搜尋" : "建立條件並搜尋"}
          </button>
        </div>
      </header>

      {criteria && <dl className="grid grid-cols-2 gap-3 border-y border-[#DDE3DF] py-3 sm:grid-cols-4">
        {facts.map(([label, value]) => <div key={label}><dt className="text-xs text-[#66736C]">{label}</dt><dd className="mt-0.5 break-words text-sm font-semibold">{value}</dd></div>)}
      </dl>}
      {!!radar?.review.length && <ul className="list-disc space-y-1 bg-[#FAFCFB] p-3 pl-7 text-xs text-[#3F5147]">
        {radar.review.map(note => <li key={note}>{note}</li>)}
      </ul>}
      {(partialScope || radar?.status === "review") && onEditArea && <button type="button" onClick={onEditArea} className="text-xs font-bold text-[#007755] hover:underline">
        修改需求的地區或預算
      </button>}

      {result && <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-bold">候選房源</h4>
            <p className="text-xs text-[#66736C]">
              {new Date(result.checkedAt).toLocaleString("zh-TW", { timeZone: "Asia/Tokyo" })}（日本時間）
            </p>
          </div>
          <a href="/?tool=listing#calculator" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-[#007755] hover:underline">開啟物件健檢 <ArrowUpRight className="h-3.5 w-3.5" /></a>
        </div>
        {result.candidates.length ? <ul className="divide-y divide-[#DDE3DF] border border-[#DDE3DF]">
          {result.candidates.map((row, index) => <li key={index} className="flex flex-wrap justify-between gap-2 p-3">
            <div className="min-w-0">
              <p className="break-words text-sm font-bold">{row.name}</p>
              <p className="text-xs text-[#66736C]">{[row.address, row.source, row.layout, row.area ? row.area + " ㎡" : ""].filter(Boolean).join("・")}</p>
              {row.manager && <p className="text-xs text-[#66736C]">管理：{row.manager}</p>}
            </div>
            <div className="text-right">
              <p className="font-jost text-sm font-bold">{yen(row.price)}</p>
              <p className="text-xs text-[#3F5147]">{row.status}{row.needsReview ? "・條件待核對" : ""}</p>
              {row.visa && <p title={[row.manager, ...row.visa.reasons].filter(Boolean).join("\n")} className={`mt-1 inline-block border px-1.5 py-0.5 text-[11px] font-bold ${VISA_STYLE[row.visa.level]}`}>{VISA_ICON[row.visa.level]} {row.visa.label}</p>}
            </div>
          </li>)}
        </ul> : <p className="text-sm text-[#66736C]">{result.complete ? (partialScope ? "已查完本輪已辨識範圍，沒有符合條件的候選；未辨識的地點沒有查。" : "已查完本輪來源，沒有符合條件的候選。") : "本輪沒有可顯示的候選。請查看下方的來源狀態。"}</p>}
        <details className="border-t border-[#DDE3DF] pt-3">
          <summary className="cursor-pointer text-sm font-bold">搜尋來源（{result.sources.length}）</summary>
          {result.sources.length ? <ul className="mt-2 divide-y divide-[#DDE3DF]">
            {result.sources.map((source, index) => <li key={index} className="py-2 text-xs"><div className="flex justify-between gap-2"><b>{source.name}</b><span>{SOURCE_LABEL[source.status] || "待確認"}{source.count ? "・" + source.count + " 件" : ""}</span></div>{source.message && <p className="mt-0.5 break-words text-[#66736C]">{source.message}</p>}</li>)}
          </ul> : <p className="mt-2 text-sm text-[#66736C]">Mac 上沒有可用於此交易類型的已接通來源。</p>}
        </details>
      </>}
    </section>
  );
}
