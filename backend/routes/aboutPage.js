import express from "express";
import passport from "passport";
import "../passport.js";
import * as AboutPageController from "../controllers/aboutPage.js";

const router = express.Router();

router
  .route("/:channel")
  .get(passport.authenticate("admin-jwt", { session: false }), AboutPageController.getAdmin)
  .post(passport.authenticate("admin-jwt", { session: false }), AboutPageController.save);

export default router;
