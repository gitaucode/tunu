// A phone-sized card never benefits from a 2400px source. Keeping uploads at
// 1600px and a visually lossless mobile quality substantially reduces decode,
// transfer, and storage cost for the app's hottest screen.
const MAX_PROFILE_DIMENSION = 1600;
const JPEG_QUALITY = 0.82;

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not prepare this image."));
    }, type, quality);
  });
}

function loadBrowserOrientedImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read this image."));
    image.src = url;
  });
}

export async function prepareProfilePhoto(file: File) {
  const objectUrl = URL.createObjectURL(file);
  try {
    // Let the browser decode EXIF orientation before we measure or draw.
    // This avoids portrait photos being re-encoded with swapped/stretched dimensions
    // while still stripping metadata from the final JPEG.
    const image = await loadBrowserOrientedImage(objectUrl);
    const sourceWidth = image.naturalWidth;
    const sourceHeight = image.naturalHeight;
    if (!sourceWidth || !sourceHeight) throw new Error("Could not read this image.");

    const longest = Math.max(sourceWidth, sourceHeight);
    const scale = longest > MAX_PROFILE_DIMENSION ? MAX_PROFILE_DIMENSION / longest : 1;
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Could not prepare this image.");

    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, width, height);

    const blob = await canvasToBlob(canvas, "image/jpeg", JPEG_QUALITY);
    const baseName = file.name.replace(/\.[^.]+$/, "") || "profile-photo";
    return new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
