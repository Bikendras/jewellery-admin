import express from "express";

import Cargoes from "../models/cargoes.model.js";
import CargoesController from "../controllers/cargoes.js";

const router = express.Router();
// get all items
router.route("/").get(CargoesController.getPublic);

export default router;
