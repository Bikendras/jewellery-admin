import express from "express";
import passport from "passport";
import "../passport.js";

import HomeMenuController from "../controllers/homemenu.js";

const router = express.Router();

// update data by id
router
  .route("/public")
  .post(HomeMenuController.getPublicMenu);

// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), HomeMenuController.getAll);

router
  .route("/counts/")
  .get(passport.authenticate("admin-jwt", { session: false }),HomeMenuController.counts);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), HomeMenuController.addEdit);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), HomeMenuController.getById);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), HomeMenuController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), HomeMenuController.addEdit);

export default router;
