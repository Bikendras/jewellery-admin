import express from "express";
import passport from "passport";
import "../passport.js";

import Users from "../models/users.model.js";
import CustomerController from "../controllers/customers.js";

const router = express.Router();

const title = "User";
const roleTitle = "customers";
import bcrypt from "bcryptjs";
const BCRYPT_SALT_ROUNDS = 10;

router.post(
  "/updatePasswordCustomer",
  passport.authenticate("user-jwt", { session: false }),
  CustomerController.updatePasswordCustomerPublic
);

// add address
router
  .route("/address")
  .post(passport.authenticate("user-jwt", { session: false }),CustomerController.addAddressPublic );

export default router;
