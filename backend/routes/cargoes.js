import express from "express";
import passport from "passport";
import "../passport.js";

import Cargoes from "../models/cargoes.model.js";
import CargoesController from "../controllers/cargoes.js";

const router = express.Router();

const title = "Cargoes";
const roleTitle = "cargoes";

// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), CargoesController.getAll);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), CargoesController.add);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), CargoesController.getById);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), CargoesController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), CargoesController.update);

export default router;
