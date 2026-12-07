/**
 * 打包後產生「Google 讀得到」的靜態頁面（SEO）。
 *
 * 官網本體是單頁應用，內容要等瀏覽器跑完 JS 才出現，Google 只抓得到很少的文字。
 * 這支程式把租屋指南、買房指南、精選文章各自輸出成有獨立網址、內容直接寫在 HTML 裡的頁面，
 * 並重新產生 sitemap.xml。資料一律來自 src/data，跟互動版同一份，不另外維護文字。
 *
 * 用法：tsx scripts/build-seo-pages.ts [輸出資料夾，預設 dist]
 */
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import {
  initialFees, specialTerms, processSteps, otherQA, rentKnowledgeMeta, linusContact,
  type QAItem,
} from "../src/data/rentGuideData";
import {
  buyHouseCashSteps, buyHouseLoanSteps, buyHouseDrawingTerms, buyHouseFeeTerms, signingDocuments,
  taiwaneseBanks, japaneseBanks, minpakuRules, ryokanRules, buyHouseQAs, buyKnowledgeMeta,
  verificationLabels, taiwanJapanCompareData, buyHouseExpenseDetailData, buyHouseTaxLifecycleData,
  type BuyHouseFlowStep,
} from "../src/data/buyHouseData";
import { threadCategories } from "../src/data/featuredThreads";
import { threadsSearchIndex } from "../src/data/threadsSearchIndex";
import { threadImageIndex } from "../src/data/threadImageIndex";

export const SITE = "https://linusniceday.com";
const BRAND = "LINUS 住好日";

// ---------- 小工具 ----------
export const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** 資料裡的長文：空行分段、「• 」條列、單獨一行的【標題】當小標 */
export function richText(text: string): string {
  return String(text ?? "")
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block.split("\n").filter((l) => l.trim());
      if (!lines.length) return "";
      const out: string[] = [];
      let list: string[] = [];
      const flush = () => {
        if (list.length) out.push("<ul>" + list.map((l) => `<li>${esc(l)}</li>`).join("") + "</ul>");
        list = [];
      };
      let para: string[] = [];
      const flushPara = () => {
        if (para.length) out.push(`<p>${para.map(esc).join("<br>")}</p>`);
        para = [];
      };
      for (const raw of lines) {
        const line = raw.trim();
        const bullet = line.match(/^[•・●▪︎\-]\s*(.+)$/);
        if (/^【[^】]+】$/.test(line)) {
          flushPara(); flush();
          out.push(`<h4>${esc(line.slice(1, -1))}</h4>`);
        } else if (bullet && line !== "-") {
          flushPara();
          list.push(bullet[1]);
        } else {
          flush();
          para.push(line);
        }
      }
      flushPara(); flush();
      return out.join("");
    })
    .join("");
}

/** 純文字摘要（給 meta description） */
export const plain = (s: string, n = 150) => {
  const t = String(s ?? "").replace(/【|】/g, "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

interface Page {
  /** 網址路徑，不含結尾斜線，例如 /rent/process */
  path: string;
  title: string;
  description: string;
  h1: string;
  lead?: string;
  body: string;
  crumbs: { name: string; path: string }[];
  jsonLd?: object[];
  lastmod?: string;
  ogImage?: string;
  /** 內容太少：頁面照樣能開，但不讓 Google 收錄、也不放 sitemap，免得被當成低品質頁面 */
  noindex?: boolean;
}

const NAV = [
  { path: "/rent", label: "租屋指南" },
  { path: "/buy", label: "買房指南" },
  { path: "/articles", label: "精選文章" },
  { path: "/find-home", label: "找房問卷" },
];

function layout(p: Page): string {
  const url = SITE + p.path;
  const crumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: BRAND, path: "/" }, ...p.crumbs].map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: SITE + c.path,
    })),
  };
  const ld = [crumbLd, ...(p.jsonLd ?? [])]
    .map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`)
    .join("\n");
  const og = p.ogImage ? SITE + p.ogImage : `${SITE}/og-image.jpg?v=20261110`;
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<meta name="robots" content="${p.noindex ? "noindex, follow" : "index, follow, max-image-preview:large"}">
<link rel="canonical" href="${url}">
<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:type" content="${p.path.startsWith("/articles/") ? "article" : "website"}">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.description)}">
<meta property="og:image" content="${og}">
<meta property="og:locale" content="zh_TW">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/seo.css">
${ld}
</head>
<body>
<header class="site-head">
  <div class="wrap head-row">
    <a class="brand" href="/"><img src="/favicon-48.png" alt="" width="28" height="28">${BRAND}</a>
    <nav aria-label="主要導覽">${NAV.map((n) => `<a href="${n.path}"${p.path === n.path || p.path.startsWith(n.path + "/") ? ' aria-current="page"' : ""}>${n.label}</a>`).join("")}</nav>
  </div>
</header>
<main class="wrap">
  <nav class="crumbs" aria-label="麵包屑"><a href="/">首頁</a>${p.crumbs.map((c, i) => i === p.crumbs.length - 1 ? ` › <span>${esc(c.name)}</span>` : ` › <a href="${c.path}">${esc(c.name)}</a>`).join("")}</nav>
  <h1>${esc(p.h1)}</h1>
  ${p.lead ? `<p class="lead">${esc(p.lead)}</p>` : ""}
  ${p.body}
  <aside class="cta">
    <p><b>想直接試算或問問題？</b>互動版有東京 23 區租金預算計算機、AI 顧問與找房問卷。</p>
    <p><a class="btn" href="/">開啟互動版</a><a class="btn line" href="/find-home">填找房問卷</a></p>
  </aside>
</main>
<footer class="site-foot">
  <div class="wrap">
    <p><b>${esc(linusContact.companyName)}</b>　${esc(linusContact.licenseNo)}</p>
    <p>${esc(linusContact.address)}</p>
    <p>${linusContact.memberships.map(esc).join("　")}</p>
    <p class="muted">本站整理之法令、費用與實務內容僅供參考，實際條件以各物件與管理公司、金融機構的最新書面說明為準。</p>
  </div>
</footer>
</body>
</html>
`;
}

