// .env.local 優先、.env 墊底（與 Vite／Next 慣例一致）。
// 舊版的 `import "dotenv/config"` 只讀 .env，用 `vercel env pull` 拉下來的
// .env.local 不會生效，導致本機拿不到 GEMINI_API_KEY 而只能靠正則 fallback，
// 出現「本機與線上結果不一致」的假象。
import dotenv from "dotenv";
dotenv.config({ path: [".env.local", ".env"] });
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { randomUUID } from "crypto";
import chatHandler from "./api/chat";
import rentAnalysisHandler from "./api/rent-analysis";
import marketLookupHandler from "./api/market-lookup";
import usageStatsHandler from "./api/usage-stats";
import vercelAnalyticsHandler from "./api/vercel-analytics";
import trackViewHandler from "./api/track-view";
import analyzeListingHandler from "./api/analyze-listing";
import listingShareHandler from "./api/listing-share";
import listingLocationHandler from "./api/listing-location";
import findHomeHandler from "./api/find-home";
import leadsHandler from "./api/leads";
import moushikomiHandler from "./api/moushikomi";
import moushikomiDriveHandler from "./api/moushikomi-drive";
import { getVisitorCount, recordUniqueVisitor, visitorCounterConfigured } from "./src/lib/visitorCounter";

// Initialize express app
const app = express();
const PORT = parseInt(process.env.PORT || "3000", 10);

// Body parser
//
// 物件圖紙健檢要傳 base64 圖片，body 遠大於一般 JSON 請求，需要放寬上限。
// 但 express 的全域 middleware 會先跑，路由層再掛一個 limit 較大的 express.json()
// 是沒有用的——請求早就被這裡的預設 100kb 擋掉並回 413 了。所以放寬必須在這一層做，
// 且只針對那一條路由，其他 API 維持預設 100kb，不要整站一起放寬。
// （線上 Vercel 的平台硬上限是 4.5MB，這裡設 5mb 讓真正過大的請求在本機也會被擋，
// 錯誤訊息與線上一致，而不是本機能過、線上才被平台層打回來。）
const jsonParserDefault = express.json();
const jsonParserLarge = express.json({ limit: "5mb" });
// 申請文件上傳是原始二進位（application/octet-stream），handler 內另有 4MB 上限。
const rawParserUpload = express.raw({ type: "application/octet-stream", limit: "4.5mb" });
app.use((req, res, next) => {
  if (req.path === "/api/moushikomi" && req.is("application/octet-stream")) return rawParserUpload(req, res, next);
  // listing-share 收整份分析結果 JSON（實測 20～60KB，偶爾超過 100kb），
  // handler 內另有 256KB 的自訂上限，這裡只是讓它先進得了門。
  if (req.path === "/api/analyze-listing" || req.path === "/api/listing-share" || req.path === "/api/chat") return jsonParserLarge(req, res, next);
  return jsonParserDefault(req, res, next);
});

// express.json 的預設錯誤頁會在開發環境回傳 HTML 與堆疊；API 一律維持 JSON 格式。
app.use((error: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (error instanceof SyntaxError && Number((error as any).status) === 400 && "body" in error) {
    return res.status(400).json({ error: "請提供有效的 JSON 格式。" });
  }
  // body 超過 parser 上限時 express 預設回傳 HTML，前端只能顯示「HTTP 413」這種
  // 對使用者毫無意義的訊息，這裡改成講得清楚的 JSON。
  if (Number((error as any).status) === 413 || (error as any).type === "entity.too.large") {
    return res.status(413).json({ error: "上傳內容過大，請壓縮圖片或減少張數後再試。" });
  }
  return next(error);
});

// /api/chat 與 /api/rent-analysis 的速率限制都在各自的 api/ handler 內，
// 本機不需要再攔一層（重複計數會讓本機比線上更早被擋）。
const ANALYSIS_RATE_LIMIT = 3;
const ANALYSIS_RATE_WINDOW_MS = 180_000;
const analysisRateBuckets = new Map<string, { count: number; resetAt: number }>();

function getAnalysisRateLimit(ip: string) {
  const now = Date.now();
  const bucket = analysisRateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    analysisRateBuckets.set(ip, { count: 1, resetAt: now + ANALYSIS_RATE_WINDOW_MS });
    return { limited: false, remaining: ANALYSIS_RATE_LIMIT - 1, retryAfter: 0 };
  }
  bucket.count++;
  return {
    limited: bucket.count > ANALYSIS_RATE_LIMIT,
    remaining: Math.max(0, ANALYSIS_RATE_LIMIT - bucket.count),
    retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))
  };
}

function shouldRetryRentAnalysis(error: any) {
  const message = String(error?.message || error || "");
  if (/spending cap|billing|API key|permission|unauthenticated/i.test(message)) return false;
  const status = Number(error?.status || error?.code || error?.response?.status);
  return error instanceof SyntaxError ||
    /empty rent-analysis response|timeout|temporar|overload|unavailable|resource exhausted/i.test(message) ||
    status === 429 ||
    status >= 500;
}

// API Routes
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

