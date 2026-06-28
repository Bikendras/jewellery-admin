import express from "express";
import passport from "passport";
import "../passport.js";

import WishlistController from "../controllers/wishlist.js";

const router = express.Router();


// get all items
router
  .route("/")
  .get(passport.authenticate("user-jwt", { session: false }), WishlistController.getAll);

// post new items
router
  .route("/add")
  .post(passport.authenticate("user-jwt", { session: false }), WishlistController.add);

router
  .route("/products")
  .get(passport.authenticate("user-jwt", { session: false }), WishlistController.getProducts);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("user-jwt", { session: false }), WishlistController.getId);

// fetch data by id
router
  .route("/customer/:id")
  .get(passport.authenticate("user-jwt", { session: false }), WishlistController.getCustomerId);

// update data by customer id
router
  .route("/customer")
  .post(passport.authenticate("user-jwt", { session: false }), WishlistController.addCustomerId);

// delete data by id
router
  .route("/:variantId")
  .delete(passport.authenticate("user-jwt", { session: false }), WishlistController.deleteVariantId);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("user-jwt", { session: false }), WishlistController.update);

export default router;
