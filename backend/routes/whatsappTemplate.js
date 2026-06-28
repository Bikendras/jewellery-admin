import express from "express";
import passport from "passport";
import "../passport.js";
import whatsappTemplateController from "../controllers/whatsappTemplate.js";

const router = express.Router();

router.route("/templates")
  .get(
    passport.authenticate("admin-jwt", { session: false }),
    whatsappTemplateController.listTemplates
  )
  .post(
    passport.authenticate("admin-jwt", { session: false }),
    whatsappTemplateController.createTemplate
  );

router.route("/templates/sync")
  .post(
    passport.authenticate("admin-jwt", { session: false }),
    whatsappTemplateController.syncTemplateStatus
  );

export default router;
