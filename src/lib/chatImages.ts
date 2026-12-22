/**
 * AI 顧問的附圖：送出前在瀏覽器縮成長邊 1600px 的 JPEG（文件截圖的小字仍讀得到，
 * 一張約 200～500KB），張數與總量上限需與 api/chat.ts 一致。
 * 圖片只存在這次對話的記憶體裡，不寫進 localStorage，重新整理就消失。
 */

export const MAX_CHAT_IMAGES = 2;
export const MAX_CHAT_IMAGE_BYTES = 3 * 1024 * 1024;
const MAX_EDGE = 1600;
const QUALITY = 0.82;
const RAW_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

export interface ChatImage {
  mimeType: string;
  data: string;
  /** 縮圖預覽用；瀏覽器解不開的格式（部分 HEIC）為空字串。 */
  preview: string;
}

export const chatImageBytes = (images: ChatImage[]) =>
  images.reduce((sum, image) => sum + Math.floor((image.data.length * 3) / 4), 0);

function readAsBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function prepareChatImage(file: File): Promise<ChatImage> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas unavailable");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const url = canvas.toDataURL("image/jpeg", QUALITY);
    const data = url.split(",")[1] ?? "";
    if (!data) throw new Error("encode failed");
    return { mimeType: "image/jpeg", data, preview: url };
  } catch {
    if (!RAW_TYPES.has(file.type)) throw new Error("unsupported");
    return { mimeType: file.type, data: await readAsBase64(file), preview: "" };
  }
}
