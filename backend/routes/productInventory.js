import express from "express";
import passport from "passport";
import "../passport.js";

import ProductInventoryController from "../controllers/productInventory.js";

const router = express.Router();

// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), ProductInventoryController.getAll);

router
  .route("/markImportant/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), ProductInventoryController.markImportant);

router
  .route("/addNote/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), ProductInventoryController.addNote);
//add product inventory
router
  .route("/add/:variant_id")
  .post(passport.authenticate("admin-jwt", { session: false }), ProductInventoryController.addInventory);

//remove product inventory
router
  .route("/remove/:variant_id")
  .post(passport.authenticate("admin-jwt", { session: false }), ProductInventoryController.removeInventory);

// product-level inventory overview (must be before /:variant_id)
router
  .route("/product/:product_id")
  .get(
    passport.authenticate("admin-jwt", { session: false }),
    ProductInventoryController.getByProduct,
  );

router
  .route("/sku/:variant_id/product")
  .get(
    passport.authenticate("admin-jwt", { session: false }),
    ProductInventoryController.getProductIdForVariant,
  );

//get all transactions for one SKU
router
  .route("/:variant_id")
  .get(
    passport.authenticate("admin-jwt", { session: false }),
    ProductInventoryController.getAllTransactions,
  );

  
/* // post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), ProductInventoryController.add);

router
  .route("/counts/")
  .get(passport.authenticate("admin-jwt", { session: false }), ProductInventoryController.counts);

//group name statistic
router
  .route("/statistic")
  .get(passport.authenticate("admin-jwt", { session: false }), ProductInventoryController.statistic);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), ProductInventoryController.getById);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), ProductInventoryController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), ProductInventoryController.update);


 */
export default router;