const section = (title: string, inner: string, id?: string) =>
  `<section${id ? ` id="${id}"` : ""}><h2>${esc(title)}</h2>${inner}</section>`;

const sources = (list: { label: string; url: string }[]) =>
  `<ul class="sources">${list.map((s) => `<li><a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.label)}</a></li>`).join("")}</ul>`;

const chapterCards = (items: { path: string; label: string; desc: string }[]) =>
  `<ul class="cards">${items.map((c) => `<li><a href="${c.path}"><b>${esc(c.label)}</b><span>${esc(c.desc)}</span></a></li>`).join("")}</ul>`;

const nextPrev = (list: { path: string; label: string }[], current: string) => {
  const i = list.findIndex((x) => x.path === current);
  const prev = list[i - 1], next = list[i + 1];
  return `<nav class="pager">${prev ? `<a href="${prev.path}">← ${esc(prev.label)}</a>` : "<span></span>"}${next ? `<a href="${next.path}">${esc(next.label)} →</a>` : ""}</nav>`;
};

function faqLd(items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((x) => ({
      "@type": "Question",
      name: x.q,
      acceptedAnswer: { "@type": "Answer", text: x.a },
    })),
  };
}

// ---------- 租屋指南 ----------
const RENT_CHAPTERS = [
  { path: "/rent/process", label: "申請與交屋流程", desc: "從申請、審查到簽約入住的完整流程與準備文件" },
  { path: "/rent/initial-costs", label: "初期費用與契約術語", desc: "禮金、敷金、保證公司……每一筆費用代表什麼" },
  { path: "/rent/layout-terms", label: "格局與設備術語", desc: "看懂圖紙上的格局縮寫與設備標示" },
  { path: "/rent/faq", label: "常見問題 Q&A", desc: "審查、簽證、短租、合租等常見疑問" },
];
const RENT_CRUMB = { name: "日本租屋指南", path: "/rent" };
const QA_CATEGORY: Record<QAItem["category"], string> = {
  initial: "初期費用與付款",
  screening: "申請與審查",
  visa: "簽證與身分",
  living: "入住與生活",
};

