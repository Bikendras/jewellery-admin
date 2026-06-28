import express from "express";
import passport from "passport";
import "../passport.js";
import bcrypt from "bcryptjs";

import Users from "../models/users.model.js";
import StaffController from "../controllers/staff.js";

const router = express.Router();
const BCRYPT_SALT_ROUNDS = 10;

const title = "Staff";

// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), StaffController.getAll);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), StaffController.add);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), StaffController.getById);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), StaffController.deleteById);

router.post(
  "/updatePasswordSuperadmin",
  passport.authenticate("admin-jwt", { session: false }),
  StaffController.updatePasswordSuperadmin
);

/// Update password customer
router.post(
  "/updatePasswordCustomer",
  passport.authenticate("user-jwt", { session: false }),
  StaffController.updatePasswordCustomer
);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), StaffController.update);

// post new items
router.route("/add/register1231223123123").post(StaffController.register);

export default router;
