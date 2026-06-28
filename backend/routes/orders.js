import express from "express";
import passport from "passport";
import "../passport.js";

import Orders from "../models/orders.model.js";
import OrdersController from "../controllers/orders.js";

const router = express.Router();

const title = "Orders";
const roleTitle = "orders";

router.get(
  "/invoice/:id",
  //passport.authenticate("user-jwt", { session: false }),
  OrdersController.downloadInvoice
);

router.get(
  "/creditNote/:id",
  //passport.authenticate("user-jwt", { session: false }),
  OrdersController.downloadCreditNote
);

router
  .route("/getMyOrders")
  .post(passport.authenticate("user-jwt", { session: false }), OrdersController.getUserOrders);

router
  .route("/trackOrderPublic")
  .post(passport.authenticate(["user-jwt", "anonymous"], { session: false }), OrdersController.trackOrderPublic);

router
  .route("/myOrder/:id")
  .post(passport.authenticate("user-jwt", { session: false }), OrdersController.getUserOrderDetails);

router
  .route("/myInvoiceData/:id")
  .post(passport.authenticate("user-jwt", { session: false }), OrdersController.getMyOrderInvoiceData);

router
  .route("/returnRequest/:id")
  .post(passport.authenticate("user-jwt", { session: false }), OrdersController.createUserReturnRequest);

router
  .route("/myReturns")
  .post(passport.authenticate("user-jwt", { session: false }), OrdersController.getMyReturnRequests);

// get all items
router
  .route("/return/")
  .get(passport.authenticate("admin-jwt", { session: false }), OrdersController.getAllReturnOrders);

// get all post items
router
  .route("/return/")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.getAllReturnOrdersPost);


// fetch data by id
router
  .route("/return/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), OrdersController.getReturnOrderById);

// fetch data by id
router
  .route("/return/status/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), OrdersController.getByReturnStatus);



// get all items
router
  .route("/")
  .get(passport.authenticate("admin-jwt", { session: false }), OrdersController.getAll);

// get all items
router
  .route("/")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.getAllPost);

// post new items
router
  .route("/add")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.add);

// fetch data by id
router
  .route("/counts/")
  .get(passport.authenticate("admin-jwt", { session: false }), OrdersController.counts);

router.get(
  "/customer-profile/:userId",
  passport.authenticate("admin-jwt", { session: false }),
  OrdersController.listForAdminCustomerProfile
);

// fetch data by id
router
  .route("/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), OrdersController.getById);

// fetch data by id
router
  .route("/status/:id")
  .get(passport.authenticate("admin-jwt", { session: false }), OrdersController.getStatus);

// fetch data by id
router
  .route("/fetchShipmentRate/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.fetchShipmentRate);

// create shipment order
router
  .route("/createShipmentOrder/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.createShipmentOrder);

// create shipment order
router
  .route("/updateHsn/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.updateHsn);

// Mark Order as delivered
router
  .route("/markDelivered/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.markDelivered);

// Cancel Order by admin
router
  .route("/cancelOrderAdmin/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.cancelOrderAdmin);

// Cancel Order by user
router
  .route("/cancelOrderUser/:id")
  .post(passport.authenticate("user-jwt", { session: false }), OrdersController.cancelOrderUser);

// Mark Order as delivered
router
  .route("/approveOrderAdmin/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.approveOrderAdmin);
// Mark Order as delivered
router
  .route("/convertToCodAdmin/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.convertToCodAdmin);
// Mark Order as delivered
router
  .route("/markPaymentReceivedAdmin/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.markPaymentReceivedAdmin);

// Cancel Return as admin
router
  .route("/cancelReturnAdmin/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.cancelReturnAdmin);

// Cancel Order by user
router
  .route("/cancelReturnUser/:id")
  .post(passport.authenticate("user-jwt", { session: false }), OrdersController.cancelReturnUser);

// approveReturnAdmin
router
  .route("/approveReturnAdmin/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.approveReturnAdmin);

// Mark Order as delivered
router
  .route("/return/markReceived/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.returnProductRecieved);

// Process Refund
router
  .route("/processCancelRefund/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.processCancelOrderRefund);

// Process Refund
router
  .route("/processRefund/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.processRefund);

router.route("/create-shiprocket-shipment").post(OrdersController.createShipment_shiprocket);

// delete data by id
router
  .route("/:id")
  .delete(passport.authenticate("admin-jwt", { session: false }), OrdersController.deleteById);

// update data by id
router
  .route("/:id")
  .post(passport.authenticate("admin-jwt", { session: false }), OrdersController.update);


export default router;
