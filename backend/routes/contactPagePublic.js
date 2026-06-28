import express from "express";
import * as ContactPageController from "../controllers/contactPage.js";

const router = express.Router();

router.route("/:channel").get(ContactPageController.getPublic);

export default router;
