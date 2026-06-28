import express from "express";

import Turkey from "../models/turkey.model.js";
import TurkeyController from "../controllers/turkey.js";

const router = express.Router();

// get all items
router.route("/").get(TurkeyController.getAll);

// get item
router.route("/:id").get(TurkeyController.getById);

export default router;
