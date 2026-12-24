import { Bot, ChevronDown, ExternalLink, ImagePlus, Send, X } from "lucide-react";
import { motion } from "motion/react";
import { paneMotion } from "../lib/motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { linusContact } from "../data/rentGuideData";
import { MAX_CHAT_IMAGE_BYTES, MAX_CHAT_IMAGES, chatImageBytes, prepareChatImage, type ChatImage } from "../lib/chatImages";
import { formatMessageText } from "../lib/format";
import type { RelatedThread } from "../lib/threadSearch";
import { trackAction } from "../lib/trackView";
import type { SendMessage } from "../lib/uiTypes";
import { PageIntroCard } from "./PageIntroCard";
import { RelatedThreads } from "./RelatedThreads";

interface ChatTabProps {
  chatMessages: Array<{ role: "user" | "model"; text: string; images?: string[]; relatedThreads?: RelatedThread[] }>;
  chatImages: ChatImage[];
  setChatImages: (images: ChatImage[]) => void;
  chatInput: string;
  setChatInput: (v: string) => void;
  chatLoading: boolean;
  chatError: string | null;
  handleSendMessage: SendMessage;
}

const QUICK_QUESTIONS = [
  "打工度假存款需要準備多少？",
  "什麼是敷金跟禮金？",
  "租屋如何預約開通水電瓦斯？",
  "可以跟朋友一起合租公寓嗎？",
  "海外審查需要哪些文件？",
  "外國人買房需要日本簽證嗎？",
  "日本買房的貸款條件有哪些？",
  "買房後可以經營民泊嗎？",
];

/** 熱門諮詢預設展開與否：手機畫面小，預設收起；電腦版還沒提問前展開。 */
const quickOpenByDefault = (asked: boolean) =>
  !asked && typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches;

// 使用者問到第幾個問題之後，主動顯示一次加 LINE 的邀請
const AUTO_CTA_AFTER_QUESTIONS = 3;

