import express from "express";

import Topmenu from "../models/topmenu.model.js";
import TopmenuController from "../controllers/topmenu.js";

const router = express.Router();

// get all items
router.route("/:id").get(TopmenuController.getPublic);

export default router;
