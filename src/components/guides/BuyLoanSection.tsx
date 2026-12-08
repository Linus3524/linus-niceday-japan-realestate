import { ChevronDown, Landmark, Percent } from "lucide-react";
import {
japaneseBanks,
taiwaneseBanks
} from "../../data/buyHouseData";
import { SectionHeading } from "../SectionHeading";
import { BuyLoanDesk } from "./BuyFinanceDesk";
import { BankLayers } from "./BankLayers";

interface Props {
  isBuySearchActive: boolean;
  buyCategory: string;
  toggleBank: (key: string) => void;
  expandedBanks: Set<string>;
}
export function BuyLoanSection({ isBuySearchActive, buyCategory, toggleBank, expandedBanks }: Props) {
  return (<>{!isBuySearchActive && (buyCategory === "all" || buyCategory === "loans") && (
                <><BuyLoanDesk /><div className="finance-mobile space-y-6">
                  <section className="border border-[#DDE3DF] hover:border-[#00a174] bg-white p-4 md:p-6 space-y-3 transition-all duration-300 hover:shadow-colored-soft">
                    <SectionHeading
                      icon={Landmark}
                      title="海外買方融資方案整理"
                      description="非在日居住也能貸！精選台系銀行日本分行融資條件，掌握成數、利率與門檻。"
                    />

                    <p className="text-xs leading-relaxed text-[#66736C]">台系東京分行多數沒有公開個人房貸條件，下面的數字多是房仲與業界轉述，一律以分行書面為準。</p>
                    <div className="space-y-5">
                      {taiwaneseBanks.map((bank, bIdx) => (
                        <div key={bIdx} className="border border-[#DDE3DF] hover:border-[#00a174] bg-white transition-all duration-300 hover:shadow-colored-soft overflow-hidden">
                          <button
                            type="button"
                            onClick={() => toggleBank(`overseas-${bIdx}`)}
                            aria-expanded={expandedBanks.has(`overseas-${bIdx}`)}
                            className="w-full bg-[#F5F8F6] hover:bg-[#e6f6f1] text-[#1A2A22] px-5 py-4 flex justify-between items-center flex-wrap gap-3 text-left border-none cursor-pointer transition-colors"
                          >
                            <h4 className="font-extrabold text-base md:text-lg leading-tight font-serif text-[#1A2A22]">{bank.name}</h4>
                            <span className="flex items-center gap-3">
                              <span className="bg-[#00a174] text-white px-2.5 py-1 text-xs font-bold font-sans">{bank.rate}</span>
                              <span className="text-xs font-bold font-sans text-[#66736C]">{expandedBanks.has(`overseas-${bIdx}`) ? "收合" : "查看條件"}</span>
                              <ChevronDown className={`h-4 w-4 text-[#66736C] transition-transform ${expandedBanks.has(`overseas-${bIdx}`) ? "rotate-180" : ""}`} />
                            </span>
                          </button>

                          {expandedBanks.has(`overseas-${bIdx}`) && <div className="p-4"><BankLayers bank={bank} /></div>}
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Japanese Banks */}
                  <section className="border border-[#DDE3DF] hover:border-[#00a174] bg-white p-4 md:p-6 space-y-3 transition-all duration-300 hover:shadow-colored-soft">
                    <SectionHeading
                      icon={Percent}
                      title="在日工作者融資方案整理"
                      description="在日本就業的安心購屋指南：評估正社員年收門檻、在留資格與低利率住宅貸款。"
                    />

                    <div className="grid grid-cols-1 items-start gap-5 font-sans md:grid-cols-2 xl:grid-cols-3">
                      {japaneseBanks.map((bank, idx) => (
                        <article key={idx} className="w-full border border-[#DDE3DF] bg-[#F5F8F6] transition-all duration-300 hover:border-[#00a174] hover:shadow-colored-soft overflow-hidden">
                          <button
                            type="button"
                            onClick={() => toggleBank(`japan-${idx}`)}
                            aria-expanded={expandedBanks.has(`japan-${idx}`)}
                            className="grid min-h-[132px] w-full grid-cols-[1fr_auto] items-center gap-4 p-5 text-left border-none cursor-pointer bg-transparent"
                          >
                            <span className="min-w-0 self-center">
                              <h4 className="line-clamp-2 min-h-10 font-bold text-sm leading-5 text-[#1A2A22]">{bank.name}</h4>
                              <div className="mt-2 line-clamp-2 min-h-12 text-lg font-extrabold leading-6 text-[#00a174]">{bank.rate}</div>
                            </span>
                            <span className="flex shrink-0 flex-col items-center gap-1.5 text-[10px] font-bold text-[#3F5147]">
                              <span>{expandedBanks.has(`japan-${idx}`) ? "收合" : "詳情"}</span>
                              <ChevronDown className={`h-4 w-4 transition-transform ${expandedBanks.has(`japan-${idx}`) ? "rotate-180" : ""}`} />
                            </span>
                          </button>

                          {expandedBanks.has(`japan-${idx}`) && (
                          <div className="border-t border-[#C9D2CD] p-4"><BankLayers bank={bank} /></div>
                          )}
                        </article>
                      ))}
                    </div>
                  </section>
                </div></>
              )}</>);
}
