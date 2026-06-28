import express from "express";

import Brands from "../models/brands.model.js";
import BrandsController from "../controllers/brands.js";

const router = express.Router();

// get all items
router.route("/").get(BrandsController.getPublic);

export default router;
