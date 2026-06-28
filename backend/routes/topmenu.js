import express from "express";
import passport from "passport";
import "../passport.js";

import Topmenu from "../models/topmenu.model.js";
import TopmenuController from "../controllers/topmenu.js";

const router = express.Router();

const title = "Top Menu";
const roleTitle = "topmenu";

// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }),TopmenuController.getAll);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), TopmenuController.add);

// update active data by id
router
  .route("/active/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), TopmenuController.updateActive);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), TopmenuController.getById);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), TopmenuController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), TopmenuController.update);

export default router;
