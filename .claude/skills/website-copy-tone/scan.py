#!/usr/bin/env python3
"""網站文案口吻掃描：列出可能違反 SKILL.md 規範的句子，供人工判斷。

用法：
  python3 .claude/skills/website-copy-tone/scan.py            # 掃全站
  python3 .claude/skills/website-copy-tone/scan.py src/data   # 只掃指定路徑
  python3 .claude/skills/website-copy-tone/scan.py --changed  # 只掃 git 尚未 commit 的檔案

命中不等於一定要改：FAQ 問題本身（客人口吻）、測驗標題、條款頁、感謝與祝福語都可保留。
"""
import os, re, subprocess, sys

ROOTS = ["src", "api", "scripts/build-seo-pages.ts"]
SKIP = (
    "PolicyPage", "admin", "Admin", "/test", "test-", ".test.", "threadsSearchIndex", "Snapshot",
    "UsageDashboard", "QuizStats", "transitRouteApi", "api/chat.ts", "api/analyze-listing.ts", "fixtures",
    "equipmentParser", "listingExtraction", "specialNotesParser", "rentAnalysis.ts",
    "calculatorBridge", "transit.ts", "stationData",
)
RULES = [
    ("第二人稱用「你」", r"(?<![您])你(?!們好)"),
    ("語氣詞", r"(喔|啦|囉|唷|耶)[。！，」\"]"),
    ("驚嘆號（感謝／祝福語除外）", r"！"),
    ("命令／說教", r"(務必|切記|千萬|勿(?!論)|絕對要|(?<!合)理性|一定要先)"),
    ("廣告式誇飾", r"(超近|超大|超寬|超值|超精華|物超所值|CP 值|划算|極佳|無異|首選|必買)"),
    ("口語", r"(卡位|搞定|搞懂|踩雷|看清楚|問清楚|記得留|談得到|走一趟|走一次|感受看看|順道|先聊聊吧|就好(?!了解))"),
    ("保險尾巴（確認是否重複）", r"(僅供參考|個案可能不同|以[^。，]{0,12}為準|依[^。，]{0,12}而定|依[^。，]{0,12}而異)"),
    ("「Linus 我」", r"Linus\s*我"),
]
# rent-analysis.ts 的 prompt 是寫給模型的，只檢查會顯示給客人的 error 字串
PROMPT_LINE = re.compile(r"systemInstruction|description:|^\s*-\s|禁止使用")

def files(args):
    if "--changed" in args:
        out = subprocess.run(["git", "diff", "--name-only", "HEAD"], capture_output=True, text=True).stdout.split()
        return [f for f in out if f.endswith((".ts", ".tsx")) and os.path.exists(f)]
    roots = [a for a in args if not a.startswith("--")] or ROOTS
    res = []
    for r in roots:
        if os.path.isfile(r):
            res.append(r); continue
        for d, _, fs in os.walk(r):
            res += [os.path.join(d, f) for f in fs if f.endswith((".ts", ".tsx"))]
    return res

def main():
    hits = 0
    for p in sorted(files(sys.argv[1:])):
        if any(s in p for s in SKIP):
            continue
        for n, line in enumerate(open(p, encoding="utf-8"), 1):
            s = line.strip()
            if s.startswith(("//", "/*", "*", "{/*", "import")) or not re.search(r"[一-鿿]", line):
                continue
            if "api/" in p and PROMPT_LINE.search(line):
                continue
            for name, pat in RULES:
                for m in re.finditer(pat, line):
                    ctx = line[max(0, m.start() - 30): m.end() + 30].strip()
                    print(f"{p}:{n}  [{name}]  {ctx}")
                    hits += 1
    print(f"\n共 {hits} 處命中（需人工判斷，不是每處都要改）")

if __name__ == "__main__":
    main()
