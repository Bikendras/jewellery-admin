import express from "express";
import passport from "passport";
import "../passport.js";

import SocialMediaCampaignController from "../controllers/socialMediaCampaign.js";

const router = express.Router();

router
  .route("/")
  .get(
    passport.authenticate("admin-jwt", { session: false }),
    SocialMediaCampaignController.list
  );

router
  .route("/add")
  .post(
    passport.authenticate("admin-jwt", { session: false }),
    SocialMediaCampaignController.create
  );

export default router;
