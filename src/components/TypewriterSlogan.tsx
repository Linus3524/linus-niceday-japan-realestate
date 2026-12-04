import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "../lib/motion";

// 場景日文標語的「打字機」效果（直書，維持原本排版位置）：
//   場景出現 → 一個字一個字打出兩行（每字 0.14 秒，換行停一下），後面有閃爍的游標；
//   停留到快換場景時 → 快速逐字刪除，下一個場景接著打下一句。
//   暫停輪播時打完就停住不刪；系統開「減少動態效果」時直接顯示整句。
// 還沒打到的字用 visibility:hidden 佔位，直書的版面、位置完全不會跳動。

const TYPE_MS = 140;
const LINE_PAUSE_MS = 320;
const DELETE_MS = 35;
const START_DELAY_MS = 450;

interface Props {
  lines: string[];
  active: boolean;
  paused: boolean;
  rotateMs: number;
  className: string;
  /** 第二行額外的 class（手機版原本就有） */
  secondLineClassName?: string;
}

export function TypewriterSlogan({ lines, active, paused, rotateMs, className, secondLineClassName = "" }: Props) {
  const total = lines.reduce((n, line) => n + [...line].length, 0);
  const firstLength = [...lines[0]].length;
  const chars = lines.flatMap((line) => [...line]);
  const reduced = useRef(prefersReducedMotion());
  const [count, setCount] = useState(reduced.current && active ? total : 0);
  const [target, setTarget] = useState(0);

  // 場景出現：從頭打；離開：快速刪掉（容器同時淡出）
  useEffect(() => {
    if (reduced.current) {
      setCount(total);
      setTarget(total);
      return;
    }
    if (!active) {
      setTarget(0);
      return;
    }
    setCount(0);
    setTarget(0);
    const id = window.setTimeout(() => setTarget(total), START_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [active, total]);

  // 輪播中：在換場景前留足時間把字刪完；暫停時打完就停住
  useEffect(() => {
    if (reduced.current || !active) return;
    if (paused) {
      setTarget(total);
      return;
    }
    const deleteAt = rotateMs - total * DELETE_MS - 250;
    const id = window.setTimeout(() => setTarget(0), deleteAt);
    return () => window.clearTimeout(id);
  }, [active, paused, rotateMs, total]);

  // 逐字前進或後退
  useEffect(() => {
    if (count === target) return;
    const typing = count < target;
    // 全形空白是排版縮排，不花打字時間；換到第二行前停一下
    const delay = typing
      ? count === firstLength ? LINE_PAUSE_MS : chars[count] === "　" ? 0 : TYPE_MS
      : DELETE_MS;
    const id = window.setTimeout(() => setCount((c) => c + (typing ? 1 : -1)), delay);
    return () => window.clearTimeout(id);
    // chars 只跟著 lines 變
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, target, firstLength]);

  let index = 0;
  const renderLine = (line: string) =>
    [...line].map((ch) => {
      const i = index++;
      const shown = i < count;
      const caret = active && !reduced.current && i === count - 1;
      return (
        <span key={i} className={`tw-ch${shown ? "" : " is-hidden"}${caret ? " has-caret" : ""}`}>
          {ch}
        </span>
      );
    });

  return (
    <p className={className}>
      <span className="tw-line">{renderLine(lines[0])}</span>
      <span className={`tw-line tw-line-2 ${secondLineClassName}`.trim()}>{renderLine(lines[1])}</span>
    </p>
  );
}
