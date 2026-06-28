import express from "express";

import Paymentmethods from "../models/paymentmethods.model.js";
import PaymentmethodsController from "../controllers/paymentmethods.js";

const router = express.Router();

// get all items
router.route("/").get(PaymentmethodsController.getAllPublic);

router.route("/:id").get(PaymentmethodsController.getByIdPublic);

export default router;
