import { Field, Chips, OptionList, inputClass, ManInput, SelectBox, LineButton, CopyButton, ContactStep } from "./FormFields";
import { QuestionnaireSwitch } from "./QuestionnaireSwitch";
import { isBuyRequirement, type AnyRequirement } from "../lib/findHome/buySchema";
import { useEffect, useMemo, useRef, useState } from "react";
import { isPreview, PREVIEW_PRESETS } from "./preview";
import { ArrowLeft, Check, CircleHelp, Minus, Plus, QrCode, X } from "lucide-react";
import { applicationRoutes } from "../data/rentStaticSearchData";
import { linusContact } from "../data/rentGuideData";
import { requirementLines, requirementText } from "../lib/findHome/lead";
import { evaluateRentGuardrails, isCommuteAreaDescription, REFERENCE_AGES, REFERENCE_MAIN_REGIONS, REFERENCE_REGIONS, REFERENCE_STRUCTURES, TOKYO_WARDS, referenceRentDate, referenceRents, rentHint, type GuardrailNotice } from "../lib/findHome/guardrails";
import { writeCalculatorHandoff } from "../lib/findHome/handoff";
import { FIND_HOME_DRAFT_KEY, emptyFindHomeForm, newIdempotencyKey, upgradeFindHomeForm, type FindHomeDraft, type FindHomeFormState } from "../lib/findHome/draft";
import { trackAction } from "../lib/trackView";
import { useOrderedSwap } from "../lib/motion";
import {
  RENT_ORDER_ERROR,
  initialCostEstimates,
  ADJUSTABLE_OPTIONS, FIELD_STEP, IF_NOT_FOUND_OPTIONS,
  AGE_OPTIONS, AGE_RANGE_OPTIONS, APPLICATION_ROUTE_OPTIONS, MIN_AREA_OPTIONS, GENDER_OPTIONS, LAYOUT_OPTIONS, LIMITS, MOVE_IN_OPTIONS, CONDITION_OPTIONS, FURNISHING_OPTIONS, INITIAL_COST_READY_OPTIONS, MUST_LIMIT, PET_COUNT_OPTIONS, PET_KIND_OPTIONS, buildConditions, isStructureCondition, mustConditions, niceConditions, WALK_OPTIONS, ON_MATCH_OPTIONS, OTHER_AGENTS_OPTIONS, REASON_OPTIONS,
  NO_VISA_PROCESS, RESIDENCE_OPTIONS, VISA_TYPE_OPTIONS, visaProgressQuestion, labelOf, validateContactStep, validateDecision, validateRequirement,
  type ContactChannel, type FieldErrors, type Option, type Requirement, type StepId,
} from "../lib/findHome/schema";

/**
 * 找房需求問卷（/find-home）。
 *
 * 兩條路一直開著：填問卷讓 Linus 聯絡，或右上角「LINE 聯絡 Linus」。
 * 每一步存在客人自己的手機（localStorage），中途關掉回來可以接著填；送出成功才清掉。
 * 伺服器收不到時不丟資料：保留填好的內容，並提供「複製內容改用 LINE 傳送」。
 */

const DRAFT_KEY = FIND_HOME_DRAFT_KEY;
const LINE_URL = `https://line.me/ti/p/~${linusContact.lineId}`;
const STEP_TITLES: Record<StepId, string> = { 1: "找房基本資訊", 2: "預算與條件", 3: "找房進度", 4: "怎麼聯絡您" };

type FormState = FindHomeFormState;
type Draft = FindHomeDraft;
const emptyForm = emptyFindHomeForm;
const newKey = newIdempotencyKey;

function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as Draft;
    return draft?.form && draft.idempotencyKey ? { ...draft, form: upgradeFindHomeForm(draft.form) } : null;
  } catch { return null; }
}

function saveDraft(draft: Draft) {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* 無痕模式等存不進去時，照樣可以填 */ }
}

function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
}

function readSource() {
  const params = new URLSearchParams(window.location.search);
  return params.get("from") || params.get("source") || params.get("utm_source") || "direct";
}

/** 客人複製用的需求清單（送不出去時、完成頁都用同一份格式，與通知信一致）。 */
function buildSummary(form: FormState, refCode: string | null = null) {
  const requirement = validateRequirement(form.requirement, undefined, true).value;
  const decision = validateDecision(form.decision).value;
  return requirementText(refCode, requirement, decision);
}


// ───────────────────────── 小元件 ─────────────────────────

/** 溫和即時提醒（只提醒、不擋送出；一般偏緊採極淡米暖色小紙條，明顯疑誤填才用暖橘邊並附一鍵留空）。 */
function SoftWarning({
  notice,
  notices,
  onAction,
}: {
  notice?: GuardrailNotice;
  notices?: GuardrailNotice[];
  onAction?: () => void;
}) {
  const list = notices ?? (notice ? [notice] : []);
  if (list.length === 0) return null;
  const strong = list.some(item => item.severity === "strong");
  const tone = strong
    ? "border-[#FB923C] bg-[#FFF7ED] text-[#9A3412]"
    : "border-[#E8DEC3] bg-[#FCF9F0] text-[#6E5629]";
  const actionItem = list.find(item => item.actionLabel);
  return (
    <div
      role="status"
      data-guardrail={list.length === 1 ? list[0].id : undefined}
      className={`border px-3 py-2.5 text-[12px] leading-relaxed ${tone}`}
    >
      {list.length === 1 ? (
        <p>{list[0].message}</p>
      ) : (
        <ul className="list-disc space-y-1.5 pl-4">
          {list.map(item => (
            <li key={item.id} data-guardrail={item.id}>{item.message}</li>
          ))}
        </ul>
      )}
      {actionItem?.actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-2 inline-flex min-h-8 items-center border border-[#EA580C] bg-white px-2.5 text-[12px] font-bold text-[#9A3412] hover:bg-[#FFEDD5]"
        >
          {actionItem.actionLabel}
        </button>
      )}
    </div>
  );
}

