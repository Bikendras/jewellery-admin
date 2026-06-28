import express from "express";
import * as AboutPageController from "../controllers/aboutPage.js";

const router = express.Router();

router.route("/:channel").get(AboutPageController.getPublic);

export default router;