function rentPages(): Page[] {
  const pages: Page[] = [];
  const reviewed = rentKnowledgeMeta.reviewedAt;
  pages.push({
    path: "/rent",
    title: `日本租屋指南：流程、初期費用、術語與常見問題｜${BRAND}`,
    description: "東京房仲 Linus 整理的日本租屋完整指南：申請到入住的流程、禮金敷金等初期費用、圖紙格局術語，以及外國人租屋審查、簽證、付款常見問題。",
    h1: "日本租屋指南",
    lead: "來日本留學、打工度假或就職，第一件大事就是找到能安心落腳的家。日本租屋有很多和台灣不同的一次性費用與契約條款，這份指南把流程、費用、術語與常見問題整理在一起，幫你在申請前看懂條件、做好預算。",
    body:
      chapterCards(RENT_CHAPTERS) +
      section("適用範圍與資料來源", `<p>${esc(rentKnowledgeMeta.scope)}（最後校對：${esc(reviewed)}）</p><p class="muted">${esc(rentKnowledgeMeta.notice)}</p>${sources(rentKnowledgeMeta.officialSources)}`),
    crumbs: [RENT_CRUMB],
    lastmod: reviewed,
  });
  pages.push({
    path: "/rent/process",
    title: `日本租屋流程：從申請、審查到簽約入住（${processSteps.length} 個步驟）｜${BRAND}`,
    description: plain("日本租屋從提出申請到拿到鑰匙的完整流程：" + processSteps.map((s) => s.name.replace(/^[①-⑳]\s*/, "")).join("、")),
    h1: "日本租屋申請與交屋流程",
    lead: "日本租屋從申請到正式入住，快則兩週、慢則一個月。以下是每個步驟要做什麼、大約需要多久。",
    body:
      `<ol class="steps">${processSteps
        .map((s) => `<li id="step-${esc(s.id)}"><h2>${esc(s.name)}</h2><p class="tag">所需時間：${esc(s.duration)}</p>${richText(s.description)}${s.details?.length ? `<ul>${s.details.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>` : ""}</li>`)
        .join("")}</ol>` + nextPrev([{ path: "/rent", label: "指南總覽" }, ...RENT_CHAPTERS], "/rent/process"),
    crumbs: [RENT_CRUMB, { name: "申請與交屋流程", path: "/rent/process" }],
    jsonLd: [{
      "@context": "https://schema.org",
      "@type": "HowTo",
      name: "日本租屋申請與交屋流程",
      step: processSteps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, name: s.name, text: plain(s.description, 300) })),
    }],
    lastmod: reviewed,
  });
  pages.push({
    path: "/rent/initial-costs",
    title: `日本租屋初期費用與契約術語：敷金、禮金、保證公司一次看懂｜${BRAND}`,
    description: plain("日本租屋簽約時要付哪些錢？" + initialFees.slice(0, 8).map((f) => f.name + (f.jpName ? `（${f.jpName}）` : "")).join("、") + "等每一筆費用的意思與注意事項。"),
    h1: "日本租屋初期費用與契約術語",
    lead: "日本租屋的初期費用通常抓「月租金 4～6 倍」。每一筆費用代表什麼、退租時拿不拿得回來，整理如下。",
    body:
      `<dl class="terms">${initialFees
        .map((f) => `<div id="${esc(f.name)}"><dt>${esc(f.name)}${f.jpName ? `<small>${esc(f.jpName)}</small>` : ""}</dt><dd>${richText(f.description)}${f.keyPoints?.length ? `<ul>${f.keyPoints.map((k) => `<li>${esc(k)}</li>`).join("")}</ul>` : ""}${f.warning ? `<p class="warn">${esc(f.warning)}</p>` : ""}</dd></div>`)
        .join("")}</dl>` + nextPrev([{ path: "/rent", label: "指南總覽" }, ...RENT_CHAPTERS], "/rent/initial-costs"),
    crumbs: [RENT_CRUMB, { name: "初期費用與契約術語", path: "/rent/initial-costs" }],
    lastmod: reviewed,
  });
  pages.push({
    path: "/rent/layout-terms",
    title: `日本租屋圖紙術語：格局縮寫與設備標示｜${BRAND}`,
    description: plain("看懂日本租屋圖紙：" + specialTerms.map((t) => t.name).join("、") + "等格局與設備標示的意思。"),
    h1: "日本租屋格局與設備術語",
    lead: "日本物件圖紙上滿是縮寫與日文設備名稱，以下逐一說明。",
    body:
      `<dl class="terms">${specialTerms
        .map((t) => `<div><dt>${esc(t.name)}${t.jpName ? `<small>${esc(t.jpName)}</small>` : ""}</dt><dd>${richText(t.description)}${t.details?.length ? `<ul>${t.details.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>` : ""}</dd></div>`)
        .join("")}</dl>` + nextPrev([{ path: "/rent", label: "指南總覽" }, ...RENT_CHAPTERS], "/rent/layout-terms"),
    crumbs: [RENT_CRUMB, { name: "格局與設備術語", path: "/rent/layout-terms" }],
    lastmod: reviewed,
  });
  const groups = (Object.keys(QA_CATEGORY) as QAItem["category"][])
    .map((c) => ({ c, items: otherQA.filter((q) => q.category === c) }))
    .filter((g) => g.items.length);
  pages.push({
    path: "/rent/faq",
    title: `日本租屋常見問題 ${otherQA.length} 題：審查、簽證、付款、入住｜${BRAND}`,
    description: plain("外國人在日本租屋最常問的問題：" + otherQA.slice(0, 5).map((q) => q.question).join(" ")),
    h1: "日本租屋常見問題 Q&A",
    body:
      groups
        .map((g) => section(QA_CATEGORY[g.c], g.items.map((q) => `<details class="qa" id="${esc(q.id)}"><summary>${esc(q.question)}</summary>${q.summary ? `<p class="summary">${esc(q.summary)}</p>` : ""}${richText(q.answer)}</details>`).join(""), g.c))
        .join("") + nextPrev([{ path: "/rent", label: "指南總覽" }, ...RENT_CHAPTERS], "/rent/faq"),
    crumbs: [RENT_CRUMB, { name: "常見問題 Q&A", path: "/rent/faq" }],
    jsonLd: [faqLd(otherQA.map((q) => ({ q: q.question, a: plain(q.summary ? q.summary + " " + q.answer : q.answer, 900) })))],
    lastmod: reviewed,
  });
  return pages;
}

