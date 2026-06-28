import express from "express";
import passport from "passport";
import "../passport.js";

import Orderstatus from "../models/orderstatus.model.js";
import OrderstatusController from "../controllers/orderstatus.js";

const router = express.Router();

const title = "Order Status";
const roleTitle = "orderstatus";


// return status
router
  .route("/return")
  .get(passport.authenticate("admin-jwt", { session: false }), OrderstatusController.getAllReturnStatus);


// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), OrderstatusController.getAll);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), OrderstatusController.add);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), OrderstatusController.getById);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), OrderstatusController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrderstatusController.update);

export default router;