const VISITOR_COOKIE = "linus_visitor_id";
const VISITOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const VISITOR_BOT_USER_AGENT = /bot|crawler|spider|slurp|facebookexternalhit|preview/i;

function visitorCookie(req: express.Request) {
  const entry = String(req.headers.cookie || "").split(";").map((part) => part.trim()).find((part) => part.startsWith(`${VISITOR_COOKIE}=`));
  return entry ? decodeURIComponent(entry.slice(VISITOR_COOKIE.length + 1)) : null;
}

app.get("/api/visitor-count", async (req, res) => {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (!visitorCounterConfigured()) {
    return res.status(503).json({ error: "Visitor counter storage is not configured." });
  }

  try {
    if (VISITOR_BOT_USER_AGENT.test(String(req.headers["user-agent"] || ""))) {
      return res.json({ count: await getVisitorCount(), counted: false });
    }

    let visitorId = visitorCookie(req);
    if (!visitorId || !/^[a-f0-9-]{36}$/i.test(visitorId)) {
      visitorId = randomUUID();
      res.cookie(VISITOR_COOKIE, visitorId, {
        maxAge: VISITOR_COOKIE_MAX_AGE * 1000,
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
      });
    }

    const result = await recordUniqueVisitor(visitorId);
    return res.json({ count: result.count, counted: result.isNewVisitor });
  } catch (error) {
    console.error("Visitor counter error:", error);
    return res.status(500).json({ error: "Unable to record visitor count." });
  }
});

// Natural-language rent brief: Gemini extracts intent; the site's fixed rent model calculates prices.
// 直接複用 api/rent-analysis 的 handler。
// 先前這裡另外維護了一份 106 行的重複實作，schema 已與 api/ 版本嚴重脫節
// （仍保留早已刪除的 analysisNotes 欄位，也沒有 otherNeedNotes），
// 造成本機測到的結果與線上不同。單一來源才不會再次分岔。
app.all("/api/rent-analysis", async (req, res) => {
  await rentAnalysisHandler(req, res);
});

// 後台使用量查詢（需要 ANALYTICS_TOKEN）。express 的 req.query 與 Vercel 相容。
app.get("/api/usage-stats", async (req, res) => {
  await usageStatsHandler(req, res);
});

app.post("/api/track-view", async (req, res) => {
  await trackViewHandler(req, res);
});

app.get("/api/vercel-analytics", async (req, res) => {
  await vercelAnalyticsHandler(req, res);
});

// 市場行情即時查詢。與可行性判斷分離，只作參考顯示。
app.post("/api/market-lookup", async (req, res) => {
  await marketLookupHandler(req, res);
});

// 物件圖紙健檢：上傳圖片轉 base64 送進 Gemini vision。
// body 上限的放寬在上方 body parser 那一層處理（路由層再掛一次沒有作用）。
app.post("/api/analyze-listing", async (req, res) => {
  await analyzeListingHandler(req, res);
});

// 第二階段：圖紙地址定位、步行路線、周邊機能、通勤目的地與周邊治安（mode: "crime"）。
app.post("/api/listing-location", async (req, res) => {
  await listingLocationHandler(req, res);
});

// 圖紙分析結果的分享連結（建立與讀取）。
app.all("/api/listing-share", async (req, res) => {
  await listingShareHandler(req, res);
});

// 找房問卷送出（公開）與後台客戶需求（需要 LEADS_ADMIN_TOKEN）。
app.post("/api/find-home", async (req, res) => {
  await findHomeHandler(req, res);
});

app.all("/api/leads", async (req, res) => {
  await leadsHandler(req, res);
});

// 租屋申請資料（客人用專屬連結；後台與每日清除排程）與 Google Drive 授權導回。
app.all("/api/moushikomi", async (req, res) => {
  await moushikomiHandler(req, res);
});

app.get("/api/moushikomi-drive", async (req, res) => {
  await moushikomiDriveHandler(req, res);
});

// Q&A and Chat endpoint
// 直接複用 api/chat 的 handler（與 rent-analysis 同樣做法）。
// 先前這裡另外維護了一份完整實作，persona 規則、離題攔截與財力證明防呆
// 只改在這一份，線上 Vercel 跑的卻是 api/chat.ts 的舊人格，本機測到的結果
// 與使用者實際看到的不同。單一來源才不會再次分岔。
app.post("/api/chat", async (req, res) => {
  await chatHandler(req, res);
});

// Boot server and set up Vite middleware in development
async function startServer() {
  // 找房問卷（find-home.html）與租屋申請資料（moushikomi.html）是獨立的 Vite 入口；線上由 vercel.json 的 rewrite 對應，本機在這裡對應。
  app.use((req, _res, next) => {
    if (req.path === "/find-home" || req.path === "/find-home/") {
      const query = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
      req.url = `/find-home.html${query}`;
    }
    if (req.path === "/moushikomi" || req.path === "/moushikomi/") {
      const query = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
      req.url = `/moushikomi.html${query}`;
    }
    next();
  });

  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in development mode with Vite middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in production mode...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`LINUS住好日 Server is running on http://localhost:${PORT}`);
  });
}

startServer();
