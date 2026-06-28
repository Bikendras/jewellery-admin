import express from "express";
import passport from "passport";
import "../passport.js";

import NotificationsController from "../controllers/notifications.js";

const router = express.Router();

// Customer portal (user-jwt)
router.get(
  "/me",
  passport.authenticate("user-jwt", { session: false }),
  NotificationsController.getMyCustomerNotifications
);

// Admin/staff/manager portal (admin-jwt)
router.get(
  "/me-admin",
  passport.authenticate("admin-jwt", { session: false }),
  NotificationsController.getMyUserNotifications
);

// Mark read (either portal). Auth with either JWT.
router.post(
  "/read/:id",
  passport.authenticate(["admin-jwt", "user-jwt"], { session: false }),
  NotificationsController.markRead
);

export default router;

