import express from "express";
import passport from "passport";
import "../passport.js";

import Categories from "../models/categories.model.js";
import CategoriesController from "../controllers/categories.js";

const router = express.Router();

const title = "Categories";
const roleTitle = "categories";

// get all active items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), CategoriesController.getAll);

router
  .route("/counts/")
  .get(passport.authenticate("admin-jwt", { session: false }), CategoriesController.counts);

// get soft-deleted items (trash) — must be before /:id
router
  .route("/deleted")
  .get(passport.authenticate("admin-jwt", { session: false }), CategoriesController.getDeleted);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), CategoriesController.add);

// restore a soft-deleted category
router
  .route("/:id/restore")
  .post(passport.authenticate("admin-jwt", { session: false }), CategoriesController.restore);

// permanently delete from trash
router
  .route("/:id/permanent")
  .delete(passport.authenticate("admin-jwt", { session: false }), CategoriesController.hardDelete);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), CategoriesController.getById);

// soft-delete by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), CategoriesController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), CategoriesController.update);

export default router;
