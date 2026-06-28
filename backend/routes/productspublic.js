import express from "express";
import mongoose from "mongoose";
import passport from "passport";
import "../passport.js";

import Products from "../models/products.model.js";
import ProductsController from "../controllers/products.js";

const router = express.Router();

// get all items
router.route("/all").get(ProductsController.getAllPublic);
router.route("/getSearchResult").post(ProductsController.getSearchResult);
router.route("/getAllReviews/:productId").get(passport.authenticate(["user-jwt", "anonymous"], { session: false }),ProductsController.getAllReviews);
router.route("/:seo").get(ProductsController.getSeoPublic);
router.route("/home").post(ProductsController.homePublic);

router.route("/").post(ProductsController.getPublic);

export default router;
