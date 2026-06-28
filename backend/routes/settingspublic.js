import express from "express";

import Settings from "../models/settings.model.js";
import SettingsController from "../controllers/settings.js";

const router = express.Router();

// get all items
router.route("/").get(SettingsController.getAllPublic);

export default router;
