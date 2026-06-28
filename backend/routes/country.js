import express from "express";

import Country from "../models/country.model.js";
import CountryController from "../controllers/country.js";

const router = express.Router();

// get all items
router.route("/").get(CountryController.getAll);

// get item
router.route("/:id").get(CountryController.getById);

export default router;
