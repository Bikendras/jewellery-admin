import express from "express";

import Homeslider from "../models/homeslider.model.js";
import HomesliderController from "../controllers/homeslider.js";

const router = express.Router();

// get all items
router.route("/").get(HomesliderController.getAllPublic);
router.route("/app").get(HomesliderController.getAppHomePage);
router.route("/web").get(HomesliderController.getWebHomePage);

export default router;
