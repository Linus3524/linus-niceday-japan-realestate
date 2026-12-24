import { useEffect, useState } from "react";
import { BarChart3, Building2, ChevronDown, Footprints, Home, SlidersHorizontal, TrainFront } from "lucide-react";
import { buildRentBreakdown, type RentAlternative } from "../lib/rentBreakdown";
import { ROOM_TYPE_LABEL } from "../lib/rentAnalysis";
import { man } from "../lib/requirementVerdicts/shared";
import type { CommuteRouteDetails, CommuteRouteSegment, RentRecommendation, RentSearchCriteria } from "../lib/rentAnalysis";
import { buildCommuteDiagram, getStationCodeForLine, toJapaneseLineName, toJapanesePlaceName, toJapaneseStationName } from "../lib/transit";
import { CommuteRouteCard, CommuteRouteSkeleton } from "./CommuteRouteCard";

interface Props {
  recommendations: RentRecommendation[];
  criteria: RentSearchCriteria;
  onApply: (item: RentRecommendation) => void;
}

/** 與左側評估相同，金額一律用「萬円」；圖表格子小，省略「円」。 */
const yen = (value: number) => man(value);
const compact = (value: number) => `${Math.round(value / 1000) / 10}萬`;

const signedYen = (value: number) => value === 0 ? "相同" : `${value > 0 ? "+" : "−"}${yen(Math.abs(value))}`;

type ChartProps = { items: RentAlternative[] };

/** 四張圖表共用的差額標示：與目前估價比較，綠色較便宜、紅色較貴。 */
function DifferenceTag({ entry }: { entry: RentAlternative }) {
  if (entry.current) return <span className="whitespace-nowrap text-[10px] font-bold text-[#00A174]">{entry.assumed ? "估算基準" : "目前條件"}</span>;
  return (
    <span className={`whitespace-nowrap font-mono text-[10px] font-bold tabular-nums ${entry.difference < 0 ? "text-[#00A174]" : entry.difference > 0 ? "text-[#B13818]" : "text-[#66736C]"}`}>
      {entry.difference === 0 ? "相同" : `${entry.difference > 0 ? "+" : "−"}${compact(Math.abs(entry.difference))}`}
    </span>
  );
}

const CHART_COLORS = {
  red: "bg-[#fee2e2]", orange: "bg-[#ffedd5]", yellow: "bg-[#fef9c3]", green: "bg-[#dcfce7]", blue: "bg-[#D6EAF0]", pink: "bg-[#fce7f3]"
};
const currentOutline = "outline outline-2 -outline-offset-2 outline-[#00A174]";

function LayoutTiles({ items }: ChartProps) {
  const colors = [CHART_COLORS.green, CHART_COLORS.yellow, CHART_COLORS.orange, CHART_COLORS.red, CHART_COLORS.pink];
  return (
    <div className="grid min-h-[230px] grid-cols-2 gap-2">
      {items.map((entry, index) => (
        <div key={entry.label} className={`flex min-h-[88px] flex-col justify-between border border-[#DDE3DF] p-3 ${colors[index]} ${entry.current ? currentOutline : ""} ${index === items.length - 1 && items.length % 2 ? "col-span-2" : ""}`}>
          <span className="flex flex-wrap items-start justify-between gap-x-2">
            <span className="text-base font-black text-[#1A2A22]">{entry.label}</span>
            <DifferenceTag entry={entry} />
          </span>
          <span className="font-mono text-base font-bold text-[#1A2A22]">{compact(entry.estimate)}</span>
        </div>
      ))}
    </div>
  );
}

function AgeTimeline({ items }: ChartProps) {
  const colors = [CHART_COLORS.red, CHART_COLORS.orange, CHART_COLORS.yellow, CHART_COLORS.green, CHART_COLORS.blue];
  return (
    <div className="relative flex min-h-[230px] flex-col justify-between py-1">
      <div className="absolute bottom-3 left-[83px] top-3 w-px bg-[#DDE3DF]" />
      {items.map((entry, index) => (
        <div key={entry.label} className={`relative grid grid-cols-[66px_18px_1fr] items-center gap-2 ${entry.current ? "bg-[#F0FAF6]" : ""}`}>
          <span className="text-right text-[10px] font-bold text-[#3F5147]">{entry.label}</span>
          <span className={`z-10 h-4 w-4 rotate-45 border-2 ${entry.current ? "border-[#00A174]" : "border-white"} ${colors[index]}`} />
          <div className="flex items-center justify-between gap-2 border-b border-dashed border-[#ECEFEC] py-2.5 pr-2">
            <span className="font-mono text-xs font-bold text-[#1A2A22]">{compact(entry.estimate)}</span>
            <DifferenceTag entry={entry} />
          </div>
        </div>
      ))}
    </div>
  );
}

