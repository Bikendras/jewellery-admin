import express from "express";
import passport from "passport";
import "../passport.js";

import CouponsController from "../controllers/coupons.js";

const router = express.Router();

//get user available code
router.route("/getAvailableCodes").get(passport.authenticate(["user-jwt", "anonymous"], { session: false }),CouponsController.getAvailableCodes);
router.route("/isCouponApplicable").post(passport.authenticate(["user-jwt", "anonymous"], { session: false }),CouponsController.isCouponApplicable);

// Apply / remove a coupon on the logged-in user's basket
router.route("/apply").post(passport.authenticate("user-jwt", { session: false }), CouponsController.applyToBasket);
router.route("/remove").post(passport.authenticate("user-jwt", { session: false }), CouponsController.removeFromBasket);


// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), CouponsController.getAll);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), CouponsController.addEdit);

// fetch data by id
router
  .route("/counts/")
  .get(passport.authenticate("admin-jwt", { session: false }), CouponsController.counts);

// checkCouponCodeAvailable
router
.route("/checkCouponCodeAvailable")
.post(passport.authenticate("admin-jwt", { session: false }), CouponsController.checkCouponCodeAvailable);

// fetch data by id
router
  .route("/status/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), CouponsController.getStatus);


// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), CouponsController.getById);


// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), CouponsController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), CouponsController.update);


export default router;
