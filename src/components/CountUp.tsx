// 數字累加（Number Counter）：捲進畫面時從 0 快速累加到目標數字，越接近終點越慢（power3.out），
// 下方細進度條同步填滿；停留一下後淡出，再從 0 重來。只在畫面上時循環，捲走就停在最終數字。
//
// 不跳閃：layout effect 在第一次繪製前就把數字寫成 0、進度條歸零，不會先看到最終數字再跳回 0。
// 數字直接寫進 DOM（不經過 React 重繪），每格只改一段文字和一個 transform。
// 系統開「減少動態效果」：直接顯示最終數字、進度條全滿，不累加不循環。
import { useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "../lib/motion";

const COUNT_MS = 2000;
const HOLD_MS = 2600;
const FADE_MS = 450;
const power3Out = (t: number) => 1 - Math.pow(1 - t, 3);

export function CountUp({
  value,
  format = n => n.toLocaleString("en-US"),
  suffix = "",
  fallback = "—",
}: {
  /** 目標數字；null 表示還沒拿到（顯示 fallback，不播動畫） */
  value: number | null;
  format?: (n: number) => string;
  suffix?: string;
  fallback?: string;
}) {
  const numRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const final = value === null ? fallback : format(value) + suffix;

  useLayoutEffect(() => {
    const num = numRef.current, bar = barRef.current;
    if (!num || !bar || value === null) return;
    const show = (p: number) => {
      num.textContent = format(Math.round(value * p)) + suffix;
      bar.style.transform = `scaleX(${p})`;
    };
    const fade = (o: string) => { num.style.opacity = o; bar.parentElement!.style.opacity = o; };
    if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
      show(1);
      return;
    }
    show(0); // 第一次繪製前就歸零

    let frame = 0, timer = 0, running = false, start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / COUNT_MS);
      show(power3Out(t));
      if (t < 1) frame = requestAnimationFrame(tick);
      else timer = window.setTimeout(fadeOut, HOLD_MS);
    };
    const run = () => {
      start = 0;
      fade("1");
      frame = requestAnimationFrame(tick);
    };
    const fadeOut = () => {
      fade("0");
      timer = window.setTimeout(() => { show(0); if (running) run(); }, FADE_MS);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      fade("1");
      show(1); // 捲走時停在最終數字
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !running) {
        running = true;
        show(0);
        run();
      } else if (!entry.isIntersecting && running) {
        stop();
      }
    }, { threshold: 0.6 });
    observer.observe(num);
    return () => {
      observer.disconnect();
      stop();
    };
    // format 每次 render 都是新的函式，只看數字與後綴
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, suffix]);

  return (
    <>
      <strong className="count-up" ref={numRef} aria-hidden={value !== null}>{final}</strong>
      {value !== null && <em className="sr-only">{final}</em>}
      <i className="count-up-bar" aria-hidden="true"><b ref={barRef} /></i>
    </>
  );
}
