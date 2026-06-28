/** Standard upload limits for jewellery HD images (must match backend). */
export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_GIF_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_UPLOAD_LABEL = "10 MB";

export const PRODUCT_MEDIA_SIZE_HINT = `Maximum size: image ${MAX_IMAGE_UPLOAD_LABEL}, GIF ${MAX_IMAGE_UPLOAD_LABEL}, video ${MAX_IMAGE_UPLOAD_LABEL}`;
