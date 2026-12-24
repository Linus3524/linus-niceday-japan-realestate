import {
ArrowUp,
Calculator,
ExternalLink,
MessageCircle,
MousePointerClick,
Smile,
Sparkles
} from "lucide-react";
import { MotionConfig } from "motion/react";
import { FormEvent, Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { animateIn, softLine } from "./lib/motion";
import { BuyGuideTab } from "./components/BuyGuideTab";
import { ChatTab } from "./components/ChatTab";
import { ThemeContactPortrait } from "./components/ThemeContactPortrait";
import { TypewriterSlogan } from "./components/TypewriterSlogan";
import { AboutPage } from "./components/desktop/AboutPage";
import { DesktopStage, type StagePage } from "./components/desktop/DesktopStage";
import { useIsDesktop } from "./hooks/useIsDesktop";
import { OPEN_QUIZ_EVENT, QUIZ_URL, openQuizInline } from "./lib/quizUrl";
import { toRoman } from "./lib/roman";
import { ContactTab } from "./components/ContactTab";
import HeaderInfoBar from "./components/HeaderInfoBar";
import { PolicyPage, PolicyPageId } from "./components/PolicyPage";
import { RentGuideTab } from "./components/RentGuideTab";
import { TermModal } from "./components/TermModal";
import { ThreadsCarousel } from "./components/ThreadsCarousel";
import type { BuyModifierId } from "./data/buyHouseData";
import {
buyHouseDrawingTerms, buyHouseFeeTerms, buyHouseQAs
} from "./data/buyHouseData";
import { districtStations } from "./data/housingMarket";
import type { ProcessStep, SpecialTermItem } from "./data/rentGuideData";
import {
getBudgetModifier,
InitialFeeItem,
initialFees,
linusContact,
otherQA,
processSteps,
QAItem,
specialTerms,
type BudgetModifierId
} from "./data/rentGuideData";
import { getRentStaticMatches, hasMinimumKnowledgeSearchLength } from "./data/rentStaticSearchData";
import { hasTowerMansionSupport } from "./lib/calcRules";
import { buildHaystack, matchesAllTokens, tokenizeQuery } from "./lib/search";
import { sanitizeRelatedThreads, type RelatedThread } from "./lib/threadSearch";
import type { ChatImage } from "./lib/chatImages";
import { trackAction, trackSource, trackView, type TrackableView } from "./lib/trackView";
import type { AppTab, TermDetail } from "./lib/uiTypes";
import { takeCalculatorHandoff } from "./lib/findHome/calculatorBridge";

// 首圖四組場景，每約 15 秒輪換：背景淡入淡出、人物浮現切換。
const HERO_SETS = [
  {
    key: "orange",
    bg: "/hero-bg.webp",
    character: "/hero-character.webp",
    slogan: ["「東京の光と歩む、", "自分らしい心地よい日常。」"],
  },
  {
    key: "lemon",
    bg: "/hero-fuji.webp",
    character: "/hero-character-lemon.webp",
    slogan: ["「澄みわたる空の下、", "心地よい風と生きる。」"],
  },
  {
    key: "apple",
    bg: "/hero-showa.webp",
    character: "/hero-character-apple.webp",
    slogan: ["「愛おしい時間と、", "緑あふれる住まい。」"],
  },
  {
    key: "grape",
    bg: "/hero-roppongi.webp",
    character: "/hero-character-grape.webp",
    slogan: ["「都市の余韻に浸り、", "上質な時間を紡ぐ。」"],
  },
];
const HERO_ROTATE_MS = 15000;

// 桌機內容面板的頁首（租屋、買房用章節翻頁自帶頁首，這裡只列其他分頁）
// icon 沿用原本各頁介紹卡的圖示
const DESK_PAGE_HEADS: Partial<Record<StagePage, { en: string; title: string; ghost: string; icon: ReactNode }>> = {
  calculator: { en: "Calculate", title: "費用試算與圖紙分析", ghost: "Calc", icon: <Calculator /> },
  chat: { en: "Ask AI", title: "24 小時 AI 顧問", ghost: "Chat", icon: <span className="material-symbols-rounded ms--smart_toy">smart_toy</span> },
  contact: { en: "Contact", title: "聯絡 Linus", ghost: "Contact", icon: <Smile /> },
  threads: { en: "Threads", title: "在 Threads，繼續住好日", ghost: "Threads", icon: <MessageCircle /> },
  quiz: { en: "Quiz", title: "東京居住人格診斷", ghost: "Quiz", icon: <Sparkles /> },
};
const MOBILE_DOCK_BUTTON = new URL("../assets/hero/UI按鈕.png", import.meta.url).href;
// 後台（網站統計＋客戶需求）延遲載入：一般訪客不會用到，不必跟著首頁一起下載。
const AdminShell = lazy(() => import("./components/admin/AdminShell"));
// 費用試算／圖紙分析帶著約 10MB 的行情、交通、治安資料，首頁用不到：拆成獨立檔案，
// 首頁載完、瀏覽器空閒時再預先下載，首頁第一下點擊不會被這包資料拖慢。
const loadCalculator = () => import("./components/CalculatorTab");
const CalculatorTab = lazy(() => loadCalculator().then((m) => ({ default: m.CalculatorTab })));
const SharedListingPage = lazy(() => import("./components/SharedListingPage").then((m) => ({ default: m.SharedListingPage })));
const isAdminHash = (hash = window.location.hash) => hash === "#admin" || hash.startsWith("#admin/");
const POLICY_HASHES: PolicyPageId[] = ["site-policy", "privacy", "disclaimer", "cookie"];

// 模組層級的 in-flight 請求快取，見下方 useEffect 內的說明：避免 StrictMode
// 的重複掛載把同一個訪客算成兩個新訪客。
let visitorCountRequest: Promise<any> | null = null;

// 分頁代號用穩定的語意名稱，不直接沿用內部的 AppTab id：
// 之後改 UI 的變數命名時，已經累積的統計不會斷掉。
const TAB_VIEW_NAME: Record<AppTab, TrackableView> = {
  cards: "rent-guide",
  buyHouse: "buy-guide",
  calculator: "calculator",
  chat: "ai-advisor",
  contact: "contact",
};

function getPolicyPageFromHash(): PolicyPageId | null {
  const hash = window.location.hash.slice(1);
  return POLICY_HASHES.includes(hash as PolicyPageId) ? (hash as PolicyPageId) : null;
}

function isThreadsHash(hash = window.location.hash) {
  return hash === "#threads" || hash.startsWith("#threads?");
}

// 圖紙分析分享頁：#listing/XXXXXXXX（8 碼、去掉易混淆字元的字母表，與後端一致）。
function getSharedListingIdFromHash(hash = window.location.hash): string | null {
  const match = hash.match(/^#listing\/([A-HJ-NP-Z2-9]{8})$/i);
  return match ? match[1].toUpperCase() : null;
}

function getThreadsSearchFromHash(hash = window.location.hash) {
  if (!isThreadsHash(hash)) return "";
  const queryString = hash.split("?", 2)[1] || "";
  return new URLSearchParams(queryString).get("search") || "";
}

function MobileSceneHero({ heroSet, booting, paused }: { heroSet: number; booting: boolean; paused: boolean }) {
  return (
    <section className={`mobile-scene-shell mobile-scene--${HERO_SETS[heroSet].key}`} aria-label="LINUS 住好日手機版主視覺">
      <div className={`mobile-scene-stage ${booting ? "is-booting" : ""}`} aria-live="polite">
        <div className="mobile-scene-backgrounds" aria-hidden="true">
          {HERO_SETS.map((set, index) => (
            <img
              key={set.key}
              src={set.bg}
              alt=""
              className={`mobile-scene-bg ${index === heroSet ? "is-active" : ""}`}
              fetchPriority={index === 0 ? "high" : undefined}
              loading={index === 0 ? undefined : "lazy"}
              decoding="async"
            />
          ))}
        </div>
        <div className="mobile-scene-characters" aria-hidden="true">
          {HERO_SETS.map((set, index) => (
            <img
              key={set.key}
              src={set.character}
              alt=""
              className={`mobile-scene-character mobile-scene-character--${set.key} ${index === heroSet ? "is-active" : ""}`}
              loading={index === 0 ? undefined : "lazy"}
              decoding="async"
            />
          ))}
        </div>
        {HERO_SETS.map((set, index) => (
          <TypewriterSlogan
            key={set.key}
            className={`mobile-scene-slogan mobile-scene-slogan--${set.key} ${index === heroSet ? "is-active" : ""}`}
            secondLineClassName="mobile-scene-slogan-second"
            lines={[set.slogan[0], "　　" + set.slogan[1]]}
            active={index === heroSet}
            paused={paused}
            rotateMs={HERO_ROTATE_MS}
          />
        ))}
        <HeaderInfoBar variant="hero" />
        {/* 居住人格診斷入口：放在右上日期天氣下方的天空留白，不跟下排導覽、Threads 膠囊擠在一起 */}
        <a className="mobile-scene-quiz" href={QUIZ_URL} aria-label="開始東京居住人格診斷">
          <strong>你是哪種東京區民？</strong>
          <span className="mobile-scene-quiz-cta">12 題人格診斷 →</span>
        </a>
        <div className="mobile-scene-count" aria-hidden="true">
          {HERO_SETS.map((set, index) => (
            <span key={set.key} className={index === heroSet ? "is-active" : ""} />
          ))}
        </div>
      </div>
    </section>
  );
}

function MobileDock({
  activeTab,
  isHome,
  onTabChange,
  onContact,
  onThreads,
}: {
  activeTab: AppTab;
  isHome: boolean;
  onTabChange: (tab: AppTab) => void;
  onContact: () => void;
  onThreads: () => void;
}) {
  const items: Array<{ id: AppTab; label: string; number: string }> = [
    { id: "cards", label: "租屋指南", number: "I" },
    { id: "buyHouse", label: "買房置產", number: "II" },
    { id: "calculator", label: "費用試算", number: "III" },
    { id: "chat", label: "AI 顧問", number: "IV" },
  ];

  return (
    <>
      {/* 「精選 ⟨Threads⟩ 文」——台灣讀者看到 Threads 標誌就知道是脆文 */}
      {/* AI 顧問頁不顯示：會蓋到對話框的輸入列 */}
      {(isHome || activeTab !== "chat") && <button type="button" className="mobile-threads-shortcut" onClick={onThreads} aria-label="開啟精選 Threads 貼文">
        <span>精選</span>
        <svg viewBox="0 0 976.98 1082" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
          <path
            fill="currentColor"
            d="M770.35,500.35c-1.35-156.85-86.39-251.37-230.02-251.37-95.87,0-176.5,43.36-218.85,112.47l92.82,64.71c24.05-37.94,57.25-69.45,118.23-69.45,68.77,0,104.34,38.28,114.5,109.42-33.2-5.08-66.4-7.79-100.61-7.79-185.65,0-273.05,84.02-273.05,195.13s87.4,179.55,216.14,179.55c141.27,0,225.62-95.19,260.18-213.09,35.91,16.26,60.64,54.2,60.64,111.12,0,152.45-175.82,235.45-324.88,235.45-219.86,0-363.5-144.32-363.5-379.08,0-287.62,190.05-471.91,445.48-471.91,171.42,0,256.11,75.21,313.7,176.16l94.86-66.4C913.31,94.5,773.4,1,563.36,1,228.65,1,1,238.48,1,583.01c0,315.06,222.91,497.99,488.51,497.99,219.52,0,441.42-128.05,441.42-347.24,0-114.5-65.72-190.39-160.58-233.41h0ZM485.44,718.85c-48.44,0-91.13-23.04-91.13-65.38,0-66.74,81.98-87.06,162.27-87.06,30.49,0,60.3,2.03,86.72,7.79-18.97,86.72-75.21,144.66-157.87,144.66h0Z"
          />
        </svg>
        <span>文</span>
      </button>}
      <nav className="mobile-dock" aria-label="手機版主要導覽">
        <div className="mobile-dock-side">
          {items.slice(0, 2).map((item) => (
            <button
              key={item.id}
              type="button"
              className={!isHome && activeTab === item.id ? "is-active" : ""}
              onClick={() => onTabChange(item.id)}
            >
              <span>{item.number}</span>
              <strong>{item.label}</strong>
            </button>
          ))}
        </div>
        <button type="button" className="mobile-dock-logo" onClick={onContact} aria-label="前往聯絡諮詢">
          <img src={MOBILE_DOCK_BUTTON} alt="" />
        </button>
        <div className="mobile-dock-side">
          {items.slice(2).map((item) => (
            <button
              key={item.id}
              type="button"
              className={!isHome && activeTab === item.id ? "is-active" : ""}
              onClick={() => onTabChange(item.id)}
            >
              <span>{item.number}</span>
              <strong>{item.label}</strong>
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}

export default function App() {
  // Navigation tabs: 'cards' (租屋知識圖卡), 'buyHouse' (買房知識大補帖), 'calculator' (預算估算), 'chat' (AI問答), 'contact' (聯絡Linus)
  const [activeTab, setActiveTab] = useState<AppTab>("cards");
  const [isMobileHome, setIsMobileHome] = useState(true);
  const [isThreadsPage, setIsThreadsPage] = useState(() => isThreadsHash());
  const [policyPage, setPolicyPage] = useState<PolicyPageId | null>(() => getPolicyPageFromHash());
  // 後台使用量頁；沒有連結指向它，直接輸入 #admin 才會進來。
  const [adminPage, setAdminPage] = useState(() => isAdminHash());
  const [sharedListingId, setSharedListingId] = useState<string | null>(() => getSharedListingIdFromHash());
  const [visitorCount, setVisitorCount] = useState<number | null>(null);
  
  // UI Scroll States for Japanese Editorial Specs
  const [scrolled, setScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [showToTop, setShowToTop] = useState(false);

  // 首圖場景輪播索引
  const [heroSet, setHeroSet] = useState(0);
  // 桌機首屏的播放列可以暫停；手動切換後重新計時，進度條才會從頭跑
  const [heroPaused, setHeroPaused] = useState(false);
  useEffect(() => {
    if (heroPaused) return;
    const id = window.setTimeout(() => {
      setHeroSet(prev => (prev + 1) % HERO_SETS.length);
    }, HERO_ROTATE_MS);
    return () => window.clearTimeout(id);
  }, [heroSet, heroPaused]);

  // 剛載入的第一張場景直接顯示，不跑 1.2 秒的淡入。
  // 背景圖其實在 30ms 就下載完了，慢的是我們自己的淡入動畫，
  // 首屏會看起來「文字先出現、背景才慢慢浮上來」。
  // 之後輪播切換仍然保留淡入（下一幀就把 boot 旗標關掉，
  // 此時沒有任何屬性變化，所以不會補跑一次動畫）。
  const [heroBooting, setHeroBooting] = useState(true);
  useEffect(() => {
    const id = requestAnimationFrame(() => setHeroBooting(false));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    // 共用同一個 in-flight promise，而不是各自各發各的請求：StrictMode 在
    // 開發模式會把這個 effect 連續執行兩次（mount → cleanup → remount），
    // 若各自呼叫 fetch，第一次還沒設好 cookie 前第二次就已經送出去，兩邊
    // 都會被 Redis 判定成「不同的新訪客」，把累計數字多加一次。
    // 用模組層級的 promise 快取，讓底下的請求只真正送出一次，但每次 effect
    // 掛載都還是能拿到同一個結果——單純用旗標擋住第二次呼叫的話，第二次
    // （也就是真正留下來的那次掛載）會永遠等不到資料，畫面卡在「—」。
    // 這個做法蓋不到「同一個全新訪客同時開兩個不同分頁」這種更少見的情況，
    // 那需要伺服器端做請求合併才能完全避免，此處先接受這個殘餘誤差。
    if (!visitorCountRequest) {
      visitorCountRequest = fetch("/api/visitor-count", { credentials: "same-origin" }).then(
        async (response) => {
          if (!response.ok) throw new Error("Unable to load visitor count.");
          return response.json();
        },
      );
    }
    visitorCountRequest
      .then((data) => {
        if (!cancelled && typeof data?.count === "number") setVisitorCount(data.count);
      })
      .catch(() => {
        if (!cancelled) setVisitorCount(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      setIsThreadsPage(isThreadsHash());
      setPolicyPage(getPolicyPageFromHash());
      setAdminPage(isAdminHash());
      setSharedListingId(getSharedListingIdFromHash());
      window.scrollTo({ top: 0, behavior: "auto" });
    };
    window.addEventListener("hashchange", handleHashChange);
    // 也要聽 popstate：returnHome 用 pushState 清掉 hash，使用者按瀏覽器上一頁
    // 時只會觸發 popstate 而非 hashchange，沒接的話網址退回去了畫面卻不動。
    window.addEventListener("popstate", handleHashChange);
    return () => {
      window.removeEventListener("hashchange", handleHashChange);
      window.removeEventListener("popstate", handleHashChange);
    };
  }, []);

  // 回報目前實際顯示的是哪一頁。放在這裡而不是點擊處理器，是為了同時涵蓋
  // 直接用網址帶 hash 進站（例如有人把 #threads 分享出去）的情況。
  // 後台頁自己不列入統計。
  //
  // isMobileHome 只有手機版有意義：它為 true 時手機只顯示主視覺。手機停在首頁時
  // 回報獨立的 "home"（桌機的規則見 deskPage 宣告後的那段）——原本這裡完全不送任何事件，導致「本月瀏覽次數」的
  // 加總系統性漏掉「手機從 LINE／社群點開、看一眼首頁就關掉」這群人，而
  // 這正是社群導流最常見的情境。
  // 來源標記在進站時就送，與分頁回報分開：手機停在首頁不算「切到某個分頁」，
  // 綁在一起會讓上述這群人的來源也一起漏記。
  useEffect(() => { trackSource(); }, []);

  useEffect(() => {
    const handleScroll = () => {
      // Use hysteresis so the header's own height transition cannot repeatedly
      // cross the same scroll threshold and toggle compact mode back and forth.
      setScrolled(current => current ? window.scrollY > 20 : window.scrollY > 120);
      setShowToTop(window.scrollY > 600);
      
      const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (totalHeight > 0) {
        const progress = (window.scrollY / totalHeight) * 100;
        setScrollProgress(progress);
      } else {
        setScrollProgress(0);
      }
    };
    window.addEventListener("scroll", handleScroll);
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);
  
  // Knowledge Base (圖卡) States
  const [kbCategory, setKbCategory] = useState<"all" | "initial" | "terms" | "steps" | "qa">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFee, setSelectedFee] = useState<TermDetail | null>(null);

  // Buy House Tab States
  const [buyCategory, setBuyCategory] = useState<"all" | "drawing" | "fee" | "steps" | "loans" | "minpaku" | "qa">("all");
  const [buySearchQuery, setBuySearchQuery] = useState("");
  const [selectedFlowType, setSelectedFlowType] = useState<"cash" | "loan">("cash");

  // Budget Calculator States
  const [calcMode, setCalcMode] = useState<"rent" | "buy" | "listing">(() =>
    new URLSearchParams(window.location.search).get("tool") === "listing" ? "listing" : "rent"
  );
  const [calcDistrict, setCalcDistrict] = useState("新宿區");
  const [calcRoomType, setCalcRoomType] = useState<"r1" | "k1" | "ldk1" | "ldk2" | "ldk3">("k1");
  const [calcModifiers, setCalcModifiers] = useState<BudgetModifierId[]>([]); // 已勾選的加減價項目 id
  const [calcBuyModifiers, setCalcBuyModifiers] = useState<BuyModifierId[]>([]); // 已勾選的買賣加減價項目 id
  const [calcStation, setCalcStation] = useState<string>("none");

  useEffect(() => {
    setCalcStation(currentStation => {
      if (currentStation === "none") return currentStation;
      const belongsToSelectedDistrict = (districtStations[calcDistrict] || [])
        .some(station => station.name === currentStation);
      return belongsToSelectedDistrict ? currentStation : "none";
    });
    if (!hasTowerMansionSupport(calcDistrict)) {
      setCalcModifiers(prev => prev.filter(id => id !== "tower"));
      setCalcBuyModifiers(prev => prev.filter(id => id !== "tower"));
    }
  }, [calcDistrict]);

  useEffect(() => {
    setCalcModifiers(prev => {
      const filtered = prev.filter(id => {
        const mod = getBudgetModifier(id);
        return !mod?.applicableLayouts || mod.applicableLayouts.includes(calcRoomType);
      });
      if (filtered.length !== prev.length) {
        return filtered;
      }
      return prev;
    });
  }, [calcRoomType]);

  useEffect(() => {
    // 新成屋 + 大坪數的物件，市場上幾乎都同時配備獨立洗面台與免治馬桶，
    // 因此自動升級成「兩者兼具」，避免估價低估。
    const hasNewAge = calcModifiers.includes("age_within_5y") || calcModifiers.includes("age_within_10y");
    const isLargeSize = (calcRoomType === "ldk1" || calcRoomType === "ldk2") ||
                        ((calcRoomType === "r1" || calcRoomType === "k1") && (calcModifiers.includes("compact_25sqm") || calcModifiers.includes("compact_30sqm")));

    if (hasNewAge && isLargeSize && !calcModifiers.includes("washbasin_and_bidet")) {
      setCalcModifiers(prev => {
        if (!prev.includes("washbasin_and_bidet")) {
          return [...prev.filter(id => id !== "washbasin_only" && id !== "bidet_only"), "washbasin_and_bidet"];
        }
        return prev;
      });
    }
  }, [calcModifiers, calcRoomType]);

  // AI Chat States
  const [chatInput, setChatInput] = useState("");
  const [chatImages, setChatImages] = useState<ChatImage[]>([]);
  const [chatMessages, setChatMessages] = useState<Array<{ role: "user" | "model"; text: string; images?: string[]; relatedThreads?: RelatedThread[] }>>([
    {
      role: "model",
      text: "您好，我是 LINUS 住好日的 AI 不動產顧問。\n\n不論是日本租屋、買房置產、房貸規劃或民泊規範，都可以直接在下方提問。\n\n例如：\n- 「海外人士可以在日本貸款買房嗎？」\n- 「民泊新法在東京都 23 區有哪些營業限制？」\n- 「租屋初期費用大概要準備多少？」\n\n有什麼想先了解的，隨時都可以問我。"
    }
  ]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Contact Form Toggle State ('rent' or 'buy')
  const [contactFormType, setContactFormType] = useState<"rent" | "buy">("rent");

  // Line ID Copy State
  const [copiedLine, setCopiedLine] = useState(false);
  const [copiedWechat, setCopiedWechat] = useState(false);
  // 聯絡卡頭像翻面顯示 LINE QR：部分客人用連結加不到好友，只能掃碼。
  const [showLineQr, setShowLineQr] = useState(false);
  // 使用者自己動過就不再自動示範，免得打斷他正在看的東西。
  const qrTouchedRef = useRef(false);
  // 手機版要捲到卡片位置才示範，所以需要拿到節點做可視偵測。
  const contactCardRef = useRef<HTMLDivElement | null>(null);

  // 自動翻一次再翻回來，用動作示範「這是一張有背面的卡」。
  // 不加文字或圖示就能傳達，而且手機也有效（hover 類的提示手機看不到）。
  //
  // 桌機一進站就演——卡片本來就在第一屏。
  // 手機的卡片在捲動之後才會出現，一進站就演等於演給空氣看，
  // 所以改用 IntersectionObserver 等它真的進入畫面才觸發。
  //
  // 三個不演的情況：這次造訪已經演過、使用者自己先點了、開了「減少動態效果」。
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try {
      if (sessionStorage.getItem("linus-qr-demo-shown")) return;
    } catch {
      // 無痕模式可能讀不到，那就照常演，不影響功能
    }

    let startTimer = 0;
    let holdTimer = 0;
    let observer: IntersectionObserver | null = null;

    const play = () => {
      if (qrTouchedRef.current) return;
      try {
        sessionStorage.setItem("linus-qr-demo-shown", "1");
      } catch {
        // 同上，存不了就算了
      }
      setShowLineQr(true);
      // 停留一下讓人看清楚背面是 QR，再翻回正面
      holdTimer = window.setTimeout(() => setShowLineQr(false), 1200);
    };

    const isDesktop = window.matchMedia("(min-width: 1024px)").matches;
    if (isDesktop) {
      // 等首圖與版面穩定後再演，一載入就動會被當成畫面還在跳而忽略
      startTimer = window.setTimeout(play, 1400);
    } else {
      const card = contactCardRef.current;
      if (!card) return;
      observer = new IntersectionObserver(
        entries => {
          if (!entries.some(entry => entry.isIntersecting)) return;
          observer?.disconnect();
          // 進入畫面後稍等一下，讓捲動先停下來
          startTimer = window.setTimeout(play, 600);
        },
        // 要看到一半以上才算真的看到了
        { threshold: 0.5 },
      );
      observer.observe(card);
    }

    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(holdTimer);
      observer?.disconnect();
    };
  }, []);


  // 桌機是單頁應用：不往下捲，左側選單左右切換「頁面」，長內容在中間面板裡捲動
  const isDesktop = useIsDesktop();
  const [deskPage, setDeskPage] = useState<StagePage>("home");

  // 分頁瀏覽統計（放在 deskPage 宣告之後，依賴陣列才讀得到它）。
  // 桌機舞台（≥1024px）：停在首頁大圖記 "home"，打開面板才記那個分頁——原本一律記目前的 activeTab，
  // 預設是租屋指南，看完首頁就走的人全被算成「租屋指南」。測驗面板由測驗自己統計，這裡不記。
  // 平板（768～1023px）沒有首頁大圖，分頁內容直接攤開，照舊記分頁；手機停在主視覺時記 "home"。
  useEffect(() => {
    if (adminPage || sharedListingId) return;
    if (policyPage) { trackView("policy"); return; }
    if (isThreadsPage) { trackView("threads"); return; }
    if (isDesktop) {
      if (deskPage === "home") trackView("home");
      else if (deskPage === "threads") trackView("threads");
      else if (deskPage !== "quiz") trackView(TAB_VIEW_NAME[deskPage]);
      return;
    }
    // 手機與平板都分「首頁」和「分頁」：停在首頁記 "home"，點進主選單才記那個分頁
    trackView(!isMobileHome ? TAB_VIEW_NAME[activeTab] : "home");
  }, [adminPage, sharedListingId, policyPage, isThreadsPage, isMobileHome, activeTab, isDesktop, deskPage]);
  const [quizOpened, setQuizOpened] = useState(false);
  // 測驗內嵌兩種版面：手機版（預設，縮成測驗本身的寬度）／寬版（與其他分頁同寬）。記在瀏覽器，下次打開沿用。
  const [quizWide, setQuizWide] = useState(() => {
    try { return localStorage.getItem("linus:quiz-wide") === "1"; } catch { return false; }
  });
  const toggleQuizWide = () => setQuizWide(prev => {
    const next = !prev;
    try { localStorage.setItem("linus:quiz-wide", next ? "1" : "0"); } catch { /* 無痕或停用儲存時只在本次有效 */ }
    return next;
  });
  // 測驗封面在 520px 寬度下約 1200px 高，依面板高度縮放，避免開始按鈕被裁掉。
  useEffect(() => {
    if (!isDesktop || deskPage !== "quiz" || quizWide) return;
    const sheet = document.getElementById("desk-sheet");
    if (!sheet) return;
    const root = document.documentElement;
    const fit = () => root.style.setProperty("--quiz-scale", String(Math.min(0.9, sheet.clientHeight / 1200)));
    const observer = new ResizeObserver(fit);
    observer.observe(sheet);
    fit();
    // 不清除 --quiz-scale：關閉面板的滑出動畫還在用它算寬度，清掉會讓面板在滑出途中跳寬。
    // :root 本來就有預設值，沒有其他地方使用這個變數。
    return () => observer.disconnect();
  }, [isDesktop, deskPage, quizWide]);
  // 關閉測驗面板時，面板要滑出去的這段時間內容必須維持測驗的樣子：
  // 否則 deskPage 一變成 home，測驗專用的樣式（隱藏 #main-content、顯示 iframe）立刻失效，
  // 面板滑出途中會閃出底下那個分頁（前言／租屋指南）的卡片。
  const [quizLingering, setQuizLingering] = useState(false);
  const showDeskPage = (page: StagePage) => {
    if (page === "quiz") setQuizOpened(true);
    if (page === "home" && deskPage === "quiz") {
      setQuizLingering(true);
      window.setTimeout(() => setQuizLingering(false), 800);
    }
    setDeskPage(page);
    requestAnimationFrame(() => {
      document.getElementById("desk-sheet")?.scrollTo({ top: 0 });
      // 回首頁時從首屏開始看
      if (page === "home") document.querySelector(".desktop-stage")?.scrollTo({ top: 0, behavior: "smooth" });
    });
  };

  // 其他元件（前言推薦卡、關於 Linus）要在桌機面板裡開測驗時，發這個事件
  useEffect(() => {
    const open = () => showDeskPage("quiz");
    window.addEventListener(OPEN_QUIZ_EVENT, open);
    return () => window.removeEventListener(OPEN_QUIZ_EVENT, open);
  }, []);

  // Keep the tab navigation visible and move to the selected content, not the site header.
  // 首頁載完、空閒時預先下載費用試算，點進去時已經準備好
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 2500));
    idle(() => { void loadCalculator(); });
  }, []);
  // 換主分頁：新頁畫出來之後才播轉場，內容多的分頁也看得到
  // 依主選單順序決定方向：往後的分頁從右滑進、往回從左滑進
  const prevPane = useRef<AppTab | null>(null);
  useLayoutEffect(() => {
    const from = prevPane.current;
    prevPane.current = activeTab;
    if (from === null || from === activeTab) return;
    const order: AppTab[] = ["cards", "buyHouse", "calculator", "chat", "contact"];
    const main = document.getElementById("main-content");
    if (main) animateIn(main.children, order.indexOf(activeTab) > order.indexOf(from) ? 1 : -1);
  }, [activeTab]);
  const handleTabChange = (tab: AppTab) => {
    setIsMobileHome(false);
    setActiveTab(tab);
    if (isDesktop) {
      showDeskPage(tab);
      return;
    }
    requestAnimationFrame(() => {
      document.getElementById("main-content")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  // 後台「用這些條件開費用試算」：回到首頁時直接打開費用試算（條件由費用試算自己讀取並套用）。
  useEffect(() => {
    if (isAdminHash()) return;
    if (takeCalculatorHandoff(true)) handleTabChange("calculator");
    // 只在進站時檢查一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Copy Line ID
  const handleCopyLine = () => {
    navigator.clipboard.writeText(linusContact.lineId);
    // 手機使用者常用「複製 ID」而不是點連結，只記連結會低估實際的聯絡意圖
    trackAction("line-copy");
    setCopiedLine(true);
    setTimeout(() => setCopiedLine(false), 2000);
  };

  // Copy WeChat ID
  const handleCopyWechat = () => {
    if (linusContact.wechatId) {
      navigator.clipboard.writeText(linusContact.wechatId);
      trackAction("wechat-copy");
      setCopiedWechat(true);
      setTimeout(() => setCopiedWechat(false), 2000);
    }
  };

  // Chat Submission
  const handleSendMessage = async (e?: FormEvent, customMsg?: string) => {
    if (e) e.preventDefault();
    const textToSend = (customMsg || chatInput).trim();
    // 點熱門諮詢送出的是固定問句，不帶附圖；附圖留著給下一次手動送出。
    const imagesToSend = customMsg ? [] : chatImages;
    if ((!textToSend && !imagesToSend.length) || chatLoading) return;

    const newMessages = [...chatMessages, {
      role: "user" as const,
      text: textToSend,
      ...(imagesToSend.length ? { images: imagesToSend.map(image => image.preview) } : {}),
    }];
    setChatMessages(newMessages);
    setChatInput("");
    if (imagesToSend.length) setChatImages([]);
    setChatLoading(true);
    setChatError(null);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: textToSend,
          ...(imagesToSend.length ? { images: imagesToSend.map(({ mimeType, data }) => ({ mimeType, data })) } : {}),
          // 歷史只帶文字：之前的圖不再重送，但標註有附圖，模型才知道前文在討論圖片。
          history: chatMessages.map(msg => ({
            role: msg.role,
            text: msg.images?.length ? `（附圖 ${msg.images.length} 張）${msg.text}` : msg.text
          }))
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const requestError = new Error(data.error || "請求伺服器失敗") as Error & { status?: number };
        requestError.status = response.status;
        throw requestError;
      }

      setChatMessages(prev => [...prev, {
        role: "model" as const,
        text: data.reply,
        // 每次回答都保留本題的高相關文章。若用整段對話去重，使用者再次詢問
        // 同一主題時會看不到卡片，反而像是推薦功能失效。
        relatedThreads: sanitizeRelatedThreads(data.relatedThreads, 2)
      }]);
    } catch (err: any) {
      console.error(err);
      setChatError(
        err?.status === 429
          ? err.message
          : "AI 顧問現在無法回覆，請稍後再試，或直接透過 LINE 聯絡 Linus。"
      );
    } finally {
      setChatLoading(false);
    }
  };

  // Filter Knowledge Base items
  const isKnowledgeSearchActive = hasMinimumKnowledgeSearchLength(searchQuery);

  const getFilteredItems = () => {
    // 切成多個關鍵字後全部都要命中，這樣「敷金 禮金」這種查法才有結果
    const queryTokens = tokenizeQuery(searchQuery);

    // Step 1: Filter by category
    let matchedInitialFees: InitialFeeItem[] = [];
    let matchedSpecialTerms: SpecialTermItem[] = [];
    let matchedSteps: ProcessStep[] = [];
    let matchedQA: QAItem[] = [];

    if (kbCategory === "all" || kbCategory === "initial") {
      matchedInitialFees = initialFees;
    }
    if (kbCategory === "all" || kbCategory === "terms") {
      matchedSpecialTerms = specialTerms;
    }
    if (kbCategory === "all" || kbCategory === "steps") {
      matchedSteps = processSteps;
    }
    if (kbCategory === "all" || kbCategory === "qa") {
      matchedQA = otherQA;
    }

    // Step 2: Filter by search query
    if (isKnowledgeSearchActive) {
      matchedInitialFees = matchedInitialFees.filter(f =>
        matchesAllTokens(buildHaystack(f.name, f.jpName, f.description, f.warning, f.keyPoints), queryTokens)
      );
      matchedSpecialTerms = matchedSpecialTerms.filter(t =>
        matchesAllTokens(buildHaystack(t.name, t.jpName, t.description, t.details), queryTokens)
      );
      matchedSteps = matchedSteps.filter(s =>
        matchesAllTokens(buildHaystack(s.name, s.description, s.duration, s.details, s.searchKeywords), queryTokens)
      );
      matchedQA = matchedQA.filter(q =>
        matchesAllTokens(buildHaystack(q.question, q.answer), queryTokens)
      );
    }

    return {
      fees: matchedInitialFees,
      terms: matchedSpecialTerms,
      steps: matchedSteps,
      qa: matchedQA
    };
  };

  const filtered = getFilteredItems();
  const staticKnowledgeMatches = getRentStaticMatches(searchQuery, kbCategory);
  const hasNoResults = 
    isKnowledgeSearchActive &&
    filtered.fees.length === 0 && 
    filtered.terms.length === 0 && 
    filtered.steps.length === 0 && 
    filtered.qa.length === 0 &&
    staticKnowledgeMatches.length === 0;

  // Filter Buy House items
  const getFilteredBuyItems = () => {
    const isBuyKnowledgeSearchActive = hasMinimumKnowledgeSearchLength(buySearchQuery);
    
    let matchedDrawing = buyHouseDrawingTerms;
    let matchedFee = buyHouseFeeTerms;
    let matchedQA = buyHouseQAs;
    
    if (buyCategory === "drawing") {
      matchedFee = [];
      matchedQA = [];
    } else if (buyCategory === "fee") {
      matchedDrawing = [];
      matchedQA = [];
    } else if (buyCategory === "qa") {
      matchedDrawing = [];
      matchedFee = [];
    } else if (buyCategory !== "all") {
      matchedDrawing = [];
      matchedFee = [];
      matchedQA = [];
    }
    
    if (isBuyKnowledgeSearchActive) {
      // 多關鍵字要全部命中（見 lib/search.ts）
      const tokens = tokenizeQuery(buySearchQuery);
      if (buyCategory === "all" || buyCategory === "drawing" || buyCategory === "fee") {
        matchedDrawing = matchedDrawing.filter(t =>
          matchesAllTokens(buildHaystack(t.name, t.jpName, t.description), tokens)
        );
        matchedFee = matchedFee.filter(t =>
          matchesAllTokens(buildHaystack(t.name, t.jpName, t.description), tokens)
        );
      }
      if (buyCategory === "all" || buyCategory === "qa") {
        matchedQA = matchedQA.filter(qa =>
          matchesAllTokens(buildHaystack(qa.question, qa.answer), tokens)
        );
      }
    }
    
    return {
      drawing: matchedDrawing,
      fee: matchedFee,
      qa: matchedQA
    };
  };

  const buyFiltered = getFilteredBuyItems();
  const visitorDisplay = visitorCount === null
    ? "—"
    : visitorCount.toLocaleString("en-US", { minimumIntegerDigits: 6, useGrouping: true });

  const openThreadsPage = () => {
    window.location.hash = "threads";
  };

  const returnHome = () => {
    if (window.location.hash) {
      window.history.pushState("", document.title, window.location.pathname + window.location.search);
    }
    setIsThreadsPage(false);
    setPolicyPage(null);
    // pushState 不會觸發 hashchange，這裡得自己把 hash 驅動的頁面狀態清乾淨。
    // 少清任何一個，畫面就會卡在原本那頁（實測分享頁按返回沒反應即為此因）。
    setAdminPage(false);
    setSharedListingId(null);
    setIsMobileHome(true);
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  const returnMobileHome = () => {
    setIsMobileHome(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (isThreadsPage) {
    return (
      <div className="threads-mobile-page min-h-screen bg-[#F5F8F6]">
        <header className="threads-mobile-header">
          <button type="button" onClick={returnHome} aria-label="回到首頁">
            <span aria-hidden="true">←</span>
            回首頁
          </button>
          <img src="/logo-text.svg" alt="LINUS 住好日" />
          <span>精選 THREADS</span>
        </header>
        <ThreadsCarousel pageMode initialSearchQuery={getThreadsSearchFromHash()} />
      </div>
    );
  }

  if (adminPage) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#F5F8F6] p-8 text-sm text-[#66736C]">後台載入中…</div>}>
        <AdminShell onBack={returnHome} />
      </Suspense>
    );
  }

  if (sharedListingId) {
    return <Suspense fallback={<div className="min-h-screen" />}><SharedListingPage shareId={sharedListingId} onBack={returnHome} /></Suspense>;
  }

  if (policyPage) {
    return <PolicyPage page={policyPage} onBack={returnHome} />;
  }

  // 頁尾：手機在每頁底部；桌機只出現在首頁往下捲的「關於 Linus」最底部
  const renderFooter = (id: string) => (
      <footer className="site-footer mt-12 border-t" id={id}>
        <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
          <div className="flex flex-col items-center justify-between gap-6 text-center md:flex-row md:text-left">
            <div>
              <strong className="font-serif text-base font-semibold tracking-[0.04em] footer-ink">LINUS 住好日</strong>
              <p className="mt-1 font-sans text-xs footer-secondary">
                您在日本租屋、買房的安心夥伴
              </p>
            </div>
            <div className="flex flex-col items-center gap-3 md:items-end">
              <div className="flex items-center gap-4 font-sans text-xs font-semibold footer-ink">
                <a
                  href="https://www.threads.com/@linus3524"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 transition-colors footer-link"
                >
                  Threads
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                <span className="h-3 w-px footer-divider" aria-hidden="true" />
                <a
                  href={`mailto:${linusContact.email}`}
                  className="transition-colors footer-link"
                >
                  聯絡信箱
                </a>
              </div>
              <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2 font-sans text-xs font-semibold footer-ink md:justify-end" aria-label="文字版指南">
                <a href="/rent" className="transition-colors footer-link">租屋指南</a>
                <a href="/buy" className="transition-colors footer-link">買房指南</a>
                <a href="/articles" className="transition-colors footer-link">精選文章</a>
              </nav>
              <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2 font-sans text-xs font-semibold footer-secondary" aria-label="網站政策">
                <a href="#site-policy" className="transition-colors footer-link">網站使用條款</a>
                <a href="#privacy" className="transition-colors footer-link">隱私權政策</a>
                <a href="#disclaimer" className="transition-colors footer-link">資訊免責聲明</a>
                <a href="#cookie" className="transition-colors footer-link">Cookie 政策</a>
              </nav>
            </div>
          </div>

          <p className="mt-6 border-t footer-rule pt-4 text-center font-jost text-[9px] tracking-[0.08em] footer-secondary md:text-left">
            © 2026 LINUS 住好日 · CHANG CHIN WEI（Linus・@linus3524）· ALL RIGHTS RESERVED
          </p>
        </div>
      </footer>
  );

  return (
    <div className={`desk-app footer-theme--${HERO_SETS[heroSet].key} min-h-screen flex flex-col select-text ${isMobileHome ? "mobile-home-active" : "mobile-subpage-active"}`}>
      {/* Reading Progress Bar */}
      <div 
        className="fixed top-0 left-0 right-0 h-[3px] z-[100] transition-all duration-75"
        style={{
          background: 'linear-gradient(90deg, var(--color-primary, #00a174), var(--color-orange, #E94E2B))',
          width: `${scrollProgress}%`
        }}
      />

      <MobileSceneHero heroSet={heroSet} booting={heroBooting} paused={heroPaused} />

      <DesktopStage
        scenes={HERO_SETS}
        current={heroSet}
        paused={heroPaused}
        rotateMs={HERO_ROTATE_MS}
        booting={heroBooting}
        visitorDisplay={visitorDisplay}
        onSelectScene={setHeroSet}
        onTogglePause={() => setHeroPaused(prev => !prev)}
        page={deskPage}
        onNavigate={handleTabChange}
        onHome={() => showDeskPage("home")}
        onShowThreads={() => showDeskPage("threads")}
        onShowQuiz={() => showDeskPage("quiz")}
        below={
          <>
            <AboutPage onNavigate={handleTabChange} visitorDisplay={visitorDisplay} scene={HERO_SETS[heroSet].key} />
            {renderFooter("stage-footer")}
          </>
        }
      />

      {/* Top sticky header */}
      <header className="site-header sticky top-0 z-50 border-b border-[#DDE3DF] bg-white py-3 px-6 select-none" id="app-header">
        <div className="max-w-[1280px] mx-auto flex justify-between items-center">
          {/* Left: SVG logo */}
          <button type="button" className="site-home-button flex items-center gap-3" onClick={returnMobileHome} aria-label="回到首頁">
            <img 
              src="/logo-text.svg" 
              alt="LINUS 住好日" 
              className="h-6 w-auto select-none"
            />
            <span className="inline-block shrink-0 text-[9px] border border-[#00a174] bg-[#e6f6f1] text-[#00a174] px-1.5 py-0.5 font-sans font-bold tracking-wider select-none">日本租屋買房知識大補帖</span>
          </button>
          {/* Right: 令和日期時間 & 東京天氣 */}
          <HeaderInfoBar />
        </div>
      </header>

      {/* Hero Banner Section */}
      <section className={`hero-banner hero-scene--${HERO_SETS[heroSet].key} bg-white pt-12 pb-12 lg:pb-28 border-b border-[#DDE3DF] relative overflow-hidden`} id="hero-banner">
        {/* 背景與人物圖層：純裝飾，不進無障礙樹，也不攔截點擊。
            三組場景堆疊，靠 is-active 切換透明度做淡入淡出／浮現。 */}
        <div className={`hero-media ${heroBooting ? "is-booting" : ""}`} aria-hidden="true">
          <div className="hero-bg-layer">
            {HERO_SETS.map((set, i) => (
              <img
                key={set.key}
                src={set.bg}
                alt=""
                className={`hero-bg ${i === heroSet ? "is-active" : ""}`}
                fetchPriority={i === 0 ? "high" : undefined}
                loading={i === 0 ? undefined : "lazy"}
                decoding="async"
              />
            ))}
          </div>
          {/* 白色漸層必須夾在背景與人物之間：只淡化背景，人物維持原色 */}
          <div className="hero-veil" />
          <div className="hero-char-layer">
            {HERO_SETS.map((set, i) => (
              <img
                key={set.key}
                src={set.character}
                alt=""
                className={`hero-character hero-char--${set.key} ${i === heroSet ? "is-active" : ""}`}
                loading={i === 0 ? undefined : "lazy"}
                decoding="async"
              />
            ))}
          </div>
          {/* 直式平板：手機版的直書日文標語，放在文字與人物之間的天空，顏色跟著場景換（其他尺寸隱藏） */}
          <div className="hero-vslogans">
            {HERO_SETS.map((set, i) => (
              <TypewriterSlogan
                key={set.key}
                className={`hero-vslogan hero-vslogan--${set.key} ${i === heroSet ? "is-active" : ""}`}
                lines={[set.slogan[0], "　　" + set.slogan[1]]}
                active={i === heroSet}
                paused={heroPaused}
                rotateMs={HERO_ROTATE_MS}
              />
            ))}
          </div>
        </div>

        <div className="relative z-10 w-full max-w-6xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          
          {/* Left side: Heading */}
          <div className="lg:col-span-8 space-y-4 pr-0 lg:pr-10">
            <div {...softLine(0, "hero-eyebrow flex items-center gap-2 text-[11px] font-jost font-semibold tracking-wider uppercase select-none")}>
              <span className="hero-eyebrow-dash w-6 h-[1px] inline-block"></span>
              <span>HAVE A NICE DAY IN JAPAN</span>
            </div>

            <h1 className="font-serif font-bold text-4xl md:text-5xl leading-tight text-[#1A2A22] mt-2">
              <span {...softLine(1, "hero-title-first-line")}>
                日本での<span className="hero-marker relative inline-block px-1 z-10 after:content-[''] after:absolute after:left-0 after:bottom-1 after:w-full after:h-3.5 after:-z-10">暮らしを</span>、
              </span>
              <br />
              <span {...softLine(2, "hero-accent-text")}>好日へ。</span>
            </h1>

            <h2 {...softLine(3, "font-serif text-lg md:text-xl text-[#3F5147] tracking-wide pt-4 font-semibold leading-normal")}>
              台灣人仲介帶您看懂日本租屋、買房與置產。
            </h2>

            {/* 限制寬度讓長句提早換行，避免文字延伸過去壓到人物 */}
            <div className="max-w-[30rem] text-xs md:text-sm text-[#66736C] font-sans tracking-wide leading-relaxed space-y-1 mt-4">
              <p {...softLine(4)}>我是 Linus，在東京擔任不動產仲介，也是來自台灣的平面設計師。</p>
              <p {...softLine(5)}>整理日本租屋、買房、貸款與生活實務，提供 24 小時 AI 顧問與試算。</p>
              <p {...softLine(6)}>從看房到安心入住，希望能成為您在日本的好夥伴。</p>
              <p {...softLine(7)}>LINUS 住好日，一起在日本住好日。</p>
            </div>

            {/* w-fit 讓分隔線寬度自動等於下方 SINCE…TOKYO 這一行，桌機與手機都會自動吻合 */}
            <div {...softLine(8, "w-fit")}>
              <div className="border-t border-[#DDE3DF] my-6"></div>

              <div className="flex items-center gap-x-2 sm:gap-x-3 flex-wrap gap-y-1 text-[9px] sm:text-[10px] text-[#8A9590] font-jost tracking-wider uppercase font-semibold">
                <span>SINCE 2024</span>
                <span>•</span>
                <span className="hidden min-[380px]:inline">REAL ESTATE GUIDE</span>
                <span className="hidden min-[380px]:inline">•</span>
                <span>TOKYO</span>
                <span>•</span>
                <span className="hero-visitors inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span>VISITORS</span>
                  <span className="font-mono tracking-[0.12em]" aria-live="polite">{visitorDisplay}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Right side: Contact Card */}
          <div ref={contactCardRef} className="hero-contact-card lg:col-span-4 mx-auto w-full bg-white border border-[#DDE3DF] p-5 hover:border-[#00a174] hover:shadow-colored-soft transition-all duration-300 grid grid-cols-[128px_minmax(0,1fr)] gap-4 items-center lg:w-fit lg:ml-auto lg:grid-cols-[auto_1fr] lg:gap-3 lg:py-4 lg:pr-4 lg:pl-2.5">
            {/* Left: Logo，點一下翻面顯示 LINE QR */}
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = !showLineQr;
                  qrTouchedRef.current = true;
                  setShowLineQr(next);
                  // 只在翻出 QR 時記一次：翻回正面不是聯絡意圖。
                  // 自動示範不會走到這裡，所以不會污染統計。
                  if (next) trackAction("line-qr");
                }}
                aria-pressed={showLineQr}
                aria-label={showLineQr ? "收起 QR Code，顯示標誌" : "顯示 LINE 加好友 QR Code"}
                className={`contact-flip h-32 w-32 lg:h-[110px] lg:w-[110px] ${showLineQr ? "is-flipped" : ""}`}
              >
                <span className="contact-flip-inner">
                  <span className="contact-flip-face">
                    <ThemeContactPortrait scene={HERO_SETS[heroSet].key} />
                  </span>
                  <span className="contact-flip-face contact-flip-back">
                    <img src="/line-add-friend-qr-branded.svg" alt="LINE 加好友 QR Code" />
                  </span>
                </span>
              </button>
            </div>
            
            {/* Right: Text & Actions */}
            <div className="w-full space-y-2.5">
              <div>
                <span className="block text-[9px] text-[#00a174] font-jost tracking-wider uppercase font-semibold">Contact Linus</span>
                <span className="block text-xs font-bold text-[#1A2A22] font-serif">立即聯絡線上諮詢</span>
              </div>

              <div className="w-full space-y-1.5 lg:w-[160px]">
                <a
                  href={`https://line.me/ti/p/~${linusContact.lineId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full bg-[#00a174] hover:bg-[#00A174] text-white py-2 text-xs font-bold font-sans flex items-center justify-center gap-1.5 transition-colors cursor-pointer border-none text-center"
                  id="add-line-btn-hero"
                  onClick={() => trackAction("line-add")}
                >
                  點我加 LINE 好友
                  <MousePointerClick className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>

                <div className="flex items-stretch font-sans text-xs w-full">
                  <input
                    type="text"
                    readOnly
                    value={linusContact.lineId}
                    className="flex-1 bg-white border border-[#DDE3DF] px-2 py-1 font-mono text-[#3F5147] focus:outline-none text-[10px] min-w-0"
                    aria-label="LINE ID"
                  />
                  <button
                    onClick={handleCopyLine}
                    className="bg-[#F5F8F6] border border-l-0 border-[#DDE3DF] hover:bg-[#e6f6f1] text-[#3F5147] text-[10px] px-2.5 py-1 cursor-pointer font-bold transition-colors select-none shrink-0"
                  >
                    {copiedLine ? "已複製" : "複製"}
                  </button>
                </div>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* Featured Threads posts carousel */}
      {/* 桌機：以下全部收進中間的內容面板（desk-sheet），依 deskPage 只顯示一頁；手機照常往下排 */}
      <div id="desk-sheet" className={`desk-sheet desk-page--${deskPage}${deskPage === "home" && quizLingering ? " desk-page--quiz" : ""}${(deskPage === "quiz" || quizLingering) && quizWide ? " is-quiz-wide" : ""}`}>
      {isDesktop && deskPage !== "home" && (
        <>
          {DESK_PAGE_HEADS[deskPage] && (
            <header className="chapter-head desk-page-head">
              <span className="chapter-ghost" aria-hidden="true">{DESK_PAGE_HEADS[deskPage]!.ghost}</span>
              <span className="desk-page-icon" aria-hidden="true">{DESK_PAGE_HEADS[deskPage]!.icon}</span>
              <h2 className="chapter-title">{DESK_PAGE_HEADS[deskPage]!.title}</h2>
              <span className="chapter-en">{DESK_PAGE_HEADS[deskPage]!.en}</span>
            </header>
          )}
        </>
      )}

      {/* 首次打開才載入；切換其他分頁只隱藏，保留 iframe 的作答進度與結果。 */}
      {quizOpened && (
        <iframe className="desk-quiz-frame" style={{ display: isDesktop && (deskPage === "quiz" || quizLingering) ? "block" : "none" }} src={QUIZ_URL} title="東京居住人格診斷" allow="clipboard-write; web-share" />
      )}
      <div className="desktop-threads-section" id="threads-section">
        <ThreadsCarousel />
      </div>
      {/* 手機／平板首頁：電腦版首頁往下捲的「關於 Linus」介紹也放進來，排在 Threads 精選文之後（桌機已經在 DesktopStage 的 below 裡） */}
      {!isDesktop && (
        <div className="about-flow">
          <AboutPage onNavigate={handleTabChange} visitorDisplay={visitorDisplay} scene={HERO_SETS[heroSet].key} />
        </div>
      )}

      {/* Elegant Sticky Navigation Tabs Bar (Blog-styled) */}
      <nav className="sticky top-[53px] z-40 select-none" id="primary-nav">
        <div className="max-w-[1280px] mx-auto flex items-center justify-start px-2 sm:justify-center sm:px-6 overflow-x-auto overscroll-x-contain touch-pan-x [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <div className="flex min-w-max items-center gap-0 py-2 sm:min-w-0 sm:gap-1 md:gap-2">
            {[
              { id: "cards" as const, label: "租屋指南", en: "RENT" },
              { id: "buyHouse" as const, label: "買房置產", en: "BUY" },
              { id: "calculator" as const, label: "費用試算", en: "CALC" },
              { id: "chat" as const, label: "AI 顧問", en: "CHAT" },
              { id: "contact" as const, label: "聯絡諮詢", en: "CONTACT" }
            ].map((tab, idx) => (
              <button 
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                aria-current={activeTab === tab.id ? "page" : undefined}
                className={`primary-nav-tab relative py-2 px-3 sm:px-4 md:px-5.5 flex items-center gap-1 sm:gap-1.5 md:gap-2 font-serif text-[13px] sm:text-sm md:text-[15px] tracking-[0.08em] sm:tracking-[0.14em] whitespace-nowrap cursor-pointer transition-colors duration-200 select-none group border-none bg-transparent shrink-0 ${
                  activeTab === tab.id ? "is-active text-[#00a174]" : "text-[#1A2A22] hover:text-[#00a174]"
                }`}
                id={`nav-tab-${tab.id.toLowerCase()}`}
              >
                <span className="primary-nav-num font-jost text-[8px] sm:text-[9px] md:text-[10px] group-hover:text-[#00a174] transition-colors">{toRoman(idx + 1)}</span>
                <span>{tab.label}</span>
              </button>
            ))}
            {/* 平板：第 6 個項目直接開居住人格診斷（手機用浮動膠囊，桌機用左側選單） */}
            <a
              href={QUIZ_URL}
              onClick={openQuizInline}
              className="primary-nav-tab primary-nav-quiz relative py-2 px-3 sm:px-4 md:px-5.5 flex items-center gap-1 sm:gap-1.5 md:gap-2 font-serif text-[13px] sm:text-sm md:text-[15px] tracking-[0.08em] sm:tracking-[0.14em] whitespace-nowrap text-[#1A2A22] hover:text-[#00a174] no-underline shrink-0 group"
            >
              <span className="primary-nav-num font-jost text-[8px] sm:text-[9px] md:text-[10px] group-hover:text-[#00a174] transition-colors">{toRoman(6)}</span>
              <span>人格診斷</span>
            </a>
          </div>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="scroll-mt-[108px] flex-grow max-w-6xl w-full mx-auto px-4 py-8" id="main-content">
        {/* 減少動態效果：跟著使用者系統設定 */}
        <MotionConfig reducedMotion="user">
          
          {activeTab === "cards" && (
            <RentGuideTab
              kbCategory={kbCategory}
              setKbCategory={setKbCategory}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              filtered={filtered}
              staticMatches={staticKnowledgeMatches}
              hasNoResults={hasNoResults}
              setSelectedFee={setSelectedFee}
              handleTabChange={handleTabChange}
              handleSendMessage={handleSendMessage}
            />
          )}

          {activeTab === "buyHouse" && (
            <BuyGuideTab
              buyCategory={buyCategory}
              setBuyCategory={setBuyCategory}
              buySearchQuery={buySearchQuery}
              setBuySearchQuery={setBuySearchQuery}
              buyFiltered={buyFiltered}
              selectedFlowType={selectedFlowType}
              setSelectedFlowType={setSelectedFlowType}
              setSelectedFee={setSelectedFee}
              handleTabChange={handleTabChange}
            />
          )}

          {activeTab === "calculator" && (
            <Suspense fallback={<div className="min-h-[60vh]" aria-busy="true" />}>
            <CalculatorTab
              calcMode={calcMode}
              setCalcMode={setCalcMode}
              calcDistrict={calcDistrict}
              setCalcDistrict={setCalcDistrict}
              calcRoomType={calcRoomType}
              setCalcRoomType={setCalcRoomType}
              calcModifiers={calcModifiers}
              setCalcModifiers={setCalcModifiers}
              calcBuyModifiers={calcBuyModifiers}
              setCalcBuyModifiers={setCalcBuyModifiers}
              calcStation={calcStation}
              setCalcStation={setCalcStation}
              handleTabChange={handleTabChange}
              handleSendMessage={handleSendMessage}
            />
            </Suspense>
          )}

          {activeTab === "chat" && (
            <ChatTab
              chatMessages={chatMessages}
              chatInput={chatInput}
              setChatInput={setChatInput}
              chatLoading={chatLoading}
              chatImages={chatImages}
              setChatImages={setChatImages}
              chatError={chatError}
              handleSendMessage={handleSendMessage}
            />
          )}

          {activeTab === "contact" && (
            <ContactTab
              contactFormType={contactFormType}
              setContactFormType={setContactFormType}
              copiedLine={copiedLine}
              handleCopyLine={handleCopyLine}
              copiedWechat={copiedWechat}
              handleCopyWechat={handleCopyWechat}
            />
          )}

        </MotionConfig>
      </main>

      {renderFooter("app-footer")}
      </div>
      {/* 關閉鈕放在內容面板外側（右上角外面），不擋到面板內容 */}
      {isDesktop && deskPage !== "home" && (
        <button type="button" className={`desk-sheet-close desk-sheet-close--${deskPage === "quiz" && quizWide ? "quizwide" : deskPage}`} onClick={() => showDeskPage("home")} aria-label="關閉分頁，回到首頁">
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" /></svg>
        </button>
      )}
      {isDesktop && deskPage === "quiz" && (
        <button
          type="button"
          className={`desk-quiz-mode${quizWide ? " desk-quiz-mode--wide" : ""}`}
          onClick={toggleQuizWide}
          aria-pressed={quizWide}
          title={quizWide ? "改回手機版（窄欄、整頁放得進畫面）" : "改成寬版（與其他分頁同寬）"}
          aria-label={quizWide ? "切換為手機版" : "切換為寬版"}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            {quizWide
              ? <path d="M1.5 1.5l3 3M4.5 2.5v2h-2M10.5 1.5l-3 3M7.5 2.5v2h2M1.5 10.5l3-3M4.5 9.5v-2h-2M10.5 10.5l-3-3M7.5 9.5v-2h2" />
              : <path d="M4.5 4.5l-3-3M1.5 4v-2.5H4M7.5 4.5l3-3M10.5 4v-2.5H8M4.5 7.5l-3 3M1.5 8v2.5H4M7.5 7.5l3 3M10.5 8v2.5H8" />}
          </svg>
        </button>
      )}
      <TermModal
        selectedFee={selectedFee}
        setSelectedFee={setSelectedFee}
        handleTabChange={handleTabChange}
        handleSendMessage={handleSendMessage}
      />

      {showToTop && (
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="font-sans fixed bottom-6 right-6 w-10 h-10 rounded-full bg-[#00a174] hover:bg-[#00A174] text-white flex items-center justify-center shadow-md hover:shadow-lg transition-all duration-300 transform scale-100 opacity-100 hover:scale-110 z-50 cursor-pointer"
          aria-label="Back to Top"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}
      <MobileDock
        activeTab={activeTab}
        isHome={isMobileHome}
        onTabChange={handleTabChange}
        onContact={() => handleTabChange("contact")}
        onThreads={openThreadsPage}
      />
    </div>
  );
}
