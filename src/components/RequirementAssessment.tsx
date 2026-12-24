import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCheck, HelpCircle } from "lucide-react";
import type { RentRecommendation, RentSearchCriteria } from "../lib/rentAnalysis";
import { statusBadgeStyle } from "../lib/ui/statusStyles";
import {
  axisImpactLevel,
  buildAxisVerdicts,
  buildOverallVerdict,
  type AxisImpactLevel,
  type OverallLevel
} from "../lib/requirementVerdict";
import { man } from "../lib/requirementVerdicts/shared";

const badgeStyle: Record<AxisImpactLevel, string> = {
  "容易達成": statusBadgeStyle.positive,
  "需要取捨": statusBadgeStyle.caution,
  "較難兼顧": statusBadgeStyle.negative,
  "待補資料": statusBadgeStyle.pending
};

const overallStyle: Record<OverallLevel, string> = {
  "可行": statusBadgeStyle.positive,
  "有條件可行": statusBadgeStyle.caution,
  "難度高": statusBadgeStyle.negative,
  "資料不足": statusBadgeStyle.pending
};

export function RequirementAssessment({ criteria, recommendations }: {
  criteria: RentSearchCriteria;
  recommendations: RentRecommendation[];
}) {
  const { axes, overall } = useMemo(() => {
    const result = buildAxisVerdicts(criteria, recommendations);
    return { axes: result, overall: buildOverallVerdict(result, criteria) };
  }, [criteria, recommendations]);
  const OverallIcon = overall.level === "可行" ? CheckCircle2 : overall.level === "資料不足" ? HelpCircle : AlertTriangle;
  const overallIconColor = overall.level === "可行" ? "text-[#00A174]" : overall.level === "難度高" ? "text-[#B13818]" : overall.level === "有條件可行" ? "text-[#D97706]" : "text-[#3F5147]";

  return (
    <div className="mt-6 space-y-4">
      <section className="border border-t-2 border-[#DDE3DF] border-t-[#00A174] bg-white p-4" aria-labelledby="requirement-assessment-title">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-[#00A174]" />
              <h4 id="requirement-assessment-title" className="ui-section-heading font-sans text-base font-bold text-[#1A2A22]">需求可行性評估</h4>
            </div>
            <p className="mt-1 font-sans text-[10px] text-[#66736C]">各項條件會與預算、地點及簽證一併評估</p>
          </div>
          <span className={`shrink-0 border px-2.5 py-1 text-[10px] font-bold ${overallStyle[overall.level]}`}>{overall.level}</span>
        </div>

        {criteria.understanding && (
          <div data-understanding className="mt-3 border-l-2 border-[#00A174] pl-2.5 font-sans">
            <p className="text-[10px] font-bold text-[#66736C]">AI 理解的需求</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#1A2A22]">{criteria.understanding}</p>
            {criteria.destinationNote && <p className="mt-1 text-[11px] leading-relaxed text-[#3F5147]">{criteria.destinationNote}</p>}
          </div>
        )}

        <div className="mt-4 font-sans">
          <div className="flex items-start gap-2.5">
            <OverallIcon className={`mt-0.5 h-4 w-4 shrink-0 ${overallIconColor}`} />
            <p className="text-[11px] font-bold leading-relaxed text-[#1A2A22]">{overall.headline}</p>
          </div>
          {overall.conflict && <p className="mt-2 pl-6 text-[11px] leading-relaxed text-[#3F5147]">{overall.conflict}</p>}
          {overall.reasons.length > 0 && (
            <ul className="mt-2 space-y-1 pl-6">
              {overall.reasons.map(reason => (
                <li key={reason} className="list-disc text-[10px] leading-relaxed text-[#3F5147]">
                  {reason}
                </li>
              ))}
            </ul>
          )}
          {overall.adjustments && (
            <div data-adjustments className="mt-3 border-t border-[#DDE3DF] pt-3">
              <p className="text-[11px] font-bold text-[#1A2A22]">只調整一項，起跳租金的變化</p>
              <ul className="mt-1.5">
                {overall.adjustments.map(option => (
                  <li key={option.label} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-[#ECEFEC] py-1.5 text-[11px] last:border-b-0">
                    <span className="text-[#3F5147]">{option.label}</span>
                    <span className="font-bold text-[#1A2A22]">
                      約 {man(option.floor)}起
                      <span className={`ml-2 font-normal ${option.withinBudget ? "text-[#00A174]" : "text-[#66736C]"}`}>
                        少 {man(option.saving)}{option.withinBudget ? "，接近或符合預算" : "，仍高於預算"}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {overall.loosenFirst && (
            <p className="mt-3 border-t border-[#DDE3DF] pt-3 text-[10px] font-bold leading-relaxed text-[#00A174]">
              建議先調整：{overall.loosenFirst}
            </p>
          )}
          {overall.pendingLabels && overall.pendingLabels.length > 0 && (
            <p className="mt-2 text-[10px] leading-relaxed text-[#3F5147]">
              待補資料：{overall.pendingLabels.join("、")}
            </p>
          )}
        </div>
      </section>

      <section className="border border-[#DDE3DF] bg-white divide-y divide-[#DDE3DF]" aria-label="各條件的達成難度">
        {axes.map(axis => {
          const impact = axisImpactLevel(axis);
          return <div key={axis.key} className="p-4 font-sans">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#1A2A22]">{axis.label}</p>
                {axis.detail && <p className="mt-1 text-xs leading-relaxed text-[#3F5147]">{axis.detail}</p>}
              </div>
              <span className={`shrink-0 border px-2.5 py-1 text-[10px] font-bold ${badgeStyle[impact]}`}>{impact}</span>
            </div>
            <p className="mt-2 text-[11px] font-bold leading-normal text-[#1A2A22]">{axis.headline}</p>
            {axis.drivers.length > 0 && (
              <ul className="mt-1.5 space-y-1 border-l-2 border-[#9ee2cf] py-0.5 pl-2.5">
                {axis.drivers.map(driver => (
                  <li key={driver} className="text-[11px] leading-normal text-[#3F5147]">{driver}</li>
                ))}
              </ul>
            )}
            {axis.nextStep && (
              <p className="mt-1.5 text-[11px] leading-normal font-medium text-[#00a174]">→ {axis.nextStep}</p>
            )}
          </div>;
        })}
      </section>
    </div>
  );
}
