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
  passport.authenticate("admin-jwt", { session: false }),
  CustomerController.updatePasswordCustomer
);

//forms route
router.post("/customizeJewelleryRequest", CustomerController.customizeJewelleryRequest);
router.post("/bulkOrderRequest", CustomerController.bulkOrderRequest);
router.post("/contactRequest", CustomerController.contactRequest);

router.get("/getCustomizeJewelleryRequest",passport.authenticate("admin-jwt", { session: false }), CustomerController.getCustomizeJewelleryRequest);
router.get("/getBulkOrderRequest",passport.authenticate("admin-jwt", { session: false }), CustomerController.getBulkOrderRequest);
router.get("/getContactRequest",passport.authenticate("admin-jwt", { session: false }), CustomerController.getContactRequest);

//address routes
router.get("/getMyDetails",passport.authenticate("user-jwt", { session: false }), CustomerController.getMyDetails);
router.post("/sendVerificationEmail",passport.authenticate("user-jwt", { session: false }), CustomerController.sendVerificationEmail);
router.post("/updateCustomerName",passport.authenticate("user-jwt", { session: false }), CustomerController.updateCustomerName);
router.post("/updateProfilePic",passport.authenticate("user-jwt", { session: false }), CustomerController.updateProfilePic);
router.post("/changeMyPassword",passport.authenticate("user-jwt", { session: false }), CustomerController.changeMyPassword);
router.get("/defaultAddress",passport.authenticate("user-jwt", { session: false }), CustomerController.getdefaultAddress);
router.get("/address",passport.authenticate("user-jwt", { session: false }), CustomerController.getAllAddress);
router.get("/address/:id",passport.authenticate("user-jwt", { session: false }), CustomerController.getAddressDetails);
router.post("/address/manage",passport.authenticate("user-jwt", { session: false }), CustomerController.manageAddress);
router.post("/address/manage/:id",passport.authenticate("user-jwt", { session: false }), CustomerController.manageAddress);


//gift Card routes
router.post("/createGiftCardOrder",passport.authenticate("user-jwt", { session: false }), CustomerController.createGiftCardOrder);
router.post("/onPlaceGiftCardOrder",passport.authenticate("user-jwt", { session: false }), CustomerController.onPlaceGiftCardOrder);
router.post("/redeemGiftCard",passport.authenticate("user-jwt", { session: false }), CustomerController.redeemGiftCard);
router.get("/myGiftCardBuyHistory",passport.authenticate("user-jwt", { session: false }), CustomerController.myGiftCardBuyHistory);
router.get("/myWalletDetails",passport.authenticate("user-jwt", { session: false }), CustomerController.myWalletDetails);
router.get("/getMyWalletBalance",passport.authenticate("user-jwt", { session: false }), CustomerController.getMyWalletBalance);


// Search Customer
router
  .route("/search")
  .post(passport.authenticate("admin-jwt", { session: false }), CustomerController.searchCustomer);

// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }),CustomerController.getAll);

// fetch data by id
router
  .route("/counts/")
  .get(passport.authenticate("admin-jwt", { session: false }), CustomerController.counts);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), CustomerController.add);

// update active data by id
router
  .route("/active/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), CustomerController.updateActive);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate(["admin-jwt", "user-jwt"], { session: false }),CustomerController.getById);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), CustomerController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate(["admin-jwt", "user-jwt"], { session: false }),CustomerController.update);

export default router;
