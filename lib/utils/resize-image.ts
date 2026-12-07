/**
 * Client-side image resizing for document uploads.
 *
 * The host rejects oversize request bodies with a plain-text "Request Entity
 * Too Large" (413) response. Resizing + re-encoding ID photos here keeps the
 * total upload well under that limit (two photos comfortably below ~4MB)
 * without adding any runtime dependencies.
 */

export const MAX_IMAGE_DIMENSION = 1600;
export const TARGET_IMAGE_SIZE = 1.5 * 1024 * 1024; // 1.5MB per photo

const TO_JPEG = "image/jpeg";

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the selected image."));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not encode image."))),
      TO_JPEG,
      quality,
    );
  });
}

/**
 * Resize and re-encode an image so it fits within a sensible byte budget.
 * Returns a File suitable for appending to FormData.
 */
export async function resizeImageForUpload(
  file: File,
  options: {
    maxDimension?: number;
    targetSize?: number;
  } = {},
): Promise<File> {
  const maxDimension = options.maxDimension ?? MAX_IMAGE_DIMENSION;
  const targetSize = options.targetSize ?? TARGET_IMAGE_SIZE;

  // Already small enough — leave it untouched.
  if (file.size <= targetSize) return file;

  const img = await loadImage(file);

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.round(img.width * scale);
  const height = Math.round(img.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported in this browser.");
  ctx.drawImage(img, 0, 0, width, height);

  // Reduce quality in steps until the result fits the target size.
  let quality = 0.85;
  let blob = await canvasToBlob(canvas, quality);
  while (blob.size > targetSize && quality > 0.4) {
    quality = Math.max(0.4, quality - 0.15);
    blob = await canvasToBlob(canvas, quality);
  }

  const baseName = file.name.replace(/\.[^.]+$/, "");
  return new File([blob], `${baseName}.jpg`, { type: TO_JPEG });
}
