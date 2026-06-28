const loadImageFromFile = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load image"));
    };
    img.src = url;
  });

const canvasToBlob = (canvas, type, quality) =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Failed to encode image"))),
      type,
      quality
    );
  });

const fitWithin = (width, height, maxWidth, maxHeight) => {
  const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
};

export const shouldAdjustImage = (file) => {
  const mime = file?.type || "";
  if (!mime.startsWith("image/")) return false;
  if (mime === "image/gif") return false;
  if (mime === "image/webp") return true;
  return true;
};

/**
 * Resize and re-encode a raster image to help meet upload size limits.
 */
export async function optimizeImageForUpload(
  file,
  { maxWidth = 1920, maxHeight = 1920, maxBytes = 10 * 1024 * 1024, mimeType = "image/jpeg" } = {}
) {
  if (!shouldAdjustImage(file)) return file;

  const img = await loadImageFromFile(file);
  const { width, height } = fitWithin(img.width, img.height, maxWidth, maxHeight);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.92;
  let blob = await canvasToBlob(canvas, mimeType, quality);
  while (blob.size > maxBytes && quality > 0.35) {
    quality -= 0.08;
    blob = await canvasToBlob(canvas, mimeType, quality);
  }

  const baseName = (file.name || "image").replace(/\.[^.]+$/, "") || "image";
  return new File([blob], `${baseName}.jpg`, { type: mimeType, lastModified: Date.now() });
}

export function captureFileFromCanvas(canvas, fileName = "camera-capture.jpg") {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Failed to capture photo"));
          return;
        }
        resolve(
          new File([blob], fileName, {
            type: "image/jpeg",
            lastModified: Date.now(),
          })
        );
      },
      "image/jpeg",
      0.92
    );
  });
}

/** Ant Design Upload requires fileList to always be an array. */
export function normalizeUploadFileList(value) {
  if (value == null || value === "") return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "object") {
    if (Array.isArray(value.fileList)) return value.fileList;
    if (value.originFileObj != null || value.uid != null) return [value];
  }
  return [];
}

export function getOriginFileFromUploadValue(value) {
  const list = normalizeUploadFileList(value);
  const first = list[0];
  return (
    first?.originFileObj ||
    first?.file?.originFileObj ||
    null
  );
}

export function uploadFileListHasOriginFile(value) {
  return normalizeUploadFileList(value).some(
    (f) => f?.originFileObj != null,
  );
}

export const MAX_CATEGORY_IMAGE_BYTES = 10 * 1024 * 1024;

export function normalizeUploadedMediaPath(path) {
  if (path == null || path === "") return "";
  const p = String(path).replace(/\\/g, "/");
  if (/^https?:\/\//i.test(p)) return p;
  return p.replace(/^public\//, "/").replace("public/", "/");
}

export function validateCategoryImageFile(file, messageApi) {
  const allowed = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/pjpeg",
    "image/gif",
    "image/GIF",
  ]);
  if (!allowed.has(file?.type)) {
    messageApi?.error?.("Only jpeg, png, jpg, and gif images are allowed.");
    return false;
  }
  if (file.size > MAX_CATEGORY_IMAGE_BYTES) {
    messageApi?.error?.("Maximum file size is 10 MB.");
    return false;
  }
  return true;
}
