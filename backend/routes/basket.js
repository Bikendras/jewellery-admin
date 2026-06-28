import express from "express";
import passport from "passport";
import "../passport.js";

import Basket from "../models/basket.model.js";
import BasketController from "../controllers/basket.js";
import Products from "../models/products.model.js";

const router = express.Router();

const title = "Basket";
const roleTitle = "basket";

// get all items
router
  .route("/")
  .get(passport.authenticate("user-jwt", { session: false }), BasketController.getAll);

// post new items
router
  .route("/add")
  .post(passport.authenticate("user-jwt", { session: false }), BasketController.add);

// all basket items
router.route("/allproducts").post(BasketController.allproducts);

// build basket
router.route("/buildBasket").post(passport.authenticate(["user-jwt", "anonymous"], { session: false }), BasketController.buildBasket);

//merge basket
router.route("/mergeBasket").post(passport.authenticate("user-jwt", { session: false }), BasketController.mergeBasket);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("user-jwt", { session: false }), BasketController.getId);

// fetch data by id
router
  .route("/customer/:id")
  .get(passport.authenticate("user-jwt", { session: false }), BasketController.getCustomerId);

// update data by customer id
router
  .route("/customer")
  .post(passport.authenticate("user-jwt", { session: false }), BasketController.addCustomerId);

// update data by customer id
router
  .route("/customerUpdate")
  .post(passport.authenticate("user-jwt", { session: false }), BasketController.updateCustomerCart);

// validate checkout lines without modifying cart (buy-again / virtual checkout)
router
  .route("/previewLines")
  .post(passport.authenticate("user-jwt", { session: false }), BasketController.previewLines);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("user-jwt", { session: false }), BasketController.deleteId);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("user-jwt", { session: false }), BasketController.update);

export default router;
