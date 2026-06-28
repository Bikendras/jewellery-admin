import express from "express";

import Categories from "../models/categories.model.js";
import CategoriesController from "../controllers/categories.js";

const router = express.Router();

// get all items
router.route("/app").get(CategoriesController.getAppCategories);
router.route("/web").get(CategoriesController.getWebCategories);
router.route("/:id").get(CategoriesController.getPublic);

export default router;
