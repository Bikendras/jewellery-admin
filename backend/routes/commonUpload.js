import express from "express";
import commonUploadController from "../controllers/commonUpload.js";

const router = express.Router();

const { cloudinaryMulter, multerErrorHandler, uploadSingle, uploadMultiple } =
  commonUploadController;

const upload = cloudinaryMulter();

// Single file (form-data key: "file")
router.post("/single", upload.single("file"), multerErrorHandler, uploadSingle);

// Multiple files (form-data key: "files")
router.post("/multiple", upload.array("files", 10), multerErrorHandler, uploadMultiple);

export default router;

