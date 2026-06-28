import { v2 as cloudinary } from "cloudinary";

let isCloudinaryConfigured = false;

function ensureCloudinaryConfigured() {
  if (isCloudinaryConfigured) return;

  const cloudName = process.env.CLOUD_NAME;
  const apiKey = process.env.API_KEY;
  const apiSecret = process.env.API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "Cloudinary credentials missing. Please set CLOUD_NAME, API_KEY, API_SECRET in backend .env"
    );
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  isCloudinaryConfigured = true;
}

function inferResourceType(mimeType) {
  if (!mimeType) return "auto";
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  return "raw";
}

function uploadBufferToCloudinary(buffer, options = {}) {
  ensureCloudinaryConfigured();

  const {
    folder,
    originalFilename,
    mimeType,
    publicId,
    tags,
    overwrite = false,
  } = options;

  const resourceType = inferResourceType(mimeType);

  const streamOpts = {
    folder,
    resource_type: resourceType === "auto" ? "auto" : resourceType,
    overwrite,
    tags,
    use_filename: publicId ? false : true,
    unique_filename: true,
  };
  if (publicId) {
    streamOpts.public_id = publicId;
  }

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      streamOpts,
      (error, result) => {
        if (error) return reject(error);
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          assetId: result.asset_id,
          version: result.version,
          resourceType: result.resource_type,
          format: result.format,
          bytes: result.bytes,
          width: result.width,
          height: result.height,
          originalFilename,
          mimeType,
        });
      }
    );

    uploadStream.end(buffer);
  });
}

async function uploadMulterFile(file, options = {}) {
  if (!file || !file.buffer) {
    const err = new Error("No file buffer found. Ensure multer is using memoryStorage.");
    err.statusCode = 400;
    throw err;
  }

  return uploadBufferToCloudinary(file.buffer, {
    ...options,
    originalFilename: file.originalname,
    mimeType: options.mimeType || file.mimetype,
  });
}

export default {
  uploadMulterFile,
  uploadBufferToCloudinary,
};