/** 申請方式複選，每一項可以點「說明」展開網站上「租屋指南 → 申請方式」的同一份解釋（電腦滑過也會顯示）。 */
function ApplicationRoutePicker({ selected, onToggle }: { selected: string[]; onToggle: (id: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="grid gap-2">
      {APPLICATION_ROUTE_OPTIONS.map(option => {
        const on = selected.includes(option.id);
        const route = applicationRoutes.find(item => item.title === option.label);
        const explanation = route ? `${route.condition}。${route.body}\n房源：${route.availability}。${route.market}` : "";
        return (
          <div key={option.id} className={`border ${on ? "border-[#00A174] bg-[#F0FAF6]" : "border-[#DDE3DF] bg-white"}`}>
            <div className="flex items-stretch">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onToggle(option.id)}
                title={explanation}
                className="flex min-h-11 flex-1 items-center gap-3 px-3.5 text-left"
              >
                <span className={`flex h-4 w-4 shrink-0 items-center justify-center border ${on ? "border-[#00A174] bg-[#00A174]" : "border-[#B7C0BB]"}`} aria-hidden="true">
                  {on && <Check className="h-3 w-3 text-white" />}
                </span>
                <span className="min-w-0">
                  <span className={`block text-[14px] ${on ? "font-bold text-[#1A2A22]" : "text-[#3F5147]"}`}>{option.label}</span>
                  {route && <span className="block text-[12px] text-[#66736C]">{route.condition}・{route.availability}</span>}
                </span>
              </button>
              {route && (
                <button
                  type="button"
                  aria-expanded={open === option.id}
                  aria-label={`${option.label}是什麼？`}
                  onClick={() => setOpen(current => (current === option.id ? null : option.id))}
                  title={explanation}
                  className="flex shrink-0 items-center gap-1 border-l border-[#DDE3DF] px-3 text-[12px] font-bold text-[#00A174]"
                >
                  <CircleHelp className="h-4 w-4" />說明
                </button>
              )}
            </div>
            {route && open === option.id && (
              <div className="space-y-1.5 border-t border-[#DDE3DF] bg-white px-3.5 py-3 text-[12px] leading-relaxed text-[#3F5147]">
                <p>{route.body}</p>
                <p className="text-[#66736C]">例：{route.example}</p>
                <p><b className="text-[#1A2A22]">房源多寡：</b>{route.market}</p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ReferenceTabs({ label, options, value, onChange }: { label: string; options: readonly { id: string; label: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="mt-2 flex items-center gap-2" role="group" aria-label={label}>
      <span className="w-7 shrink-0 text-[12px] text-[#66736C]">{label}</span>
      <div className="grid flex-1 grid-cols-3">
        {options.map((option, index) => (
          <button key={option.id} type="button" aria-pressed={value === option.id} onClick={() => onChange(option.id)}
            className={`relative min-h-9 whitespace-nowrap border px-1 text-[12px] ${index ? "-ml-px" : ""} ${value === option.id ? "z-10 border-[#00A174] bg-[#EFFAF6] font-bold text-[#00805C]" : "border-[#DDE3DF] text-[#3F5147] hover:border-[#00A174]"}`}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 固定顯示的參考行情：先看到大致租金，再填地區與預算。可換地區、屋齡與構造，也可展開全部。 */
function RentReference() {
  const [region, setRegion] = useState(TOKYO_WARDS);
  const [age, setAge] = useState("from15to30");
  const [structure, setStructure] = useState("non-wood");
  const [all, setAll] = useState(false);
  const total = useMemo(() => referenceRents(region, true, age, structure), [region, age, structure]);
  const rows = useMemo(() => referenceRents(region, all, age, structure), [region, all, age, structure]);
  const date = referenceRentDate(region);
  const pickRegion = (name: string) => { setRegion(name); setAll(false); };
  const cell = "whitespace-nowrap px-1.5 py-1.5 text-right font-jost";
  return (
    <div className="border border-[#DDE3DF] p-3" id="rent-reference">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[14px] font-bold text-[#1A2A22]">先參考各區平均月租</p>
        <div className="w-32 shrink-0">
          <SelectBox id="rent-reference-region" value={REFERENCE_MAIN_REGIONS.includes(region) ? "" : region}
            options={[{ id: "", label: "其他地區" }, ...REFERENCE_REGIONS.filter(name => !REFERENCE_MAIN_REGIONS.includes(name)).map(name => ({ id: name, label: name }))]}
            onChange={name => pickRegion(name || TOKYO_WARDS)} />
        </div>
      </div>
      <ReferenceTabs label="地區" options={REFERENCE_MAIN_REGIONS.map(name => ({ id: name, label: name }))} value={region} onChange={pickRegion} />
      <ReferenceTabs label="屋齡" options={REFERENCE_AGES} value={age} onChange={setAge} />
      <ReferenceTabs label="構造" options={REFERENCE_STRUCTURES} value={structure} onChange={setStructure} />
      <table className="mt-2 w-full border-collapse text-[13px]">
        <thead><tr className="border-b border-[#DDE3DF] text-[12px] text-[#66736C]">
          <th className="py-1.5 text-left font-normal">地區</th><th className={`${cell} font-normal`}>1R</th><th className={`${cell} font-normal`}>1K・1DK</th><th className={`${cell} font-normal`}>1LDK</th>
        </tr></thead>
        <tbody>{rows.map(row => (
          <tr key={row.district} className="border-b border-[#ECEFEC] last:border-0">
            <th scope="row" className="py-1.5 text-left font-bold text-[#3F5147]">{row.district}</th>
            {[row.r1, row.k1, row.ldk1].map(value => value.toFixed(1)).map((text, index) => (
              <td key={index} className={`${cell} ${Number(text) > 10 ? "font-bold text-[#B42318]" : ""}`}>{text} 萬</td>
            ))}
          </tr>
        ))}</tbody>
      </table>
      {total.length > rows.length || all ? (
        <button type="button" aria-expanded={all} onClick={() => setAll(current => !current)} className="mt-2 min-h-9 w-full border border-[#DDE3DF] text-[13px] font-bold text-[#00A174] hover:border-[#00A174]">
          {all ? "收合" : `看全部 ${total.length} 個地區`}
        </button>
      ) : null}
      <p className="mt-2 text-[12px] leading-relaxed text-[#66736C]">
        單位為萬円，依 1K・1DK 由高到低排列，紅字為超過 10 萬円，管理費可能另計。「15～30 年、非木造」為{date ? ` ${date.replaceAll("-", "/")} ` : ""}刊登平均，其他選項為本站推估。
      </p>
    </div>
  );
}

/** 初期費用：先依月租算出一般金額，再問能不能準備，不請客人自己猜數字。 */
function InitialCostField({ idealMan, maxMan, value, carriedLimit, error, onChange, onClearLimit }: {
  idealMan: number; maxMan: number; value?: string; carriedLimit: string; error?: string; onChange: (id: string) => void; onClearLimit: () => void;
}) {
  const estimates = initialCostEstimates(idealMan, maxMan);
  return (
    <Field id="initialCostReady" label="初期費用可以準備嗎？" error={error}>
      <div id="initial-cost-estimate" className="border border-[#00A174] bg-[#EFFAF6] px-3 py-2.5">
        <p className="text-[13px] font-bold text-[#00805C]">預估初期費用</p>
        {estimates.length ? (
          <div className={estimates.length > 1 ? "mt-1 grid grid-cols-2 gap-3" : "mt-1"}>
            {estimates.map(item => (
              <div key={item.label} className="font-bold text-[#1A2A22]">
                <p className="text-[12px] text-[#3F5147]">{item.label}月租 {item.rent} 萬円</p>
                <p className="whitespace-nowrap text-[13px]"><span className="font-jost text-[22px] leading-tight sm:text-[26px]">{item.low}～{item.high}</span> 萬円</p>
              </div>
            ))}
          </div>
        ) : <p className="mt-0.5 text-[18px] font-bold text-[#1A2A22]">約 4～6 個月租金</p>}
        <p className="mt-1 text-[12px] leading-relaxed text-[#66736C]">
          {estimates.length ? "以月租的 4～6 倍估算" : "填完上方月租後會顯示金額"}，入住前需一次付清。包含押金、禮金、仲介費、保證費與火災險等。
        </p>
      </div>
      <Chips options={INITIAL_COST_READY_OPTIONS} selected={value ? [value] : []} onToggle={onChange} />
      {value === "reduce" && <p className="text-[12px] leading-relaxed text-[#6E5629]">我會優先找免禮金或免押金的物件；這類房源較少，可能需要放寬其他條件。</p>}
      {carriedLimit && (
        <p className="text-[12px] text-[#66736C]">已從先前的條件帶入上限：{carriedLimit} 萬円
          <button type="button" onClick={onClearLimit} className="ml-2 font-bold text-[#00A174] underline">移除上限</button>
        </p>
      )}
    </Field>
  );
}

// ───────────────────────── 主畫面 ─────────────────────────

export function FindHomeApp() {
  // 預覽模式（#preview）：假資料、可跳頁、送出只模擬；不讀也不存客人的草稿（支援 ?preset=<id>&step=<1-4> 直達指定範例）
  const preview = useMemo(isPreview, []);
  const initialPreview = useMemo(() => {
    if (!preview || typeof window === "undefined") return { preset: PREVIEW_PRESETS[0], step: 1 as StepId };
    const params = new URLSearchParams(window.location.search);
    const wantedPreset = params.get("preset");
    const preset = PREVIEW_PRESETS.find(p => p.id === wantedPreset) ?? PREVIEW_PRESETS[0];
    const rawStep = Number(params.get("step"));
    const step = ([1, 2, 3, 4].includes(rawStep) ? rawStep : 1) as StepId;
    return { preset, step };
  }, [preview]);
  const [presetId, setPresetId] = useState(initialPreview.preset.id);
  const restored = useMemo(() => (preview ? null : loadDraft()), [preview]);
  const [form, setForm] = useState<FormState>(() => (preview ? initialPreview.preset.form() : restored?.form ?? emptyForm()));
  const [step, setStep] = useState<StepId>(() => (preview ? initialPreview.step : restored?.step ?? 1));
  // 下一步從右滑進、上一步從左滑進
  const stepRef = useRef<HTMLDivElement>(null);
  useOrderedSwap(step, () => (stepRef.current ? [stepRef.current] : null));
  const [idempotencyKey] = useState(() => restored?.idempotencyKey ?? newKey());
  const [startedAt] = useState(() => restored?.startedAt ?? Date.now());
  const [showResume, setShowResume] = useState(Boolean(restored && (restored.step > 1 || restored.form.requirement.areas)));
  const prefilledFromCalculator = restored?.prefilledFrom === "calculator";
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [refCode, setRefCode] = useState<string | null>(null);
  const [honeypot, setHoneypot] = useState("");
  const source = useMemo(readSource, []);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!refCode && !preview) saveDraft({ form, step, idempotencyKey, startedAt, ...(prefilledFromCalculator ? { prefilledFrom: "calculator" as const } : {}) });
  }, [form, step, idempotencyKey, startedAt, refCode, prefilledFromCalculator, preview]);

  const r = form.requirement;
  const d = form.decision;
  // 月租輸入中不跳合併提醒，離開欄位後才依最新內容顯示。
  const [editingRent, setEditingRent] = useState(false);
  // 理想高於最高：填完就提示，改正後立刻消失，不必等按下一步
  const rentReversed = Number(r.rentMaxMan) > 0 && Number(r.rentIdealMan) > Number(r.rentMaxMan);
  const guardrails = useMemo(() => evaluateRentGuardrails(r, d), [r, d]);
  const must = mustConditions(r);
  const nice = niceConditions(r);
  const setReq = (patch: Partial<FormState["requirement"]>) => setForm(prev => ({ ...prev, requirement: { ...prev.requirement, ...patch } }));
  const setDec = (patch: Partial<FormState["decision"]>) => setForm(prev => ({ ...prev, decision: { ...prev.decision, ...patch } }));
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter(item => item !== id) : [...list, id]);

  /** 更新「一定要有／有的話更好／家具家電」，一起換算成儲存格式；取消寵物時清掉寵物細節。 */
  const setConditions = (nextMust: string[], nextNice: string[], furnishing = r.furnishing) => {
    const next = buildConditions(nextMust, nextNice, furnishing === "required");
    setReq({ ...next, furnishing, ...(next.mustHaves.includes("pets") ? {} : { petKinds: undefined, petCounts: undefined, petOther: undefined }) });
  };
  const toggleMust = (id: string) => {
    if (must.includes(id)) return setConditions(must.filter(item => item !== id), nice);
    // 非木造與 RC 只會有一個：選了另一個就直接替換
    const base = isStructureCondition(id) ? must.filter(item => !isStructureCondition(item)) : must;
    if (base.length >= MUST_LIMIT) return;
    setConditions([...base, id], nice.filter(item => item !== id && !(isStructureCondition(id) && isStructureCondition(item))));
  };
  const toggleNice = (id: string) => {
    const base = isStructureCondition(id) ? nice.filter(item => item === id || !isStructureCondition(item)) : nice;
    setConditions(must, toggle(base, id));
  };

  const scrollToError = (nextErrors: FieldErrors) => {
    const first = Object.keys(nextErrors)[0];
    requestAnimationFrame(() => {
      const target = first ? document.getElementById(`field-${first}`) : topRef.current;
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const validateStep = (target: StepId): FieldErrors => {
    if (target === 1 || target === 2) return validateRequirement(r, target).errors;
    if (target === 3) return validateDecision(d, true, true).errors;
    return validateContactStep(form).errors;
  };

  const goNext = () => {
    const stepErrors = validateStep(step);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length) return scrollToError(stepErrors);
    if (step === 1 && !preview) trackAction("find-home-start");
    setStep(prev => (prev + 1) as StepId);
    window.scrollTo({ top: 0 });
  };

  const goBack = () => {
    setErrors({});
    setStep(prev => Math.max(1, prev - 1) as StepId);
    window.scrollTo({ top: 0 });
  };

  const submit = async () => {
    if (submitting) return;
    const allErrors = { ...validateStep(1), ...validateStep(2), ...validateStep(3), ...validateStep(4) };
    if (Object.keys(allErrors).length) {
      const firstStep = Math.min(...Object.keys(allErrors).map(key => FIELD_STEP[key] ?? 4)) as StepId;
      setStep(firstStep);
      setErrors(allErrors);
      return scrollToError(allErrors);
    }
    if (preview) { setRefCode("FH-DEMO"); window.scrollTo({ top: 0 }); return; }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await fetch("/api/find-home", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, source, idempotencyKey, startedAt, website: honeypot }),
      });
      const body = await response.json().catch(() => ({}));
      if (response.status === 201 && body.refCode) {
        trackAction("find-home-submit");
        clearDraft();
        setRefCode(body.refCode);
        window.scrollTo({ top: 0 });
        return;
      }
      if (response.status === 400 && body.fieldErrors) {
        const serverErrors = body.fieldErrors as FieldErrors;
        const firstStep = Math.min(...Object.keys(serverErrors).map(key => FIELD_STEP[key] ?? 4)) as StepId;
        setStep(firstStep);
        setErrors(serverErrors);
        return scrollToError(serverErrors);
      }
      setSubmitError(body.error || "目前暫時無法收件，請稍後再試。");
    } catch {
      setSubmitError("網路好像中斷了，這次沒有送出。");
    } finally {
      setSubmitting(false);
    }
  };

  const startOver = () => {
    clearDraft();
    setForm(emptyForm());
    setStep(1);
    setErrors({});
    setShowResume(false);
  };

  const applyPreset = (id: string) => {
    const preset = PREVIEW_PRESETS.find(p => p.id === id) ?? PREVIEW_PRESETS[0];
    setEditingRent(false);
    setPresetId(preset.id);
    setForm(preset.form());
    setErrors({});
  };
  const previewBar = preview ? (
    <FindHomePreviewBar presetId={presetId} onPreset={applyPreset} step={refCode ? 0 : step}
      onStep={n => { setRefCode(null); setErrors({}); setStep(n); window.scrollTo({ top: 0 }); }}
      onDone={() => { setRefCode("FH-DEMO"); window.scrollTo({ top: 0 }); }} />
  ) : null;

  if (refCode) {
    const requirement = validateRequirement(form.requirement, undefined, true).value;
    const decision = validateDecision(form.decision).value;
    return (
      <>
      {previewBar && <div className="mx-auto max-w-[560px] px-4 pt-4">{previewBar}</div>}
      <SuccessView
        refCode={refCode}
        nickname={form.nickname}
        channel={form.contact.channel}
        lines={requirementLines(requirement, decision)}
        copyText={requirementText(refCode, requirement, decision)}
        requirement={requirement}
      />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F8F6] font-sans text-[#1A2A22]">
      <header className="sticky top-0 z-10 border-b border-[#DDE3DF] bg-white" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
        <div className="mx-auto flex h-12 max-w-[560px] items-center justify-between px-4">
          <a href="/" className="flex items-center gap-1 text-[13px] text-[#66736C] hover:text-[#00A174]"><X className="h-4 w-4" />離開</a>
          <img src="/logo-text.svg" alt="LINUS 住好日" width={144} height={22} className="h-auto w-36 shrink-0" />
          <a href={LINE_URL} target="_blank" rel="noopener noreferrer" onClick={() => trackAction("line-add")} className="text-[13px] font-bold text-[#00A174]">LINE 聯絡 Linus</a>
        </div>
      </header>

      <main className="mx-auto max-w-[560px] px-4 pb-32 pt-5" ref={topRef}>
        {previewBar}
        <QuestionnaireSwitch selected="rent" />
        {step === 1 && (
          <div className="mb-5 space-y-2">
            <h1 className="font-serif text-[22px] font-bold leading-snug">告訴 Linus 您的日本租房需求，<br />讓我幫您確認方向</h1>
            <p className="text-[13px] leading-relaxed text-[#3F5147]">約 3 分鐘，用綽號也可以。填完後我會主動聯絡您；如果習慣直接聊，也可以按右上角加 LINE。</p>
          </div>
        )}

        {showResume && (
          <div className="mb-4 flex items-center justify-between gap-3 border border-[#DDE3DF] bg-white px-3.5 py-2.5 text-[12px] text-[#3F5147]">
            <span>{prefilledFromCalculator ? "已帶入您在費用試算選的條件，再補上其他題目就可以了。" : "已幫您接著上次填寫的內容。"}</span>
            <button type="button" onClick={startOver} className="shrink-0 font-bold text-[#66736C] underline">重新開始</button>
          </div>
        )}

        <div className="mb-1 grid grid-cols-4 gap-1" aria-hidden="true">
          {[1, 2, 3, 4].map(n => <span key={n} className={`h-1 ${n <= step ? "bg-[#00A174]" : "bg-[#DDE3DF]"}`} />)}
        </div>
        <p className="mb-5 text-[12px] text-[#66736C]"><span className="font-jost">{step} / 4</span>　{STEP_TITLES[step]}</p>

        <div className="space-y-7 border border-[#DDE3DF] bg-white p-4 sm:p-6" ref={stepRef}>
          {step === 1 && (
            <>
              <Field id="gender" label="性別" hint="部分房東會設定入住性別條件，先知道能幫您篩掉不能申請的物件。" error={errors.gender}>
                <Chips options={GENDER_OPTIONS} selected={r.gender ? [r.gender] : []} onToggle={id => setReq({ gender: id })} />
              </Field>
              <Field id="ageRange" label="年齡層" error={errors.ageRange}>
                <Chips options={AGE_RANGE_OPTIONS} selected={r.ageRange ? [r.ageRange] : []} onToggle={id => setReq({ ageRange: id })} />
              </Field>
              <Field id="moveIn" label="預計什麼時候入住？" error={errors.moveIn}>
                <Chips options={MOVE_IN_OPTIONS} selected={r.moveIn ? [r.moveIn] : []} onToggle={id => setReq({ moveIn: id })} />
              </Field>
              {r.moveIn === "date" && (
                <div className="border-l-2 border-[#00A174] pl-3">
                  <Field id="moveInDate" label="入住日期" error={errors.moveInDate}>
                    <input type="date" className={inputClass} value={r.moveInDate || ""} onChange={e => setReq({ moveInDate: e.target.value })} />
                  </Field>
                </div>
              )}
              <Field id="reasons" label="為什麼想搬家？" optional>
                <Chips options={REASON_OPTIONS} selected={r.reasons} onToggle={id => setReq({ reasons: toggle(r.reasons, id) })} />
                {r.reasons.includes("other") && (
                  <input className={inputClass} maxLength={LIMITS.reasonOther} placeholder="其他原因" value={r.reasonOther || ""} onChange={e => setReq({ reasonOther: e.target.value })} />
                )}
              </Field>
              <Field id="residence" label="您現在住在" error={errors.residence}>
                <Chips options={RESIDENCE_OPTIONS} selected={r.residence ? [r.residence] : []} onToggle={id => setReq({ residence: id })} />
              </Field>
              <Field id="visaType" label="您的簽證種類" hint="用來確認能申請的物件範圍；還在辦理中的話，選預計拿到的簽證就可以。" error={errors.visaType}>
                <Chips options={VISA_TYPE_OPTIONS} selected={r.visaType ? [r.visaType] : []} onToggle={id => setReq({
                  visaType: id,
                  // 題目換了（COE ↔ 護照簽證），原本的答案意思也不同，需要重新選擇。
                  ...(visaProgressQuestion(id) !== visaProgressQuestion(r.visaType) ? { visa: "" } : {}),
                })} />
                {r.visaType === "other" && (
                  <div id="field-visaTypeOther" className="space-y-1.5">
                    <input className={inputClass} maxLength={LIMITS.visaTypeOther} value={r.visaTypeOther || ""} onChange={e => setReq({ visaTypeOther: e.target.value })} placeholder="例：配偶簽證、經營管理簽證" aria-label="其他簽證種類" />
                    {errors.visaTypeOther && <p className="text-[12px] font-bold text-[#B42318]" role="alert">{errors.visaTypeOther}</p>}
                    {guardrails.visaOther && <SoftWarning notice={guardrails.visaOther} />}
                  </div>
                )}
              </Field>
              <Field id="nationality" label="國籍" error={errors.nationality}>
                <input className={inputClass} maxLength={LIMITS.nationality} value={r.nationality || ""} onChange={e => setReq({ nationality: e.target.value })} placeholder="例：台灣" />
              </Field>
              {r.residence === "overseas" && (
                <div className="space-y-6 border-l-2 border-[#00A174] pl-3">
                  <Field id="entryDate" label="預計入境日期" hint="大概的日期也可以，方便幫您抓申請與入住的時間。" error={errors.entryDate}>
                    <input type="date" className={inputClass} value={r.entryDate || ""} onChange={e => setReq({ entryDate: e.target.value })} />
                  </Field>
                  {!(r.visaType && NO_VISA_PROCESS.includes(r.visaType)) && (
                    <Field id="visa" label={visaProgressQuestion(r.visaType).question} hint={visaProgressQuestion(r.visaType).hint} error={errors.visa}>
                      <Chips options={visaProgressQuestion(r.visaType).options} selected={r.visa ? [r.visa] : []} onToggle={id => setReq({ visa: id })} />
                    </Field>
                  )}
                </div>
              )}
              <RentReference />
              <Field id="areas" label="想住哪裡？" hint="地區、路線或車站都可以，例如：中野、高圓寺、中央線。" error={errors.areas}>
                <input className={inputClass} maxLength={LIMITS.areas} value={r.areas} onChange={e => setReq({ areas: e.target.value })} placeholder="例：中野、中央線沿線" />
                {isCommuteAreaDescription(r.areas) && (
                  <p className="mt-1.5 text-xs text-[#92400e]">這裡請填寫地區、路線或車站名（例如：澀谷、山手線、五反田站）；通勤時間或距離可寫在下方的「通勤地點」，我會一併確認。</p>
                )}
              </Field>
              <Field id="commuteTarget" label="通勤地點" optional hint="公司、學校或最近的車站，我會幫您一起看通勤時間。">
                <input className={inputClass} maxLength={LIMITS.commuteTarget} value={r.commuteTarget} onChange={e => setReq({ commuteTarget: e.target.value })} placeholder="例：新宿站、早稻田大學" />
              </Field>
              <Field id="layouts" label="想要的房型" hint="可複選。" error={errors.layouts}>
                <Chips options={LAYOUT_OPTIONS} selected={r.layouts} onToggle={id => setReq({ layouts: toggle(r.layouts, id) })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field id="occupants" label="幾個人住？" error={errors.occupants}>
                  <div className="flex h-11 items-stretch border border-[#C9D2CD] bg-white">
                    <button type="button" aria-label="減少人數" onClick={() => setReq({ occupants: Math.max(1, r.occupants - 1) })} className="flex w-11 shrink-0 items-center justify-center text-[#3F5147] hover:text-[#00A174]"><Minus className="h-4 w-4" /></button>
                    <span className="flex flex-1 items-center justify-center border-x border-[#DDE3DF] font-jost text-[16px]">{r.occupants} 人</span>
                    <button type="button" aria-label="增加人數" onClick={() => setReq({ occupants: Math.min(LIMITS.maxOccupants, r.occupants + 1) })} className="flex w-11 shrink-0 items-center justify-center text-[#3F5147] hover:text-[#00A174]"><Plus className="h-4 w-4" /></button>
                  </div>
                </Field>
                <Field id="minAreaSqm" label="最小面積" error={errors.minAreaSqm}>
                  <SelectBox id="min-area" value={r.minAreaSqm || ""} options={MIN_AREA_OPTIONS} onChange={v => setReq({ minAreaSqm: v })} />
                </Field>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <Field id="rentIdealMan" label="月租金（含管理費、共益費）" hint={rentHint(r.areas, r.layouts)} error={errors.rentIdealMan || (rentReversed ? (editingRent ? undefined : RENT_ORDER_ERROR) : errors.rentMaxMan === RENT_ORDER_ERROR ? undefined : errors.rentMaxMan)}>
                <div className="grid grid-cols-2 gap-2">
                  <ManInput
                    id="rent-ideal"
                    label="理想"
                    value={r.rentIdealMan}
                    onFocus={() => setEditingRent(true)}
                    onBlur={() => setEditingRent(false)}
                    onChange={v => setReq({ rentIdealMan: v })}
                    placeholder="11.5"
                  />
                  <ManInput
                    id="rent-max"
                    label="最高"
                    value={r.rentMaxMan}
                    onFocus={() => setEditingRent(true)}
                    onBlur={() => setEditingRent(false)}
                    onChange={v => setReq({ rentMaxMan: v })}
                    placeholder="15"
                  />
                </div>
              </Field>
              <span id="field-rentMaxMan" />
              <InitialCostField
                idealMan={rentReversed ? 0 : Number(r.rentIdealMan) || 0}
                maxMan={rentReversed ? 0 : Number(r.rentMaxMan) || 0}
                value={r.initialCostReady}
                carriedLimit={r.initialCostMaxMan}
                error={errors.initialCostReady}
                onChange={id => setReq({ initialCostReady: id })}
                onClearLimit={() => setReq({ initialCostMaxMan: "" })}
              />
              <div className="grid grid-cols-2 gap-3">
                <Field id="walkMaxMin" label="徒步到車站">
                  <SelectBox id="walk-max" value={r.walkMaxMin || "0"} options={WALK_OPTIONS} onChange={v => setReq({ walkMaxMin: v })} />
                </Field>
                <Field id="ageMaxYears" label="屋齡上限">
                  <SelectBox id="age-max" value={r.ageMaxYears || "0"} options={AGE_OPTIONS} onChange={v => setReq({ ageMaxYears: v })} />
                </Field>
              </div>
              <Field id="furnishing" label="可以接受空屋嗎？" hint="日本租屋多為空屋，通常不附家具、冰箱、洗衣機和照明。" error={errors.furnishing}>
                <Chips options={FURNISHING_OPTIONS} selected={r.furnishing ? [r.furnishing] : []} onToggle={id => setConditions(must, nice, id)} />
              </Field>
              <Field id="top3" label="一定要有的條件" hint={`最多 ${MUST_LIMIT} 項，請依在意的順序點選（已選 ${must.length} / ${MUST_LIMIT}）。缺少其中任何一項的物件，原則上不會推薦。`} error={errors.top3}>
                <div className="flex flex-wrap gap-2">
                  {CONDITION_OPTIONS.map(option => {
                    const order = must.indexOf(option.id);
                    const on = order >= 0;
                    const swaps = isStructureCondition(option.id) && must.some(isStructureCondition);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={on}
                        disabled={!on && !swaps && must.length >= MUST_LIMIT}
                        onClick={() => toggleMust(option.id)}
                        className={`flex min-h-10 items-center gap-1.5 border px-3.5 text-[13px] transition-colors disabled:opacity-40 ${on ? "border-[#00A174] bg-[#F0FAF6] font-bold text-[#00A174]" : "border-[#DDE3DF] bg-white text-[#3F5147] hover:border-[#00A174]"}`}
                      >
                        {on && <span className="flex h-4 w-4 items-center justify-center bg-[#00A174] font-jost text-[11px] text-white">{order + 1}</span>}
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </Field>
              <Field id="mustHaves" label="有的話更好" optional hint="可複選，不限數量。沒有也會推薦給您，符合越多越優先。">
                <Chips
                  options={CONDITION_OPTIONS.filter(option => !must.includes(option.id) && !(isStructureCondition(option.id) && must.some(isStructureCondition)))}
                  selected={nice}
                  onToggle={toggleNice}
                />
              </Field>
              {r.mustHaves.includes("pets") && (
                <div className="space-y-4 border-l-[3px] border-[#00A174] pl-4">
                  <Field id="petKinds" label="養的是什麼寵物？" hint="可複選。很多可養寵物的房子只限小型犬或不可養貓，先知道才找得準。" error={errors.petKinds}>
                    <Chips options={PET_KIND_OPTIONS} selected={r.petKinds ?? []} onToggle={id => {
                      const petKinds = toggle(r.petKinds ?? [], id);
                      // 取消某一種時，那一種的隻數也清掉
                      const petCounts = Object.fromEntries(Object.entries(r.petCounts ?? {}).filter(([kind]) => petKinds.includes(kind)));
                      setReq({ petKinds, petCounts, ...(petKinds.includes("other") ? {} : { petOther: undefined }) });
                    }} />
                  </Field>
                  {(r.petKinds ?? []).includes("other") && (
                    <Field id="petOther" label="是什麼動物？" error={errors.petOther}>
                      <input id="petOther" value={r.petOther ?? ""} maxLength={LIMITS.petOther} placeholder="例：兔子、倉鼠、鳥" onChange={e => setReq({ petOther: e.target.value })} className={inputClass} />
                    </Field>
                  )}
                  {(r.petKinds ?? []).length > 0 && (
                    <Field id="petCounts" label="各幾隻？" error={errors.petCounts}>
                      <div className="space-y-2">
                        {PET_KIND_OPTIONS.filter(kind => (r.petKinds ?? []).includes(kind.id)).map(kind => (
                          <div key={kind.id} className="flex flex-wrap items-center gap-3">
                            <span className="w-16 shrink-0 text-[14px] text-[#3F5147]">{kind.id === "other" ? (r.petOther?.trim() || "其他") : kind.label}</span>
                            <Chips
                              options={PET_COUNT_OPTIONS}
                              selected={r.petCounts?.[kind.id] ? [String(r.petCounts[kind.id])] : []}
                              onToggle={id => setReq({ petCounts: { ...(r.petCounts ?? {}), [kind.id]: Number(id) } })}
                            />
                          </div>
                        ))}
                      </div>
                    </Field>
                  )}
                </div>
              )}
              {!editingRent && guardrails.summary && <SoftWarning notice={guardrails.summary} />}
              <Field id="adjustable" label="找不到時，可以調整哪些？" hint="可複選；若不想調整其他條件，可以單選「維持原條件」。" error={errors.adjustable}>
                <Chips
                  options={ADJUSTABLE_OPTIONS}
                  selected={r.adjustable}
                  onToggle={id => {
                    if (id === "keep") setReq({ adjustable: r.adjustable.includes("keep") ? [] : ["keep"] });
                    else setReq({ adjustable: toggle(r.adjustable.filter(item => item !== "keep"), id) });
                  }}
                />
                {guardrails.adjustableKeep && <SoftWarning notice={guardrails.adjustableKeep} />}
              </Field>
            </>
          )}

          {step === 3 && (
            <>
              <Field id="onMatch" label="找到符合主要條件的房子時，您會？" error={errors.onMatch}>
                <OptionList options={ON_MATCH_OPTIONS} value={d.onMatch} onChange={id => setDec({ onMatch: id })} />
                {guardrails.viewingTight && <SoftWarning notice={guardrails.viewingTight} />}
              </Field>
              <Field id="applicationRoutes" label="可以接受哪些申請方式？" hint="可複選。熱門物件大多在前房客退租前就以「先行契約」成交，可以點各項右側的「說明」看差別；不確定的地方之後也能一起討論。" error={errors.applicationRoutes}>
                <ApplicationRoutePicker selected={d.applicationRoutes || []} onToggle={id => setDec({ applicationRoutes: toggle(d.applicationRoutes || [], id) })} />
              </Field>
              <Field id="ifNotFound" label="如果一個月內還找不到？" optional>
                <Chips options={IF_NOT_FOUND_OPTIONS} selected={d.ifNotFound ? [d.ifNotFound] : []} onToggle={id => setDec({ ifNotFound: d.ifNotFound === id ? undefined : id })} />
              </Field>
              <Field id="otherAgents" label="也有請其他仲介幫忙找嗎？" optional hint="方便幫您避開重複送件給同一間管理公司，完全不影響協助。">
                <Chips options={OTHER_AGENTS_OPTIONS} selected={d.otherAgents ? [d.otherAgents] : []} onToggle={id => setDec({ otherAgents: d.otherAgents === id ? undefined : id })} />
              </Field>
              <Field id="note" label="還有想補充的嗎？" optional hint="有其他想法都可以寫在這裡（不需要填護照號碼、在留卡號或收入）。">
                <textarea value={d.note} maxLength={LIMITS.note} onChange={e => setDec({ note: e.target.value })} rows={4} placeholder="例：會帶一隻貓、想要朝南" className="w-full border border-[#C9D2CD] bg-white px-3 py-2.5 text-[15px] placeholder:text-[#9AA59F] focus:border-[#00A174] focus:outline-none" />
                <p className="text-right font-jost text-[11px] text-[#9AA59F]">{d.note.length} / {LIMITS.note}</p>
              </Field>
            </>
          )}

          {step === 4 && <ContactStep form={form} setForm={setForm} errors={errors} honeypot={honeypot} setHoneypot={setHoneypot} submitError={submitError} summary={buildSummary(form)} />}
        </div>

        {step === 4 && (
          <p className="mt-4 text-center text-[12px] text-[#66736C]">不想留資料？也可以<a href={LINE_URL} target="_blank" rel="noopener noreferrer" onClick={() => trackAction("line-add")} className="font-bold text-[#00A174]">直接加 Linus 的 LINE</a>。</p>
        )}
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-10 border-t border-[#DDE3DF] bg-white" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
        <div className="mx-auto flex max-w-[560px] gap-2 px-4 py-3">
          {step > 1 && (
            <button type="button" onClick={goBack} className="flex min-h-12 items-center gap-1 border border-[#DDE3DF] px-4 text-[14px] text-[#3F5147]">
              <ArrowLeft className="h-4 w-4" />上一步
            </button>
          )}
          {step < 4 ? (
            <button type="button" onClick={goNext} className="min-h-12 flex-1 bg-[#00A174] text-[15px] font-bold text-white hover:bg-[#008F67]">下一步</button>
          ) : (
            <button type="button" onClick={submit} disabled={submitting} className="min-h-12 flex-1 bg-[#00A174] px-3 text-[14px] font-bold text-white hover:bg-[#008F67] disabled:opacity-60 sm:text-[15px]">
              {submitting ? "送出中…" : "送出找房需求，請 Linus 聯絡我"}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

/** 預覽工具列：只在 #preview 出現，客人看不到。 */
function FindHomePreviewBar({ presetId, onPreset, step, onStep, onDone }: {
  presetId: string; onPreset: (id: string) => void; step: number; onStep: (n: StepId) => void; onDone: () => void;
}) {
  const chip = (on: boolean) => `border px-2 py-1 text-[12px] ${on ? "border-[#1A2A22] bg-[#1A2A22] text-white" : "border-[#DDE3DF] bg-white text-[#3F5147]"}`;
  return (
    <div className="mb-4 space-y-2 border border-dashed border-[#B7C0BB] bg-white p-3">
      <p className="text-[12px] font-bold text-[#8A5A00]">預覽模式：資料都是假的，不會送出。這個灰框客人看不到。</p>
      <div className="flex flex-wrap gap-1.5">{PREVIEW_PRESETS.map(p => <button key={p.id} type="button" onClick={() => onPreset(p.id)} className={chip(p.id === presetId)}>{p.label}</button>)}</div>
      <div className="flex flex-wrap gap-1.5">
        {([1, 2, 3, 4] as StepId[]).map(n => <button key={n} type="button" onClick={() => onStep(n)} className={chip(n === step)}>{n} {STEP_TITLES[n]}</button>)}
        <button type="button" onClick={onDone} className={chip(step === 0)}>送出後畫面</button>
      </div>
    </div>
  );
}

const CHANNEL_NAME: Record<ContactChannel, string> = { line: "LINE", wechat: "WeChat", email: "Email", whatsapp: "WhatsApp" };

export function SuccessView({ refCode, nickname, channel, lines, copyText: summary, requirement }: { refCode: string; nickname: string; channel: ContactChannel; lines: string[]; copyText: string; requirement: AnyRequirement }) {
  const [showWechat, setShowWechat] = useState(false);
  return (
    <div className="min-h-screen bg-[#F5F8F6] font-sans text-[#1A2A22]" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
      <main className="mx-auto max-w-[560px] space-y-4 px-4 py-8">
        <div className="space-y-2">
          <span className="flex h-10 w-10 items-center justify-center bg-[#00A174] text-white"><Check className="h-5 w-5" /></span>
          <h1 className="font-serif text-[24px] font-bold">已收到您的{isBuyRequirement(requirement) ? "買房" : "租房"}需求</h1>
          <p className="text-[14px] leading-relaxed text-[#3F5147]">{nickname || "您"}好，我會透過您留下的 {CHANNEL_NAME[channel]} 與您聯絡。</p>
        </div>

        <section className="border border-[#DDE3DF] bg-white p-5 text-center">
          <p className="text-[12px] tracking-widest text-[#66736C]">您的參考碼</p>
          <p className="mt-1 font-jost text-[34px] font-semibold tracking-[0.12em]" aria-label={`參考碼 ${refCode}`}>{refCode}</p>
          <div className="mt-2 flex justify-center"><CopyButton text={refCode} label="複製參考碼" /></div>
        </section>

        <section className="space-y-3 border-2 border-[#00A174] bg-white p-5">
          <h2 className="text-[16px] font-bold">{channel === "line" ? "下一步：加 LINE 更快聯絡上" : "想更快開始？"}</h2>
          <p className="text-[13px] leading-relaxed text-[#3F5147]">加 Linus 的 LINE 並傳送上方參考碼，就能馬上對應到您的問卷、開始確認方向。</p>
          {channel === "line" && (
            <div className="space-y-2 border-l-2 border-[#00A174] bg-[#F5F8F6] px-3 py-3 text-left text-[13px] leading-relaxed text-[#3F5147]">
              <p className="font-bold">LINE 聯絡小提醒</p>
              <p>我會依您留下的 LINE ID 主動加好友聯絡；如果您平常有開「阻擋非好友訊息」，先主動加 Linus 並傳個貼圖或參考碼，會更快收到回覆。</p>
            </div>
          )}
          <LineButton label="加 LINE 好友" />
          <button type="button" onClick={() => setShowWechat(value => !value)} aria-expanded={showWechat} className="flex min-h-11 w-full items-center justify-center gap-2 border border-[#00A174] text-[14px] font-bold text-[#00A174]">
            <QrCode className="h-4 w-4" />WeChat 掃碼加好友
          </button>
          {showWechat && (
            <div className="flex flex-col items-center gap-2 border border-[#DDE3DF] p-3">
              <img src="/wechat-add-friend-qr-branded.svg" alt="WeChat 加好友 QR Code" className="h-40 w-40" />
              <span className="text-[12px] text-[#66736C]">WeChat ID：{linusContact.wechatId}</span>
            </div>
          )}
        </section>

        <section className="space-y-3 border border-[#DDE3DF] bg-white p-5" aria-labelledby="my-requirements">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="my-requirements" className="text-[16px] font-bold">您填的找房需求</h2>
            <CopyButton text={summary} label="複製" />
          </div>
          <ul className="divide-y divide-[#ECEFEC] text-[13px] leading-relaxed">
            {lines.map(line => {
              const index = line.indexOf("：");
              return (
                <li key={line} className="grid grid-cols-[6.5em_minmax(0,1fr)] gap-2 py-1.5">
                  <span className="text-[#66736C]">{line.slice(0, index)}</span>
                  <span className="whitespace-pre-wrap break-words">{line.slice(index + 1)}</span>
                </li>
              );
            })}
          </ul>
          <p className="text-[12px] text-[#66736C]">可以複製下來自己留存，或貼到 LINE 跟 Linus 確認。</p>
        </section>

        {!isBuyRequirement(requirement) && (
        <section className="space-y-3 border border-[#DDE3DF] bg-white p-5" aria-labelledby="check-market">
          <h2 id="check-market" className="text-[16px] font-bold">等待聯絡前，先看看行情</h2>
          <p className="text-[13px] leading-relaxed text-[#3F5147]">可以把剛才填的條件直接帶進「租屋預算健檢」，看看預算在心儀地區大概落點在哪裡。</p>
          <button
            type="button"
            onClick={() => {
              writeCalculatorHandoff({ requirement, label: `您的找房需求 ${refCode}` });
              window.location.assign("/");
            }}
            className="flex min-h-11 w-full items-center justify-center gap-2 border border-[#00A174] text-[14px] font-bold text-[#00A174] hover:bg-[#F0FAF6]"
          >
            用這些條件看行情
          </button>
        </section>
        )}

        <p className="text-[13px] leading-relaxed text-[#66736C]">之後條件有調整的話，隨時在 LINE 告訴我就好。</p>
        <a href="/" className="inline-block text-[13px] font-bold text-[#00A174] underline">回到 LINUS 住好日首頁</a>
      </main>
    </div>
  );
}
