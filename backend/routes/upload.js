import express from "express";
import path from "path";
import multer from "multer";
import fs from "fs";
import passport from "passport";
import "../passport.js";

import UploadController from "../controllers/upload.js";
import cloudinaryUploadService from "../services/cloudinaryUploadService.js";
import {
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_IMAGE_UPLOAD_LABEL,
} from "../constants/uploadLimits.js";

const { uploadBufferToCloudinary } = cloudinaryUploadService;

const router = express.Router();


const uploadStaffAvatar = async (req, res, next) => {
  try {
    const bodyFirst = Array.isArray(req.body) ? req.body[0] : null;
    const dataUrl = bodyFirst?.thumbUrl || req.body?.thumbUrl || null;
    if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
      return res.status(400).json({ messagge: "Invalid image payload", variant: "error" });
    }

    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      return res.status(400).json({ messagge: "Invalid base64 image", variant: "error" });
    }

    const mimeType = match[1];
    const base64 = match[2];

    const allowed = new Set(["image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp"]);
    if (!allowed.has(mimeType)) {
      return res.status(400).json({
        messagge: "Invalid file type. Allowed: jpeg, jpg, png, gif",
        variant: "error",
      });
    }

    const buffer = Buffer.from(base64, "base64");
    if (buffer.length > MAX_IMAGE_UPLOAD_BYTES) {
      return res.status(413).json({
        messagge: `File too large. Maximum size is ${MAX_IMAGE_UPLOAD_LABEL}.`,
        variant: "error",
      });
    }

    const folderBase = process.env.FOLDER_NAME || "uploads";
    const uploaded = await uploadBufferToCloudinary(buffer, {
      folder: `${folderBase}/staff`,
      mimeType,
      originalFilename: bodyFirst?.name,
    });

    req.uploadedUrl = uploaded.url;
    next();
  } catch (e) {
    // Avoid default HTML error responses (Next.js shows [object Object]/DOCTYPE)
    return res.status(500).json({
      messagge: "Upload failed",
      variant: "error",
      error: String(e?.message || e),
    });
  }
};

router.post(
  "/uploadstaffavatar",
  passport.authenticate("admin-jwt", { session: false }),
  uploadStaffAvatar,
  UploadController.uploadstaffavatar
);

router.post(
  "/deletestaffavatar",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deletestaffavatar
);

const uploadImageCustomer = async (req, res, next) => {
  try {
    if (req.body[0]) {
      // to declare some path to store your converted image
      const path =
        "./public/images/uploads/customers/" + Date.now() + ".png";

      const imgdata = req.body[0].thumbUrl;
      if (!imgdata) {
        return res.send("./public");
      }

      // to convert base64 format into random filename
      const base64Data = imgdata.replace(/^data:([A-Za-z-+/]+);base64,/, "");

      fs.writeFileSync(path, base64Data, { encoding: "base64" });

      return res.send(path);
    } else {
      return res.send("./public");
    }
  } catch (e) {
    next(e);
  }
};

router.post(
  "/uploadcustomersavatar",
  passport.authenticate("admin-jwt", { session: false }),
  uploadImageCustomer,
  UploadController.uploadcustomersavatar
);

router.post(
  "/deletecustomersavatar",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deletecustomersavatar
);

//certificate image manage

const storagecertificate = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/certificate");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFiltercertificate = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimagecertificate = multer({
  storage: storagecertificate,
  fileFilter: fileFiltercertificate,
});

router.post(
  "/uploadcertificateimage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimagecertificate.single("image"),
  UploadController.uploadcertificateimage
);

router.post(
  "/deletecertificateimage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deletecertificateimage
);

//Menu image manage

const storageMenu = multer.memoryStorage();

const fileFilterMenu = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimageMenu = multer({
  storage: storageMenu,
  fileFilter: fileFilterMenu,
  limits: { fileSize: MAX_IMAGE_UPLOAD_BYTES },
  onError: function (err, next) {
    console.log("error", err);
    next(err);
  },
});

router.post(
  "/uploadmenuimage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimageMenu.single("image"),
  UploadController.uploadmenuimage
);

router.post(
  "/deletemenuimage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deletemenuimage
);

const storageProduct = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/products");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterProduct = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype) || file.mimetype.includes("video")) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadproductimage = multer({
  storage: storageProduct,
  fileFilter: fileFilterProduct,
});

router.post(
  "/uploadproductimage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadproductimage.single("image"),
  UploadController.uploadproductimage
);

router.post(
  "/deleteproductimage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deleteproductimage
);

//cargo image manage

const storageCargo = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/cargoes");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterCargo = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimagecargo = multer({
  storage: storageCargo,
  fileFilter: fileFilterCargo,
});

router.post(
  "/uploadcargoimage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimagecargo.single("image"),
  UploadController.uploadcargoimage
);

router.post(
  "/deletecargoimage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deletecargoimage
);

//orderstatus image manage

const storageOrderstatus = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/orderstatus");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterOrderstatus = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
    "image/svg+xml",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimageorderstatus = multer({
  storage: storageOrderstatus,
  fileFilter: fileFilterOrderstatus,
});

