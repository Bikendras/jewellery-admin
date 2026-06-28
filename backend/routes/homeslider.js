import express from "express";
import passport from "passport";
import "../passport.js";

import Homeslider from "../models/homeslider.model.js";
import HomesliderController from "../controllers/homeslider.js";

const router = express.Router();

const title = "Home Slider";
const roleTitle = "homeslider";

// get all items
router
  .route("/getBanner/:device/:section")
  .get(passport.authenticate("admin-jwt", { session: false }), HomesliderController.getBanner);

// get all items
router
.route("/addBanner/:device/:section")
.post(passport.authenticate("admin-jwt", { session: false }), HomesliderController.addBanner);

// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), HomesliderController.getAll);

// update active data by id
router
  .route("/active/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), HomesliderController.updateActive);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), HomesliderController.add);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), HomesliderController.getById);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), HomesliderController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), HomesliderController.update);

export default router;
