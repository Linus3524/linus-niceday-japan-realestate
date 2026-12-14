import type { CalculatorViewModel } from "../../hooks/useCalculatorController";
import { AdviceNote } from "../AdviceNote";

type Props = Pick<CalculatorViewModel, "setGuidedApplicationChannel" | "guidedApplicationChannel" | "guidedVisaType">;
export function GuidedApplicationFields({ setGuidedApplicationChannel, guidedApplicationChannel, guidedVisaType }: Props) {
  return (<><fieldset>
          <legend className="text-xs font-bold text-[#3F5147]">希望審查方式</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-2 font-sans">
            <button
              type="button"
              onClick={() => setGuidedApplicationChannel("domestic")}
              className={`flex min-h-12 flex-col items-center justify-center border px-3 py-2 text-center font-sans transition-all cursor-pointer ${guidedApplicationChannel === "domestic"
                  ? "border-[#00A174] bg-[#F0FAF6] text-[#00A174]"
                  : "border-[#DDE3DF] bg-white text-[#3F5147] hover:bg-[#F5F8F6]"
                }`}
            >
              <span className="text-xs font-bold">日本境內審查</span>
              <span className={`text-[9px] mt-0.5 ${guidedApplicationChannel === "domestic" ? "text-[#3F5147]" : "text-[#8A9590]"}`}>
                已在日 · 可看房／房源選擇較多
              </span>
            </button>
            <button
              type="button"
              onClick={() => setGuidedApplicationChannel("overseas")}
              className={`flex min-h-12 flex-col items-center justify-center border px-3 py-2 text-center font-sans transition-all cursor-pointer ${guidedApplicationChannel === "overseas"
                  ? "border-[#00A174] bg-[#F0FAF6] text-[#00A174]"
                  : "border-[#DDE3DF] bg-white text-[#3F5147] hover:bg-[#F5F8F6]"
                }`}
            >
              <span className="text-xs font-bold">海外審查</span>
              <span className={`text-[9px] mt-0.5 ${guidedApplicationChannel === "overseas" ? "text-[#3F5147]" : "text-[#8A9590]"}`}>
                人在海外 · 支援海外審查與遠端簽約
              </span>
            </button>
          </div>
          {guidedApplicationChannel === "overseas" && (
            <AdviceNote className="mt-2" compact>
              {!guidedVisaType ? (
                <span>人在海外申請租屋時，管理公司會先確認您的在留資格，建議先在上方選擇簽證種類。</span>
              ) : guidedVisaType.includes("打工度假") ? (
                <span>打工度假期限多為 1 年（J-Find 最長 2 年），海外審查通常需要準備 12～15 個月房租以上的存款證明；建議等審查通過、確認起租日後再訂機票，比較不會有時間差。</span>
              ) : guidedVisaType.includes("留學") ? (
                <span>留學生走海外審查時，通常需要入學許可書、在留資格認定證明書（COE）與經費支付人的財力證明，可以提早一起挑選對學生友善的物件。</span>
              ) : guidedVisaType.includes("日本籍") || guidedVisaType.includes("永住") ? (
                <span>持有日本籍或永住資格時，審查不受在留資格限制；海外申請主要是配合線上重要事項說明（IT 重說）與海外匯款初期費用。</span>
              ) : (
                <span>人在海外申請時，會優先挑選支援線上簽約、接受 COE 審查與海外匯款的管理公司。可選房源會比境內少一些，建議直接由 Linus 幫您篩選。</span>
              )}
            </AdviceNote>
          )}
        </fieldset></>);
}