router.post(
  "/uploadorderstatusimage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimageorderstatus.single("image"),
  UploadController.uploadorderstatusimage
);

router.post(
  "/deleteorderstatusimage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deleteorderstatusimage
);

//payment methods image manage

const storagePaymentmethods = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/paymentmethods");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterPaymentmethods = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
    "image/svg+xml",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimagepaymentmethods = multer({
  storage: storagePaymentmethods,
  fileFilter: fileFilterPaymentmethods,
});

router.post(
  "/uploadpaymentmethodsimage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimagepaymentmethods.single("image"),
  UploadController.uploadpaymentmethodsimage
);

router.post(
  "/deletepaymentmethodsimage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deletepaymentmethodsimage
);

//brands image manage

const storageBrands = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/brands");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterBrands = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
    "image/svg+xml",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimageBrands = multer({
  storage: storageBrands,
  fileFilter: fileFilterBrands,
});

router.post(
  "/uploadbrandsimage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimageBrands.single("image"),
  UploadController.uploadbrandsimage
);

router.post(
  "/deletebrandsimage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deletebrandsimage
);

//homeslider image manage

const storagehomeslider = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/homeslider");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterhomeslider = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimagehomeslider = multer({
  storage: storagehomeslider,
  fileFilter: fileFilterhomeslider,
});

router.post(
  "/uploadhomesliderimage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimagehomeslider.single("image"),
  UploadController.uploadhomesliderimage
);

router.post(
  "/deletehomesliderimage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deletehomesliderimage
);




const fileFilterLogo = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimagelogo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_UPLOAD_BYTES },
  fileFilter: fileFilterLogo,
});

const uploadLogoToCloudinary = async (req, res, next) => {
  try {
    if (!req.file?.buffer) {
      return next();
    }
    const folderBase = process.env.FOLDER_NAME || "uploads";
    const uploaded = await uploadBufferToCloudinary(req.file.buffer, {
      folder: `${folderBase}/logo`,
      mimeType: req.file.mimetype,
      originalFilename: req.file.originalname,
    });
    req.uploadedLogoUrl = uploaded.url;
    next();
  } catch (e) {
    return res.status(500).json({
      messagge: "Upload failed",
      variant: "error",
      error: String(e?.message || e),
    });
  }
};

router.post(
  "/uploadlogoimage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimagelogo.single("image"),
  uploadLogoToCloudinary,
  UploadController.uploadlogoimage
);

router.post(
  "/deletelogoimage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deletelogoimage
);

//certification image manage

const storagecertification = multer.memoryStorage();

const fileFiltercertification = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimagecertification = multer({
  storage: storagecertification,
  fileFilter: fileFiltercertification,
  limits: { fileSize: MAX_IMAGE_UPLOAD_BYTES },
  onError: function (err, next) {
    console.log("error", err);
    next(err);
  },
});

router.post(
  "/uploadtaxtypeimage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimagecertification.single("image"),
  UploadController.uploadtaxtypeimage
);

router.post(
  "/uploadcertificationimage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimagecertification.single("image"),
  UploadController.uploadcertificationimage
);

router.post(
  "/deletecertificationimage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deletecertificationimage
);


router.post(
  "/uploadcommonimage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.uploadcommonimage
);

router.post(
  "/deletecommonimage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deletecommonimage
);


//category image manage
const storageCategory = multer.memoryStorage();

const fileFilterCategory = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimageCategory = multer({
  storage: storageCategory,
  fileFilter: fileFilterCategory,
  limits: { fileSize: MAX_IMAGE_UPLOAD_BYTES },
  onError: function (err, next) {
    console.log("error", err);
    next(err);
  },
});

function categoryMulterErrorHandler(err, req, res, next) {
  if (err?.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      messagge: `File too large. Maximum size is ${MAX_IMAGE_UPLOAD_LABEL}.`,
      variant: "error",
      success: false,
    });
  }
  return next(err);
}

router.post(
  "/uploadCategoryImage",
  passport.authenticate("admin-jwt", { session: false }),
  (req, res, next) => {
    uploadimageCategory.single("image")(req, res, (err) => {
      if (err) return categoryMulterErrorHandler(err, req, res, next);
      next();
    });
  },
  UploadController.uploadCategoryImage
);

router.post(
  "/deleteCategoryImage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deleteCategoryImage
);

//category image manage
const storageCategoryBanner = multer.memoryStorage();

const fileFilterCategoryBanner = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadbannerCategory = multer({
  storage: storageCategoryBanner,
  fileFilter: fileFilterCategoryBanner,
  limits: { fileSize: MAX_IMAGE_UPLOAD_BYTES },
  onError: function (err, next) {
    console.log("error", err);
    next(err);
  },
});

router.post(
  "/uploadCategoryBanner",
  passport.authenticate("admin-jwt", { session: false }),
  (req, res, next) => {
    uploadbannerCategory.single("banner")(req, res, (err) => {
      if (err) return categoryMulterErrorHandler(err, req, res, next);
      next();
    });
  },
  UploadController.uploadCategoryBanner
);

