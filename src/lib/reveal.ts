// 捲動進場：段落／卡片捲進畫面時才播一次，不是一開始就死死地在原位。
//
//   data-reveal（預設）＝柔和上浮：從下方 18px、透明 → 原位，900ms 平順減速（power2.out），不彈跳不縮放。
//   data-reveal="spread"＝展開：字距極度緊縮＋模糊 → 正常字距、清晰，1100ms，像從中心散開成形。只給少數短標題用。
//
// 同一次捲進畫面的元素依閱讀順序（DOM 順序）每個間隔 140ms；前一批還沒播完又捲進新的，就接在後面排。
// 跟 motion.ts 的 animateIn 同一個做法：layout effect 裡先用行內樣式藏好（第一次繪製之前），
// 播的時候先掛上動畫（fill backwards，延遲期間也維持起始狀態），再拿掉行內樣式，中間不會露出來。
// 系統開「減少動態效果」：只淡入，不位移不模糊。
import { useLayoutEffect, type RefObject } from "react";
import { prefersReducedMotion } from "./motion";

/** GSAP 的 power2.out（三次方減速） */
export const POWER2_OUT = "cubic-bezier(0.33, 1, 0.68, 1)";
const STAGGER = 140;
const MAX_DELAY = 840; // 一次跳到很下面時，不要讓最後一個等太久
const RISE = "translateY(18px)";

function spreadFrames(el: HTMLElement, finalSpacing: string): Keyframe[] {
  // 字距縮緊會讓左對齊的標題往左縮；用 translateX 補回一半，看起來是從文字中心散開
  const fontSize = parseFloat(getComputedStyle(el).fontSize) || 16;
  const chars = [...(el.textContent ?? "").trim()].length;
  const finalEm = parseFloat(finalSpacing) / fontSize || 0;
  const shift = Math.max(0, (finalEm + 0.55) * chars * fontSize) / 2;
  const centered = getComputedStyle(el).textAlign === "center";
  return [
    { opacity: 0, letterSpacing: "-0.55em", filter: "blur(6px)", transform: centered ? "none" : `translateX(${shift}px)` },
    { opacity: 1, letterSpacing: finalSpacing, filter: "blur(0px)", transform: "none" },
  ];
}

export function useScrollReveal(root: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const container = root.current;
    if (!container || typeof IntersectionObserver === "undefined") return;
    const items = [...container.querySelectorAll<HTMLElement>("[data-reveal]")].filter(el => typeof el.animate === "function");
    if (!items.length) return;
    const reduced = prefersReducedMotion();
    // 展開要回到的字距：藏起來之前先記下 CSS 原本的值
    const spacing = new Map<HTMLElement, string>();
    for (const el of items) {
      if (el.dataset.reveal === "spread") spacing.set(el, getComputedStyle(el).letterSpacing);
      el.style.opacity = "0";
      if (!reduced && el.dataset.reveal !== "spread") el.style.transform = RISE;
    }
    const pending = new Set(items);
    let lastStart = -Infinity;

    const play = (el: HTMLElement, delay: number) => {
      const spread = el.dataset.reveal === "spread";
      const frames: Keyframe[] = reduced
        ? [{ opacity: 0 }, { opacity: 1 }]
        : spread
          ? spreadFrames(el, spacing.get(el) ?? "normal")
          : [{ opacity: 0, transform: RISE }, { opacity: 1, transform: "none" }];
      el.animate(frames, { duration: reduced ? 600 : spread ? 1100 : 900, delay, easing: POWER2_OUT, fill: "backwards" });
      el.style.opacity = "";
      el.style.transform = "";
    };

    const observer = new IntersectionObserver(entries => {
      const entered = entries.filter(e => e.isIntersecting && pending.has(e.target as HTMLElement));
      if (!entered.length) return;
      const entering = entered.map(e => e.target as HTMLElement);
      const band = window.innerHeight * 0.92;
      for (const el of pending) {
        if (entering.includes(el)) continue;
        const rect = el.getBoundingClientRect();
        if (rect.bottom < 0) {
          // 捲很快時，中間的元素可能一格都沒被觀察到就整個捲過去了；已經在畫面上方的就直接顯示，
          // 不然往回捲會看到它們還空著
          pending.delete(el);
          observer.unobserve(el);
          el.style.opacity = "";
          el.style.transform = "";
        } else if (rect.top < band) {
          // 同一高度、但在左右滑動列裡還沒滑到的卡片（手機的免費工具、服務卡）跟著一起進場，
          // 滑過去時已經在原位，不會滑一張才浮一張
          entering.push(el);
        }
      }
      entering.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      const now = performance.now();
      let start = Math.max(now, lastStart + STAGGER);
      for (const el of entering) {
        pending.delete(el);
        observer.unobserve(el);
        const delay = Math.min(start - now, MAX_DELAY);
        play(el, delay);
        lastStart = now + delay;
        start = lastStart + STAGGER;
      }
    }, { rootMargin: "0px 0px -8% 0px" });
    for (const el of items) observer.observe(el);

    return () => {
      observer.disconnect();
      // 還沒播到的元素恢復原狀（開發模式 StrictMode 會掛載兩次，不能讓它一直藏著）
      for (const el of pending) {
        el.style.opacity = "";
        el.style.transform = "";
      }
    };
  }, [root]);
}
