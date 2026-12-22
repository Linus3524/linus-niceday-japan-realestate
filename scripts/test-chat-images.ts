import assert from "node:assert/strict";

// 不連 Redis、不呼叫模型：只驗證附圖的檢查與限次，請求在送到模型前就該被擋下或回錯。
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
delete process.env.GEMINI_API_KEY;
const { default: handler, validateChatImages, ChatImageError, MAX_CHAT_IMAGES, MAX_CHAT_IMAGE_BYTES } = await import("../api/chat.ts");
const client = await import("../src/lib/chatImages.ts");

assert.equal(client.MAX_CHAT_IMAGES, MAX_CHAT_IMAGES, "前後端張數上限一致");
assert.equal(client.MAX_CHAT_IMAGE_BYTES, MAX_CHAT_IMAGE_BYTES, "前後端大小上限一致");

const small = { mimeType: "image/jpeg", data: Buffer.alloc(1000, 7).toString("base64") };
assert.deepEqual(validateChatImages(undefined), [], "沒附圖照常");
assert.deepEqual(validateChatImages([small]), [small]);
const rejects = (value: unknown, pattern: RegExp) => assert.throws(() => validateChatImages(value), (error: unknown) => error instanceof ChatImageError && pattern.test((error as Error).message));
rejects([small, small, small], /最多附 2 張/);
rejects([{ mimeType: "application/pdf", data: small.data }], /只能附/);
rejects([{ mimeType: "image/svg+xml", data: small.data }], /只能附/);
rejects([{ mimeType: "image/png", data: "not base64!" }], /讀取失敗/);
rejects([{ mimeType: "image/png", data: "" }], /讀取失敗/);
rejects({ mimeType: "image/png", data: small.data }, /格式不正確/);
const big = { mimeType: "image/jpeg", data: Buffer.alloc(1.6 * 1024 * 1024, 1).toString("base64") };
assert.equal(validateChatImages([big]).length, 1);
rejects([big, big], /太大/);

let ipSeq = 0;
async function call(body: Record<string, unknown>, ip = `10.0.0.${++ipSeq}`) {
  let status = 200; let payload: any;
  const res = { setHeader() {}, status(code: number) { status = code; return res; }, json(data: unknown) { payload = data; return res; }, end() { return res; } };
  await handler({ method: "POST", headers: { "x-forwarded-for": ip }, socket: {}, body }, res);
  return { status, payload };
}

assert.equal((await call({ message: "", images: [] })).status, 400, "沒字也沒圖不能送");
const tooMany = await call({ message: "看這個", images: [small, small, small] });
assert.deepEqual([tooMany.status, tooMany.payload.error], [400, "一次最多附 2 張圖片。"]);
assert.equal((await call({ message: "看這個", images: [{ mimeType: "text/html", data: small.data }] })).status, 400);

// 附圖另外限次：同一個 IP 10 分鐘 4 次，第 5 次擋下（前 4 次因為測試環境沒有模型金鑰回 500）。
const ip = "10.9.9.9";
for (let i = 0; i < 4; i += 1) assert.equal((await call({ images: [small] }, ip)).status, 500, "只附圖也會送出");
const limited = await call({ message: "再看一張", images: [small] }, ip);
assert.equal(limited.status, 429);
assert.match(limited.payload.error, /附圖提問每 10 分鐘最多 4 次/);
assert.equal((await call({ message: "什麼是敷金？" }, ip)).status, 500, "附圖次數用完，文字提問不受影響（只走一般限次）");

console.log("chat image tests passed");

// 內部用語兜底
const { replaceInternalTerms } = await import("../api/chat.ts");
for (const [input, expected] of [
  ["符合我們在知識庫中建議的「月租金 4～6 倍」", "符合Linus 整理的資料中建議的「月租金 4～6 倍」"],
  ["根據知識庫，敷金通常是 1 個月", "根據Linus 整理的資料，敷金通常是 1 個月"],
  ["這不在 Linus 的知識庫收錄範圍", "這不在 Linus 整理的資料收錄範圍"],
  ["知識庫資料顯示", "Linus 整理的資料顯示"],
  ["敷金與礼金各 1 個月", "敷金與礼金各 1 個月"],
  ["這部分不在知識庫中", "這部分不在Linus 整理的資料中"],
] as const) assert.equal(replaceInternalTerms(input), expected, input);
console.log("internal term tests passed");

// 接續提問不重複自我介紹
const { isFollowUp, stripRepeatedGreeting } = await import("../api/chat.ts");
const welcome = { role: "model", text: "您好，我是 LINUS 住好日的 AI 不動產顧問。" };
assert.equal(isFollowUp([welcome]), false, "第一題照常自我介紹");
assert.equal(isFollowUp([welcome, { role: "user", text: "敷金是什麼" }, { role: "model", text: "…" }]), true);
assert.equal(isFollowUp(undefined), false);
for (const [input, expected] of [
  ["您好，我是 LINUS 住好日的 AI 不動產顧問 ❀。\n\n敷金是押金。", "敷金是押金。"],
  ["您好！我是 LINUS 住好日的 AI 不動產顧問，很高興為您說明。\n禮金不退。", "禮金不退。"],
  ["我是 LINUS 住好日的 AI 不動產顧問 ❀\n\n可以的。", "可以的。"],
  ["敷金是押金，退租時扣除清潔費後退還。", "敷金是押金，退租時扣除清潔費後退還。"],
  ["您好，我是 LINUS 住好日的 AI 不動產顧問 ❀", "您好，我是 LINUS 住好日的 AI 不動產顧問 ❀"],
] as const) assert.equal(stripRepeatedGreeting(input), expected, input);
console.log("follow-up greeting tests passed");
