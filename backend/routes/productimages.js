import express from "express";
import passport from "passport";
import "../passport.js";

import Productimages from "../models/productimages.model.js";
import ProductimagesController from "../controllers/productimages.js";

const router = express.Router();

const title = "Product Images";
const roleTitle = "productimages";

// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), ProductimagesController.getAll);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), ProductimagesController.add);

//group name statistic
router
  .route("/statistic")
  .get(passport.authenticate("admin-jwt", { session: false }), ProductimagesController.statistic);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), ProductimagesController.getById);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), ProductimagesController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), ProductimagesController.update);

export default router;
