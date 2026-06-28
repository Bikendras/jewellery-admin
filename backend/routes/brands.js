import express from "express";
import passport from "passport";
import "../passport.js";

import Brands from "../models/brands.model.js";
import BrandsController from "../controllers/brands.js";

const router = express.Router();

const title = "Brands";
const roleTitle = "brands";

// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }),BrandsController.getAll);

// update active data by id
router
  .route("/active/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), BrandsController.updateActive);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), BrandsController.add);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), BrandsController.getId);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), BrandsController.deleteId);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), BrandsController.update);

export default router;
