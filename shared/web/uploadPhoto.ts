import { sendBytes } from "./http";
import { resizeImage } from "./images";

interface UploadSlot {
  key: string;
  uploadUrl: string;
  method: string;
  headers: Record<string, string>;
}

export interface UploadedPhoto {
  /** What the API calls it. */
  key: string;
  /** Its address in this page, to show it by. */
  preview: string;
}

/** Shrinks a photo, asks a section's API for a slot (`/uploads`) and fills it. */
export async function uploadPhoto(
  ask: <T>(method: string, path: string, body?: unknown) => Promise<T>,
  file: File,
): Promise<UploadedPhoto> {
  const { blob } = await resizeImage(file);
  const slot = await ask<UploadSlot>("POST", "/uploads", {
    contentType: blob.type,
    byteLength: blob.size,
  });
  await sendBytes(slot, blob, "The photo upload failed. Try again.");
  return { key: slot.key, preview: URL.createObjectURL(blob) };
}
