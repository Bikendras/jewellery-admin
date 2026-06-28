import express from "express";
import passport from "passport";
import "../passport.js";
import WhatsAppCampaignController from "../controllers/whatsappCampaign.js";

const router = express.Router();

router.route("/categories").get(
  passport.authenticate("admin-jwt", { session: false }),
  WhatsAppCampaignController.getCategories
);

router
  .route("/")
  .get(
    passport.authenticate("admin-jwt", { session: false }),
    WhatsAppCampaignController.list
  )
  .post(
    passport.authenticate("admin-jwt", { session: false }),
    WhatsAppCampaignController.create
  );

export default router;