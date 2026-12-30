import type { Image } from "./api";

export const PDF = "application/pdf";
/** The account refuses larger requests, and Base64 adds a third. */
const MAX_PDF = 20_000_000;

/** The agent gets it in the message. It reads the others itself. */
export const canAttach = ({ type, size }: File) =>
  type.startsWith("image/") || (type === PDF && size <= MAX_PDF);

/** Larger images only cost more: models scale them down anyway. */
const MAX_SIDE = 2000;
const MAX_BYTES = 1_500_000;
const ACCEPTED = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export async function toImage(file: File): Promise<Image> {
  if (file.type === PDF) {
    return { mime: PDF, data: await base64(file), name: file.name };
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= MAX_BYTES && ACCEPTED.includes(file.type)) {
    return { mime: file.type, data: await base64(file) };
  }
  const canvas = new OffscreenCanvas(
    Math.round(bitmap.width * scale),
    Math.round(bitmap.height * scale),
  );
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.9 });
  return { mime: blob.type, data: await base64(blob) };
}

function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
