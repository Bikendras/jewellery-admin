import express from "express";
import passport from "passport";
import "../passport.js";
import AiChatController from "../controllers/aiChat.js";

const router = express.Router();

router.post("/chat", passport.authenticate("user-jwt", { session: false }), AiChatController.chat);
router.get(
  "/chat/history",
  passport.authenticate("user-jwt", { session: false }),
  AiChatController.history
);

export default router;

