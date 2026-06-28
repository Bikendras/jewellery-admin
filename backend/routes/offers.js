import express from "express";
import passport from "passport";
import "../passport.js";

import OffersController from "../controllers/offers.js";

const router = express.Router();

// get all items
router
  .route("/getActiveOffers")
  .get(OffersController.getActiveOffers);

// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), OffersController.getAll);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), OffersController.addEdit);

// fetch data by id
router
  .route("/counts/")
  .get(passport.authenticate("admin-jwt", { session: false }), OffersController.counts);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), OffersController.getById);

// fetch data by id
router
  .route("/status/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), OffersController.getStatus);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), OffersController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OffersController.update);


export default router;