export function ChatTab(props: ChatTabProps) {
  const { chatMessages, chatInput, setChatInput, chatLoading, chatError, handleSendMessage, chatImages, setChatImages } = props;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageNote, setImageNote] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);

  const addImages = async (files: FileList | null) => {
    if (!files?.length) return;
    setImageNote(null);
    const room = MAX_CHAT_IMAGES - chatImages.length;
    const picked = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > room) setImageNote(`一次最多附 ${MAX_CHAT_IMAGES} 張圖片。`);
    if (!picked.length) return;
    setPreparing(true);
    const next = [...chatImages];
    for (const file of picked) {
      try {
        const image = await prepareChatImage(file);
        if (chatImageBytes([...next, image]) > MAX_CHAT_IMAGE_BYTES) {
          setImageNote("圖片太大了，請裁切或改傳較小的截圖。");
          break;
        }
        next.push(image);
      } catch {
        setImageNote("目前只能附 JPG、PNG、WebP 或 HEIC 圖片。");
      }
    }
    setChatImages(next);
    setPreparing(false);
  };
  const lineFriendUrl = `https://line.me/ti/p/~${linusContact.lineId}`;
  const asked = chatMessages.some(message => message.role === "user");
  const [quickOpen, setQuickOpen] = useState(() => quickOpenByDefault(asked));
  // 開始提問後自動收起，對話區才有空間；想再看可以點開。
  useEffect(() => { if (asked) setQuickOpen(false); }, [asked]);

  // 什麼時候在回覆下方顯示「一鍵加好友」按鈕，兩種情況：
  // 1. AI 自己在回覆裡寫出 LINE ID（系統提示會在個案諮詢、知識庫查無資料時這樣做）
  // 2. 使用者問到第 3 個問題之後，主動出現一次
  // 兩者都只認「第一次」，之後的回覆不再重複出現，避免整串對話都在推銷。
  const ctaTargets = useMemo(() => {
    const byAiText = new Set<number>();
    const byQuestionCount = new Set<number>();
    let questionCount = 0;
    let alreadyShown = false;

    chatMessages.forEach((msg, index) => {
      if (msg.role === "user") {
        questionCount += 1;
        return;
      }
      if (/line/i.test(msg.text) && msg.text.includes(linusContact.lineId)) {
        byAiText.add(index);
        alreadyShown = true;
        return;
      }
      if (!alreadyShown && questionCount >= AUTO_CTA_AFTER_QUESTIONS) {
        byQuestionCount.add(index);
        alreadyShown = true;
      }
    });

    return { byAiText, byQuestionCount };
  }, [chatMessages]);

  // 對話視窗自動跟著新訊息捲動：按下「熱門諮詢」後，AI 已經在回答，
  // 但畫面停在原地，使用者要自己往下滑才發現有回覆。
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const lastMessageRef = useRef<HTMLDivElement>(null);
  const lastMessage = chatMessages[chatMessages.length - 1];

  useEffect(() => {
    const area = scrollAreaRef.current;
    if (!area) return;

    // 剛送出提問／AI 思考中：捲到最底，讓「正在調閱知識庫」的提示露出來。
    if (chatLoading || lastMessage?.role === "user") {
      area.scrollTo({ top: area.scrollHeight, behavior: "smooth" });
      return;
    }

    // AI 回覆通常很長，捲到「該則訊息的開頭」而不是最底，
    // 使用者才能從第一行讀起，不會被丟到答案的結尾。
    const node = lastMessageRef.current;
    if (node) {
      area.scrollTo({ top: Math.max(0, node.offsetTop - 12), behavior: "smooth" });
    }
  }, [chatMessages.length, chatLoading, lastMessage?.role]);

  return (
            <motion.div
              key="chat"
              {...paneMotion}
              className="space-y-3 md:space-y-6"
              id="pane-chat"
            >
              {/* 手機版只留一行標題：說明文字與 AI 的歡迎詞重複，空間留給對話區 */}
              <h2 className="flex items-center gap-2 font-sans text-[16px] font-bold text-[#1A2A22] md:hidden" id="chat-mobile-title">
                <Bot className="h-5 w-5 text-[#00a174]" aria-hidden="true" />
                Linus ╳ 24 小時 AI 顧問
              </h2>
              <div className="hidden md:block">
              <PageIntroCard
                id="chat-header-card"
                icon="smart_toy"
                title="Linus ╳ 24 小時 AI 顧問"
              >
                <p>
                  這裡整理了我平時彙整的日本租屋與買房資料：從敷金、審查條件、找房預算，到買房流程、房貸、帶租約物件與民泊規定，都能直接提問。半夜想到問題，或想先快速抓個方向，都可以先問問看。
                </p>
              </PageIntroCard>
              </div>

              {/* Chat Dialog Grid Container */}
              <div className="border border-[#DDE3DF] bg-white h-[calc(var(--app-vh,1vh)*100-232px)] min-h-[380px] md:h-[600px] flex flex-col justify-between overflow-hidden shadow-colored-soft" id="chat-box-interface">
                {/* Message list area */}
                {/* relative：讓下方訊息的 offsetTop 以這個捲動容器為基準，自動捲動才算得準 */}
                <div ref={scrollAreaRef} className="relative flex-grow overflow-y-auto p-3 md:p-6 bg-[#fafcfb] space-y-4 md:space-y-6" id="chat-messages-scroll-area">
                  {chatMessages.map((msg, index) => (
                    <div
                      key={index}
                      ref={index === chatMessages.length - 1 ? lastMessageRef : undefined}
                      className={`flex gap-3.5 max-w-[94%] md:max-w-[85%] ${
                        msg.role === "user" ? "ml-auto flex-row-reverse" : "mr-auto"
                      }`}
                    >
                      {/* Avatar placeholder */}
                      <div className={`hidden md:flex w-8 h-8 items-center justify-center shrink-0 font-sans text-xs border ${
                        msg.role === "user" 
                          ? "bg-[#1A2A22] text-white border-[#1A2A22]" 
                          : "bg-[#00a174] text-white border-[#00a174]"
                      }`}>
                        {msg.role === "user" ? "您" : "L"}
                      </div>
                      
                      <div className="space-y-1.5">
                        {/* Meta sender info */}
                        <div className={`text-[10px] text-[#8A9590] font-sans ${
                          msg.role === "user" ? "text-right" : "text-left"
                        }`}>
                          {msg.role === "user" ? "您" : "Linus"}
                        </div>
                        
                        {/* Message content text */}
                        <div className={`p-3 md:p-4 text-[13px] md:text-sm leading-relaxed text-justify whitespace-pre-wrap border ${
                          msg.role === "user" 
                            ? "bg-white border-[#C9D2CD] text-[#1A2A22]" 
                            : "bg-[#FFFFFF] border-[#DDE3DF] text-[#1A2A22] shadow-sm transition-colors"
                        }`}>
                          {msg.role === "model" && msg.relatedThreads && msg.relatedThreads.length > 0 && (
                            <div className="mb-4 flex items-center justify-between gap-3 border border-[#9EE2CF] bg-[#E6F6F1] px-3 py-2.5 font-sans text-left text-[11px] leading-5 text-[#00A174]" role="status">
                              <span className="font-bold">這則回答附有 {msg.relatedThreads.length} 篇相關實務分享</span>
                              <span className="shrink-0" aria-hidden="true">往下看 ↓</span>
                            </div>
                          )}
                          {msg.images && msg.images.length > 0 && (
                            <div className={`flex flex-wrap gap-2 ${msg.text ? "mb-3" : ""}`}>
                              {msg.images.map((src, imageIndex) => src ? (
                                <img key={imageIndex} src={src} alt={`您附上的圖片 ${imageIndex + 1}`} className="h-28 w-auto max-w-full border border-[#DDE3DF] object-cover" />
                              ) : (
                                <span key={imageIndex} className="flex h-16 w-20 items-center justify-center border border-[#DDE3DF] bg-[#F5F8F6] font-sans text-[11px] text-[#66736C]">圖片 {imageIndex + 1}</span>
                              ))}
                            </div>
                          )}
                          {formatMessageText(msg.text)}
                          {msg.role === "model" && msg.relatedThreads && msg.relatedThreads.length > 0 && (
                            <RelatedThreads threads={msg.relatedThreads} source="ai" compact />
                          )}
                          {(ctaTargets.byAiText.has(index) || ctaTargets.byQuestionCount.has(index)) && (
                            <>
                              {/* 由問題數觸發的邀請，AI 的回覆本身沒提到 LINE，
                                  所以補一句話說明，不然按鈕會很突兀 */}
                              {ctaTargets.byQuestionCount.has(index) && (
                                <p className="mt-4 border-t border-dashed border-[#DDE3DF] pt-3 font-sans text-xs text-[#3F5147]">
                                  如果想針對您的實際條件進一步討論，歡迎加入 LINE，直接與 Linus 討論房源配對或個別問題。
                                </p>
                              )}
                              <a
                                href={lineFriendUrl}
                              onClick={() => trackAction("line-add")}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-4 flex w-fit items-center gap-2 border border-[#00a174] bg-[#00a174] px-3.5 py-2.5 font-sans text-xs font-bold text-white transition-colors hover:bg-[#00A174]"
                                aria-label={`開啟 LINE 並加入 ${linusContact.name} 為好友`}
                              >
                                <span>LINE：{linusContact.lineId}・一鍵加好友</span>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* AI Loading indicator */}
                  {chatLoading && (
                    <div className="flex gap-3.5 max-w-[80%] mr-auto">
                      <div className="hidden md:flex w-8 h-8 items-center justify-center bg-[#00a174] text-white border border-[#00a174] font-sans text-xs shrink-0 animate-pulse">
                        L
                      </div>
                      <div className="space-y-1">
                        <div className="text-[10px] text-[#8A9590] font-sans">Linus 正在整理資料…</div>
                        <div className="p-3 bg-white border border-[#DDE3DF] text-xs text-[#66736C] font-sans italic animate-pulse">
                          正在為您整理回答，請稍候…
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Error Notification */}
                  {chatError && (
                    <div className="border border-[#FCA5A5] bg-[#FEF2F2] p-4 text-xs font-sans leading-relaxed text-[#B13818]" role="alert">
                      <span>AI 顧問現在無法回覆，請稍後再試，或</span>
                      <a
                        href={lineFriendUrl}
                        onClick={() => trackAction("line-add")}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-1 inline-flex items-center font-bold text-[#00A174] underline underline-offset-2 hover:underline"
                      >
                        透過 LINE 聯絡 Linus
                      </a>
                      <span>。</span>
                    </div>
                  )}
                </div>

                {/* 熱門諮詢：可收合，手機預設收起 */}
                <div className="bg-[#F5F8F6] border-t border-[#DDE3DF] select-none font-sans" id="chat-quick-suggestions">
                  <button
                    type="button"
                    onClick={() => setQuickOpen(open => !open)}
                    aria-expanded={quickOpen}
                    aria-controls="chat-quick-list"
                    className="flex min-h-9 w-full items-center gap-1 px-3 text-left text-[12px] font-bold text-[#3F5147] hover:text-[#00A174]"
                  >
                    熱門諮詢
                    <span className="font-normal text-[#66736C]">（{QUICK_QUESTIONS.length}）</span>
                    <ChevronDown className={`ml-auto h-4 w-4 transition-transform ${quickOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                  </button>
                  {quickOpen && (
                    <div id="chat-quick-list" className="flex flex-wrap gap-1.5 px-3 pb-3">
                      {QUICK_QUESTIONS.map(question => (
                        <button
                          key={question}
                          type="button"
                          onClick={() => { setQuickOpen(false); handleSendMessage(undefined, question); }}
                          className="bg-white border border-[#C9D2CD] hover:border-[#00a174] text-[11px] text-[#3F5147] hover:text-[#00a174] px-2.5 py-1 transition-colors cursor-pointer"
                        >
                          {question}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 已選的附圖：縮圖、移除、個資提醒 */}
                {(chatImages.length > 0 || imageNote || preparing) && (
                  <div className="border-t border-[#DDE3DF] bg-white px-3 pt-3 font-sans" id="chat-attachments">
                    {chatImages.length > 0 && (
                      <ul className="flex flex-wrap gap-2">
                        {chatImages.map((image, imageIndex) => (
                          <li key={imageIndex} className="relative">
                            {image.preview ? (
                              <img src={image.preview} alt={`附圖 ${imageIndex + 1}`} className="h-16 w-16 border border-[#DDE3DF] object-cover" />
                            ) : (
                              <span className="flex h-16 w-16 items-center justify-center border border-[#DDE3DF] bg-[#F5F8F6] text-[11px] text-[#66736C]">圖片 {imageIndex + 1}</span>
                            )}
                            <button
                              type="button"
                              onClick={() => { setChatImages(chatImages.filter((_, i) => i !== imageIndex)); setImageNote(null); }}
                              aria-label={`移除附圖 ${imageIndex + 1}`}
                              className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center border border-[#C9D2CD] bg-white text-[#3F5147] hover:border-[#00A174] hover:text-[#00A174]"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {preparing && <p className="mt-2 text-[12px] text-[#66736C]">正在處理圖片…</p>}
                    {imageNote && <p className="mt-2 text-[12px] font-bold text-[#B54708]" role="alert">{imageNote}</p>}
                    {chatImages.length > 0 && (
                      <p className="mt-2 text-[12px] leading-relaxed text-[#66736C]">請先遮住姓名、地址、證件號碼等個人資料。圖片只用來回答這次的問題，不會保存。</p>
                    )}
                  </div>
                )}

                {/* Input box form panel */}
                <form 
                  onSubmit={handleSendMessage}
                  className="border-t border-[#DDE3DF] bg-white p-3 flex gap-2 font-sans"
                  id="chat-send-form"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                    multiple
                    className="hidden"
                    onChange={event => { void addImages(event.target.files); event.target.value = ""; }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={chatLoading || preparing || chatImages.length >= MAX_CHAT_IMAGES}
                    aria-label="附上圖片"
                    title={`附上圖片（最多 ${MAX_CHAT_IMAGES} 張）`}
                    className="flex w-10 shrink-0 items-center justify-center border border-[#DDE3DF] text-[#3F5147] transition-colors hover:border-[#00A174] hover:text-[#00A174] disabled:cursor-not-allowed disabled:text-[#B8C2BD] disabled:hover:border-[#DDE3DF]"
                    id="chat-attach-btn"
                  >
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <input
                    type="text"
                    placeholder="向 Linus 提問日本租屋／買房知識（例如：租屋審查、房貸、民泊）..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    disabled={chatLoading}
                    className="min-w-0 flex-1 px-3 sm:px-4 py-2 text-base sm:text-sm bg-white border border-[#DDE3DF] focus:outline-none focus:border-[#00a174] disabled:bg-[#F5F8F6] disabled:text-[#8A9590]"
                  />
                  <button
                    type="submit"
                    disabled={chatLoading || preparing || (!chatInput.trim() && chatImages.length === 0)}
                    className="font-sans bg-[#00a174] hover:bg-[#00A174] text-white px-3 sm:px-5 py-2 text-xs font-bold uppercase tracking-wider transition-colors disabled:bg-[#DDE3DF] disabled:text-[#8A9590] flex items-center gap-1 cursor-pointer shrink-0"
                    id="chat-submit-btn"
                  >
                    <span>送出</span>
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </motion.div>
  );
}
