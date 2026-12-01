import type { RadarResult } from "./findHome/radar.js";

const statuses = new Set(["queued", "running", "skipped", "config_required", "login_required", "failed", "success", "success_zero", "incomplete"]);
const availability = new Set(["募集中", "申込あり", "商談中", "募集終了", "該当なし", "要確認", "查詢失敗"]);
const text = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
const positive = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;

export function readRadarResult(raw: any): RadarResult | null {
  if (!raw || typeof raw.complete !== "boolean" || !Array.isArray(raw.sources) || !Array.isArray(raw.candidates)) return null;
  if (raw.sources.length > 150 || raw.candidates.length > 30) return null;
  return {
    checkedAt: new Date().toISOString(),
    complete: raw.complete,
    sources: raw.sources.map((source: any) => ({
      name: text(source?.name, 100),
      status: statuses.has(source?.status) ? source.status : "failed",
      count: positive(source?.count) ?? 0,
      message: text(source?.message, 300) || undefined,
    })),
    candidates: raw.candidates.flatMap((row: any) => {
      const name = text(row?.name, 180);
      if (!name) return [];
      return [{
        name,
        address: text(row.address, 180),
        source: text(row.source, 100),
        status: availability.has(row.status) ? row.status : "要確認",
        price: positive(row.price),
        area: positive(row.area),
        layout: text(row.layout, 24) || undefined,
        needsReview: row.needsReview !== false,
        manager: text(row.manager, 120) || undefined,
        visa: readVisa(row.visa),
      }];
    }),
  };
}

const visaLevels = new Set(["ok", "ng", "check"]);
function readVisa(raw: any) {
  if (!raw || !visaLevels.has(raw.level)) return undefined;
  const label = text(raw.label, 40);
  if (!label) return undefined;
  const reasons = Array.isArray(raw.reasons) ? raw.reasons.slice(0, 6).map((r: unknown) => text(r, 80)).filter(Boolean) : [];
  return { level: raw.level as "ok" | "ng" | "check", label, reasons };
}
