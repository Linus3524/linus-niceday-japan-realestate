// 全站轉場的共用設定：短、不擋操作。使用者系統開「減少動態效果」時不位移，只淡入。
//
// 分類（index.css「全站轉場」那段有對應的 CSS）：
//   1. 分頁切換（主選單：租屋、買房、試算…）：依選單順序有方向，往後從右、往回從左滑進 350ms ease-out；
//      從首頁進來沒有方向，淡入並輕微上浮。
//   2. 章節／子主題翻頁（章節列、上一章下一章、流程的子主題、問卷步驟）：同上，進入、返回都有方向，
//      位移 28px，350ms ease-out。
//   3. 展開收合（區塊箭頭、費用明細）：內容往下微微展開 220ms。
//   所有動畫都等新內容畫出來之後才開始（animateIn），內容很重時也不會被吃掉變硬切。
//   4. 彈出視窗（名詞解釋）：背景淡入＋視窗輕微放大，原本就有。
import { useLayoutEffect, useRef, type RefObject } from "react";
import type React from "react";

export const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

/** 主分頁：轉場改由 App 在新頁畫出來之後才播（見 animateIn），motion.div 本身不再做淡入 */
export const paneMotion = { initial: false } as const;

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

type Direction = 1 | -1 | 0 | "fade";
/**
 * 播放進場動畫。
 * 新內容第一次繪製常要 100～300ms（內容多的章節、費用試算），如果動畫跟著 React 一起開始，
 * 等畫面真的出現時動畫早就播完，看起來就是「硬切」。所以先把內容藏著（透明），
 * 等瀏覽器把新內容畫出來之後的下一格才開始播，整段動畫都看得到。
 *   1＝往後（從右滑進）、-1＝往回（從左滑進）、0＝展開（往下微展）、"fade"＝分頁淡入（輕微上浮）
 */
export function animateIn(elements: Iterable<Element>, dir: Direction, duration = 350) {
  const targets = [...elements].filter((el): el is HTMLElement => el instanceof HTMLElement && typeof el.animate === "function");
  if (!targets.length) return;
  // 系統開「減少動態效果」：不位移，只保留淡入（淡入不算動態，不會讓人暈）
  const from = prefersReducedMotion()
    ? "none"
    : dir === "fade" ? "translateY(8px)" : dir === 0 ? "translateY(-6px)" : `translateX(${dir * 28}px)`;
  // 用行內樣式先藏起來：在第一次繪製之前就生效，新內容不會先完整閃一下再消失
  for (const el of targets) {
    el.style.opacity = "0";
    if (from !== "none") el.style.transform = from;
  }
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      for (const el of targets) {
        // 先掛上動畫（第一格就是透明），再拿掉行內樣式，中間不會有任何一格露出來
        el.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: "none" }], { duration, easing: EASE_OUT });
        el.style.opacity = "";
        el.style.transform = "";
      }
    }),
  );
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
    if (open && was === false) animateIn(followingSiblings(ref.current), 0, 220);
  }, [open, ref]);
}

/** 逐行淡入（Soft Line Fade）：第 i 行的 class 與延遲，樣式見 index.css .soft-line */
export const softLine = (i: number, className = "") => ({
  className: ("soft-line " + className).trim(),
  style: { "--i": i } as React.CSSProperties,
});