router.post(
  "/deleteCategoryBanner",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deleteCategoryBanner
);

//Promise image manage
const storagePromise = multer.memoryStorage();

const fileFilterPromise = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimagePromise = multer({
  storage: storagePromise,
  fileFilter: fileFilterPromise,
  limits: { fileSize: MAX_IMAGE_UPLOAD_BYTES },
  onError: function (err, next) {
    console.log("error", err);
    next(err);
  },
});

router.post(
  "/uploadPromiseImage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimagePromise.single("image"),
  UploadController.uploadPromiseImage
);

router.post(
  "/deletePromiseImage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deletePromiseImage
);

//Occassion image manage
const storageOccassion = multer.memoryStorage();

const fileFilterOccassion = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimageOccassion = multer({
  storage: storageOccassion,
  fileFilter: fileFilterOccassion,
  limits: { fileSize: MAX_IMAGE_UPLOAD_BYTES },
  onError: function (err, next) {
    console.log("error", err);
    next(err);
  },
});

router.post(
  "/uploadOccassionImage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimageOccassion.single("image"),
  UploadController.uploadOccassionImage
);

router.post(
  "/deleteOccassionImage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deleteOccassionImage
);

//Banner image manage — Cloudinary (memory buffer)
const storageBanner = multer.memoryStorage();

const bannerUploadAllowedMimes = [
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/png",
  "image/x-png",
  "image/gif",
  "image/GIF",
  "image/webp",
  "image/svg+xml",
  "image/avif",
  "video/mp4",
  "video/quicktime",
  "video/webm",
];
const bannerUploadAllowedExt = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".svg",
  ".avif",
  ".mp4",
  ".mov",
  ".webm",
  ".m4v",
]);

const fileFilterBanner = (req, file, cb) => {
  const ext = path.extname(file.originalname || "").toLowerCase();
  const ambiguous =
    !file.mimetype ||
    file.mimetype === "application/octet-stream" ||
    file.mimetype === "binary/octet-stream";
  if (bannerUploadAllowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else if (ambiguous && bannerUploadAllowedExt.has(ext)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimageBanner = multer({
  storage: storageBanner,
  fileFilter: fileFilterBanner,
  limits: { fileSize: 200 * 1024 * 1024 },
  onError: function (err, next) {
    console.log("error", err);
    next(err);
  },
});

router.post(
  "/uploadBannerImage",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimageBanner.single("image"),
  UploadController.uploadBannerImage
);

router.post(
  "/deleteBannerImage",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deleteBannerImage
);


//Variant pdf manage
const storageVariantPdf = multer.memoryStorage();

const fileFilterVariantPdf = (req, file, cb) => {
  const allowedFileTypes = ["application/pdf"];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimageVariantPdf = multer({
  storage: storageVariantPdf,
  fileFilter: fileFilterVariantPdf,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB for pdf
  onError : function(err, next) {
    console.log('error', err);
    next(err);
  }
});

router.post(
  "/uploadVariantPdf",
  passport.authenticate("admin-jwt", { session: false }),
  uploadimageVariantPdf.single("image"),
  UploadController.uploadVariantPdf
);

router.post(
  "/deleteVariantPdf",
  passport.authenticate("admin-jwt", { session: false }),
  UploadController.deleteVariantPdf
);

//User Return Image
const storageReturnImage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/return");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterReturnImage = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadReturnImage = multer({
  storage: storageReturnImage,
  fileFilter: fileFilterReturnImage,
  onError : function(err, next) {
    console.log('error', err);
    next(err);
  }
});

router.post(
  "/uploadReturnImage",
  passport.authenticate("user-jwt", { session: false }),
  uploadReturnImage.array("image"),
  UploadController.uploadReturnImage
);

//User Review Image
const storageReviewImage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/review");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterReviewImage = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadReviewImage = multer({
  storage: storageReviewImage,
  fileFilter: fileFilterReviewImage,
  onError : function(err, next) {
    console.log('error', err);
    next(err);
  }
});

router.post(
  "/uploadReviewImage",
  passport.authenticate("user-jwt", { session: false }),
  uploadReviewImage.array("image"),
  UploadController.uploadReviewImage
);

// User profile image — memory + Cloudinary (see UploadController.uploadProfileImage).
const fileFilterProfileImage = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadProfileImage = multer({
  storage: multer.memoryStorage(),
  fileFilter: fileFilterProfileImage,
  limits: { fileSize: 5 * 1024 * 1024 },
  onError : function(err, next) {
    console.log('error', err);
    next(err);
  }
});

router.post(
  "/uploadProfileImage",
  passport.authenticate("user-jwt", { session: false }),
  uploadProfileImage.single("image"),
  UploadController.uploadProfileImage
);

router.get("/getGodachiCss",UploadController.getGodachiCss)
router.post("/updateGodachiCss",UploadController.updateGodachiCss)
router.get("/getGodachiAdminCss",UploadController.getGodachiAdminCss)
router.post("/updateGodachiAdminCss",UploadController.updateGodachiAdminCss)


export default router;
