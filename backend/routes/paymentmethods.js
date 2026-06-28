import express from "express";
import passport from "passport";
import "../passport.js";

import Paymentmethods from "../models/paymentmethods.model.js";
import PaymentmethodsController from "../controllers/paymentmethods.js";

const router = express.Router();

const title = "Payment Methods";
const roleTitle = "paymentmethods";

// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), PaymentmethodsController.getAll);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), PaymentmethodsController.add);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), PaymentmethodsController.getById);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), PaymentmethodsController.deleteById);

// update active data by id
router
  .route("/active/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), PaymentmethodsController.updateActive);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), PaymentmethodsController.update);

export default router;