// ---------- 買房指南 ----------
const BUY_CHAPTERS = [
  { path: "/buy/process", label: "交易流程與簽約文件", desc: "現金與貸款購屋流程、簽約與過戶要準備的文件" },
  { path: "/buy/listing-terms", label: "圖紙與物件術語", desc: "販售圖紙上的物件資訊與專有名詞" },
  { path: "/buy/costs", label: "費用與稅務", desc: "仲介費、登記費、取得稅與持有、出售時的稅" },
  { path: "/buy/loans", label: "在日貸款條件", desc: "外國人在日本申請房貸：台灣與日本銀行條件比較" },
  { path: "/buy/minpaku", label: "民宿與旅館法規", desc: "東京各區民泊規定與旅館業許可重點" },
  { path: "/buy/faq", label: "常見問題 Q&A", desc: "買房與投資的常見疑問" },
];
const BUY_CRUMB = { name: "日本買房指南", path: "/buy" };

const flowSteps = (steps: BuyHouseFlowStep[]) =>
  `<ol class="steps">${steps
    .map((s) => `<li><h3>${esc(s.step)}　${esc(s.title)}</h3>${richText(s.description)}${[
      s.timing && ["時間點", s.timing],
      s.payment && ["付款", s.payment],
      s.documents && ["文件", s.documents],
    ].filter(Boolean).map((x) => `<p class="tag">${esc((x as string[])[0])}：${esc((x as string[])[1])}</p>`).join("")}${s.points?.length ? `<ul>${s.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}${s.warning ? `<p class="warn">${esc(s.warning)}</p>` : ""}</li>`)
    .join("")}</ol>`;

const termList = (items: { name: string; jpName?: string; description: string; warning?: string }[]) =>
  `<dl class="terms">${items.map((t) => `<div><dt>${esc(t.name)}${t.jpName ? `<small>${esc(t.jpName)}</small>` : ""}</dt><dd>${richText(t.description)}${t.warning ? `<p class="warn">${esc(t.warning)}</p>` : ""}</dd></div>`).join("")}</dl>`;

const verified = (v?: keyof typeof verificationLabels, url?: string, at?: string) =>
  v ? `<p class="muted">${esc(verificationLabels[v])}${at ? `（${esc(at)}）` : ""}${url ? `・<a href="${esc(url)}" rel="noopener" target="_blank">來源</a>` : ""}</p>` : "";

const fields = (rows: [string, string | undefined][]) =>
  `<dl class="fields">${rows.filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`;

function buyPages(): Page[] {
  const pages: Page[] = [];
  const reviewed = buyKnowledgeMeta.reviewedAt;
  const pager = (p: string) => nextPrev([{ path: "/buy", label: "指南總覽" }, ...BUY_CHAPTERS], p);
  pages.push({
    path: "/buy",
    title: `日本買房指南：流程、費用稅務、貸款與民泊法規｜${BRAND}`,
    description: "台灣人在日本買房前必看：台日買房 5 大差異、交易流程與簽約文件、仲介費與稅金、外國人房貸條件、東京各區民泊規定與常見問題。",
    h1: "日本買房指南",
    lead: taiwanJapanCompareData.subtitle,
    body:
      chapterCards(BUY_CHAPTERS) +
      section(taiwanJapanCompareData.title, taiwanJapanCompareData.items.map((it) => `<article class="compare"><h3>${esc(it.title)}</h3><p><b>台灣：</b>${esc(it.taiwan)}</p><p><b>日本：</b>${esc(it.japan)}</p><p class="tip">${esc(it.linusTip)}</p></article>`).join("")) +
      section("適用範圍與資料來源", `<p>${esc(buyKnowledgeMeta.scope)}（最後校對：${esc(reviewed)}）</p><p class="muted">${esc(buyKnowledgeMeta.notice)}</p>${sources(buyKnowledgeMeta.officialSources)}`),
    crumbs: [BUY_CRUMB],
    lastmod: reviewed,
  });
  pages.push({
    path: "/buy/process",
    title: `日本買房流程：現金與貸款購屋步驟、簽約過戶文件｜${BRAND}`,
    description: plain("在日本買房的完整流程：" + buyHouseLoanSteps.map((s) => s.title).join("、") + "，以及在日居民與海外買方各自要準備的簽約文件。"),
    h1: "日本買房交易流程與簽約文件",
    body:
      section("現金購屋流程", flowSteps(buyHouseCashSteps)) +
      section("貸款購屋流程", flowSteps(buyHouseLoanSteps)) +
      section(signingDocuments.title, [signingDocuments.residenceGroup, signingDocuments.nonResidenceGroup].map((g) => `<h3>${esc(g.title)}</h3><ul>${g.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`).join("")) +
      pager("/buy/process"),
    crumbs: [BUY_CRUMB, { name: "交易流程與簽約文件", path: "/buy/process" }],
    lastmod: reviewed,
  });
  pages.push({
    path: "/buy/listing-terms",
    title: `日本買房圖紙術語：販售圖紙上的物件資訊一次看懂｜${BRAND}`,
    description: plain("看懂日本買房販售圖紙：" + buyHouseDrawingTerms.slice(0, 12).map((t) => t.name).join("、") + "等專有名詞。"),
    h1: "日本買房圖紙與物件術語",
    body: termList(buyHouseDrawingTerms) + pager("/buy/listing-terms"),
    crumbs: [BUY_CRUMB, { name: "圖紙與物件術語", path: "/buy/listing-terms" }],
    lastmod: reviewed,
  });
  const exp = buyHouseExpenseDetailData as any;
  const expTable = (rows: { name: string; rateOrAmount: string; timing: string; description: string }[]) =>
    `<div class="table-wrap"><table><thead><tr><th>項目</th><th>金額或費率</th><th>支付時間</th><th>說明</th></tr></thead><tbody>${rows.map((r) => `<tr><th>${esc(r.name)}</th><td>${esc(r.rateOrAmount)}</td><td>${esc(r.timing)}</td><td>${esc(r.description)}</td></tr>`).join("")}</tbody></table></div>`;
  pages.push({
    path: "/buy/costs",
    title: `日本買房費用與稅金：仲介費、登記費、不動產取得稅、固都稅｜${BRAND}`,
    description: plain(exp.subtitle + " 整理購入、持有、出售三階段的稅與交易費用術語。"),
    h1: "日本買房費用與稅務",
    lead: exp.subtitle,
    body:
      section(exp.title, `<h3>購入時的一次性費用</h3>${expTable(exp.initialExpenses)}${exp.ongoingExpenses?.length ? `<h3>購入後的固定開銷</h3>${expTable(exp.ongoingExpenses)}` : ""}`) +
      section(buyHouseTaxLifecycleData.title, buyHouseTaxLifecycleData.phases.map((ph) => `<h3>${esc(ph.phase)}｜${esc(ph.title)}</h3><dl class="terms">${ph.taxes.map((t) => `<div><dt>${esc(t.name)}<small>${esc(t.target)}</small></dt><dd><p class="tag">${esc(t.rateNote)}</p><p>${esc(t.detail)}</p></dd></div>`).join("")}</dl>`).join("")) +
      section("交易與費用術語", termList(buyHouseFeeTerms)) +
      pager("/buy/costs"),
    crumbs: [BUY_CRUMB, { name: "費用與稅務", path: "/buy/costs" }],
    lastmod: reviewed,
  });
  pages.push({
    path: "/buy/loans",
    title: `外國人在日本買房貸款條件：台灣銀行與日本銀行比較｜${BRAND}`,
    description: plain("外國人能不能在日本貸款買房？比較 " + [...taiwaneseBanks, ...japaneseBanks].slice(0, 8).map((b) => b.name).join("、") + " 等銀行的對象、年齡、成數、年限與利率條件。"),
    h1: "在日本買房的貸款條件",
    lead: "能不能核貸、可貸成數，依申請人與物件個別審查為準。以下為各銀行公開或實務上的一般條件。",
    body:
      section("台灣的銀行（日本不動產擔保貸款）", taiwaneseBanks.map((b) => `<article class="bank"><h3>${esc(b.name)}</h3>${fields([
        ["貸款對象", b.object], ["年齡限制", b.ageLimit], ["收入與資產", b.incomeAsset], ["簽約要求", b.signingReq], ["租金帳戶", b.rentAccount],
        ["物件條件", b.propertyReq], ["地區限制", b.areaLimit], ["貸款額度", b.amountLimit], ["貸款年限", b.termLimit], ["利率", b.interestRate],
        ["還款方式", b.repayment], ["提前還款", b.prepayFee],
      ])}${b.others?.length ? `<ul>${b.others.map((o) => `<li>${esc(o)}</li>`).join("")}</ul>` : ""}${verified(b.verification, b.sourceUrl, b.verifiedAt)}</article>`).join("")) +
      section("日本的銀行", japaneseBanks.map((b) => `<article class="bank"><h3>${esc(b.name)}</h3>${fields([
        ["利率", b.rate], ["簽證條件", b.visaReq], ["年資", b.workYears], ["收入條件", b.incomeReq], ["貸款額度", b.amountLimit], ["自備款", b.downPayment], ["年齡限制", b.ageLimit],
      ])}${b.note ? `<p>${esc(b.note)}</p>` : ""}${verified(b.verification, b.sourceUrl, b.verifiedAt)}</article>`).join("")) +
      pager("/buy/loans"),
    crumbs: [BUY_CRUMB, { name: "在日貸款條件", path: "/buy/loans" }],
    lastmod: reviewed,
  });
  pages.push({
    path: "/buy/minpaku",
    title: `東京 23 區民泊規定與旅館業許可：各區營業日限制一覽｜${BRAND}`,
    description: plain("買房想做民宿前必看：東京" + minpakuRules.slice(0, 8).map((m) => m.district).join("、") + "等各區民泊營業限制，以及簡易宿所（旅館業）許可流程。"),
    h1: "民宿（民泊）與旅館業法規",
    lead: "東京各區對民泊有不同的營業日與區域限制，買房前一定要先確認。想全年營業則要申請旅館業許可。",
    body:
      section("東京各區民泊規定", minpakuRules.map((m) => `<article class="bank" id="${esc(m.district)}"><h3>${esc(m.district)}</h3><p>${esc(m.rules)}</p>${fields([["營業天數", m.daysLimit], ["區域限制", m.areaLimit], ["管理要求", m.managerReq]])}${verified(m.verification, m.sourceUrl, m.verifiedAt)}</article>`).join("")) +
      section(ryokanRules.title, `<p><b>主管機關：</b>${esc(ryokanRules.institution)}</p><p>${esc(ryokanRules.cost)}</p><h3>申請流程</h3><ol>${ryokanRules.steps.map((s) => `<li><b>${esc(s.name)}</b>：${esc(s.desc)}</li>`).join("")}</ol><h3>設備與條件</h3><ul>${ryokanRules.requirements.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>${(ryokanRules as any).warnings?.length ? `<h3>注意事項</h3><ul>${(ryokanRules as any).warnings.map((w: string) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}`) +
      pager("/buy/minpaku"),
    crumbs: [BUY_CRUMB, { name: "民宿與旅館法規", path: "/buy/minpaku" }],
    lastmod: reviewed,
  });
  pages.push({
    path: "/buy/faq",
    title: `日本買房常見問題 ${buyHouseQAs.length} 題：外國人買房、貸款、稅金、投資｜${BRAND}`,
    description: plain("台灣人在日本買房最常問的問題：" + buyHouseQAs.slice(0, 5).map((q) => q.question).join(" ")),
    h1: "日本買房常見問題 Q&A",
    body:
      buyHouseQAs
        .map((q, i) => `<details class="qa" id="q${i + 1}"><summary>${esc(q.question)}</summary>${q.summary ? `<p class="summary">${esc(q.summary)}</p>` : ""}${richText(q.answer)}${q.points?.length ? `<ul>${q.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}${q.table ? `<div class="table-wrap"><table><caption>${esc(q.table.caption)}</caption><thead><tr><th>${esc(q.table.cornerLabel ?? "")}</th>${q.table.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${q.table.rows.map((r) => `<tr><th>${esc(r.label)}</th>${r.cells.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${q.table.notes?.length ? `<ul class="muted">${q.table.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}` : ""}${q.sources?.length ? sources(q.sources) : ""}</details>`)
        .join("") + pager("/buy/faq"),
    crumbs: [BUY_CRUMB, { name: "常見問題 Q&A", path: "/buy/faq" }],
    jsonLd: [faqLd(buyHouseQAs.map((q) => ({ q: q.question, a: plain(q.summary ? q.summary + " " + q.answer : q.answer, 900) })))],
    lastmod: reviewed,
  });
  return pages;
}

// ---------- 精選文章（Threads） ----------
export interface Article {
  id: string;
  url: string;
  category: string;
  title: string;
  text: string;
  image?: string;
}

/** 從 Threads 貼文全文抓標題：跳過「-」分隔線與「○○系列」標籤，取第一句像標題的話 */
export function articleTitle(text: string): string {
  const lines = text.split("\n").map((l) => l.trim()).filter((l) => l && !/^[-—–_]+$/.test(l) && !/^LINUS\s*住好日$/i.test(l));
  const idx = Math.max(0, lines.findIndex((l) => l.length >= 6 && !/系列$/.test(l) && !/^#/.test(l)));
  const pick = lines[idx] ?? "";
  let t = pick.split(/(?<=[？?！!。])/)[0].trim();
  if (t.length < 6) t = pick;
  t = t.replace(/[\s\-—_]+$/, "");
  // 「租房小提醒：」這種只有開頭語的，接上下一行讓標題講得出內容
  if (/[：:]$/.test(t) && lines[idx + 1]) t = t + lines[idx + 1].replace(/^[\d.、•・\s]+/, "").split(/[，,。！!？?]/)[0];
  // 一整段長句：在 40 字內最後一個逗號處收尾
  if (t.length > 40) {
    const cut = t.slice(0, 40).search(/[，,][^，,]*$/);
    t = cut >= 14 ? t.slice(0, cut) : t.slice(0, 39) + "…";
  }
  return t;
}

export function articles(): Article[] {
  const out: Article[] = [];
  for (const c of threadCategories)
    for (const t of c.threads) {
      const id = t.url.split("/post/")[1]?.replace(/[/?#].*$/, "");
      const text = id ? threadsSearchIndex[id] : undefined;
      if (!id || !text) continue;
      out.push({ id, url: t.url, category: c.label, title: articleTitle(text), text, image: threadImageIndex[id] });
    }
  // 系列文常用同一句開頭（例如「每天介紹一個東京租賃寶藏地」），重複的改用下一句當標題、前綴保留
  const count = new Map<string, number>();
  for (const a of out) count.set(a.title, (count.get(a.title) ?? 0) + 1);
  for (const a of out)
    if ((count.get(a.title) ?? 0) > 1) {
      const rest = articleTitle(a.text.split(a.title.replace(/…$/, "")).slice(1).join("\n"));
      if (rest) a.title = `${a.title.replace(/…$/, "")}：${rest}`.slice(0, 48);
    }
  return out;
}

/** 少於這個字數的貼文（多半是圖片為主）不給 Google 收錄 */
export const THIN_ARTICLE_CHARS = 100;
export const textLength = (t: string) => (t.match(/[\u3040-\u30ff\u4e00-\u9fffA-Za-z0-9]/g) ?? []).length;

const catSlug = (label: string, i: number) => "cat-" + (i + 1);

function articlePages(): Page[] {
  const list = articles();
  const cats = threadCategories.map((c, i) => ({ label: c.label, slug: catSlug(c.label, i), items: list.filter((a) => a.category === c.label) })).filter((c) => c.items.length);
  const pages: Page[] = [];
  const CRUMB = { name: "精選文章", path: "/articles" };
  pages.push({
    path: "/articles",
    title: `精選文章：日本租屋買房知識 ${list.length} 篇｜${BRAND}`,
    description: "東京房仲 Linus 在 Threads 分享的日本租屋、買房知識精選：申請流程圖解、東京租金行情、寶藏車站、租屋潛規則、審查與申請、入住與退租、打工度假、日本買房。",
    h1: "精選文章",
    lead: "Linus 在 Threads 分享的日本租屋、買房知識，依主題整理。",
    body:
      `<nav class="toc">${cats.map((c) => `<a href="#${c.slug}">${esc(c.label)}（${c.items.length}）</a>`).join("")}</nav>` +
      cats.map((c) => section(c.label, `<ul class="article-list">${c.items.map((a) => `<li><a href="/articles/${a.id}">${esc(a.title)}</a></li>`).join("")}</ul>`, c.slug)).join(""),
    crumbs: [CRUMB],
  });
  for (const a of list) {
    const related = list.filter((x) => x.category === a.category && x.id !== a.id).slice(0, 6);
    const body = a.text.split("\n").filter((l) => !/^[-—–_]+$/.test(l.trim())).join("\n");
    pages.push({
      path: `/articles/${a.id}`,
      title: `${a.title}｜${a.category}｜${BRAND}`,
      description: plain(body.replace(a.title, ""), 150) || a.title,
      h1: a.title,
      lead: undefined,
      body:
        `<p class="tag">${esc(a.category)}</p>` +
        `<article class="post">${richText(body.replace(/\n(?!\n)/g, "\n\n"))}</article>` +
        (a.image ? `<figure><img src="${esc(a.image)}" alt="${esc(a.title)}" loading="lazy"></figure>` : "") +
        `<p><a class="btn line" href="${esc(a.url)}" rel="noopener" target="_blank">到 Threads 看完整圖文</a></p>` +
        (related.length ? section("同主題文章", `<ul class="article-list">${related.map((r) => `<li><a href="/articles/${r.id}">${esc(r.title)}</a></li>`).join("")}</ul>`) : ""),
      crumbs: [CRUMB, { name: a.title, path: `/articles/${a.id}` }],
      ogImage: a.image,
      noindex: textLength(a.text) < THIN_ARTICLE_CHARS,
      jsonLd: [{
        "@context": "https://schema.org",
        "@type": "Article",
        headline: a.title,
        articleSection: a.category,
        inLanguage: "zh-Hant",
        mainEntityOfPage: SITE + `/articles/${a.id}`,
        ...(a.image ? { image: SITE + a.image } : {}),
        author: { "@type": "Person", name: "Linus", url: linusContact.threads },
        publisher: { "@type": "Organization", name: BRAND, logo: { "@type": "ImageObject", url: SITE + "/icon-512.png" } },
        sameAs: a.url,
      }],
    });
  }
  return pages;
}

// ---------- 樣式（白底、翡翠綠、直角，跟官網一致） ----------
const CSS = `
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:"Noto Sans TC","PingFang TC","Hiragino Sans","Microsoft JhengHei",system-ui,sans-serif;color:#1f2a24;background:#fff;line-height:1.85;font-size:16px}
a{color:#00805d}
a:hover{color:#00a174}
.wrap{max-width:860px;margin:0 auto;padding:0 20px}
.site-head{border-bottom:1px solid #e3ebe6;background:#fff;position:sticky;top:0;z-index:5}
.head-row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:58px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:8px;font-weight:700;color:#14352a;text-decoration:none;letter-spacing:.04em}
.site-head nav{display:flex;gap:4px 16px;flex-wrap:wrap}
.site-head nav a{color:#14352a;text-decoration:none;font-size:15px;padding:6px 0;border-bottom:2px solid transparent}
.site-head nav a[aria-current=page]{border-bottom-color:#00a174;color:#00805d}
.crumbs{font-size:13px;color:#66736c;margin:20px 0 4px}
.crumbs a{color:#66736c}
h1{font-size:28px;line-height:1.4;color:#14352a;margin:8px 0 12px}
h2{font-size:21px;color:#14352a;margin:40px 0 12px;padding-left:12px;border-left:4px solid #00a174;line-height:1.5}
h3{font-size:18px;color:#14352a;margin:24px 0 8px}
h4{font-size:16px;color:#14352a;margin:18px 0 4px}
.lead{font-size:17px;color:#3a4a42}
.muted{color:#66736c;font-size:14px}
.tag{display:inline-block;font-size:13px;color:#00805d;background:#e9f6f1;padding:2px 8px;margin:4px 8px 4px 0}
.warn{background:#fff8e6;border-left:3px solid #d99a00;padding:8px 12px;font-size:15px}
.tip{background:#e9f6f1;border-left:3px solid #00a174;padding:8px 12px;font-size:15px}
.summary{font-weight:500;color:#14352a}
.cards{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin:24px 0}
.cards a{display:block;border:1px solid #d6e3dc;padding:16px;text-decoration:none;color:#1f2a24;height:100%}
.cards a:hover{border-color:#00a174}
.cards b{display:block;color:#00805d;font-size:17px;margin-bottom:4px}
.cards span{font-size:14px;color:#4b5a52}
.steps{padding-left:0;list-style:none;counter-reset:s}
.steps>li{border-top:1px solid #e3ebe6;padding:8px 0 16px}
.steps>li h2{margin-top:16px}
.terms>div{border-top:1px solid #e3ebe6;padding:14px 0}
.terms dt{font-weight:700;font-size:17px;color:#14352a}
.terms dt small{font-weight:400;color:#66736c;margin-left:8px;font-size:14px}
.terms dd{margin:6px 0 0}
.fields{display:grid;grid-template-columns:8em 1fr;gap:4px 12px;margin:8px 0}
.fields dt{color:#66736c;font-size:14px}
.fields dd{margin:0}
.bank,.compare{border:1px solid #d6e3dc;padding:4px 16px 12px;margin:12px 0}
.qa{border-top:1px solid #e3ebe6;padding:12px 0}
.qa summary{cursor:pointer;font-weight:700;color:#14352a;font-size:17px}
.table-wrap{overflow-x:auto}
table{border-collapse:collapse;width:100%;font-size:14px;margin:8px 0}
th,td{border:1px solid #d6e3dc;padding:8px;text-align:left;vertical-align:top}
thead th{background:#f3f8f5}
caption{text-align:left;font-weight:700;padding:6px 0}
.sources{font-size:14px}
.toc{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}
.toc a{border:1px solid #d6e3dc;padding:4px 10px;text-decoration:none;font-size:14px}
.article-list li{margin:6px 0}
.post p{margin:0 0 10px}
figure{margin:20px 0}
figure img{max-width:100%;height:auto;border:1px solid #e3ebe6}
.pager{display:flex;justify-content:space-between;gap:12px;margin:40px 0 8px;border-top:1px solid #e3ebe6;padding-top:16px}
.btn{display:inline-block;background:#00a174;color:#fff;text-decoration:none;padding:10px 18px;margin:4px 8px 4px 0;font-weight:500}
.btn:hover{background:#00805d;color:#fff}
.btn.line{background:#fff;color:#00805d;border:1px solid #00a174}
.cta{border:1px solid #00a174;background:#f3faf7;padding:16px 20px;margin:48px 0 32px}
.cta p{margin:6px 0}
.site-foot{border-top:1px solid #e3ebe6;background:#f7faf8;padding:24px 0;font-size:14px;color:#3a4a42;margin-top:40px}
.site-foot p{margin:4px 0}
@media (max-width:600px){h1{font-size:24px}h2{font-size:19px}.fields{grid-template-columns:6.5em 1fr}}
`;

// ---------- 輸出 ----------
export function allPages(): Page[] {
  return [...rentPages(), ...buyPages(), ...articlePages()];
}

function sitemap(pages: Page[]) {
  const urls = [
    { loc: SITE + "/", priority: "1.0", changefreq: "weekly" },
    { loc: SITE + "/find-home", priority: "0.6", changefreq: "monthly" },
    ...pages.filter((p) => !p.noindex).map((p) => ({
      loc: SITE + p.path,
      lastmod: p.lastmod,
      priority: p.path.split("/").length <= 2 ? "0.8" : "0.6",
      changefreq: "monthly",
    })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u: any) => `  <url>\n    <loc>${u.loc}</loc>\n${u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>\n` : ""}    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`).join("\n")}
</urlset>
`;
}

export function build(outDir: string) {
  const pages = allPages();
  const seen = new Set<string>();
  for (const p of pages) {
    if (seen.has(p.path)) throw Error("重複的頁面路徑：" + p.path);
    seen.add(p.path);
    const dir = path.join(outDir, p.path);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "index.html"), layout(p));
  }
  writeFileSync(path.join(outDir, "seo.css"), CSS.trim() + "\n");
  writeFileSync(path.join(outDir, "sitemap.xml"), sitemap(pages));
  return pages;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]).endsWith("build-seo-pages.ts");
if (isMain) {
  const out = path.resolve(process.argv[2] || "dist");
  if (!existsSync(out)) throw Error("找不到輸出資料夾：" + out + "（請先 vite build）");
  const pages = build(out);
  const indexed = pages.filter((p) => !p.noindex).length;
  console.log(`SEO 頁面：${pages.length} 頁（${pages.length - indexed} 頁內容太少設 noindex），sitemap ${indexed + 2} 個網址 → ${out}`);
}
