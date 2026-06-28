import multer from "multer";
import cloudinaryUploadService from "../services/cloudinaryUploadService.js";
import {
  MAX_FILE_UPLOAD_BYTES,
  MAX_GIF_UPLOAD_BYTES,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_IMAGE_UPLOAD_LABEL,
  MAX_VIDEO_UPLOAD_BYTES,
} from "../constants/uploadLimits.js";

const { uploadMulterFile } = cloudinaryUploadService;

const MAX_FILE_SIZE_BYTES = MAX_FILE_UPLOAD_BYTES;

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
  "video/mp4",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const ALLOWED_IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
]);

const ALLOWED_MIME_MESSAGE =
  "jpeg, jpg, png, gif, webp, mp4, pdf, doc, docx";

function extensionFromFilename(name) {
  const ext = String(name || "").split(".").pop()?.toLowerCase() || "";
  return ext;
}

/** Browsers sometimes send application/octet-stream for .webp — infer from extension. */
function resolveUploadMime(file) {
  const raw = String(file?.mimetype || "").trim().toLowerCase();
  if (raw && raw !== "application/octet-stream" && raw !== "binary/octet-stream") {
    return raw;
  }
  const ext = extensionFromFilename(file?.originalname);
  if (ext === "webp") return "image/webp";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "gif") return "image/gif";
  return raw;
}

function isAllowedUploadFile(file) {
  const mime = resolveUploadMime(file);
  if (ALLOWED_MIME_TYPES.has(mime)) return true;
  const ext = extensionFromFilename(file?.originalname);
  return ALLOWED_IMAGE_EXTENSIONS.has(ext);
}

const PER_TYPE_LIMITS_BYTES = {
  image: MAX_IMAGE_UPLOAD_BYTES,
  gif: MAX_GIF_UPLOAD_BYTES,
  video: MAX_VIDEO_UPLOAD_BYTES,
};

function classifyMime(mime) {
  if (!mime) return "other";
  if (mime === "image/gif") return "gif";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("image/")) return "image";
  return "other";
}

function maxAllowedBytesForMime(mime) {
  const kind = classifyMime(mime);
  if (kind === "gif") return PER_TYPE_LIMITS_BYTES.gif;
  if (kind === "video") return PER_TYPE_LIMITS_BYTES.video;
  if (kind === "image") return PER_TYPE_LIMITS_BYTES.image;
  return MAX_FILE_SIZE_BYTES;
}

function validateFileTypeAndSize(file) {
  if (!file) {
    const err = new Error("No file provided.");
    err.statusCode = 400;
    throw err;
  }
  if (!isAllowedUploadFile(file)) {
    const err = new Error(`Invalid file type. Allowed: ${ALLOWED_MIME_MESSAGE}`);
    err.statusCode = 400;
    throw err;
  }
  const resolvedMime = resolveUploadMime(file);
  if (resolvedMime && resolvedMime !== file.mimetype) {
    file.mimetype = resolvedMime;
  }
  const maxBytes = maxAllowedBytesForMime(file.mimetype);
  if (typeof file.size === "number" && file.size > maxBytes) {
    const kind = classifyMime(file.mimetype);
    const err = new Error(
      kind === "gif"
        ? `GIF too large. Maximum size is ${MAX_IMAGE_UPLOAD_LABEL}.`
        : kind === "video"
          ? `Video too large. Maximum size is ${MAX_IMAGE_UPLOAD_LABEL}.`
          : kind === "image"
            ? `Image too large. Maximum size is ${MAX_IMAGE_UPLOAD_LABEL}.`
            : "File too large."
    );
    err.statusCode = 413;
    err.maxSizeBytes = maxBytes;
    err.fileKind = kind;
    throw err;
  }
}

function cloudinaryMulter() {
  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_FILE_SIZE_BYTES,
    },
    fileFilter: (req, file, cb) => {
      if (isAllowedUploadFile(file)) {
        const resolved = resolveUploadMime(file);
        if (resolved) file.mimetype = resolved;
        return cb(null, true);
      }
      const err = new Error(`Invalid file type. Allowed: ${ALLOWED_MIME_MESSAGE}`);
      err.statusCode = 400;
      cb(err);
    },
  });
}

function multerErrorHandler(err, req, res, next) {
  if (err && err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      success: false,
      message: `File too large. Maximum size is ${MAX_IMAGE_UPLOAD_LABEL}.`,
      maxSizeBytes: MAX_FILE_SIZE_BYTES,
    });
  }
  return next(err);
}

async function uploadSingle(req, res, next) {
  try {
    validateFileTypeAndSize(req.file);
    const folder = req.body?.folder || process.env.FOLDER_NAME || "uploads";
    const uploaded = await uploadMulterFile(req.file, { folder });
    res.json({
      success: true,
      recommendedSize: { width: 400, height: 300 },
      file: uploaded,
    });
  } catch (e) {
    next(e);
  }
}

async function uploadMultiple(req, res, next) {
  try {
    const folder = req.body?.folder || process.env.FOLDER_NAME || "uploads";
    const files = Array.isArray(req.files) ? req.files : [];
    if (!files.length) {
      return res.status(400).json({ success: false, message: "No files provided." });
    }

    for (const f of files) validateFileTypeAndSize(f);
    const uploaded = await Promise.all(files.map((f) => uploadMulterFile(f, { folder })));
    res.json({
      success: true,
      recommendedSize: { width: 400, height: 300 },
      files: uploaded,
    });
  } catch (e) {
    next(e);
  }
}

export default {
  cloudinaryMulter,
  multerErrorHandler,
  uploadSingle,
  uploadMultiple,
};

