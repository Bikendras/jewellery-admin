import express from "express";
import passport from "passport";
import "../passport.js";
import * as ContactPageController from "../controllers/contactPage.js";

const router = express.Router();

router
  .route("/:channel")
  .get(passport.authenticate("admin-jwt", { session: false }), ContactPageController.getAdmin)
  .post(passport.authenticate("admin-jwt", { session: false }), ContactPageController.save);

export default router;
