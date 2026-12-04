// 全站轉場的共用設定：短、不擋操作，使用者系統開「減少動態效果」時一律不動。
//
// 分類（index.css「全站轉場」那段有對應的 CSS）：
//   1. 分頁切換（主選單：租屋、買房、試算…）：淡入淡出，舊頁很快淡出（80ms）、新頁 180ms 淡入，不讓畫面空白太久。
//   2. 章節／子主題翻頁（章節列、上一章下一章、流程的子主題、問卷步驟）：有前後順序，
//      往後翻從右邊滑進、往回翻從左邊滑進，位移只有 12px，220ms。
//   3. 展開收合（區塊箭頭、費用明細）：內容往下微微展開 180ms。
//   4. 彈出視窗（名詞解釋）：背景淡入＋視窗輕微放大，原本就有。
import { useLayoutEffect, useRef, type RefObject } from "react";

export const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_OUT_ARRAY = [0.22, 1, 0.36, 1] as const;

/** 主分頁：給 motion.div 展開用 */
export const paneMotion = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.18, ease: EASE_OUT_ARRAY } },
  exit: { opacity: 0, transition: { duration: 0.08, ease: "linear" as const } },
};

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** 有順序的內容翻頁：dir 1＝往後（從右滑進），-1＝往回（從左滑進），0＝原地淡入（展開） */
export function animateIn(elements: Iterable<Element>, dir: 1 | -1 | 0, duration = 220) {
  if (prefersReducedMotion()) return;
  const from = dir === 0 ? "translateY(-4px)" : `translateX(${dir * 12}px)`;
  for (const el of elements) {
    if (!(el instanceof HTMLElement) || typeof el.animate !== "function") continue;
    el.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: "none" }], { duration, easing: EASE_OUT });
  }
}

/** 某個元素後面的兄弟元素（子主題列、區塊標題底下的內容） */
export function* followingSiblings(el: Element | null | undefined) {
  let next = el?.nextElementSibling;
  while (next) {
    yield next;
    next = next.nextElementSibling;
  }
}

/**
 * 依序號翻頁：index 變了就把 target() 拿到的元素滑進來，方向看序號變大還是變小。
 * 用 layout effect，新內容在第一次畫出來之前就已經是起始狀態，不會閃一下。
 */
export function useOrderedSwap(index: number, target: () => Iterable<Element> | null | undefined) {
  const previous = useRef(index);
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = index;
    if (from === index) return;
    const elements = target();
    if (elements) animateIn(elements, index > from ? 1 : -1);
    // target 每次 render 都是新的函式，只在序號變化時觸發
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);
}

/** 展開時讓 ref 元素後面的內容往下微微展開 */
export function useRevealAfter(open: boolean | undefined, ref: RefObject<Element | null>) {
  const previous = useRef(open);
  useLayoutEffect(() => {
    const was = previous.current;
    previous.current = open;
    if (open && was === false) animateIn(followingSiblings(ref.current), 0, 180);
  }, [open, ref]);
}
