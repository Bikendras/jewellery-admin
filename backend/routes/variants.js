import express from "express";
import passport from "passport";
import "../passport.js";

import Variants from "../models/variants.model.js";
import VariantsController from "../controllers/variants.js";

const router = express.Router();

const title = "Variants";
const roleTitle = "variants";

// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), VariantsController.getAll);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), VariantsController.add);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), VariantsController.getById);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), VariantsController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), VariantsController.update);

export default router;