function WalkDistanceSteps({ items }: ChartProps) {
  const colors = [CHART_COLORS.red, CHART_COLORS.orange, CHART_COLORS.yellow, CHART_COLORS.green];
  return (
    <div>
      <p className="mb-2 text-[10px] text-[#66736C]">距離車站越遠，租金越低 →</p>
      <div className="grid h-[206px] grid-cols-4 items-end gap-1.5 border-b border-[#DDE3DF]">
        {items.map((entry, index) => (
          <div key={entry.label} className="flex h-full min-w-0 flex-col justify-end text-center">
            <span className="mb-1 font-mono text-[10px] font-bold text-[#1A2A22]">{compact(entry.estimate)}</span>
            <div className={`flex flex-col items-center justify-between border border-[#DDE3DF] px-0.5 py-2 ${colors[index]} ${entry.current ? currentOutline : ""}`} style={{ height: 172 - index * 26 }}>
              <DifferenceTag entry={entry} />
              <span className="text-[10px] font-bold leading-tight text-[#3F5147]">{entry.label}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BuildingRange({ items }: ChartProps) {
  const colors = [CHART_COLORS.blue, CHART_COLORS.green, CHART_COLORS.yellow, CHART_COLORS.red];
  const min = Math.min(...items.map(entry => entry.estimate));
  const max = Math.max(...items.map(entry => entry.estimate));
  return (
    <div className="min-h-[230px]">
      <div className="mb-3 border border-[#DDE3DF] bg-[#FAFCFB] px-3 pb-2 pt-3">
        <div className="relative h-5">
          <div className="absolute left-0 right-0 top-1/2 h-2 -translate-y-1/2" style={{ background: "linear-gradient(90deg, #dcfce7 0%, #fef9c3 30%, #ffedd5 65%, #fee2e2 100%)" }} />
          {items.map((entry, index) => (
            <span key={entry.label} className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white ${entry.current ? "z-10 shadow-[0_0_0_2px_#00A174]" : "shadow-[0_0_0_1px_#8A9590]"} ${colors[index]}`}
              style={{ left: `${4 + (entry.estimate - min) / Math.max(max - min, 1) * 92}%` }} />
          ))}
        </div>
        <div className="mt-1 flex justify-between font-mono text-[10px] font-bold text-[#66736C]"><span>{compact(min)}</span><span>{compact(max)}</span></div>
      </div>
      <div className="divide-y divide-[#ECEFEC] border-y border-[#DDE3DF]">
        {items.map((entry, index) => (
          <div key={entry.label} className={`grid min-h-[36px] grid-cols-[20px_minmax(0,1fr)_auto_48px] items-center gap-1.5 px-1.5 py-1.5 ${entry.current ? "bg-[#F0FAF6]" : ""}`}>
            <span className={`flex h-5 w-5 items-center justify-center font-mono text-[9px] font-bold text-[#3F5147] ${colors[index]}`}>0{index + 1}</span>
            <span className="text-[10px] font-bold leading-tight text-[#3F5147]">{entry.label}</span>
            <span className="text-right font-mono text-[11px] font-bold text-[#1A2A22]">{compact(entry.estimate)}</span>
            <span className="text-right"><DifferenceTag entry={entry} /></span>
          </div>
        ))}
      </div>
    </div>
  );
}

function EquipmentTiles({ items }: ChartProps) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {items.map(entry => (
        <div key={entry.label} className="flex items-center justify-between gap-2 border border-[#DDE3DF] bg-[#FAFCFB] px-3 py-2.5">
          <span className="text-[11px] font-bold text-[#3F5147]">{entry.label}</span>
          <DifferenceTag entry={entry} />
        </div>
      ))}
    </div>
  );
}

const CHARTS = {
  layout: { icon: Home, chart: LayoutTiles },
  age: { icon: Building2, chart: AgeTimeline },
  walk: { icon: Footprints, chart: WalkDistanceSteps },
  building: { icon: Building2, chart: BuildingRange },
  equipment: { icon: SlidersHorizontal, chart: EquipmentTiles }
} as const;

function Report({ item, criteria, index, expanded, onToggle, onApply }: {
  key?: string; item: RentRecommendation; criteria: RentSearchCriteria; index: number; expanded: boolean; onToggle: () => void; onApply: () => void;
}) {
  const breakdown = buildRentBreakdown(item, criteria);
  const roomLabel = breakdown?.roomLabel || ROOM_TYPE_LABEL[criteria.roomType];
  const budgetGap = criteria.maxBudget ? item.estimate - criteria.maxBudget : null;
  const estimatedWalk = criteria.walkMinutes || 10;
  const trainMinutes = item.commuteRoute?.totalDurationMinutes ?? 0;
  const doorToDoorMinutes = trainMinutes > 0 ? trainMinutes + estimatedWalk : 0;

  return (
    <article className={`border ${expanded ? "border-[#00a174]" : "border-[#DDE3DF]"} bg-white`}>
      <button onClick={onToggle} className="w-full text-left p-4 hover:bg-[#F5F8F6] transition-colors font-sans" aria-expanded={expanded}>
        <div className="flex justify-between items-start gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono text-[#8A9590]">AREA {String(index + 1).padStart(2, "0")}</span>
              <span className="border border-[#D6EAF0] bg-[#F2F8FA] px-2 py-0.5 text-[10px] font-bold text-[#3F626D]">{item.recommendationType || "市場推薦"}</span>
              <span className={`border text-[10px] px-2 py-0.5 font-bold ${item.fit === "預算內" ? "border-[#9EE2CF] bg-[#E6F6F1] text-[#00A174]" : item.fit === "接近預算" ? "border-[#D6EAF0] bg-[#F2F8FA] text-[#3F626D]" : "border-[#FCA5A5] bg-[#FEF2F2] text-[#B13818]"}`}>{item.fit}</span>
              {criteria.commuteStation && <span className={`border text-[10px] px-2 py-0.5 font-bold ${item.commuteFit === "直達線路" ? "border-[#9EE2CF] bg-[#E6F6F1] text-[#00A174]" : "border-[#FDE047] bg-[#FEF9C3] text-[#854D0E]"}`}>{item.commuteFit}</span>}
              {item.commuteRoute ? (
                <span
                  className={`border px-2 py-0.5 text-[10px] font-bold ${
                    criteria.commuteMinutes && trainMinutes <= criteria.commuteMinutes
                      ? "border-[#9EE2CF] bg-[#E6F6F1] text-[#00A174]"
                      : "border-[#D6EAF0] bg-[#F2F8FA] text-[#3F626D]"
                  }`}
                  title={`電車車程約 ${trainMinutes} 分鐘（轉乘 ${item.commuteRoute.transfers} 次）。加上生活圈步行約 ${estimatedWalk} 分鐘，預估門到門通勤約 ${doorToDoorMinutes} 分鐘。`}
                >
                  車程 {trainMinutes} 分・轉乘 {item.commuteRoute.transfers} 次
                  <span className="ml-1 text-[9px] font-normal text-[#66736C]">
                    (門到門約 {doorToDoorMinutes}分)
                  </span>
                </span>
              ) : null}
            </div>
            <h4 lang="ja" className="font-jp font-bold text-base text-[#1A2A22] mt-1">{toJapanesePlaceName(item.district)}{item.station ? ` · ${toJapaneseStationName(item.station)}駅` : ""}</h4>
            <p lang="ja" className="font-jp font-medium text-[10px] text-[#8A9590] mt-0.5">{item.lines.map(toJapaneseLineName).join("・") || `${toJapanesePlaceName(item.region)}行政区行情`}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right"><div className="font-mono font-bold text-lg text-[#00a174]">{yen(item.estimate)}</div><div className="text-[10px] text-[#66736C]">{roomLabel} 預估月租</div></div>
            <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
          </div>
        </div>
      </button>
      {expanded && (
        <div className="border-t border-[#DDE3DF] p-4 md:p-5 bg-[#FAFCFB] space-y-5">
          {item.commuteRoute ? (
            <section className="border border-[#DDE3DF] bg-white p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEFEC] pb-2 font-sans">
                <div className="flex items-center gap-2">
                  <TrainFront className="h-4 w-4 text-[#00A174]" />
                  <span className="text-xs font-bold text-[#1A2A22]">
                    大眾運輸通勤路線
                  </span>
                  <span className="text-[10px] text-[#8A9590]">
                    （{toJapaneseStationName(item.commuteRoute.originStation)}站 → {toJapaneseStationName(item.commuteRoute.destinationStation)}站）
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#3F5147]">
                  <span>
                    純電車車程：<strong className="font-mono font-bold text-[#00A174]">{trainMinutes} 分鐘</strong>
                  </span>
                  <span className="text-[#8A9590]">|</span>
                  <span>
                    預估門到門：<strong className="font-mono font-bold text-[#1A2A22]">約 {doorToDoorMinutes} 分鐘</strong>
                    <span className="ml-1 text-[10px] text-[#8A9590]">（含預估步行 {estimatedWalk} 分）</span>
                  </span>
                </div>
              </div>
              <CommuteRouteCard route={item.commuteRoute} embedded={true} />
            </section>
          ) : (
            <CommuteRouteSkeleton item={item} criteria={criteria} />
          )}
          <section className="border border-[#DDE3DF] bg-white p-4 font-sans">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1A2A22]"><BarChart3 className="h-4 w-4 text-[#00a174]" /> {roomLabel}・依您的條件估算</div>
            <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-mono text-xl font-bold text-[#1A2A22]">{yen(item.estimate)}</span>
              {budgetGap !== null && (
                <span className={`text-xs font-bold ${budgetGap > 0 ? "text-[#B13818]" : "text-[#00A174]"}`}>
                  {budgetGap > 0 ? `比您的預算高 ${yen(budgetGap)}` : budgetGap < 0 ? `比您的預算低 ${yen(-budgetGap)}` : "與您的預算相同"}
                </span>
              )}
            </div>
            {breakdown && (
              <dl className="mt-3 grid grid-cols-1 border-t border-[#ECEFEC] text-[11px] sm:grid-cols-3 sm:gap-4">
                {[
                  { label: `${toJapanesePlaceName(item.district)} ${roomLabel} 平均`, value: yen(breakdown.districtAverage) },
                  { label: "車站位置", value: signedYen(breakdown.stationAdjustment) },
                  { label: "您指定的條件", value: signedYen(breakdown.conditionAdjustment) }
                ].map(row => (
                  <div key={row.label} className="flex justify-between gap-2 border-b border-[#ECEFEC] py-2 sm:block sm:border-b-0">
                    <dt className="text-[#66736C]">{row.label}</dt>
                    <dd className="font-mono font-bold tabular-nums text-[#1A2A22] sm:mt-0.5">{row.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="mt-2 text-[10px] leading-relaxed text-[#66736C]">同條件的物件多落在 {yen(item.rangeLow)}～{yen(item.rangeHigh)}。</p>
          </section>

          {breakdown && (
            <section data-rent-alternatives className="min-w-0 space-y-3 font-sans">
              <div>
                <h5 className="text-xs font-bold text-[#1A2A22]">改變一項條件，{roomLabel} 租金差多少</h5>
                <p className="mt-1 text-[10px] leading-relaxed text-[#66736C]">
                  以目前估算的 {yen(item.estimate)} 為基準，每次只改一項，其他條件不變。金額為依行情推估的參考值。
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {breakdown.groups.map(group => {
                  const { icon: Icon, chart: Chart } = CHARTS[group.key];
                  return (
                    <div key={group.key} data-chart={group.key} className={`min-w-0 border border-[#DDE3DF] bg-white p-3 sm:p-4 ${group.key === "equipment" ? "md:col-span-2" : ""}`}>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-xs font-bold text-[#1A2A22]"><Icon className="h-4 w-4 text-[#00a174]" /> {group.title}與租金</span>
                        {group.key !== "layout" && <span className="border border-[#D6EAF0] bg-[#F2F8FA] px-2 py-0.5 text-[10px] font-bold text-[#3F626D]">{roomLabel}</span>}
                      </div>
                      <Chart items={group.items} />
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <div className="flex flex-col sm:flex-row justify-between gap-3 items-start sm:items-center">
            <div className="max-w-xl">
              <p className="text-[10px] text-[#3F5147] leading-relaxed font-sans">套用後會把地區、車站、格局與需求帶入下方計算器，繼續調整月租明細。</p>
            </div>
            <button onClick={onApply} className="bg-[#00A174] text-white px-4 py-2.5 font-sans text-xs font-bold transition-colors hover:bg-[#008F67] whitespace-nowrap">套用此方案到下方計算器</button>
          </div>
        </div>
      )}
    </article>
  );
}

/**
 * 清單排序方式。
 *
 * 預設「推薦度」＝後端算出的綜合分數（指定車站、指定行政區、路線、通勤直達、
 * 預算貼近度加總），也就是陣列原本的順序，所以不做任何重排。
 *
 * 另外兩種是使用者挑房時最常用的兩個角度：先看便宜的、先看通勤方便的。
 * 排序只重排這次分析挑出的結果，不會重新向後端要資料。
 */
type SortMode = "recommended" | "rent" | "commute";

const SORT_LABEL: Record<SortMode, string> = {
  recommended: "推薦度",
  rent: "租金",
  commute: "通勤"
};

/** 查不到路線的卡片沒有分鐘數，一律排在有時間的後面。 */
const commuteMinutes = (item: RentRecommendation) =>
  item.commuteRoute?.totalDurationMinutes ?? Infinity;

/** 沒有分鐘數時的次序：直達 → 需轉乘 → 未指定通勤地。 */
function commuteFallbackRank(item: RentRecommendation) {
  if (item.commuteFit === "直達線路") return 0;
  if (item.commuteFit === "需轉乘" || item.commuteFit === "需確認轉乘") return 1;
  return 2;
}

function sortRecommendations(items: RentRecommendation[], mode: SortMode) {
  if (mode === "recommended") return items;
  const sorted = [...items];
  if (mode === "rent") return sorted.sort((a, b) => a.estimate - b.estimate);
  // 通勤：直接比實際查到的分鐘數，短的在前。
  return sorted.sort((a, b) => {
    const left = commuteMinutes(a);
    const right = commuteMinutes(b);
    if (left !== right) {
      // 查不到時間的一律殿後。不能寫成 left - right：
      // Infinity 減有限數仍是 Infinity（不是有限值），
      // Infinity 減 Infinity 更會得到 NaN，比較器拿到 NaN 順序就沒有定義，
      // 沒有時間的卡片會插進有時間的卡片之間。
      if (left === Infinity) return 1;
      if (right === Infinity) return -1;
      return left - right;
    }
    // 兩邊都查不到時間時（通勤查詢失敗或沒填通勤地）才退回直達與否，
    // 再以租金收尾，確保順序穩定、不會每次渲染都跳動。
    const rank = commuteFallbackRank(a) - commuteFallbackRank(b);
    if (rank !== 0) return rank;
    return a.estimate - b.estimate;
  });
}

export function RentMarketReports({ recommendations, criteria, onApply }: Props) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [expandedDistricts, setExpandedDistricts] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<SortMode>("recommended");
  const requested = recommendations.filter(item => !item.isBudgetAlternative);
  const sorted = sortRecommendations(requested, sortMode);
  const alternatives = sortRecommendations(recommendations.filter(item => item.isBudgetAlternative), sortMode);
  const groups = Array.from(sorted.reduce((grouped, item) => {
    const current = grouped.get(item.district) || [];
    current.push(item);
    grouped.set(item.district, current);
    return grouped;
  }, new Map<string, RentRecommendation[]>()));

  useEffect(() => {
    setExpanded(null);
    setExpandedDistricts([]);
  }, [recommendations]);

  const toggleDistrict = (district: string) => {
    setExpandedDistricts(current => current.includes(district)
      ? current.filter(item => item !== district)
      : [...current, district]);
  };

  if (!recommendations.length) {
    return (
      <p data-empty-recommendations className="border border-[#DDE3DF] bg-white p-4 font-sans text-[11px] leading-relaxed text-[#3F5147]">
        確認想住的地區後，會在這裡列出推薦車站與預估租金。
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 font-sans">
        <p className="text-[10px] font-bold text-[#66736C]">
          找到 {requested.length} 個合適車站・分布於 {groups.length} 個行政區
        </p>
        <div className="inline-flex items-center border border-[#DDE3DF] bg-white p-1">
          <span className="px-2 text-[9px] font-bold text-[#8A9590]">排序</span>
          {(Object.keys(SORT_LABEL) as SortMode[]).map(mode => (
            <button
              key={mode}
              type="button"
              onClick={() => {
                setSortMode(mode);
                setExpanded(null);
              }}
              aria-pressed={sortMode === mode}
              aria-label={mode === "rent" ? "依租金由低至高排序" : mode === "commute" ? "依通勤時間排序" : "依推薦度排序"}
              className={`cursor-pointer px-3 py-1.5 text-[10px] font-bold transition-colors ${
                sortMode === mode ? "bg-[#F0FAF6] text-[#00A174]" : "bg-white text-[#3F5147] hover:bg-[#F5F8F6]"
              }`}
            >
              {SORT_LABEL[mode]}
            </button>
          ))}
        </div>
      </div>
      {groups.map(([district, items]) => {
        const districtExpanded = expandedDistricts.includes(district);
        const low = Math.min(...items.map(item => item.estimate));
        const high = Math.max(...items.map(item => item.estimate));
        return (
          <section key={district}>
            <button
              type="button"
              onClick={() => toggleDistrict(district)}
              className="flex w-full items-center justify-between gap-4 border-l-[3px] border-[#00A174] bg-[linear-gradient(to_right,#F2FBF7,#fff)] px-4 py-3 text-left transition-colors hover:bg-[#F5F8F6]"
              aria-expanded={districtExpanded}
            >
              <span>
                <span lang="ja" className="block font-jp text-sm font-bold text-[#1A2A22]">{toJapanesePlaceName(district)}</span>
                <span className="mt-0.5 block font-sans text-[9px] text-[#66736C]">{items.length} 個車站</span>
              </span>
              <span className="flex items-center gap-3">
                <span className="font-mono text-[10px] font-bold text-[#3F5147]">
                  <span className="mr-1.5 font-sans font-normal text-[#66736C]">{ROOM_TYPE_LABEL[criteria.roomType]} 預估</span>
                  {low === high ? yen(low) : `${yen(low)}～${yen(high)}`}
                </span>
                <ChevronDown className={`h-4 w-4 transition-transform ${districtExpanded ? "rotate-180" : ""}`} />
              </span>
            </button>
            {districtExpanded && (
              <div className="mt-2 space-y-2">
                {items.map(item => {
                  const reportKey = `${item.district}-${item.station || "district"}`;
                  return (
                    <Report
                      key={reportKey}
                      item={item}
                      criteria={criteria}
                      index={sorted.indexOf(item)}
                      expanded={expanded === reportKey}
                      onToggle={() => setExpanded(expanded === reportKey ? null : reportKey)}
                      onApply={() => onApply(item)}
                    />
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
      {alternatives.length > 0 && (
        <section data-budget-alternatives className="space-y-2 border-t border-[#DDE3DF] pt-4">
          <div className="font-sans">
            <h3 className="text-sm font-bold text-[#1A2A22]">預算內替代方向</h3>
            <p className="mt-0.5 text-[10px] leading-relaxed text-[#66736C]">
              您原本挑選的區域目前較難找到預算內的車站，以下整理了鄰近且符合預算的方向，供您參考比較。
            </p>
          </div>
          {alternatives.map((item, index) => {
            const reportKey = `${item.district}-${item.station || "district"}`;
            return (
              <Report
                key={reportKey}
                item={item}
                criteria={criteria}
                index={sorted.length + index}
                expanded={expanded === reportKey}
                onToggle={() => setExpanded(expanded === reportKey ? null : reportKey)}
                onApply={() => onApply(item)}
              />
            );
          })}
        </section>
      )}
      {/* 共通說明全站只出現這一次；卡片內不再重複同樣的免責文字。 */}
      <p className="border-t border-[#DDE3DF] pt-3 font-sans text-[9px] leading-relaxed text-[#8A9590]">
        以上是依各區近期租金整理的參考趨勢，並非即時空房列表；實際租金與條件會依當下招租物件而定。
      </p>
    </div>
  );
}
