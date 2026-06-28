import express from "express";
import passport from "passport";
import "../passport.js";

import Settings from "../models/settings.model.js";
import SettingsController from "../controllers/settings.js";

const router = express.Router();

const title = "Settings";

// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), SettingsController.getAll);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), SettingsController.getById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), SettingsController.update);

export default router;
