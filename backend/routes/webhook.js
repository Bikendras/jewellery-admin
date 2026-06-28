import express from "express";
import passport from "passport";
import "../passport.js";
import WebhookController from "../controllers/webhook.js";
import PhonePeController from "../controllers/phonepe.js";

const router = express.Router();
// update data by id
router.route("/phonepe").post(WebhookController.addPhonepeResponse);
router.route("/razorpay").post(WebhookController.addRazorpayResponse);

export default router;
