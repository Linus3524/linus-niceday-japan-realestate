// 數字累加（Number Counter）：捲進畫面時從 0 快速累加到目標數字，越接近終點越慢（power3.out）。
// 每次載入網頁只播一次：播過之後（包括切換分頁再回到首頁）都直接顯示最終數字，重新整理才會再播。
// 播到一半捲走，就直接停在最終數字，也算播過。
//
// 不跳閃：layout effect 在第一次繪製前就把數字寫成 0，不會先看到最終數字再跳回 0。
// 數字直接寫進 DOM（不經過 React 重繪），每格只改一段文字。
// 系統開「減少動態效果」：直接顯示最終數字，不累加。
import { useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "../lib/motion";

const COUNT_MS = 2000;
const power3Out = (t: number) => 1 - Math.pow(1 - t, 3);
/** 這次載入已經播過的數字（模組層級，元件重新掛載也記得；重新整理就清空） */
const played = new Set<string>();

export function CountUp({
  id,
  value,
  format = n => n.toLocaleString("en-US"),
  suffix = "",
  fallback = "—",
}: {
  /** 用來記住「這次載入播過了沒」的名字，每個數字各取一個 */
  id: string;
  /** 目標數字；null 表示還沒拿到（顯示 fallback，不播動畫） */
  value: number | null;
  format?: (n: number) => string;
  suffix?: string;
  fallback?: string;
}) {
  const numRef = useRef<HTMLElement>(null);
  const final = value === null ? fallback : format(value) + suffix;

  useLayoutEffect(() => {
    const num = numRef.current;
    if (!num || value === null) return;
    const show = (p: number) => {
      num.textContent = format(Math.round(value * p)) + suffix;
    };
    if (played.has(id) || prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
      show(1);
      return;
    }
    show(0); // 第一次繪製前就歸零

    let frame = 0, start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / COUNT_MS);
      show(power3Out(t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      played.add(id);
      frame = requestAnimationFrame(tick);
    }, { threshold: 0.6 });
    observer.observe(num);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      // 播到一半被卸載（換分頁）就算播過；還沒捲到的下次照樣會播
      show(played.has(id) ? 1 : 0);
    };
    // format 每次 render 都是新的函式，只看數字與後綴
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, value, suffix]);

  return (
    <>
      <strong className="count-up" ref={numRef} aria-hidden={value !== null}>{final}</strong>
      {value !== null && <em className="sr-only">{final}</em>}
    </>
  );
}
