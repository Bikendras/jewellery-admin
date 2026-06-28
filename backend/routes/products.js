import express from "express";
import passport from "passport";
import "../passport.js";
import multer from "multer";

import Products from "../models/products.model.js";
import ProductsController from "../controllers/products.js";

const router = express.Router();

const title = "Products";
const roleTitle = "products";

const reviewMediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 6,
  },
  fileFilter: function (req, file, cb) {
    const mime = String(file.mimetype || "").toLowerCase();
    cb(null, mime.startsWith("image/") || mime.startsWith("video/"));
  },
});

// post product review
router
.route("/postReview/:productId")
.post(
  passport.authenticate("user-jwt", { session: false }),
  reviewMediaUpload.array("media", 6),
  ProductsController.postReview
);


// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), ProductsController.getAll);

// chang product approval
router
.route("/changeApproval/:id/:state")
.post(passport.authenticate("admin-jwt", { session: false }), ProductsController.changeProductApproval);

// chang product active
router
.route("/changeActive/:id/:state")
.post(passport.authenticate("admin-jwt", { session: false }), ProductsController.changeProductActive);

// checkProductCodeAvailable
router
.route("/offerSearch")
.post(passport.authenticate("admin-jwt", { session: false }), ProductsController.offerSearchProducts);

// checkProductCodeAvailable
router
.route("/checkProductCodeAvailable")
.post(passport.authenticate("admin-jwt", { session: false }), ProductsController.checkProductCodeAvailable);

// checkProductSeoAvailable
router
.route("/checkProductSeoAvailable")
.post(passport.authenticate("admin-jwt", { session: false }), ProductsController.checkProductSeoAvailable);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), ProductsController.add);

// Import products from CSV (multipart/form-data: file=<csv>)
const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const ok =
      file.mimetype === "text/csv" ||
      file.mimetype === "application/vnd.ms-excel" ||
      (file.originalname || "").toLowerCase().endsWith(".csv");
    cb(null, ok);
  },
}); 
router.post(
  "/import-csv",
  passport.authenticate("admin-jwt", { session: false }),
  csvUpload.single("file"),
  ProductsController.importCsv
);

router
  .route("/counts/")
  .get(passport.authenticate("admin-jwt", { session: false }), ProductsController.counts);

//group name statistic
router
  .route("/statistic")
  .get(passport.authenticate("admin-jwt", { session: false }), ProductsController.statistic);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), ProductsController.getById);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), ProductsController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), ProductsController.update);



export default router;
