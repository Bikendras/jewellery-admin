import express from "express";
import passport from "passport";
import qr from "qr-image";
import fs from "fs";
import path from "path";
import inWords from "inr-in-words";
import moment from "moment";
import mongoose from "mongoose";
import { fileURLToPath } from "url";
import axios from "axios";

import { generatePdfFromTemplate } from "../utils/pdf.js";
import {
  resolveListAccess,
  resolveReadOneAccess,
  canAdd as roleCanAdd,
  forbidden403,
  withOwnScope,
} from "../utils/rolePermissions.js";

import Orders from "../models/orders.model.js";
import OrderShipment from "../models/orderShipment.model.js";
import OrderStatus from "../models/orderstatus.model.js";
import OrderReturn from "../models/orderReturn.model.js";
import OrderProducts from "../models/orderProducts.model.js";
import { enrichOrderProductLines } from "../utils/metalComponentStock.js";
import Products from "../models/products.model.js";
import OrderPayment from "../models/orderPayment.model.js";
import OrderRefund from "../models/orderRefund.model.js";
import ReturnStatus from "../models/orderReturnStatus.model.js";
import ProductReview from "../models/productReview.model.js";
import ProductVariants from "../models/productVariants.model.js";
import ProductInventory from "../models/productInventory.model.js";
import {
  restoreStockForOrderLine,
  fulfillOrderInventory,
} from "../utils/metalComponentStock.js";
import Customer from "../models/customer.model.js";
import Users from "../models/users.model.js";
import Settings from "../models/settings.model.js";

import iThinkLogisticsController from "./iThinkLogistics.js";
import RazorpayController from "./razorpay.js";
import PhonepeController from "./phonepe.js";
import { logPaymentEvent } from "../utils/paymentLogger.js";
import { logActivity } from "../utils/activityLogger.js";

import WalletTransactions from "../models/walletTransactions.model.js";
import WalletTransactionType from "../models/walletTransactionType.model.js";

import emailController from "./email.js";
import whatsappController from "./whatsappController.js";
import phoneController from "./phoneController.js";

const router = express.Router();
const exports = {};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IthinkLogistics = iThinkLogisticsController;

const { sendEmail } = emailController;
const {
  orderDispatchedWhatsappAPI,
  orderCancelledWhatsappAPI,
  orderDeliveredWhatsappAPI,
  orderReturnWhatsappAPI,
  orderRefundWhatsappAPI,
} = whatsappController;

function isOutForDeliveryStatus(status) {
  if (!status || typeof status !== "string") return false;
  const s = status.toLowerCase().trim();
  return (
    s.includes("out for delivery") ||
    s.includes("out_for_delivery") ||
    s.includes("out-for-delivery") ||
    s === "ofd" ||
    (s.includes("out") && s.includes("deliver"))
  );
}

import { createCustomerNotification } from "../utils/notificationService.js";
import { notifyAdmins } from "../utils/adminNotify.js";
import { notifyCustomerCommunication } from "../utils/customerOrderNotify.js";
import { attachOrderEmailProductImage } from "../utils/orderEmailProductImage.js";

async function attachOrderProductImageForEmail(orderDetails, emailData, cid = "order_product") {
  const imagePayload = await attachOrderEmailProductImage(orderDetails, null, cid);
  return {
    ...emailData,
    ...imagePayload,
  };
}
const {
  orderDispatchedSmsAPI,
  orderDeliveredSmsAPI,
  returnRequestSmsApi,
  refundProcessedSmsApi,
} = phoneController;
const title = "Orders";
const roleTitle = "orders";

//trackOrderPublic
exports.trackOrderPublic = async (req,res) =>{
  try{
    const {
      orderId, billingPhoneNumber
    } = req.body
    var user = req.user;
    if(!orderId){
      return res.json({
        success: false,
        message:"Please provide order id"
      })
    }
    if(!user && !billingPhoneNumber){
      return res.json({
        success: false,
        message:"Please provide phone number"
      })
    }
    let checkUser = user;
    if(!user){
      //check user
      var isValidUser = await Customer.findOne({phone:billingPhoneNumber});
      if(!isValidUser){
        return res.json({
          success: false,
          message:"Please provide valid phone number"
        })
      }
      checkUser = isValidUser;
    }

    var orderDetails = await Orders.findOne({
      orderNumber: orderId,
      customer: checkUser
    });
    if(!orderDetails){
      return res.json({
        success: false,
        message:"Please provide valid order id"
      })
    }
    if(!orderDetails.waybill){
      return res.json({
        success: false,
        message:"Sorry, This order is not yet dispatched"
      })
    }
    return res.json({
      success: true,
      result: orderDetails.waybill
    })
  }
  catch(error){
    return res.json({
      success: false,
      message:"Sorry, there is some error."
    })
  }
}

// get all items
exports.getAllReturnOrders = (req, res) => {
  const rolesControl = req.user.role;
  if (rolesControl[roleTitle + "/list"]) {
    OrderReturn.find().sort({createdAt:-1})
      .populate("returnStatus")
      .populate({
        path: "order",
        populate: ["payment"]
      })
      .then((data) => {
        res.json(data);
      })
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  } else if (rolesControl[roleTitle + "onlyyou"]) {
    OrderReturn.find({
      "created_user.id": `${req.user._id}`,
    }).sort({createdAt:-1})
    .populate("returnStatus")
    .populate({
      path: "order",
      populate: ["payment"]
    })
      .then((data) => {
        res.json(data);
      })
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  } else if (req.user._id) {
    OrderReturn.find({
      customer_id: `${req.user._id}`,
    }).sort({createdAt:-1})
    .populate("returnStatus")
    .populate({
      path: "order",
      populate: ["payment"]
    })
      .then((data) => {
        res.json(data);
      })
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  } else {
    res.status(403).json({
      message: {
        messagge: "You are not authorized, go away!",
        variant: "error",
      },
    });
  }
}

// get all items
exports.getAllReturnOrdersPost = async (req, res) => {
  try{
    var query ={};
    var postData = req.body;
    if(postData?.status){
      query["returnStatus"]=postData.status;
    }
    if(postData?.date){
      var dateQuery = {};
      if(postData.date?.[0]){
        dateQuery["$gte"]= moment(postData.date?.[0]).startOf("day").toDate();
      }
      if(postData.date?.[1]){
        dateQuery["$lte"]= moment(postData.date?.[1]).endOf("day").toDate();
      }

      if(Object.keys(dateQuery).length>0)
        query["createdAt"]=dateQuery;
      
    }
    var orderList = await OrderReturn.find(query)
                                .sort({createdAt:-1})
                                .populate("returnStatus")
                                .populate("customer")
                                .populate({
                                  path: "order",
                                  populate: ["payment"]
                                })
    res.json(orderList)
  }
  catch(error){
    res.json({
      messagge: "Error: " + error,
      variant: "error",
    })
  }
}

// fetch data by id
exports.getReturnOrderById = (req, res) => {
  const rolesControl = req.user.role;
  if (rolesControl[roleTitle + "/list"]) {
    OrderReturn.findById(req.params.id)
    .populate("returnStatus")
    .populate("products")
    .populate({
      path: "address",
      populate: ["state"]
    })
      .then((data) => res.json(data))
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  } else if (rolesControl[roleTitle + "onlyyou"]) {
    OrderReturn.findOne({
      _id: req.params.id,
      "created_user.id": `${req.user._id}`,
    })
    .populate("returnStatus")
    .populate("products")
    .populate({
      path: "address",
      populate: ["state"]
    })
      .then((data) => {
        if (data) {
          res.json(data);
        } else {
          res.status(403).json({
            message: {
              messagge: "You are not authorized, go away!",
              variant: "error",
            },
          });
        }
      })
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  } else {
    res.status(403).json({
      message: {
        messagge: "You are not authorized, go away!",
        variant: "error",
      },
    });
  }
}

// fetch data by id
exports.getByReturnStatus = (req, res) => {
  const rolesControl = req.user.role;
  if (rolesControl[roleTitle + "/list"]) {
    OrderReturn.find({ returnStatus: req.params.id }).populate("returnStatus")
      .then((data) => res.json(data))
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  } else if (rolesControl[roleTitle + "onlyyou"]) {
    OrderReturn.find({
      returnStatus: req.params.id,
      "created_user.id": `${req.user._id}`,
    }).populate("returnStatus")
      .then((data) => res.json(data))
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  } else if (req.user._id) {
    OrderReturn.find({
      returnStatus: req.params.id,
      customer_id: `${req.user._id}`,
    }).populate("returnStatus")
      .then((data) => res.json(data))
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  } else {
    res.status(403).json({
      message: {
        messagge: "You are not authorized, go away!",
        variant: "error",
      },
    });
  }
}


// get all items
exports.getAll = (req, res) => {
    const listAccess = resolveListAccess(req.user, roleTitle);
    if (!listAccess.allowed) {
      if (req.user?._id && req.user?.isCustomer) {
        return Orders.find({ customer_id: `${req.user._id}` })
          .sort({ createdAt: -1 })
          .populate("orderStatus")
          .populate("customer")
          .then((data) => res.json(data))
          .catch((err) =>
            res.json({ messagge: "Error: " + err, variant: "error" })
          );
      }
      return forbidden403(res);
    }
    const filter = withOwnScope({}, req.user._id, listAccess.scope);
    return Orders.find(filter)
      .sort({ createdAt: -1 })
      .populate("orderStatus")
      .populate("customer")
      .then((data) => res.json(data))
      .catch((err) =>
        res.json({ messagge: "Error: " + err, variant: "error" })
      );
  }

// get all items
exports.getAllPost = async (req, res) => {
  const listAccess = resolveListAccess(req.user, roleTitle);
  if (!listAccess.allowed) {
    return forbidden403(res);
  }
  try{
    var query = listAccess.scope === "own"
      ? { "created_user.id": `${req.user._id}` }
      : {};
    var postData = req.body;
    if(postData?.status){
      query["orderStatus"]=postData.status;
    }
    if(postData?.paymentType){
      query["paymentType"]=postData.paymentType;
    }
    if(postData?.date){
      var dateQuery = {};
      if(postData.date?.[0]){
        dateQuery["$gte"]= moment(postData.date?.[0]).startOf("day").toDate();
      }
      if(postData.date?.[1]){
        dateQuery["$lte"]= moment(postData.date?.[1]).endOf("day").toDate();
      }

      if(Object.keys(dateQuery).length>0)
        query["createdAt"]=dateQuery;
      
    }
    /* if(postData?.limit>0){
      var orderList = await Orders.find(query)
                                .sort({createdAt:-1})
                                .limit(postData?.limit)
                                .populate("orderStatus")
                                .populate("customer")
                                .populate("payment")
    }
    else{
      var orderList = await Orders.find(query)
                                .sort({createdAt:-1})
                                .populate("orderStatus")
                                .populate("customer")
                                .populate("payment")
    } */
    var orderList = await Orders.find(query)
                                .sort({createdAt:-1})
                                .limit(postData?.limit)
                                .populate("orderStatus")
                                .populate("customer")
                                .populate("payment")
                                .populate("refunds")
                                .populate({
                                  path: "products",
                                  populate: {
                                    path: "orderReturn",
                                    populate: ["returnStatus"],
                                  },
                                })
    const reconciled = [];
    for (const order of orderList) {
      const plain = order?.toObject ? order.toObject() : order;
      if (plain?.isCancelled) {
        reconciled.push(await attachOrderRefundFlags(plain));
      } else {
        reconciled.push(plain);
      }
    }
    res.json(reconciled)
  }
  catch(error){
    res.json({
      messagge: "Error: " + error,
      variant: "error",
    })
  }
}

// post new items
exports.add = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/add"]) {
      new Orders(req.body)
        .save()

        .then(() =>
          res.json({
            messagge: title + " Added",
            variant: "success",
          })
        )
        .catch((err) =>
          res.json({
            messagge: " Error: " + err,
            variant: "error",
          })
        );
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

// fetch data by id
exports.counts = (req, res) => {
    Orders.countDocuments()
      .then((data) => res.json(data))
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  }

/** Admin: order history for a Customer document _id (Orders.customer references Customer) */
exports.listForAdminCustomerProfile = async (req, res) => {
  try {
    const rolesControl = req.user.role;
    if (!rolesControl["orders/list"] && !rolesControl["customers/id"]) {
      return res.status(403).json({
        messagge: "You are not authorized, go away!",
        variant: "error",
      });
    }
    const { userId } = req.params;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        messagge: "Invalid customer id",
        variant: "error",
      });
    }
    const cust = await Customer.findOne({
      _id: userId,
      isAccountDeleted: { $ne: true },
    })
      .select("_id")
      .lean();
    if (!cust) {
      return res.status(400).json({
        messagge: "Order history is only available for storefront customers",
        variant: "error",
      });
    }
    const idList = [new mongoose.Types.ObjectId(String(userId))];

    const orders = await Orders.find({ customer: { $in: idList } })
      .sort({ createdAt: -1 })
      .populate("orderStatus")
      .populate({
        path: "products",
        populate: [
          { path: "product", select: "productName" },
          { path: "variant", select: "productCode" },
        ],
      })
      .lean();

    const rows = orders.map((order) => {
      const status = order.isCancelled
        ? "Cancelled"
        : order.orderStatus?.title || "-";
      const itemName =
        order.products?.length > 0
          ? order.products
              .map((p) => {
                const name =
                  p.product?.productName || p.variant?.productCode || "Item";
                return `${name} × ${p.qty || 1}`;
              })
              .join(", ")
          : "-";
      return {
        _id: order._id,
        orderNumber: order.orderNumber,
        createdAt: order.createdAt,
        itemName,
        payableAmount: order.payableAmount,
        status,
      };
    });

    return res.json(rows);
  } catch (err) {
    return res.status(500).json({
      messagge: "Error: " + err,
      variant: "error",
    });
  }
};

// fetch data by id
exports.getById = (req, res) => {
    const readAccess = resolveReadOneAccess(req.user, roleTitle);
    if (!readAccess.allowed) {
      return forbidden403(res);
    }
    const baseQuery =
      readAccess.scope === "own"
        ? { _id: req.params.id, "created_user.id": `${req.user._id}` }
        : { _id: req.params.id };
    const q =
      readAccess.scope === "own"
        ? Orders.findOne(baseQuery)
        : Orders.findById(req.params.id);

    return q
      .populate("orderStatus")
      .populate({
        path: "address",
        populate: ["state"],
      })
      .populate("payment")
      .populate("refunds")
      .populate({
        path: "products",
        populate: [
          { path: "product", populate: ["allImages"] },
          "variant",
          { path: "orderReturn", populate: ["returnStatus"] },
        ],
      })
      .then(async (data) => {
        if (!data) return forbidden403(res);
        const plain = data.toObject ? data.toObject() : data;
        if (Array.isArray(plain.products) && plain.products.length) {
          plain.products = await enrichOrderProductLines(plain.products);
        }
        return res.json(plain);
      })
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  }

// fetch shipment rates
exports.fetchShipmentRate = async (req, res) =>{
  try{
    var orderId = req.params.id;
    var {
      length,
      width,
      height,
      weight
    } = req.body;

    if(!length || !width || !height || !weight){
      //please enter valid details
      return res.json({
        messagge: "Error: Please Enter Valid Details",
        variant: "error",
      })
    }
    var orderDetails = await Orders.findOne({
                        _id: orderId
                      })
                      .populate({
                        path: "address",
                        populate: ["state"]
                      })
                      .populate("orderStatus")
    if(!orderDetails){
      //order not found
      return res.json({
        messagge: "Error: Order Details not found",
        variant: "error",
      })
    }
    var shippingAddress = orderDetails.address?.find((address)=>address.type=="shipping");
    if(!shippingAddress){
      //shipping address not found
      return res.json({
        messagge: "Error: Invalid Shipping Address",
        variant: "error",
      })
    }
    var getRatesData = {
      "to_pincode"  : shippingAddress.pinCode,
      "shipping_length_cms"  : length,
      "shipping_width_cms"  : width,
      "shipping_height_cms"  : height,
      "shipping_weight_kg" : weight,
      "order_type" : "forward",
      "payment_method" : orderDetails.paymentType=="cash"?"cod":"prepaid",
      "product_mrp" : orderDetails.finalPrice,
    }
    var orderShippingDetails = await IthinkLogistics.getOrderShipping(getRatesData);
    if(!orderShippingDetails){
      //shipping details not found
      return res.json({
        messagge: "Error: Shipping Details not found",
        variant: "error",
      })
    }
    if(orderShippingDetails.status=="success"){
      return res.json(orderShippingDetails);
    }
    else{
      return res.json({
        messagge: "Error: "+ orderShippingDetails.html_message,
        variant: "error",
      })
    }
  }
  catch(error){
    return res.json({
      messagge: "Error: "+ error.message,
      variant: "error",
    })
  }
}
// createShipmentOrder
exports.createShipmentOrder = async (req, res) =>{
  try{
    var orderId = req.params.id;
    var {
      length,
      width,
      height,
      weight,
      eway_bill,
      shipment,
      directShipment
    } = req.body;

    if((!length || !width || !height || !weight) && !directShipment){
      //please enter valid details
      return res.json({
        messagge: "Error: Please Enter Valid Details",
        variant: "error",
      })
    }
    var orderDetails = await Orders.findOne({
                        _id: orderId
                      })
                      .populate({
                        path: "address",
                        populate: ["state"]
                      })
                      .populate("payment")
                      .populate({
                        path: "products",
                        populate: ["product"]
                      })
                      .populate("orderStatus")
    if(!orderDetails){
      //order not found
      return res.json({
        messagge: "Error: Order Details not found",
        variant: "error",
      })
    }
    if (!orderDetails.isShipped && orderDetails.orderStatus?.type === "confirmed") {
      try {
        const u = await Customer.findOne({ _id: orderDetails.customer });
        if (u) {
          await notifyCustomerCommunication(u, {
            type: "order_processing",
            title: "Order processing",
            body: `We are processing your order #${orderDetails.orderNumber}.`,
            data: {
              orderId: String(orderDetails._id),
              orderNumber: orderDetails.orderNumber,
            },
            emailTemplate: "orderProcessing",
            emailDataExtra: {
              orderId: orderDetails.orderNumber,
              orderDate: moment(orderDetails.createdAt).format("DD MMMM YYYY | hh:mm A"),
              orderTotal: orderDetails.finalPrice,
            },
          });
        }
      } catch (e) {
        console.log("order processing notify failed:", e?.message || e);
      }
    }
    let orderShippingDetails;
    if(!directShipment){
      var shippingAddress = orderDetails.address?.find((address)=>address.type=="shipping");
      if(!shippingAddress){
        //shipping address not found
        return res.json({
          messagge: "Error: Invalid Shipping Address",
          variant: "error",
        })
      }
      var shipmentShippingAddress = {
        "name":`${shippingAddress.firstName} ${shippingAddress.lastName}`, 
        "add":shippingAddress.address,  
        "add2":"",
        "add3":"",
        "pin":shippingAddress.pinCode, 
        "city":shippingAddress.city, 
        "state":shippingAddress.state.name, 
        "country":shippingAddress.country, 
        "phone":shippingAddress.phoneNumber, 
        "alt_phone":"",
        "email":""
      }
      var shipmentBillingAddress = {};
      var billingAddress = orderDetails.address?.find((address)=>address.type=="billing");
      shipmentBillingAddress = {
        "billing_name":`${billingAddress.firstName} ${billingAddress.lastName}`,
        "billing_add":billingAddress.address,  
        "billing_add2":"",
        "billing_add3":"",
        "billing_pin" :billingAddress.pinCode, 
        "billing_city":billingAddress.city, 
        "billing_state":billingAddress.state.name, 
        "billing_country":billingAddress.country, 
        "billing_phone":billingAddress.phoneNumber,
        "billing_alt_phone":"", 
        "billing_email":""
      }
      
      var shipmentProducts = orderDetails.products?.map((product)=>{
        return{
          "product_name" : product.product.productName, 
          "product_quantity" : product.qty, 
          "product_price" : product.total, 
        }
      })
      var createShipmentOrderData =  {
          ... shipmentShippingAddress,
          ...shipmentBillingAddress,
          "order":orderDetails.orderNumber,
          "sub_order":"",
          "order_date":moment(orderDetails.createdAt).format("dd-mm-yyyy"), 
          "total_amount":orderDetails.payment.paymentAmount, 
          "is_billing_same_as_shipping":orderDetails.shipToDiffAddress?"yes":"no", 
          "products":shipmentProducts,
          "shipment_length" : length,   
          "shipment_width" : width,  
          "shipment_height" : height,    
          "weight" : weight,   
          "shipping_charges" : orderDetails.shippingCharge,
          "giftwrap_charges" : "0", 
          "transaction_charges" : "0",
          "total_discount" : "0",
          "first_attemp_discount" : "0",
          "cod_charges" : "0", 
          "advance_amount" : "0", 
          "cod_amount" : orderDetails.payment.paymentType=="cash"?orderDetails.payment.paymentAmount:"0", 
          "payment_mode" : orderDetails.payment.paymentType=="cash"?"cod":"prepaid", 
          "gst_number" : "", 
          "eway_bill_number" : "",   
          "reseller_name" : "", 
        } 
      if(eway_bill)
        createShipmentOrderData.waybill = eway_bill;
      orderShippingDetails = await IthinkLogistics.createOrder(createShipmentOrderData, shipment);
    }
    else{
      orderShippingDetails={
        status:"success"
      }
    }
    
    if(!orderShippingDetails){
      //shipping details not found
      return res.json({
        messagge: "Error: Shipping Details not found",
        variant: "error",
      })
    }
    if(orderShippingDetails.status=="success"){
      if(!directShipment){
        var shipmentDetails = Object.values(orderShippingDetails.data).find((ship)=>ship.refnum==orderDetails.orderNumber);
        await new OrderShipment({
          order: orderDetails._id,
          parcelLength: length,
          parcelWidth: width,
          parcelHeight: height,
          parcelWeight: weight,
          waybill: shipmentDetails.waybill,
          logistic_name: shipmentDetails.logistic_name,
          remark: shipmentDetails.remark
        }).save();
        orderDetails.waybill= shipmentDetails.waybill;
        orderDetails.logistic_name= shipmentDetails.logistic_name;
      }
      
      orderDetails.isShipped = true;
      orderDetails.packedOn = new Date();
      orderDetails.directShipment = directShipment;
      
      var packedOrderStatus =
        (await OrderStatus.findOne({ type: "packed" })) ||
        (await OrderStatus.findOne({ type: "in_transit" }));
      if (!packedOrderStatus?._id) {
        return res.json({
          messagge:
            "Error: Order status 'packed' is not set up. Restart the API server to auto-seed statuses, or add 'packed' under Masters → Order Status.",
          variant: "error",
        });
      }
      orderDetails.orderStatus = packedOrderStatus._id;
      await orderDetails.save();
      var userDetails = await Customer.findOne({_id:orderDetails.customer});
      await dispacthOrderNotification(orderDetails,userDetails)
      await logActivity({
        req,
        action: "order_shipped",
        entityType: "order",
        entityId: orderId,
        description: `Created shipment for order #${orderDetails.orderNumber}`,
        metadata: { orderNumber: orderDetails.orderNumber },
      });
      return res.json(orderShippingDetails);
    }
    else{
      return res.json({
        messagge: "Error: "+ orderShippingDetails.html_message,
        variant: "error",
      })
    }
  }
  catch(error){
    return res.json({
      messagge: "Error: "+ error.message,
      variant: "error",
    })
  }
}
// updateHsn
exports.updateHsn = async (req, res) =>{
  try{
    var orderId = req.params.id;
    var orderDetails = await Orders.findOne({
                        _id: orderId
                      })
    if(!orderDetails){
      //order not found
      return res.json({
        messagge: "Error: Order Details not found",
        variant: "error",
      })
    }
    var postData = req.body;
    if(postData){
      for (const [key, value] of Object.entries(postData)) {
        await OrderProducts.updateOne({
          _id: key,
          order: orderId
        },{
          $set:{
            hsnCode: value
          }
        })
      }
    }
    await logActivity({
      req,
      action: "order_updated",
      entityType: "order",
      entityId: orderId,
      description: `Updated HSN codes for order #${orderDetails.orderNumber}`,
      metadata: { orderNumber: orderDetails.orderNumber },
    });
    return res.json({
      messagge: "HSN Updated Successfully",
      variant: "success",
    })
  }
  catch(error){
    return res.json({
      messagge: "Error: "+ error.message,
      variant: "error",
    })
  }
}

const dispacthOrderNotification = async (orderDetails, userDetails) => {
  const waybill = orderDetails.waybill || "";
  const logisticName = orderDetails.logistic_name || "";
  const trackHint = waybill ? ` Tracking (AWB): ${waybill}` : "";
  // Save notification in DB (even if fcmToken missing)
  try {
    await createCustomerNotification({
      customerId: orderDetails.customer,
      type: "order_dispatched",
      title: "Order shipped",
      body: `Your order #${orderDetails.orderNumber} has been shipped.${trackHint ? ` ${trackHint}` : ""}`,
      data: {
        orderId: String(orderDetails._id),
        orderNumber: orderDetails.orderNumber,
        waybill,
        logisticName,
      },
      channel: "system",
    });
  } catch (e) {
    console.log("notification save failed:", e?.message || e);
  }
  //send sms
  await orderDispatchedSmsAPI(userDetails.countryCode, userDetails.phone, orderDetails.orderNumber)
  //send email
  if(userDetails.emailVerified){
    const emailData = {
      name:userDetails.name,
      email:userDetails.email,
      orderId: orderDetails.orderNumber,
      orderDate: moment(orderDetails.createdAt).format("DD MMMM YYYY | hh:mm: A"),
      orderTotal: orderDetails.finalPrice,
      waybill,
      logisticName,
      to: [userDetails.email]
    };
    const emailPayload = await attachOrderProductImageForEmail(orderDetails, emailData);
    await sendEmail('orderDispatched', emailPayload);
  }

  //send whatsapp
  await orderDispatchedWhatsappAPI(userDetails.countryCode, userDetails.phone,userDetails.name, orderDetails.orderNumber);

}

// markDelivered
exports.markDelivered = async (req, res) =>{
  var orderId = req.params.id;
  var markDeliveredResponse = await markDeliveredFunctionality(orderId);
  if (markDeliveredResponse.variant === "success") {
    await logActivity({
      req,
      action: "order_delivered",
      entityType: "order",
      entityId: orderId,
      description: `Marked order #${markDeliveredResponse._activityMeta?.orderNumber || orderId} as delivered`,
      metadata: markDeliveredResponse._activityMeta || {},
    });
    delete markDeliveredResponse._activityMeta;
  }
  res.json(markDeliveredResponse)
}

const markDeliveredFunctionality = async (orderId)=>{
  try{
    var orderDetails = await Orders.findOne({
                        _id: orderId
                      })
                      .populate("orderStatus")
    if(!orderDetails){
      //order not found
      return {
        messagge: "Error: Order Details not found",
        variant: "error",
      }
    }
    var deliveredOrderStatus = await OrderStatus.findOne({type:"delivered"});
    orderDetails.orderStatus = deliveredOrderStatus;
    orderDetails.isDelivered = true;
    orderDetails.deliveredOn = new Date();
    await orderDetails.save();

    var paymentDetails = await OrderPayment.findOne({order: orderId});
    if(paymentDetails && paymentDetails.paymentType=="cash"){
      paymentDetails.isPaymentAmountPaid = true;
      paymentDetails.paymentPaidOn = new Date();
      await paymentDetails.save();
    }

    // await generateInvoice(orderDetails.orderNumber)

    var userDetails = await Customer.findOne({_id:orderDetails.customer});
    if (userDetails) {
      await deliverOrderNotification(orderDetails,userDetails)
    }
    return{
      messagge: "Order updated successfully",
      variant: "success",
      _activityMeta: {
        orderNumber: orderDetails.orderNumber,
        orderId: orderDetails._id,
      },
    };
  }
  catch(error){
    console.log(error)
    return {
      messagge: "Error: "+ error.message,
      variant: "error",
    }
  }
}

exports.getTrackableOrder = async () =>{
  var orderList = await Orders.aggregate([
      {$match:{ 
          isShipped: true, 
          isDelivered: false, 
          directShipment: false,
          $or:[
              {"lastCheckedLogisticStatus":{$exists: false}},    
              {"lastCheckedLogisticStatus":{$lte: moment().subtract(1,"hour").toDate()}},    
          ]
      }},
      {$lookup: {
        from: "orderstatus",
        localField: "orderStatus",
        foreignField: "_id",
        as: "orderStatus"
      }}, 
      {$unwind: {path:"$orderStatus"}},
      {$match:{"orderStatus.type":"packed"}},
      {$limit: 10},
      {$project:{waybill:1}}
      
  ]);
  return orderList;
}
exports.updateTrackableOrder = async (orderList, trackOrderResponse) =>{
  if(orderList?.length>0){
    for(const orderDetail of orderList){
      var orderId = orderDetail._id;
      var trackingResponse = trackOrderResponse?.[orderDetail.waybill];
      //var trackingResponse = trackOrderResponse?.["901234567109"];
      if(orderId && trackingResponse){
        const orderBefore = await Orders.findById(orderId)
          .select("current_logistics_status customer orderNumber createdAt finalPrice")
          .populate("customer")
          .lean();
        var currentStatus = trackingResponse?.current_status;

        await Orders.updateOne(
          {
            _id:orderId
          },
          {
            $set:{
              current_logistics_status: trackingResponse?.current_status,
              lastCheckedLogisticStatus: new Date(),
            }
          }
        );
        await OrderShipment.updateOne(
          {
            order:orderId
          },{
            $set:{
              cancel_status: trackingResponse?.cancel_status,
              current_status: trackingResponse?.current_status,
              current_status_code: trackingResponse?.current_status_code,
              ofd_count: trackingResponse?.ofd_count,
              expected_delivery_date: trackingResponse?.expected_delivery_date,
              promise_delivery_date: trackingResponse?.promise_delivery_date,
              current_tracking_details: trackingResponse,
              lastCheckedLogisticStatus: new Date(),
            }
          }
        )

        if (
          orderBefore?.customer &&
          isOutForDeliveryStatus(currentStatus) &&
          !isOutForDeliveryStatus(orderBefore?.current_logistics_status)
        ) {
          try {
            await notifyCustomerCommunication(orderBefore.customer, {
              type: "out_for_delivery",
              title: "Out for delivery",
              body: `Your order #${orderBefore.orderNumber} is out for delivery.${
                orderDetail.waybill ? ` AWB: ${orderDetail.waybill}` : ""
              }`,
              data: {
                orderId: String(orderId),
                orderNumber: orderBefore.orderNumber,
                waybill: orderDetail.waybill || "",
              },
              emailTemplate: "outForDelivery",
              emailDataExtra: {
                orderId: orderBefore.orderNumber,
                orderDate: moment(orderBefore.createdAt).format("DD MMMM YYYY | hh:mm A"),
                orderTotal: orderBefore.finalPrice,
                waybill: orderDetail.waybill || "",
                statusText: currentStatus || "",
              },
            });
          } catch (e) {
            console.log("out for delivery notify failed:", e?.message || e);
          }
        }

        if(currentStatus=="Delivered"){
          await markDeliveredFunctionality(orderId);
        }
      }
      else{
        await Orders.updateOne(
          {
            _id:orderId
          },
          {
            $set:{
              lastCheckedLogisticStatus: new Date(),
            }
          }
        );
      }
    }
  }
}

const deliverOrderNotification = async (orderDetails, userDetails) => {
  try {
    await createCustomerNotification({
      customerId: orderDetails.customer,
      type: "order_delivered",
      title: "Order delivered",
      body: `Your order #${orderDetails.orderNumber} has been delivered.`,
      data: { orderId: String(orderDetails._id), orderNumber: orderDetails.orderNumber },
      channel: "system",
    });
  } catch (e) {
    console.log("notification save failed:", e?.message || e);
  }
  //send sms
  await orderDeliveredSmsAPI(userDetails.countryCode, userDetails.phone, orderDetails.orderNumber)

  //send email
  if(userDetails.emailVerified){
    const emailData = {
      name:userDetails.name,
      email:userDetails.email,
      orderId: orderDetails.orderNumber,
      orderDate: moment(orderDetails.createdAt).format("DD MMMM YYYY | hh:mm: A"),
      orderTotal: orderDetails.finalPrice,
      to: [userDetails.email]
    };
    const emailPayload = await attachOrderProductImageForEmail(orderDetails, emailData);
    await sendEmail('orderDelivered', emailPayload);
  }

  //send whatsapp
  await orderDeliveredWhatsappAPI(userDetails.countryCode, userDetails.phone,userDetails.name, orderDetails.orderNumber);

}

//cancel order
const cancelOrder = async(orderId, cancelledBy, userId = null, cancelMeta = null) =>{
  try{
    var query = {
      _id: orderId
    };
    if(cancelledBy=="user"){
      query.customer = userId
    }
    var orderDetails = await Orders.findOne(query)
                              .populate("orderStatus");
    if(!orderDetails){
      //order not found
      return {
        success: false,
        message: "Error: Order Details not found"
      }
    }
    if(cancelledBy=="user"){
      const t = String(orderDetails?.orderStatus?.type || "").toLowerCase();
      if (orderDetails.isDelivered || orderDetails.isCancelled || ["delivered", "cancelled", "returned"].includes(t)) {
        return {
          message: "You are not allowed to cancel this order",
          success: false
        }
      }
    }
    else{
      if(["delivered", "cancelled", "returned"].includes(orderDetails.orderStatus.type)){
        //not allowed
        return {
          message: "You are not allowed to cancel this order",
          success: false
        }
      }
    }
    
    //cancel shipment
    if(orderDetails.isShipped==true && orderDetails.waybill){
      var cancelShipmentDetails = await IthinkLogistics.cancelOrder(orderDetails.waybill);
      if(!cancelShipmentDetails || cancelShipmentDetails.status_code!=200){
        //shipping not cancelled
        return {
          message: "Order not cancelled. Please try again",
          success: false
        }
      }
    }
    var canceledOrderStatus = await OrderStatus.findOne({type:"cancelled"});
    orderDetails.orderStatus = canceledOrderStatus;
    orderDetails.isCancelled = true;
    orderDetails.cancelledOn = new Date();
    orderDetails.cancelledBy = cancelledBy;
    if (cancelMeta?.cancelReason) {
      orderDetails.cancelReason = String(cancelMeta.cancelReason).trim();
      orderDetails.cancelDescription = String(cancelMeta.cancelDescription || "").trim();
    }
    await orderDetails.save();
    var userDetails = await Customer.findOne({_id:orderDetails.customer});
    await cancelOrderNotification(orderDetails,userDetails);
    return{
      success: true,
      message: "Order updated successfully"
    }
  }
  catch(error){
    return{
      success: false,
      message: error.message
    }
  }
}

function getOrderPaidAmounts(payment) {
  if (!payment) {
    return { wallet: 0, gateway: 0, total: 0, isCod: true };
  }
  const wallet =
    Number(payment.walletAmount) > 0 ? Number(payment.walletAmount) : 0;
  const gateway =
    Number(payment.paymentAmount) > 0 && payment.isPaymentAmountPaid === true
      ? Number(payment.paymentAmount)
      : 0;
  return {
    wallet,
    gateway,
    total: wallet + gateway,
    isCod: payment.paymentType === "cash",
  };
}

function isSuccessfulRefund(refundRow) {
  if (!refundRow) return false;
  if (refundRow.isRefundAmountPaid === true) return true;
  const status = String(refundRow.paymentGatewayStatus || "").toLowerCase();
  return status === "processed" || status === "pending" || status === "success";
}

function sumSuccessfulRefunds(refunds) {
  let refundedTotal = 0;
  let refundedWallet = 0;
  let refundedOther = 0;
  for (const row of refunds || []) {
    if (!isSuccessfulRefund(row)) continue;
    refundedTotal += Number(row.totalRefundAmount) || 0;
    refundedWallet += Number(row.refundWalletAmount) || 0;
    refundedOther += Number(row.refundAmount) || 0;
  }
  return { refundedTotal, refundedWallet, refundedOther };
}

function resolveRazorpayPaymentId(paymentDetails) {
  const candidates = [
    paymentDetails?.gatewayTransactionId,
    paymentDetails?.paymentGatewayResponse?.razorpay_payment_id,
    paymentDetails?.paymentGatewayResponse?.payload?.payment?.entity?.id,
  ];
  for (const raw of candidates) {
    const id = String(raw || "").trim();
    if (id.startsWith("pay_")) return id;
  }
  return null;
}

async function cleanupFailedRefundRecords(orderId, userId = null) {
  const failedRows = await OrderRefund.find({
    order: orderId,
    isRefundAmountPaid: { $ne: true },
    $or: [
      { paymentGatewayStatus: "failed" },
      {
        refundType: "gateway",
        refundAmount: { $gt: 0 },
        isRefundAmountPaid: { $ne: true },
      },
    ],
  });

  for (const row of failedRows) {
    if (Number(row.refundWalletAmount) > 0 && userId) {
      try {
        const debitType = await WalletTransactionType.findOne({ type: "orderdebit" });
        if (debitType) {
          await WalletTransactions.debitAmount(
            userId,
            Number(row.refundWalletAmount),
            debitType
          );
        }
      } catch (e) {
        console.log("failed refund wallet rollback skipped:", e?.message || e);
      }
    }
    await OrderRefund.deleteOne({ _id: row._id });
  }
}

async function getOrderRefundSummary(orderId) {
  const payment = await OrderPayment.findOne({ order: orderId });
  const paid = getOrderPaidAmounts(payment);
  const refunds = await OrderRefund.find({ order: orderId });
  const { refundedTotal } = sumSuccessfulRefunds(refunds);
  const remainingAmount = Math.max(0, paid.total - refundedTotal);
  return {
    paidAmount: paid.total,
    refundedAmount: refundedTotal,
    remainingAmount,
    isFullyRefunded: remainingAmount <= 0 && refundedTotal > 0,
    isCod: paid.isCod,
    hasPaidOnline: !paid.isCod && paid.total > 0,
  };
}

const refundOrderPaymentNew = async (orderId, returnId=null, userId, refundAmount=null, refundTo = null ) =>{
  await cleanupFailedRefundRecords(orderId, userId);
  var paymentDetails = await OrderPayment.findOne({order: orderId});
  if(paymentDetails){
    var totalPayableAmount = paymentDetails.totalAmount;
    var totalPaidWalletAmount = paymentDetails?.walletAmount>0?paymentDetails.walletAmount:0;
    var totalPaidOtherAmount = (paymentDetails?.paymentAmount>0 && paymentDetails.isPaymentAmountPaid==true)?
                                paymentDetails.paymentAmount:
                                0;
    var totalPaidAmount = totalPaidWalletAmount+totalPaidOtherAmount;
    var paymentMode = paymentDetails.paymentType; 

    var previousRefunds = await OrderRefund.find({order: orderId});
    const previousSums = sumSuccessfulRefunds(previousRefunds);
    var previousRefundedTotalAmount = previousSums.refundedTotal;
    var previousRefundedWalletAmount = previousSums.refundedWallet;
    var previousRefundedOtherAmount = previousSums.refundedOther;

    var remainingTotalAmount = totalPaidAmount - previousRefundedTotalAmount;
    var remainingWalletAmount = totalPaidWalletAmount - previousRefundedWalletAmount;
    var remainingOtherAmount = totalPaidOtherAmount - previousRefundedOtherAmount;

    var refundableTotalAmount = 0;
    var refundableWalletAmount = 0;
    var refundableOtherAmount = 0;
    let refundType;
    if(refundAmount==null){
      //cancel order
      refundableTotalAmount = remainingTotalAmount;
      refundableWalletAmount = totalPaidWalletAmount - previousRefundedWalletAmount;
      if (paymentMode == "gateway" && refundTo === "wallet") {
        refundableWalletAmount += totalPaidOtherAmount - previousRefundedOtherAmount;
        refundableOtherAmount = 0;
        refundType = "wallet";
      } else if(paymentMode == "gateway"){
        refundableOtherAmount = totalPaidOtherAmount - previousRefundedOtherAmount;
        refundType = "gateway";
      }
      else{
        refundableWalletAmount += totalPaidOtherAmount - previousRefundedOtherAmount;
        refundType = "wallet";
      }
    }
    else{
      //return order
      if(refundAmount<=remainingTotalAmount){
        refundableTotalAmount = refundAmount;
        if(remainingWalletAmount>0){
          refundableWalletAmount = remainingWalletAmount>refundAmount?refundAmount:remainingWalletAmount;
        }
        refundableOtherAmount = refundableTotalAmount - refundableWalletAmount;
        if(paymentMode == "gateway"){
          refundType="gateway";
        }
        else{
          refundType = refundTo?refundTo:"wallet";
          if(refundType=="wallet"){
            refundableWalletAmount += refundableOtherAmount;
            refundableOtherAmount = 0; 
          }
        }
      }
    }
    
    var refundOrderDetails = await new OrderRefund({
      order: orderId,
      totalRefundAmount: refundableTotalAmount,
      refundWalletAmount: refundableWalletAmount,
      refundType: refundType,
      refundAmount: refundableOtherAmount,
    });
    if(returnId){
      refundOrderDetails.return = returnId;
    }

    if(refundableWalletAmount > 0){
      var transactionType = await WalletTransactionType.findOne({type:"ordercredit"});
      var walletTransaction = await WalletTransactions.creditAmount(userId, refundableWalletAmount, transactionType);
      if(walletTransaction){
        refundOrderDetails.refundWalletTransaction = walletTransaction
      }
    }
    await refundOrderDetails.save();
    if(refundType == "gateway"){
      const initialPaymentId = resolveRazorpayPaymentId(paymentDetails);
      if (!initialPaymentId) {
        refundOrderDetails.paymentGatewayStatus = "failed";
        refundOrderDetails.paymentGatewayResponse = {
          message: "Missing Razorpay payment id (pay_…) for refund",
        };
        await logPaymentEvent({
          gateway: "razorpay",
          direction: "internal",
          action: "refund_payment",
          status: "failed",
          orderId,
          customerId: userId,
          error: { message: "missing_gateway_payment_id" },
        });
      } else {
        if (paymentDetails.gatewayTransactionId !== initialPaymentId) {
          paymentDetails.gatewayTransactionId = initialPaymentId;
          await paymentDetails.save();
        }

        const orderDoc = await Orders.findById(orderId).select("orderNumber").lean();
        const refundReceiptSeed = orderDoc?.orderNumber || String(orderId);
        const gatewayRefundAmount =
          refundAmount == null ? null : refundableOtherAmount;

        const razorpayRefund = await RazorpayController.refundPayment(
          initialPaymentId,
          gatewayRefundAmount,
          refundReceiptSeed
        );
        if (razorpayRefund && !razorpayRefund.error) {
          if (Number(razorpayRefund.refundedPaise) > 0) {
            const actualGatewayRupees = Number(razorpayRefund.refundedPaise) / 100;
            refundOrderDetails.refundAmount = actualGatewayRupees;
            refundOrderDetails.totalRefundAmount =
              Number(refundableWalletAmount || 0) + actualGatewayRupees;
          }
          refundOrderDetails.paymentGatewayResponse = razorpayRefund;
          refundOrderDetails.refundGatewayTransactionId = razorpayRefund.id;
          refundOrderDetails.paymentGatewayStatus = razorpayRefund.status;
          const refundStatus = String(razorpayRefund.status).toLowerCase();
          if (refundStatus === "processed" || refundStatus === "pending") {
            refundOrderDetails.isRefundAmountPaid = true;
            refundOrderDetails.refundPaidOn = new Date();
          }
          await logPaymentEvent({
            gateway: "razorpay",
            direction: "outbound",
            action: "refund_payment",
            status:
              String(razorpayRefund.status).toLowerCase() === "processed"
                ? "success"
                : "info",
            orderId,
            customerId: userId,
            gatewayPaymentId: initialPaymentId,
            response: razorpayRefund,
          });
        } else {
          const failMessage =
            razorpayRefund?.error ||
            "Razorpay refund failed";
          refundOrderDetails.paymentGatewayStatus = "failed";
          refundOrderDetails.paymentGatewayResponse = { message: failMessage };
          await logPaymentEvent({
            gateway: "razorpay",
            direction: "outbound",
            action: "refund_payment",
            status: "failed",
            orderId,
            customerId: userId,
            gatewayPaymentId: initialPaymentId,
            error: { message: failMessage },
          });
        }
      }
    }
    else{
      refundOrderDetails.isRefundAmountPaid = true;
      refundOrderDetails.refundPaidOn = new Date();
    }
    await refundOrderDetails.save();

    if (refundableTotalAmount <= 0) {
      return {
        success: false,
        message: "No refundable amount remaining",
      };
    }

    const gatewayRefundFailed =
      refundType === "gateway" &&
      refundableOtherAmount > 0 &&
      String(refundOrderDetails.paymentGatewayStatus || "").toLowerCase() === "failed";

    if (gatewayRefundFailed) {
      const failMessage =
        refundOrderDetails.paymentGatewayResponse?.message ||
        "Payment gateway refund failed. Please try again.";
      const walletCredited =
        Number(refundableWalletAmount) > 0 && refundOrderDetails.refundWalletTransaction;

      await OrderRefund.deleteOne({ _id: refundOrderDetails._id });

      if (walletCredited && userId) {
        try {
          const debitType = await WalletTransactionType.findOne({ type: "orderdebit" });
          if (debitType) {
            await WalletTransactions.debitAmount(
              userId,
              refundableWalletAmount,
              debitType
            );
          }
        } catch (e) {
          console.log("refund wallet rollback failed:", e?.message || e);
        }
      }

      return {
        success: false,
        message: failMessage,
        result: null,
      };
    }

    return {
      success: true,
      message:"Success",
      result: refundOrderDetails
    }
  }
  return {
    success: false,
    message: "Payment details not found",
  };
}

async function attachOrderRefundFlags(plain) {
  if (!plain?.isCancelled || !plain?._id) return plain;

  const customerId = plain.customer?._id || plain.customer;
  await cleanupFailedRefundRecords(plain._id, customerId);
  const summary = await getOrderRefundSummary(plain._id);

  if (summary.isFullyRefunded) {
    const latestRefund = await OrderRefund.findOne({
      order: plain._id,
      isRefundAmountPaid: true,
    }).sort({ refundPaidOn: -1, createdAt: -1 });

    plain.isRefunded = true;
    plain.refundProcessedOn =
      plain.refundProcessedOn ||
      latestRefund?.refundPaidOn ||
      latestRefund?.createdAt ||
      null;

    Orders.updateOne(
      { _id: plain._id },
      {
        $set: {
          isRefunded: true,
          refundProcessedOn: plain.refundProcessedOn || new Date(),
        },
      }
    ).catch(() => {});
  } else {
    plain.isRefunded = false;
    plain.refundProcessedOn = null;

    Orders.updateOne(
      { _id: plain._id, isRefunded: true },
      { $set: { isRefunded: false }, $unset: { refundProcessedOn: 1 } }
    ).catch(() => {});
  }

  return plain;
}

const cancelOrderNotification = async (orderDetails, userDetails) => {
  try {
    await createCustomerNotification({
      customerId: orderDetails.customer,
      type: "order_cancelled",
      title: "Order cancelled",
      body: `Your order #${orderDetails.orderNumber} has been cancelled.`,
      data: { orderId: String(orderDetails._id), orderNumber: orderDetails.orderNumber },
      channel: "system",
    });
  } catch (e) {
    console.log("notification save failed:", e?.message || e);
  }
  //send sms

  //send email
  if(userDetails.emailVerified){
    const emailData = {
      name:userDetails.name,
      email:userDetails.email,
      orderId: orderDetails.orderNumber,
      orderDate: moment(orderDetails.createdAt).format("DD MMMM YYYY | hh:mm: A"),
      orderTotal: orderDetails.finalPrice,
      to: [userDetails.email]
    };
    const emailPayload = await attachOrderProductImageForEmail(orderDetails, emailData);
    await sendEmail('orderCancelled', emailPayload);
  }

  //send whatsapp
  await orderCancelledWhatsappAPI(userDetails.countryCode, userDetails.phone,userDetails.name, orderDetails.orderNumber);

  // Admin notify (always)
  try {
    const cancelledByLabel =
      orderDetails.cancelledBy === "user"
        ? "customer"
        : orderDetails.cancelledBy === "admin"
          ? "admin"
          : String(orderDetails.cancelledBy || "");
    await notifyAdmins({
      type: "order_cancelled",
      title: "Order cancelled",
      body: `Order #${orderDetails.orderNumber} was cancelled by ${cancelledByLabel || "system"}.`,
      data: {
        orderId: String(orderDetails._id),
        orderNumber: orderDetails.orderNumber,
        cancelledBy: cancelledByLabel,
      },
      emailTemplate: "adminOrderCancelled",
      emailData: {
        orderId: orderDetails.orderNumber,
        cancelledBy: cancelledByLabel,
        customerName: userDetails.name,
        customerEmail: userDetails.email,
      },
    });
  } catch (e) {
    console.log("admin notify failed:", e?.message || e);
  }
}

const returnRequestedNotification = async (returnRequest, orderDetails, userDetails, reason = "") => {
  // Customer: DB + email + push (return requested)
  try {
    await createCustomerNotification({
      customerId: returnRequest.customer,
      type: "return_requested",
      title: "Return requested",
      body: `Your return request for order #${orderDetails.orderNumber} has been received.`,
      data: {
        orderId: String(orderDetails._id),
        orderNumber: orderDetails.orderNumber,
        returnId: String(returnRequest._id),
        returnNumber: returnRequest.returnNumber,
        reason: reason || "",
      },
      channel: "system",
    });
  } catch (e) {
    console.log("notification save failed:", e?.message || e);
  }

  if (userDetails?.emailVerified) {
    const emailData = {
      name: userDetails.name,
      email: userDetails.email,
      orderId: orderDetails.orderNumber,
      returnId: returnRequest.returnNumber || String(returnRequest._id),
      reason: reason || "",
      to: [userDetails.email],
    };
    await sendEmail("returnRequested", emailData);
  }

};

const refundInitiatedNotification = async (returnDetails, userDetails, amount) => {
  // Customer: DB + email + push (refund initiated)
  try {
    await createCustomerNotification({
      customerId: returnDetails.customer,
      type: "refund_initiated",
      title: "Refund initiated",
      body: `Your refund for return #${returnDetails.returnNumber} has been initiated.`,
      data: {
        returnId: String(returnDetails._id),
        returnNumber: returnDetails.returnNumber,
        orderNumber: returnDetails.order?.orderNumber,
        amount,
      },
      channel: "system",
    });
  } catch (e) {
    console.log("notification save failed:", e?.message || e);
  }

  if (userDetails?.emailVerified) {
    const emailData = {
      name: userDetails?.name || '',
      email: userDetails?.email,
      returnId: returnDetails?.returnNumber,
      orderId: returnDetails.order?.orderNumber,
      amount,
      to: [userDetails.email],
    };
    await sendEmail("refundInitiated", emailData);
  }
};

// cancelOrderAdmin
exports.cancelOrderAdmin = async (req, res) =>{
  var orderId = req.params.id;
  var cancelReason = String(req.body?.cancelReason ?? "").trim();
  var cancelDescription = String(req.body?.cancelDescription ?? "").trim();
  if (!cancelReason) {
    return res.json({
      messagge: "Cancellation reason is required",
      variant: "error",
    });
  }
  var cancelOrderResponse = await cancelOrder(orderId, "admin", null, {
    cancelReason,
    cancelDescription,
  });
  if (cancelOrderResponse.success) {
    const orderDetails = await Orders.findById(orderId).select("orderNumber");
    await logActivity({
      req,
      action: "order_cancelled",
      entityType: "order",
      entityId: orderId,
      description: `Cancelled order #${orderDetails?.orderNumber || orderId}`,
      metadata: { orderNumber: orderDetails?.orderNumber },
    });
  }
  return res.json({
    messagge: cancelOrderResponse.message,
    variant: cancelOrderResponse.success?"success":"error",
  })
}

// cancelOrderUser
exports.cancelOrderUser = async (req, res) =>{
  var orderId = req.params.id;
  var userId = req.user._id;
  var cancelReason = String(req.body?.cancelReason ?? "").trim();
  var cancelDescription = String(req.body?.cancelDescription ?? "").trim();
  if (!cancelReason) {
    return res.json({
      messagge: "Cancellation reason is required",
      variant: "error",
    });
  }
  var cancelOrderResponse = await cancelOrder(orderId, "user", userId, {
    cancelReason,
    cancelDescription,
  });
  return res.json({
    messagge: cancelOrderResponse.message,
    variant: cancelOrderResponse.success?"success":"error",
  })
}

const cancelOrderRefundNotification = async (orderDetails, userDetails, amount) => {
  try {
    await createCustomerNotification({
      customerId: orderDetails.customer,
      type: "refund_processed",
      title: "Refund processed",
      body: `Your refund for order #${orderDetails.orderNumber} has been processed.`,
      data: {
        orderId: String(orderDetails._id),
        orderNumber: orderDetails.orderNumber,
        amount,
      },
      channel: "system",
    });
  } catch (e) {
    console.log("notification save failed:", e?.message || e);
  }

  await refundProcessedSmsApi(userDetails.countryCode, userDetails.phone, amount);

  if (userDetails.emailVerified) {
    const emailData = {
      name: userDetails?.name || "",
      email: userDetails?.email,
      orderId: orderDetails.orderNumber,
      orderOrgId: orderDetails.orderNumber,
      orderDate: moment(orderDetails.createdAt).format("DD MMMM YYYY | hh:mm: A"),
      orderTotal: orderDetails.finalPrice,
      amount,
      to: [userDetails.email],
    };
    const emailPayload = await attachOrderProductImageForEmail(orderDetails, emailData);
    await sendEmail("refundProcessed", emailPayload);
  }

  await orderRefundWhatsappAPI(
    userDetails.countryCode,
    userDetails.phone,
    userDetails?.name,
    orderDetails.orderNumber,
    amount
  );
};

// processCancelOrderRefund — admin refunds prepaid cancelled orders (not delivered)
exports.processCancelOrderRefund = async (req, res) => {
  try {
    const orderId = req.params.id;
    const orderDetails = await Orders.findById(orderId).populate("orderStatus");

    if (!orderDetails) {
      return res.json({
        messagge: "Error: Order not found",
        variant: "error",
      });
    }
    if (!orderDetails.isCancelled) {
      return res.json({
        messagge: "Only cancelled orders can be refunded",
        variant: "error",
      });
    }
    if (orderDetails.isDelivered) {
      return res.json({
        messagge: "Delivered orders cannot be refunded via this action",
        variant: "error",
      });
    }
    if (orderDetails.isRefunded) {
      return res.json({
        messagge: "Refund already processed for this order",
        variant: "error",
      });
    }

    const payment = await OrderPayment.findOne({ order: orderId });
    if (!payment || payment.paymentType === "cash") {
      return res.json({
        messagge: "COD orders do not require an online refund",
        variant: "error",
      });
    }

    const paid = getOrderPaidAmounts(payment);
    if (paid.total <= 0) {
      return res.json({
        messagge: "No payment received to refund",
        variant: "error",
      });
    }

    const summary = await getOrderRefundSummary(orderId);
    if (summary.remainingAmount <= 0) {
      if (summary.isFullyRefunded) {
        orderDetails.isRefunded = true;
        orderDetails.refundProcessedOn = orderDetails.refundProcessedOn || new Date();
        await orderDetails.save();
      }
      return res.json({
        messagge: "Refund already processed for this order",
        variant: "error",
      });
    }

    const refundChannel =
      String(req.body?.refundChannel || "gateway").toLowerCase() === "wallet"
        ? "wallet"
        : "gateway";

    const isRefundProcessed = await refundOrderPaymentNew(
      orderId,
      null,
      orderDetails.customer,
      null,
      refundChannel
    );

    if (!isRefundProcessed || isRefundProcessed.success === false) {
      const failMsg = String(isRefundProcessed?.message || "").toLowerCase();
      if (failMsg.includes("already fully refunded")) {
        orderDetails.isRefunded = true;
        orderDetails.refundProcessedOn = orderDetails.refundProcessedOn || new Date();
        await orderDetails.save();
        return res.json({
          messagge: "Payment was already refunded on Razorpay. Order marked as refund processed.",
          variant: "success",
        });
      }
      return res.json({
        messagge:
          isRefundProcessed?.message ||
          "Payment error, please try again after some time",
        variant: "error",
      });
    }

    orderDetails.isRefunded = true;
    orderDetails.refundProcessedOn = new Date();
    await orderDetails.save();

    const userDetails = await Customer.findOne({ _id: orderDetails.customer });
    try {
      if (userDetails) {
        await cancelOrderRefundNotification(
          orderDetails,
          userDetails,
          summary.remainingAmount
        );
      }
    } catch (e) {
      console.log("cancel refund notify failed:", e?.message || e);
    }

    await logActivity({
      req,
      action: "order_refund_processed",
      entityType: "order",
      entityId: orderId,
      description: `Processed cancel refund for order #${orderDetails.orderNumber}`,
      metadata: {
        orderNumber: orderDetails.orderNumber,
        refundAmount: summary.remainingAmount,
      },
    });

    return res.json({
      messagge: "Refund processed successfully",
      variant: "success",
    });
  } catch (error) {
    return res.json({
      messagge: "Error: " + error.message,
      variant: "error",
    });
  }
};

// approveOrderAdmin
exports.approveOrderAdmin = async (req, res) =>{
  try{
    var orderId = req.params.id;
    
    var orderDetails = await Orders.findOne({
                        _id: orderId
                      })
                      .populate("orderStatus")
    if(!orderDetails){
      //order not found
      return res.json({
        messagge: "Error: Order Details not found",
        variant: "error",
      })
    }
    if(orderDetails.orderStatus.type!="pending"){
      //not allowed
      return res.json({
        messagge: "Error: You are not allowed to approve this order",
        variant: "error",
      })
    }
    // When admin confirms a pending order, fulfill inventory now.
    // This is required for "payment not completed" orders where the customer exited Razorpay.
    try{
      await fulfillOrderInventory(orderId, orderDetails.orderNumber);
    }catch(e){
      return res.json({
        messagge: String(e?.message || e || "Insufficient stock"),
        variant: "error",
      });
    }
    var confirmedOrderStatus = await OrderStatus.findOne({type:"confirmed"});
    orderDetails.orderStatus = confirmedOrderStatus;
    await orderDetails.save();
    try {
      const u = await Customer.findOne({ _id: orderDetails.customer });
      if (u) {
        await notifyCustomerCommunication(u, {
          type: "order_confirmed",
          title: "Order confirmed",
          body: `Your order #${orderDetails.orderNumber} is confirmed.`,
          data: { orderId: String(orderDetails._id), orderNumber: orderDetails.orderNumber },
          emailTemplate: "orderConfirmed",
          emailDataExtra: {
            orderId: orderDetails.orderNumber,
            orderDate: moment(orderDetails.createdAt).format("DD MMMM YYYY | hh:mm A"),
            orderTotal: orderDetails.finalPrice,
          },
        });
      }
    } catch (e) {
      console.log("order confirmed notify failed:", e?.message || e);
    }
    await logActivity({
      req,
      action: "order_confirmed",
      entityType: "order",
      entityId: orderId,
      description: `Confirmed order #${orderDetails.orderNumber}`,
      metadata: { orderNumber: orderDetails.orderNumber },
    });
    return res.json({
      messagge: " Order updated successfully",
      variant: "success",
    });
  }
  catch(error){
    return res.json({
      messagge: "Error: "+ error.message,
      variant: "error",
    })
  }
}
/* // approveOrderAdmin
exports.approveOrderAdmin = async (req, res) =>{
  try{
    var orderId = req.params.id;
    
    var orderDetails = await Orders.findOne({
                        _id: orderId
                      })
                      .populate("orderStatus")
    if(!orderDetails){
      //order not found
      return res.json({
        messagge: "Error: Order Details not found",
        variant: "error",
      })
    }
    if(orderDetails.orderStatus.type!="pending"){
      //not allowed
      return res.json({
        messagge: "Error: You are not allowed to approve this order",
        variant: "error",
      })
    }
    var confirmedOrderStatus = await OrderStatus.findOne({type:"confirmed"});
    orderDetails.orderStatus = confirmedOrderStatus;
    await orderDetails.save();
    return res.json({
      messagge: " Order updated successfully",
      variant: "success",
    });
  }
  catch(error){
    return res.json({
      messagge: "Error: "+ error.message,
      variant: "error",
    })
  }
} */
// convertToCodAdmin
exports.convertToCodAdmin = async (req, res) =>{
  try{
    var orderId = req.params.id;
    
    var orderDetails = await Orders.findOne({
                        _id: orderId
                      })
                      .populate("orderStatus")
    if(!orderDetails){
      //order not found
      return res.json({
        messagge: "Error: Order Details not found",
        variant: "error",
      })
    }
    if(orderDetails.orderStatus.type!="pending"){
      //not allowed
      return res.json({
        messagge: "Error: You are not allowed to approve this order",
        variant: "error",
      })
    }
    // Convert pending prepaid -> COD and fulfill inventory now.
    try{
      await fulfillOrderInventory(orderId, orderDetails.orderNumber);
    }catch(e){
      return res.json({
        messagge: String(e?.message || e || "Insufficient stock"),
        variant: "error",
      });
    }
    var confirmedOrderStatus = await OrderStatus.findOne({type:"confirmed"});
    orderDetails.orderStatus = confirmedOrderStatus;
    orderDetails.paymentType = "cash";
    await orderDetails.save();
    await OrderPayment.updateOne(
      { order: orderId },
      {
        $set: {
          paymentType: "cash",
          isPaymentAmountPaid: true,
          paymentPaidOn: new Date(),
          paymentGatewayStatus: "success",
        },
      }
    );
    try {
      const u = await Customer.findOne({ _id: orderDetails.customer });
      if (u) {
        await notifyCustomerCommunication(u, {
          type: "order_confirmed",
          title: "Order confirmed",
          body: `Your order #${orderDetails.orderNumber} is confirmed.`,
          data: { orderId: String(orderDetails._id), orderNumber: orderDetails.orderNumber },
          emailTemplate: "orderConfirmed",
          emailDataExtra: {
            orderId: orderDetails.orderNumber,
            orderDate: moment(orderDetails.createdAt).format("DD MMMM YYYY | hh:mm A"),
            orderTotal: orderDetails.finalPrice,
          },
        });
      }
    } catch (e) {
      console.log("order confirmed notify failed:", e?.message || e);
    }
    await logActivity({
      req,
      action: "order_cod_converted",
      entityType: "order",
      entityId: orderId,
      description: `Converted order #${orderDetails.orderNumber} to COD`,
      metadata: { orderNumber: orderDetails.orderNumber },
    });
    return res.json({
      messagge: " Order updated successfully",
      variant: "success",
    });
  }
  catch(error){
    return res.json({
      messagge: "Error: "+ error.message,
      variant: "error",
    })
  }
}
// markPaymentReceivedAdmin
exports.markPaymentReceivedAdmin = async (req, res) =>{
  try{
    var orderId = req.params.id;
    
    var orderDetails = await Orders.findOne({
                        _id: orderId
                      })
                      .populate("orderStatus")
    if(!orderDetails){
      //order not found
      return res.json({
        messagge: "Error: Order Details not found",
        variant: "error",
      })
    }
    if(orderDetails.orderStatus.type!="pending"){
      //not allowed
      return res.json({
        messagge: "Error: You are not allowed to approve this order",
        variant: "error",
      })
    }
    // Mark payment as received (admin) and fulfill inventory now.
    try{
      await fulfillOrderInventory(orderId, orderDetails.orderNumber);
    }catch(e){
      return res.json({
        messagge: String(e?.message || e || "Insufficient stock"),
        variant: "error",
      });
    }
    var confirmedOrderStatus = await OrderStatus.findOne({type:"confirmed"});
    orderDetails.orderStatus = confirmedOrderStatus;
    await orderDetails.save();
    await OrderPayment.updateOne(
      { order: orderId },
      {
        $set: {
          isPaymentAmountPaid: true,
          paymentPaidOn: new Date(),
          paymentGatewayStatus: "success",
        },
      }
    );
    try {
      const u = await Customer.findOne({ _id: orderDetails.customer });
      if (u) {
        await notifyCustomerCommunication(u, {
          type: "order_confirmed",
          title: "Order confirmed",
          body: `Your order #${orderDetails.orderNumber} is confirmed.`,
          data: { orderId: String(orderDetails._id), orderNumber: orderDetails.orderNumber },
          emailTemplate: "orderConfirmed",
          emailDataExtra: {
            orderId: orderDetails.orderNumber,
            orderDate: moment(orderDetails.createdAt).format("DD MMMM YYYY | hh:mm A"),
            orderTotal: orderDetails.finalPrice,
          },
        });
      }
    } catch (e) {
      console.log("order confirmed notify failed:", e?.message || e);
    }
    await logActivity({
      req,
      action: "order_payment_received",
      entityType: "order",
      entityId: orderId,
      description: `Marked payment received for order #${orderDetails.orderNumber}`,
      metadata: { orderNumber: orderDetails.orderNumber },
    });
    return res.json({
      messagge: " Order updated successfully",
      variant: "success",
    });
  }
  catch(error){
    return res.json({
      messagge: "Error: "+ error.message,
      variant: "error",
    })
  }
}

// fetch data by id
exports.getStatus = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/list"]) {
      Orders.find({ orderStatus: req.params.id }).populate("orderStatus")
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Orders.find({
        orderStatus: req.params.id,
        "created_user.id": `${req.user._id}`,
      }).populate("orderStatus")
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (req.user._id) {
      Orders.find({
        orderStatus: req.params.id,
        customer_id: `${req.user._id}`,
      }).populate("orderStatus")
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

// delete data by id
exports.deleteById = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "delete"]) {
      Orders.findById(req.params.id)
        .select("orderNumber")
        .then((orderBefore) =>
          Orders.findByIdAndDelete(req.params.id).then(async () => {
            await logActivity({
              req,
              action: "order_deleted",
              entityType: "order",
              entityId: req.params.id,
              description: `Deleted order #${orderBefore?.orderNumber || req.params.id}`,
              metadata: { orderNumber: orderBefore?.orderNumber },
            });
            return res.json({
              messagge: title + " Deleted",
              variant: "info",
            });
          })
        )
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Orders.findOne({
        _id: req.params.id,
        "created_user.id": `${req.user._id}`,
      })
        .select("orderNumber")
        .then((orderBefore) =>
          Orders.deleteOne({
            _id: req.params.id,
            "created_user.id": `${req.user._id}`,
          }).then(async (resdata) => {
            if (resdata.deletedCount > 0) {
              await logActivity({
                req,
                action: "order_deleted",
                entityType: "order",
                entityId: req.params.id,
                description: `Deleted order #${orderBefore?.orderNumber || req.params.id}`,
                metadata: { orderNumber: orderBefore?.orderNumber },
              });
              return res.json({
                messagge: title + " delete",
                variant: "success",
              });
            }
            return res.status(403).json({
              message: {
                messagge: "You are not authorized, go away!",
                variant: "error",
              },
            });
          })
        )
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

// update data by id
exports.update = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/id"]) {
      Orders.findByIdAndUpdate(req.params.id, req.body)
        .then(() =>
          res.json({
            messagge: title + " Update",
            variant: "success",
          })
        )
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Orders.findOneAndUpdate(
        {
          _id: req.params.id,
          "created_user.id": `${req.user._id}`,
        },
        req.body
      )
        .then((resdata) => {
          if (resdata) {
            res.json({
              messagge: title + " Update",
              variant: "success",
            });
          } else {
            res.json({
              messagge: " You are not authorized, go away!",
              variant: "error",
            });
          }
        })
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

  exports.getUserOrders = async (req, res) => {
    try {
      const user = req.user;
      const customerId = user?._id ?? user;

      const page = Math.max(1, parseInt(String(req.body?.page ?? "1"), 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(String(req.body?.limit ?? "20"), 10) || 20));
      const skip = (page - 1) * limit;

      const statusFilter = typeof req.body?.statusFilter === "string" ? req.body.statusFilter : "all";
      const searchRaw = typeof req.body?.search === "string" ? req.body.search : "";
      const q = searchRaw.trim().toLowerCase();

      const filter = { customer: customerId };

      function statusKeyFromOrder(o) {
        if (o.isCancelled) return "cancelled";
        if (o.isDelivered) return "delivered";
        const s = o.orderStatus;
        let t = "";
        if (s && typeof s === "object" && typeof s.type === "string") t = String(s.type).toLowerCase();
        else if (typeof s === "string") t = s.toLowerCase();
        if (t === "failed" || t.includes("fail")) return "failed";
        if (t === "cancelled" || t.includes("cancel")) return "cancelled";
        if (t === "delivered" || t.includes("deliver")) return "delivered";
        if (t.includes("ship") || t.includes("transit")) return "shipped";
        return "processing";
      }

      function matchesSearch(o) {
        if (!q) return true;
        const num = String(o.orderNumber ?? "").toLowerCase();
        if (num.includes(q)) return true;
        const products = o.products || [];
        for (const line of products) {
          const name = String(line?.product?.productName ?? "").toLowerCase();
          if (name.includes(q)) return true;
        }
        return false;
      }

      function matchesStatus(o) {
        if (!statusFilter || statusFilter === "all") return true;
        return statusKeyFromOrder(o) === statusFilter;
      }

      const allSlim = await Orders.find(filter)
        .sort({ createdAt: -1 })
        .select(
          "orderNumber createdAt isDelivered isCancelled isRefunded refundProcessedOn orderStatus payableAmount finalPrice price products"
        )
        .populate({ path: "orderStatus", select: "type title" })
        .populate({
          path: "products",
          select: "product inventoryBindingKey finishLabel qty",
          populate: { path: "product", select: "productName seo" },
        })
        .lean();

      const stats = {
        total: allSlim.length,
        shipped: 0,
        delivered: 0,
        processing: 0,
        failed: 0,
        cancelled: 0,
      };
      let lifetimeValue = 0;
      for (const o of allSlim) {
        stats[statusKeyFromOrder(o)] += 1;
        lifetimeValue += Number(o.payableAmount ?? o.finalPrice ?? o.price ?? 0);
      }

      const filtered = allSlim.filter((o) => matchesStatus(o) && matchesSearch(o));
      const total = filtered.length;
      const pageSlice = filtered.slice(skip, skip + limit);
      const pageIds = pageSlice.map((o) => o._id).filter(Boolean);

      let orders = [];
      if (pageIds.length) {
        const docs = await Orders.find({ _id: { $in: pageIds } })
          .populate("orderStatus")
          .populate("payment")
          .populate({
            path: "products",
            populate: [
              {
                path: "product",
                populate: ["allImages"],
              },
              "variant",
              {
                path: "orderReturn",
                populate: ["returnStatus"],
              },
            ],
          });
        const map = new Map(docs.map((d) => [String(d._id), d]));
        orders = pageIds.map((id) => map.get(String(id))).filter(Boolean);
        for (let i = 0; i < orders.length; i++) {
          const doc = orders[i];
          if (!doc?.products?.length) continue;
          const plain = doc.toObject ? doc.toObject() : doc;
          plain.products = await enrichOrderProductLines(plain.products);
          orders[i] = await attachOrderRefundFlags(plain);
        }
      }

      return res.json({
        orders,
        total,
        page,
        limit,
        stats,
        lifetimeValue,
      });
    } catch (error) {
      console.error(error);
      return res.status(400).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  };
  exports.getUserOrderDetails =async (req, res) => {
    try{
      var user = req.user;
      var myOrderDetails = await Orders.findOne({
                      customer: user,
                      orderNumber: req.params.id
                    })
                    .populate("orderStatus")
                    .populate({
                      path: "address",
                      populate: ["state"]
                    })
                    .populate("payment")
                    .populate({
                      path:"refunds",
                      populate:["return"]
                    })
                    .populate({
                      path: "products",
                      populate: [{
                        path: "product",
                        populate: ["allImages"]
                      },"variant",{
                        path:"orderReturn",
                        populate:["returnStatus"]
                      }
                    ]
                    });
      var orderDetails = JSON.parse(JSON.stringify(myOrderDetails));
      if (orderDetails) {
        await attachOrderRefundFlags(orderDetails);
      }
      if (orderDetails?.products) {
        orderDetails.products = await enrichOrderProductLines(orderDetails.products);
        for (const [key, product] of Object.entries(orderDetails.products)) {
          orderDetails.products[key].canReview = await ProductReview.canUserPostReview(
            product.product._id,
            user._id,
          );
        }
      }
      return res.json(orderDetails);
    }
    catch(error){
      console.error(error);
      return res.status(400).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

  /** Refund per line: product amount only — excludes GST. */
  function lineRefundExGst(line) {
    const total = Number(line?.total ?? 0) || 0;
    const gst = Number(line?.gst ?? 0) || 0;
    return Math.max(0, total - gst);
  }

  /**
   * Return refund total:
   * - Includes: returned product base price (per line)
   * - Excludes: GST, gift wrap, shipping
   */
  function computeReturnTotalPrice(orderDetails, retrunProductList) {
    const giftWrapCharge = Math.max(0, Number(orderDetails.giftWrapCharge ?? 0) || 0);
    const shippingCharge = Math.max(0, Number(orderDetails.shippingCharge ?? 0) || 0);

    const linesRefund = retrunProductList.reduce(
      (acc, obj) => acc + lineRefundExGst(obj),
      0,
    );

    const allLines = Array.isArray(orderDetails.products) ? orderDetails.products : [];
    const isFullOrderReturn =
      retrunProductList.length > 0 && retrunProductList.length === allLines.length;

    if (!isFullOrderReturn) {
      return Math.round(Math.max(0, linesRefund));
    }

    const orderGst = Math.max(0, Number(orderDetails.gst ?? 0) || 0);
    const maxRefundable =
      Number(orderDetails.payableAmount ?? orderDetails.finalPrice ?? 0) -
      giftWrapCharge -
      shippingCharge -
      orderGst;

    return Math.round(Math.max(0, Math.min(linesRefund, maxRefundable)));
  }

  exports.createUserReturnRequest =async (req, res) => {
    try{
      var orderId = req.params.id;
      var returnProducts = req.body.products;
      var {
        reason,
        description,
        images
      } = req.body;
      var user = req.user;
      var orderDetails = await Orders.findOne({
                      customer: user,
                      _id:orderId
                    })
                    .populate("orderStatus")
                    .populate({
                      path: "products",
                      populate: ["orderReturn"]
                    });
      //check if a valid order
      if(!orderDetails){
        return res.json({
          messagge: "Invalid Request. Please try again",
          variant: "error",
        });
      }
      const allowReturnWithoutDelivery = process.env.ALLOW_RETURN_WITHOUT_DELIVERY === "true";
      if (!allowReturnWithoutDelivery && orderDetails.isDelivered != true) {
        return res.json({
          messagge: "Order not delivered yet.",
          variant: "error",
        });
      }
      if (
        orderDetails.isDelivered == true &&
        orderDetails.deliveredOn &&
        moment().diff(moment(orderDetails.deliveredOn), "days") > 7
      ) {
        return res.json({
          messagge: "You are not allowed to return this product",
          variant: "error",
        });
      }
      //check if product already has return request
      var alreadyRaisedReturnRequest = orderDetails.products.filter((prod)=> prod.orderReturn!=null && returnProducts.includes(prod._id.toString()))
      if(alreadyRaisedReturnRequest.length>0){
        return res.json({
          messagge: "You have already raised the return request",
          variant: "error",
        });
      }
      //initiate return request
      var retrunProductList = orderDetails.products.filter((prod) =>
        returnProducts.includes(prod._id.toString()),
      );
      var totalPrice = computeReturnTotalPrice(orderDetails, retrunProductList);
      var returnStatus = await ReturnStatus.findOne({type:"pending"})
      var returnRequest = await new OrderReturn({
        order: orderDetails,
        customer: user,
        reason: reason,
        description: (description && String(description).trim()) ? String(description).trim() : (reason ? String(reason) : "Return request"),
        userImages: images,
        total_price: totalPrice,
        returnStatus: returnStatus
      }).save();
      if(returnRequest){
        await OrderProducts.updateMany({
          _id:{$in:retrunProductList.map((list)=>list._id)}
        },{
          $set:{orderReturn:returnRequest._id}
        });
      }
      // Customer notify (return requested) + Admin notify (fire and forget)
      try {
        await returnRequestedNotification(returnRequest, orderDetails, user, reason);
      } catch (e) {
        console.log("return requested notify failed:", e?.message || e);
      }

      // Admin notify: return requested (notification created even if no admin fcm token)
      // Fire and forget to not block response
      ;(async () => {
        try {
          await notifyAdmins({
            type: "return_requested",
            title: "Return requested",
            body: `Return requested for order #${orderDetails.orderNumber}.`,
            data: {
              orderId: String(orderDetails._id),
              orderNumber: orderDetails.orderNumber,
              returnId: String(returnRequest?._id || ""),
              returnNumber: returnRequest?.returnNumber || "",
            },
            emailTemplate: "adminReturnRequested",
            emailData: {
              returnId: returnRequest?.returnNumber || String(returnRequest?._id || ""),
              orderId: orderDetails.orderNumber,
              customerName: user.name,
              reason,
            },
          });
        } catch (e) {
          console.log("admin notify failed:", e?.message || e);
        }
      })();

      return res.json({
        messagge: "Return Request sent successfully",
        variant: "success",
      })
    }
    catch(error){
      console.error(error);
      return res.json({
        messagge: "You are not authorized, go away!",
        variant: "error",
      });
    }
  }

  /** List return/refund requests for the logged-in customer (user panel). */
  exports.getMyReturnRequests = async (req, res) => {
    try {
      const userId = req.user?._id ?? req.user;
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const statusBucket = String(body.statusBucket ?? "all").toLowerCase();
      const searchRaw = String(body.search ?? "").trim();
      const search = searchRaw.replace(/^#+/u, "").trim();
      let page = Number(body.page ?? 1);
      let limit = Number(body.limit ?? 20);
      if (!Number.isFinite(page) || page < 1) page = 1;
      if (!Number.isFinite(limit) || limit < 1) limit = 20;
      if (limit > 50) limit = 50;

      const statsDocs = await OrderReturn.find({ customer: userId })
        .select("isCancelled isRefunded returnStatus")
        .populate("returnStatus", "type")
        .lean();

      let statsTotal = 0;
      let statsPending = 0;
      let statsCompleted = 0;
      for (const doc of statsDocs) {
        statsTotal += 1;
        if (doc.isCancelled || String(doc.returnStatus?.type ?? "").toLowerCase() === "cancelled") continue;
        const t = String(doc.returnStatus?.type ?? "").toLowerCase();
        if (t === "pending") statsPending += 1;
        if (doc.isRefunded === true || t === "refunded") statsCompleted += 1;
      }

      const baseAnd = [{ customer: userId }];

      if (search) {
        const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(escapeRx(search), "i");
        const searchIds = new Set();
        const custReturnIds = new Set(
          (await OrderReturn.find({ customer: userId }).distinct("_id")).map(String),
        );

        const byRetNo = await OrderReturn.find({ customer: userId, returnNumber: re }).distinct("_id");
        byRetNo.forEach((id) => id && searchIds.add(String(id)));
        const orderIds = await Orders.find({ customer: userId, orderNumber: re }).distinct("_id");
        if (orderIds.length) {
          const byOrder = await OrderReturn.find({ customer: userId, order: { $in: orderIds } }).distinct("_id");
          byOrder.forEach((id) => id && searchIds.add(String(id)));
        }

        const byReason = await OrderReturn.find({ customer: userId, reason: re }).distinct("_id");
        byReason.forEach((id) => id && searchIds.add(String(id)));
        const byDesc = await OrderReturn.find({ customer: userId, description: re }).distinct("_id");
        byDesc.forEach((id) => id && searchIds.add(String(id)));

        if (mongoose.Types.ObjectId.isValid(search)) {
          const oid = new mongoose.Types.ObjectId(search);
          const fromProd = await OrderProducts.find({
            product: oid,
            orderReturn: { $ne: null },
          }).distinct("orderReturn");
          fromProd.forEach((rid) => {
            if (rid && custReturnIds.has(String(rid))) searchIds.add(String(rid));
          });
        }

        const productIdsByName = await Products.find({ productName: re }).distinct("_id");
        if (productIdsByName.length) {
          const fromName = await OrderProducts.find({
            product: { $in: productIdsByName },
            orderReturn: { $ne: null },
          }).distinct("orderReturn");
          fromName.forEach((rid) => {
            if (rid && custReturnIds.has(String(rid))) searchIds.add(String(rid));
          });
        }

        if (searchIds.size === 0) {
          return res.json({
            success: true,
            returns: [],
            total: 0,
            page,
            limit,
            stats: { total: statsTotal, pending: statsPending, completed: statsCompleted },
          });
        }
        baseAnd.push({ _id: { $in: [...searchIds].map((id) => new mongoose.Types.ObjectId(id)) } });
      }

      if (statusBucket === "cancelled") {
        const cancelledStatusIds = await ReturnStatus.find({ type: "cancelled" }).distinct("_id");
        baseAnd.push({
          $or: [
            { isCancelled: true },
            ...(cancelledStatusIds.length ? [{ returnStatus: { $in: cancelledStatusIds } }] : []),
          ],
        });
      } else if (statusBucket === "pending") {
        const pendingIds = await ReturnStatus.find({ type: "pending" }).distinct("_id");
        if (!pendingIds.length) {
          return res.json({
            success: true,
            returns: [],
            total: 0,
            page,
            limit,
            stats: { total: statsTotal, pending: statsPending, completed: statsCompleted },
          });
        }
        baseAnd.push({ returnStatus: { $in: pendingIds } });
        baseAnd.push({ isCancelled: { $ne: true } });
      } else if (statusBucket === "approved") {
        const approvedIds = await ReturnStatus.find({ type: { $in: ["confirmed", "packed", "received"] } }).distinct("_id");
        if (!approvedIds.length) {
          return res.json({
            success: true,
            returns: [],
            total: 0,
            page,
            limit,
            stats: { total: statsTotal, pending: statsPending, completed: statsCompleted },
          });
        }
        baseAnd.push({ returnStatus: { $in: approvedIds } });
        baseAnd.push({ isCancelled: { $ne: true } });
      } else if (statusBucket === "completed") {
        const refundedIds = await ReturnStatus.find({ type: "refunded" }).distinct("_id");
        const orCompleted = [{ isRefunded: true }];
        if (refundedIds.length) orCompleted.push({ returnStatus: { $in: refundedIds } });
        baseAnd.push({ $or: orCompleted });
        baseAnd.push({ isCancelled: { $ne: true } });
      }

      const query = baseAnd.length === 1 ? baseAnd[0] : { $and: baseAnd };

      const total = await OrderReturn.countDocuments(query);
      const skip = (page - 1) * limit;

      const returns = await OrderReturn.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("returnStatus")
        .populate({ path: "order", select: "orderNumber createdAt isDelivered payableAmount finalPrice price" })
        .lean();

      const ids = returns.map((r) => r?._id).filter(Boolean);
      const lines =
        ids.length > 0
          ? await OrderProducts.find({ orderReturn: { $in: ids } })
              .populate({ path: "product", select: "productName seo" })
              .select(
                "orderReturn product qty price offerPrice total inventoryBindingKey finishLabel",
              )
              .lean()
          : [];

      const linesByReturn = new Map();
      for (const line of lines) {
        const rid = String(line.orderReturn ?? "");
        if (!rid) continue;
        if (!linesByReturn.has(rid)) linesByReturn.set(rid, []);
        linesByReturn.get(rid).push(line);
      }

      const payload = [];
      for (const r of returns) {
        const rawLines = linesByReturn.get(String(r._id)) ?? [];
        const lineItems = await enrichOrderProductLines(rawLines);
        payload.push({
          ...r,
          lineItems,
        });
      }

      return res.json({
        success: true,
        returns: payload,
        total,
        page,
        limit,
        stats: { total: statsTotal, pending: statsPending, completed: statsCompleted },
      });
    } catch (error) {
      console.error("getMyReturnRequests", error);
      return res.status(500).json({
        messagge: "Failed to load return requests",
        variant: "error",
      });
    }
  };

// cancelOrderAdmin
exports.cancelReturnAdmin = async (req, res) =>{
  var orderId = req.params.id;
  
  var cancelOrderResponse = await cancelReturn(orderId,"admin");
  if (cancelOrderResponse.success) {
    const returnDetails = await OrderReturn.findById(orderId).select("returnNumber");
    await logActivity({
      req,
      action: "return_cancelled",
      entityType: "return",
      entityId: orderId,
      description: `Cancelled return #${returnDetails?.returnNumber || orderId}`,
      metadata: { returnNumber: returnDetails?.returnNumber },
    });
  }
  return res.json({
    messagge: cancelOrderResponse.message,
    variant: cancelOrderResponse.success?"success":"error",
  })
}

// cancelOrderUser
exports.cancelReturnUser = async (req, res) =>{
  var orderId = req.params.id;
  var userId = req.user._id
  var cancelOrderResponse = await cancelReturn(orderId,"user",userId);
  return res.json({
    messagge: cancelOrderResponse.message,
    variant: cancelOrderResponse.success?"success":"error",
  })
}

//cancel order
const cancelReturn = async(orderId, cancelledBy, userId = null) =>{
  try{
    var query = {
      _id: orderId
    };
    if(cancelledBy=="user"){
      query.customer = userId
    }
    var orderDetails = await OrderReturn.findOne(query)
                              .populate("returnStatus")
                              .populate("order");
    if(!orderDetails){
      //order not found
      return {
        success: false,
        message: "Error: Order Details not found"
      }
    }
    
    if(!["confirmed", "pending"].includes(orderDetails.returnStatus.type)){
      //not allowed
      return {
        message: "You are not allowed to cancel this order",
        success: false
      }
    }
    
    var canceledOrderStatus = await ReturnStatus.findOne({type:"cancelled"});
    orderDetails.returnStatus = canceledOrderStatus;
    orderDetails.isCancelled = true;
    orderDetails.cancelledOn = new Date();
    orderDetails.cancelledBy = cancelledBy;
    await orderDetails.save();
    try {
      const cust = await Customer.findOne({ _id: orderDetails.customer });
      if (cust) {
        if (cancelledBy === "admin") {
          await notifyCustomerCommunication(cust, {
            type: "return_rejected",
            title: "Return request update",
            body: `Your return request #${orderDetails.returnNumber} could not be approved.`,
            data: {
              returnId: String(orderDetails._id),
              returnNumber: orderDetails.returnNumber,
            },
            emailTemplate: "returnRejected",
            emailDataExtra: {
              returnId: orderDetails.returnNumber,
              orderNumber: orderDetails.order?.orderNumber,
            },
          });
        } else {
          await notifyCustomerCommunication(cust, {
            type: "return_cancelled",
            title: "Return cancelled",
            body: `Your return request #${orderDetails.returnNumber} was cancelled.`,
            data: {
              returnId: String(orderDetails._id),
              returnNumber: orderDetails.returnNumber,
            },
            emailTemplate: "returnRejected",
            emailDataExtra: {
              returnId: orderDetails.returnNumber,
              orderNumber: orderDetails.order?.orderNumber,
            },
          });
        }
      }
    } catch (e) {
      console.log("return cancel notify failed:", e?.message || e);
    }
    return{
      success: true,
      message: "Order updated successfully"
    }
  }
  catch(error){
    return{
      success: false,
      message: error.message
    }
  }
}



// cancelReturnAdmin
/* exports.cancelReturnAdmin = async (req, res) =>{
  try{
    var orderId = req.params.id;
    
    var orderDetails = await OrderReturn.findOne({
                        _id: orderId
                      })
                      .populate("returnStatus")
    if(!orderDetails){
      //order not found
      return res.json({
        messagge: "Error: Return Details not found",
        variant: "error",
      })
    }
    if(!["pending", "confirmed"].includes(orderDetails.returnStatus.type)){
      //not allowed
      return res.json({
        messagge: "Error: You are not allowed to cancel this request",
        variant: "error",
      })
    }
    //cancel shipment
    /* if(orderDetails.isShipped==true){
      var cancelShipmentDetails = await IthinkLogistics.cancelOrder(orderDetails.waybill);
      if(!cancelShipmentDetails || cancelShipmentDetails.status_code!=200){
        //shipping not cancelled
        return res.json({
          messagge: "Error: Order not cancelled. Please try again",
          variant: "error",
        })
      }
    } 
    var canceledOrderStatus = await ReturnStatus.findOne({type:"cancelled"});
    orderDetails.returnStatus = canceledOrderStatus;
    orderDetails.isCancelled = true;
    orderDetails.cancelledOn = new Date();
    orderDetails.cancelledBy = "admin";
    await orderDetails.save();
    
    return res.json({
      messagge: " Order updated successfully",
      variant: "success",
    });
  }
  catch(error){
    return res.json({
      messagge: "Error: "+ error.message,
      variant: "error",
    })
  }
} */

// approveOrderAdmin
exports.approveReturnAdmin = async (req, res) =>{
  try{
    var returnId = req.params.id;
    
    var returnDetails = await OrderReturn.findOne({
                        _id: returnId
                      })
                      .populate("returnStatus")
                      .populate("order")
                      .populate({
                        path: "address",
                        populate: ["state"]
                      })
                      .populate("shipment")
                      .populate({
                        path: "products",
                        populate: ["product"]
                      })
    if(!returnDetails){
      //order not found
      return res.json({
        messagge: "Error: Return Details not found",
        variant: "error",
      })
    }
    if(returnDetails.returnStatus.type!="pending"){
      //not allowed
      return res.json({
        messagge: "Error: You are not allowed to approve this order",
        variant: "error",
      })
    }

    var directShipment = returnDetails.order.directShipment;
    let orderShippingDetails;
    if(!directShipment){
      //create shipment order
      var shippingAddress = returnDetails.address?.find((address)=>address.type=="shipping");
      if(!shippingAddress){
        //shipping address not found
        return res.json({
          messagge: "Error: Invalid Shipping Address",
          variant: "error",
        })
      }
      var shipmentShippingAddress = {
        "name":`${shippingAddress.firstName} ${shippingAddress.lastName}`, 
        "add":shippingAddress.address,  
        "add2":"",
        "add3":"",
        "pin":shippingAddress.pinCode, 
        "city":shippingAddress.city, 
        "state":shippingAddress.state.name, 
        "country":shippingAddress.country, 
        "phone":shippingAddress.phoneNumber, 
        "alt_phone":"",
        "email":""
      }
      var shipmentBillingAddress = {};
      var billingAddress = returnDetails.address?.find((address)=>address.type=="billing");
      shipmentBillingAddress = {
        "billing_name":`${billingAddress.firstName} ${billingAddress.lastName}`,
        "billing_add":billingAddress.address,  
        "billing_add2":"",
        "billing_add3":"",
        "billing_pin" :billingAddress.pinCode, 
        "billing_city":billingAddress.city, 
        "billing_state":billingAddress.state.name, 
        "billing_country":billingAddress.country, 
        "billing_phone":billingAddress.phoneNumber,
        "billing_alt_phone":"", 
        "billing_email":""
      }
      
      var shipmentProducts = returnDetails.products?.map((product)=>{
        return{
          "product_name" : product.product.productName, 
          "product_quantity" : product.qty, 
          "product_price" : product.total, 
        }
      })
      var createShipmentOrderData =  {
          ... shipmentShippingAddress,
          ...shipmentBillingAddress,
          "order":returnDetails.returnNumber,
          "sub_order":"",
          "order_date":moment(returnDetails.createdAt).format("dd-mm-yyyy"), 
          "total_amount":returnDetails.total_price, 
          "is_billing_same_as_shipping":returnDetails.order.shipToDiffAddress?"yes":"no", 
          "products":shipmentProducts,
          "shipment_length" : returnDetails.shipment.parcelLength,   
          "shipment_width" : returnDetails.shipment.parcelWidth,  
          "shipment_height" : returnDetails.shipment.parcelHeight,    
          "weight" : returnDetails.shipment.parcelWeight,   
          "shipping_charges" : "0",
          "giftwrap_charges" : "0", 
          "transaction_charges" : "0",
          "total_discount" : "0",
          "first_attemp_discount" : "0",
          "cod_charges" : "0", 
          "advance_amount" : "0", 
          "cod_amount" : "0", 
          "payment_mode" : "prepaid", 
          "gst_number" : "", 
          "eway_bill_number" : "",   
          "reseller_name" : "", 
        } 
      orderShippingDetails = await IthinkLogistics.returnOrder(createShipmentOrderData, returnDetails.shipment.logistic_name);
      
    }
    else{
      orderShippingDetails = {
        status : "success"
      }
    }
    
    if(!orderShippingDetails){
      //shipping details not found
      return res.json({
        messagge: "Error: Shipping Details not found",
        variant: "error",
      })
    }
    if(orderShippingDetails.status=="success"){
      if(!directShipment){
        var shipmentDetails = Object.values(orderShippingDetails.data).find((ship)=>ship.refnum==returnDetails.returnNumber);
        returnDetails.waybill= shipmentDetails.waybill;
        returnDetails.logistic_name= shipmentDetails.logistic_name;
      }
      
      /* var confirmedReturnStatus = await ReturnStatus.findOne({type:"confirmed"});
      returnDetails.orderStatus = confirmedReturnStatus; */
      returnDetails.isShipped = true;
      returnDetails.packedOn = new Date();
      
      var packedOrderStatus = await ReturnStatus.findOne({type:"packed"});
      returnDetails.returnStatus = packedOrderStatus;
      await returnDetails.save();
      var userDetails = await Customer.findOne({_id:returnDetails.customer});
      await returnOrderNotification(returnDetails,userDetails)
      await logActivity({
        req,
        action: "return_approved",
        entityType: "return",
        entityId: returnId,
        description: `Approved return request #${returnDetails.returnNumber}`,
        metadata: { returnNumber: returnDetails.returnNumber },
      });
      return res.json({
        messagge: "Order updated successfully",
        variant: "success",
      });
    }
    else{
      var shipmentDetails = Object.values(orderShippingDetails?.data)?.find((ship)=>ship.refnum==returnDetails.returnNumber);
      if(shipmentDetails?.status=="error"){
        return res.json({
          messagge: "Error: "+ shipmentDetails.remark,
          variant: "error",
        })
      }
      return res.json({
        messagge: "Error: "+ orderShippingDetails.html_message,
        variant: "error",
      })
    }
    
  }
  catch(error){
    return res.json({
      messagge: "Error: "+ error.message,
      variant: "error",
    })
  }
}

const returnOrderNotification = async (orderDetails, userDetails) => {
  //var orderId = orderDetails.order.orderNumber
  var orderId = orderDetails.returnNumber;
  // Save notification in DB (even if fcmToken missing)
  try {
    await createCustomerNotification({
      customerId: orderDetails.customer,
      type: "return_approved",
      title: "Return approved",
      body: `Your return request #${orderId} has been approved.`,
      data: { returnId: String(orderDetails._id), returnNumber: orderId },
      channel: "system",
    });
  } catch (e) {
    console.log("notification save failed:", e?.message || e);
  }
  //send sms
  await returnRequestSmsApi(userDetails.countryCode, userDetails.phone, orderId)

  //send email
  if(userDetails.emailVerified){
    const emailData = {
      name:userDetails.name,
      email:userDetails.email,
      orderId: orderId,
      orderOrgId:  orderDetails.order.orderNumber,
      orderDate: moment(orderDetails.createdAt).format("DD MMMM YYYY | hh:mm: A"),
      orderTotal: orderDetails.total_price,
      to: [userDetails.email]
    };
    await sendEmail('returnRequestApproved', emailData);
  }

  //send whatsapp
  await orderReturnWhatsappAPI(userDetails.countryCode, userDetails.phone,userDetails.name, orderId);

}

// returnProductRecieved
exports.returnProductRecieved = async (req, res) =>{
  try{
    var orderId = req.params.id;
    
    var orderDetails = await OrderReturn.findOne({
                        _id: orderId
                      })
                      .populate("returnStatus")
    if(!orderDetails){
      //order not found
      return res.json({
        messagge: "Error: Order Details not found",
        variant: "error",
      })
    }
    var receivedOrderStatus = await ReturnStatus.findOne({type:"received"});
    orderDetails.returnStatus = receivedOrderStatus;
    orderDetails.isReceived = true;
    orderDetails.receivedOn = new Date();
    await orderDetails.save();
    const orderProducts = await OrderProducts.find({ orderReturn: orderId });
    if (orderProducts) {
      for (const orderProduct of orderProducts) {
        await restoreStockForOrderLine({
          variantId: orderProduct.variant,
          productId: orderProduct.product,
          bindingKey: orderProduct.inventoryBindingKey || "",
          qty: orderProduct.qty,
          description: "Return - " + orderDetails.returnNumber,
          orderId,
          orderProductId: orderProduct._id,
        });
      }
    }
    await logActivity({
      req,
      action: "return_received",
      entityType: "return",
      entityId: orderId,
      description: `Marked return #${orderDetails.returnNumber} as received`,
      metadata: { returnNumber: orderDetails.returnNumber },
    });
    return res.json({
      messagge: " Order updated successfully",
      variant: "success",
    });
  }
  catch(error){
    return res.json({
      messagge: "Error: "+ error.message,
      variant: "error",
    })
  }
}

// processRefund
exports.processRefund = async (req, res) =>{
  try{
    const { refundAmount, refundType} = req.body;
    
    var returnId = req.params.id;
    if(!refundAmount){
      return res.json({
        messagge: "Please Enter a valid return amount",
        variant: "error",
      })
    }
    var returnDetails = await OrderReturn.findOne({
                        _id: returnId
                      })
                      .populate("returnStatus")
                      .populate("order")
    if(!returnDetails){
      //order not found
      return res.json({
        messagge: "Error: Return Details not found",
        variant: "error",
      })
    }
    if(refundAmount>returnDetails.total_price){
      return res.json({
        messagge: `Amount can't be greater than ₹${returnDetails.total_price}`,
        variant: "error",
      })
    }
    if(["refunded", "cancelled"].includes(returnDetails.returnStatus.type)){
      //not allowed
      return res.json({
        messagge: "Error: You are not allowed to cancel this order",
        variant: "error",
      })
    }
       
    //initiate refund
    //var isRefundProcessed = await refundOrderPayment(returnDetails.order._id,returnDetails.order.customer,"partial", refundAmount);
    var isRefundProcessed = await refundOrderPaymentNew(returnDetails.order._id,returnId,returnDetails.customer,refundAmount,refundType);    //return res.sendStatus(200); 
    if (!isRefundProcessed || isRefundProcessed.success == false) {
      return res.json({
        messagge: "Payment error, please try again after some time",
        variant: "error",
      });
    }
    else{
      var returnStatus = await ReturnStatus.findOne({type:"refunded"});
      returnDetails.returnStatus = returnStatus;
      returnDetails.isRefunded = true;
      returnDetails.refundInitiateOn = new Date();
      returnDetails.refundTransaction = isRefundProcessed.result;
      await returnDetails.save(); 
      // Credit note generation should not block refund completion.
      try {
        await generateCreditNote(returnDetails.returnNumber);
      } catch (e) {
        console.log("credit note generation failed:", e?.message || e);
        try {
          await logPaymentEvent({
            gateway: "razorpay",
            direction: "internal",
            action: "generate_credit_note",
            status: "failed",
            orderId: returnDetails?.order?._id,
            orderNumber: returnDetails?.order?.orderNumber,
            customerId: returnDetails?.customer,
            error: { message: e?.message || String(e) },
          });
        } catch (_) {}
      }
      var userDetails = await Customer.findOne({_id:returnDetails.customer});
      // Customer notify: refund initiated
      try {
        if (userDetails) {
          await refundInitiatedNotification(returnDetails, userDetails, refundAmount);
        }
      } catch (e) {
        console.log("refund initiated notify failed:", e?.message || e);
      }
      try {
        if (userDetails) {
          await refundOrderNotification(returnDetails, userDetails, refundAmount);
        }
      } catch (e) {
        console.log("refund processed notify failed:", e?.message || e);
      }
      // Admin notify: refund initiated/processed
      ;(async () => {
        try {
          await notifyAdmins({
            type: "refund_initiated",
            title: "Refund initiated",
            body: `Refund initiated for return #${returnDetails.returnNumber}.`,
            data: {
              returnId: String(returnDetails._id),
              returnNumber: returnDetails.returnNumber,
              orderId: String(returnDetails.order?._id || ""),
              orderNumber: returnDetails.order?.orderNumber,
              amount: refundAmount,
            },
            emailTemplate: "adminRefundInitiated",
            emailData: {
              returnId: returnDetails.returnNumber,
              orderId: returnDetails.order?.orderNumber,
              amount: refundAmount,
              customerName: userDetails?.name || "customer",
            },
          });
        } catch (e) {
          console.log("admin notify failed:", e?.message || e);
        }
      })();
      await logActivity({
        req,
        action: "return_refunded",
        entityType: "return",
        entityId: returnId,
        description: `Processed refund of ₹${refundAmount} for return #${returnDetails.returnNumber}`,
        metadata: {
          returnNumber: returnDetails.returnNumber,
          refundAmount,
          refundType,
        },
      });
      return res.json({
        messagge: "Refund Processed Successfully",
        variant: "success",
      });
    }
    
  }
  catch(error){
    return res.json({
      messagge: "Error: "+ error.message,
      variant: "error",
    })
  }
}

const refundOrderNotification = async (orderDetails, userDetails, amount) => {
  //var orderId = orderDetails.order.orderNumber
  var orderId = orderDetails.returnNumber;
  // Save notification in DB (even if fcmToken missing)
  try {
    await createCustomerNotification({
      customerId: orderDetails.customer,
      type: "refund_processed",
      title: "Refund processed",
      body: `Your refund for return #${orderId} has been processed.`,
      data: { returnId: String(orderDetails._id), returnNumber: orderId, amount },
      channel: "system",
    });
  } catch (e) {
    console.log("notification save failed:", e?.message || e);
  }
  //send sms
  await refundProcessedSmsApi(userDetails.countryCode, userDetails.phone, amount)

  //send email
  if(userDetails.emailVerified){
    const emailData = {
      name:userDetails?.name || '',
      email:userDetails?.email,
      orderId: orderId,
      orderOrgId:  orderDetails.order.orderNumber,
      orderDate: moment(orderDetails.createdAt).format("DD MMMM YYYY | hh:mm: A"),
      orderTotal: orderDetails.total_price,
      amount: amount,
      to: [userDetails.email]
    };
    const emailPayload = await attachOrderProductImageForEmail(orderDetails.order, emailData);
    await sendEmail('refundProcessed', emailPayload);
  }

  //send whatsapp
  await orderRefundWhatsappAPI(userDetails.countryCode, userDetails.phone,userDetails?.name, orderId, amount);

}

/**
 * @param {string} orderNumber
 * @param {{ persistInvoiceNumber?: boolean }} options — if true, marks OrderPayment.invoiceGenerated (admin PDF flow only).
 * @returns {Promise<{ templateData: object } | null>}
 */
async function buildInvoiceTemplateData(orderNumber, options = {}) {
  const persistInvoiceNumber = options.persistInvoiceNumber === true;
  var settingDetails = await Settings.findOne({}).populate("companyState");
  //var orderNumber = "1682681079781";

  var orderDetails = await Orders.findOne({
                        orderNumber: orderNumber
                      })
                      .populate({
                        path: "address",
                        populate: ["state"]
                      })
                      .populate("orderStatus")
                      .populate("payment")
                      .populate("customer")
                      .populate({
                        path: "products",
                        populate: [{
                          path:"product",
                          populate:[{
                            path:"productMetalComponents",
                            populate:["metalPurity"]
                          }]
                        },"variant"]
                      })
  if (!orderDetails) {
    console.log("generateInvoice: order not found", orderNumber);
    return;
  }
  if (!settingDetails) {
    console.log("generateInvoice: settings not found");
    return;
  }
  var customerName = orderDetails.customer?.name ?? "";
  var addresses = orderDetails.address?.map((address)=>{
    const cc = address?.countryCode ?? "";
    const ph = address?.phoneNumber ?? "";
    const mobile = cc && ph ? `${cc}-${ph}` : ph ? String(ph) : cc ? String(cc) : "";
    return{
      firstName: address.firstName,
      lastName: address.lastName,
      country: address.country,
      pinCode: address.pinCode,
      city: address.city,
      address: address.address,
      landmark: address.landmark,
      type: address.type,
      state: address.state?.name ?? "",
      stateCode: address.state?.code ?? "",
      mobile,
    }
  })
  var billingAddress = addresses?.find((address)=>address.type=="billing");
  var shippingAddress = addresses?.find((address)=>address.type=="shipping");
  
  var allProducts = (orderDetails.products || []).map((product, index)=>{
    return{
      sno:index+1,
      productName: product.product?.productName ?? "",
      productCode: product.variant?.productCode ?? "",
      hsnCode:product.hsnCode?product.hsnCode:"",
      purity:product?.product?.productMetalComponents?.[0]?.metalPurity?.name,
      qty:product.qty,
      netWeight:`${product.variant?.totalWeight ?? ""} ${product.variant?.totalWeightUnit ?? ""}`,
      preDiscountValue:`${settingDetails.price_icon} ${product.price}`,
      discount:`${settingDetails.price_icon} ${product.discount}`,
      finalPrice:`${settingDetails.price_icon} ${product.total}`,
    }
  })
  var paymentDetails = [];
  paymentDetails.push({
    name:"Products Total",
    amount:`${settingDetails.price_icon} ${orderDetails.price}`
  })
  if (orderDetails.giftWrap && Number(orderDetails.giftWrapCharge ?? 0) > 0) {
    const wrapLabel = orderDetails.giftWrapName
      ? `Gift wrap — ${orderDetails.giftWrapName}`
      : "Gift wrap";
    paymentDetails.push({
      name: wrapLabel,
      amount:`${settingDetails.price_icon} ${orderDetails.giftWrapCharge}`
    })
  }
  paymentDetails.push({
    name:"Shipping Charges",
    amount:`${settingDetails.price_icon} ${orderDetails.shippingCharge}`
  })
  if(orderDetails?.couponDiscount>0){
    paymentDetails.push({
      name:"Coupon Discount (-)",
      amount:`${settingDetails.price_icon} ${orderDetails.couponDiscount}`
    })
  }
  paymentDetails.push({
    name:"Total Price",
    amount:`${settingDetails.price_icon} ${orderDetails.finalPrice}`
  })
  if(orderDetails.walletCredits>0){
    paymentDetails.push({
      name:"Wallet Amount Used (-)",
      amount:`${settingDetails.price_icon} ${orderDetails.walletCredits}`
    })
  }
  paymentDetails.push({
    name:"Payable Amount",
    amount:`${settingDetails.price_icon} ${orderDetails.payableAmount}`
  })

  var gstDetails = [];
  var gstRate = Number(orderDetails.gstRate ?? 0);
  if (orderDetails.igst > 0) {
    gstDetails.push({
      name:`IGST @ ${gstRate.toFixed(2)}%`,
      amount:`${settingDetails.price_icon} ${orderDetails.igst}`
    })
  }
  else{
    gstDetails.push({
      name:`IGST @ 0.00%`,
      amount:`${settingDetails.price_icon} ${orderDetails.igst}`
    })
  }
  if(orderDetails.sgst>0){
    gstDetails.push({
      name:`SGST @ ${(gstRate/2).toFixed(2)}%`,
      amount:`${settingDetails.price_icon} ${orderDetails.sgst}`
    })
  }
  else{
    gstDetails.push({
      name:`SGST @ 0.00%`,
      amount:`${settingDetails.price_icon} ${orderDetails.sgst}`
    })
  }
  if(orderDetails.cgst>0){
    gstDetails.push({
      name:`CGST @ ${(gstRate/2).toFixed(2)}%`,
      amount:`${settingDetails.price_icon} ${orderDetails.cgst}`
    })
  }
  else{
    gstDetails.push({
      name:`CGST @ 0.00%`,
      amount:`${settingDetails.price_icon} ${orderDetails.cgst}`
    })
  }
  

  var allPayments = orderDetails.payment;
  var payments = [];
  var paymentCounter=1;
  if(allPayments && allPayments.walletAmount>0){
    payments.push({
      sno:paymentCounter++,
      mode:"Wallet",
      number: String(allPayments.walletTransaction ?? ""),
      date:moment(allPayments.createdAt).format("DD-MMM-YYYY"),
      customerName:customerName,
      amount:`${settingDetails.price_icon} ${allPayments.walletAmount}`,
    })
  }
  if(allPayments && allPayments.paymentAmount>0){
    payments.push({
      sno:paymentCounter++,
      mode:allPayments.paymentType=="cash"?"CASH":"Online",
      number: String(allPayments._id ?? ""),
      date:moment(allPayments.paymentPaidOn).format("DD-MMM-YYYY"),
      customerName:customerName,
      amount:`${settingDetails.price_icon} ${allPayments.paymentAmount}`,
    })
  }

  var qrLink = `${process.env.BASE_URL}orders/invoice/${orderNumber}`
  var qrCode= `data:image/png;base64, ${qr.imageSync(qrLink, { type: 'png' }).toString('base64')}`;

  const orderPlain = orderDetails.toObject ? orderDetails.toObject() : orderDetails;
  await attachOrderRefundFlags(orderPlain);

  const inferredOrderStatus = (() => {
    if (orderPlain.isCancelled && orderPlain.isRefunded) return "Refund Processed";
    if (orderPlain.isCancelled) return "Cancelled";
    if (orderPlain.isDelivered) return "Delivered";
    if (orderPlain.isShipped || (orderPlain.waybill && String(orderPlain.waybill).trim())) return "Shipped";
    const title = orderPlain?.orderStatus?.title;
    if (title && String(title).trim()) return String(title).trim();
    const type = orderPlain?.orderStatus?.type;
    if (type && String(type).trim()) return String(type).trim();
    return "Pending";
  })();

  //update invoice generated
  //var updatedPaymentDetails = await OrderPayment.findOneAndUpdate({order: orderDetails._id},{invoiceGenerated:true},{new:true});
  var updatedPaymentDetails = await OrderPayment.findOne({ order: orderDetails._id });
  var invoiceNumber;
  var invoiceNumberGeneratedOn;
  if (updatedPaymentDetails) {
    if (persistInvoiceNumber) {
      updatedPaymentDetails.invoiceGenerated = true;
      await updatedPaymentDetails.save();
    }
    invoiceNumber =
      updatedPaymentDetails.invoiceNumber || `ORD-${orderDetails.orderNumber}`;
    invoiceNumberGeneratedOn =
      updatedPaymentDetails.invoiceNumberGeneratedOn ||
      orderDetails.createdAt ||
      new Date();
  } else {
    console.warn(
      "buildInvoiceTemplateData: OrderPayment not found — using order reference",
      orderDetails._id,
    );
    invoiceNumber = `ORD-${orderDetails.orderNumber}`;
    invoiceNumberGeneratedOn = orderDetails.createdAt || new Date();
  }
  const templateData = {
      orderNumber:orderDetails.orderNumber,
      invoiceNumber:invoiceNumber,
      qrCode:qrCode,
      orderDate:moment(orderDetails.createdAt).format("DD-MMM-YYYY"),
      invoiceDate:moment(invoiceNumberGeneratedOn).format("DD-MMM-YYYY"),
      orderStatus: inferredOrderStatus,
      invoiceCompanyName:settingDetails.invoiceCompanyName,
      invoiceCompanyAddress:settingDetails.invoiceCompanyAddress,
      companyGst:settingDetails.companyGst,
      companyPan:settingDetails.panNumber,
      companyState:settingDetails.companyState?.name ?? "",
      companyStateCode:settingDetails.companyState?.code ?? "",
      companyPo:settingDetails.companyPoNo,
      billingAddress: billingAddress,
      shippingAddress:shippingAddress,
      products:allProducts,
      payments:payments,
      gstDetails: gstDetails,
      paymentDetails:paymentDetails,
      invoiceCertifyText:settingDetails.invoiceCertifyText,
      gstPayable:inWords.convert(orderDetails.gst),
      invoiceAmount:inWords.convert(orderDetails.finalPrice),
      customerName:customerName,
      invoiceBottomText:settingDetails.invoiceBottomText,
  };

  return { templateData };
}

// const generateInvoice = async (orderNumber) => {
//   const built = await buildInvoiceTemplateData(orderNumber, { persistInvoiceNumber: true });
//   if (!built) return;
//   const { templateData } = built;
//   const invoicesDir = path.join(__dirname, "..", "invoices");
//   const outputPath = path.join(invoicesDir, `${orderNumber}.pdf`);

//   try {
//     await generatePdfFromTemplate({
//       templatePath: path.join(__dirname, "..", "utils", "invoice.html"),
//       data: templateData,
//       outputPath,
//       pdfOptions: {
//         format: "A4",
//         landscape: true,
//         margin: { top: "5mm", right: "5mm", bottom: "5mm", left: "5mm" },
//       },
//     });
//   } catch (error) {
//     console.error("generateInvoice PDF failed:", error);
//     throw error;
//   }
// };

export default exports;

/** Authenticated: invoice JSON for client-side PDF (no file/DB writes). */
exports.getMyOrderInvoiceData = async (req, res) => {
  try {
    const orderNumber = String(req.params.id ?? "").trim();
    if (!orderNumber) {
      return res.status(400).json({ message: "Order number is required." });
    }
    const userId = req.user?._id ?? req.user;
    const order = await Orders.findOne({ orderNumber }).select("customer").lean();
    if (!order) {
      return res.status(404).json({ message: "Order not found." });
    }
    if (String(order.customer) !== String(userId)) {
      return res.status(403).json({ message: "You are not allowed to view this invoice." });
    }
    const built = await buildInvoiceTemplateData(orderNumber, { persistInvoiceNumber: false });
    if (!built) {
      return res.status(404).json({ message: "Invoice data could not be built for this order." });
    }
    return res.json({ invoice: built.templateData });
  } catch (err) {
    console.error("getMyOrderInvoiceData", err);
    return res.status(500).json({ message: "Could not load invoice data." });
  }
};

/** Legacy: serve PDF only if it already exists on disk (e.g. admin-generated). */
exports.downloadInvoice = async (req, res) => {
  try {
    const orderNumber = String(req.params.id ?? "").trim();
    if (!orderNumber) {
      return res.status(400).json({ message: "Order number is required." });
    }

    const pdfPath = path.join(__dirname, "..", "invoices", `${orderNumber}.pdf`);

    if (!fs.existsSync(pdfPath)) {
      return res.status(404).json({ message: "Invoice file not found." });
    }

    const data = fs.readFileSync(pdfPath);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="invoice-${orderNumber}.pdf"`,
    );
    return res.send(data);
  } catch (err) {
    console.error("downloadInvoice", err);
    return res.status(404).json({ message: "Invoice not available." });
  }
};
exports.downloadCreditNote = async(req,res)=>{
  try{
    var orderNumber = req.params.id;
    var data =fs.readFileSync(path.join(__dirname, "..", "creditNotes", `${orderNumber}.pdf`));
    res.contentType("application/pdf");
    res.send(data);
  }
  catch(err){
    res.sendStatus(404)
  }
  
}

const generateCreditNote = async(returnNumber)=>{
  const settingDetails = await Settings.findOne({}).populate("companyState");
  
  const returnDetails = await OrderReturn.findOne({
                        returnNumber: returnNumber
                      })
                      .populate({
                        path: "address",
                        populate: ["state"]
                      })
                      .populate("refund")
                      .populate("customer")
                      .populate({
                        path: "order",
                        populate: ["payment"]
                      })
                      .populate({
                        path: "products",
                        populate: [{
                          path:"product",
                          populate:[{
                            path:"productMetalComponents",
                            populate:["metalPurity"]
                          }]
                        },"variant"]
                      })
  if (!returnDetails) {
    throw new Error("Return details not found for credit note");
  }
  if (!settingDetails) {
    throw new Error("Settings not found for credit note");
  }
  
  const customerName = returnDetails?.customer?.name || "customer";
  const addresses = (Array.isArray(returnDetails.address) ? returnDetails.address : []).map((address)=>({
    firstName: address?.firstName || "",
    lastName: address?.lastName || "",
    country: address?.country || "",
    pinCode: address?.pinCode || "",
    city: address?.city || "",
    address: address?.address || "",
    landmark: address?.landmark || "",
    type: address?.type || "",
    state: address?.state?.name || "",
    stateCode: address?.state?.code || "",
    mobile: `${address?.countryCode || ""}-${address?.phoneNumber || ""}`,
  }));
  const billingAddress = addresses.find((a)=>a.type=="billing") || null;
  const shippingAddress = addresses.find((a)=>a.type=="shipping") || billingAddress || null;
  
  const allProducts = (Array.isArray(returnDetails.products) ? returnDetails.products : []).map((product, index)=>({
    sno:index+1,
    productName:product?.product?.productName || "",
    productCode:product?.variant?.productCode || "",
    hsnCode:product?.hsnCode?product.hsnCode:"",
    purity:product?.product?.productMetalComponents?.[0]?.metalPurity?.name || "",
    qty:product?.qty ?? 0,
    netWeight:`${product?.variant?.totalWeight ?? ""} ${product?.variant?.totalWeightUnit ?? ""}`.trim(),
    finalPrice:`${settingDetails.price_icon} ${product?.total ?? 0}`,
  }))
  const paymentDetails = [];
  const allPayments = returnDetails.refund;
  const refundedAmount = Number(allPayments?.totalRefundAmount ?? 0) || 0;
  const refundableAmount = Number(returnDetails.total_price ?? 0) || 0;
  const differenceAdjusted = refundableAmount - refundedAmount;
  paymentDetails.push({
    name:"Product Total",
    amount:`${settingDetails.price_icon} ${refundableAmount}`
  })
  if(differenceAdjusted>0){
    paymentDetails.push({
      name:"Deducted Amount",
      amount:`${settingDetails.price_icon} ${differenceAdjusted}`
    })
  }
  paymentDetails.push({
    name:"Refunded Amount",
    amount:`${settingDetails.price_icon} ${refundedAmount}`
  })

  const gstDetails = [];
  const gstRate = Number(settingDetails?.gst ?? 0) || 0;
  const companyStateCode = settingDetails?.companyState?.code || "";
  const gstAmountNum = (refundedAmount * gstRate) / 100;
  const gstAmount = (Number.isFinite(gstAmountNum) ? gstAmountNum : 0).toFixed(2);
  const priceWithoutGst = (refundedAmount - Number(gstAmount)).toFixed(2);
  const shippingStateCode = shippingAddress?.stateCode || "";
  if(companyStateCode == shippingStateCode){
    var igst = gstAmount;
    var cgst = 0;
    var sgst = 0;
  }
  else{
    var igst = 0;
    var cgst = (gstAmount/2).toFixed(2);
    var sgst = (gstAmount/2).toFixed(2);
  }

  if(igst>0){
    gstDetails.push({
      name:`IGST @ ${gstRate.toFixed(2)}%`,
      amount:`${settingDetails.price_icon} ${igst}`
    })
  }
  else{
    gstDetails.push({
      name:`IGST @ 0.00%`,
      amount:`${settingDetails.price_icon} ${igst}`
    })
  }
  if(sgst>0){
    gstDetails.push({
      name:`SGST @ ${(gstRate/2).toFixed(2)}%`,
      amount:`${settingDetails.price_icon} ${sgst}`
    })
  }
  else{
    gstDetails.push({
      name:`SGST @ 0.00%`,
      amount:`${settingDetails.price_icon} ${sgst}`
    })
  }
  if(cgst>0){
    gstDetails.push({
      name:`CGST @ ${(gstRate/2).toFixed(2)}%`,
      amount:`${settingDetails.price_icon} ${cgst}`
    })
  }
  else{
    gstDetails.push({
      name:`CGST @ 0.00%`,
      amount:`${settingDetails.price_icon} ${cgst}`
    })
  }
  

  
  const payments = [];
  let paymentCounter=1;
  if(Number(allPayments?.refundWalletAmount ?? 0) > 0){
    payments.push({
      sno:paymentCounter++,
      mode:"Wallet",
      number:allPayments.refundWalletTransaction,
      date:moment(allPayments.createdAt).format("DD-MMM-YYYY"),
      customerName:customerName,
      amount:`${settingDetails.price_icon} ${allPayments.refundWalletAmount}`,
    })
  }
  if(allPayments && Number(allPayments.refundAmount ?? 0) > 0){
    payments.push({
      sno:paymentCounter++,
      mode:allPayments.refundType=="bank"?"BANK":(allPayments.refundType=="gateway"?"Online":"Wallet"),
      number:allPayments._id,
      date:moment(allPayments.refundPaidOn).format("DD-MMM-YYYY"),
      customerName:customerName,
      amount:`${settingDetails.price_icon} ${allPayments.refundAmount}`,
    })
  }

  var qrLink = `${process.env.BASE_URL}orders/creditNote/${returnNumber}`
  var qrCode= `data:image/png;base64, ${qr.imageSync(qrLink, { type: 'png' }).toString('base64')}`;

  //update invoice generated
  //var updatedRefundDetails = await OrderRefund.findOneAndUpdate({return: returnDetails._id},{creditNoteGenerated:true},{new:true});
  const updatedRefundDetails = await OrderRefund.findOne({return: returnDetails._id});
  if (updatedRefundDetails) {
    updatedRefundDetails.creditNoteGenerated = true;
    await updatedRefundDetails.save();
  }
  const creditNoteNumber = updatedRefundDetails?.creditNoteNumber;
  const creditNoteNumberGeneratedOn = updatedRefundDetails?.creditNoteNumberGeneratedOn;
  const orderDetails = returnDetails.order;
  const invoiceNumber = orderDetails?.payment?.invoiceNumber;
  const invoiceNumberGeneratedOn = orderDetails?.payment?.invoiceNumberGeneratedOn;
  
  const templateData = {
      orderNumber:orderDetails.orderNumber,
      returnNumber:returnDetails.returnNumber,
      creditNoteNumber:creditNoteNumber,
      invoiceNumber:invoiceNumber,
      invoiceDate: invoiceNumberGeneratedOn ? moment(invoiceNumberGeneratedOn).format("DD-MMM-YYYY") : "",
      qrCode:qrCode,
      orderDate:moment(orderDetails.createdAt).format("DD-MMM-YYYY"),
      returnDate:moment(returnDetails.createdAt).format("DD-MMM-YYYY"),
      creditNoteDate: creditNoteNumberGeneratedOn ? moment(creditNoteNumberGeneratedOn).format("DD-MMM-YYYY") : "",
      invoiceCompanyName:settingDetails.invoiceCompanyName,
      invoiceCompanyAddress:settingDetails.invoiceCompanyAddress,
      companyGst:settingDetails.companyGst,
      companyPan:settingDetails.panNumber,
      companyState:settingDetails?.companyState?.name || "",
      companyStateCode:settingDetails?.companyState?.code || "",
      companyPo:settingDetails.companyPoNo,
      billingAddress: billingAddress,
      shippingAddress:shippingAddress,
      products:allProducts,
      payments:payments,
      gstDetails: gstDetails,
      paymentDetails:paymentDetails,
      invoiceCertifyText:settingDetails.invoiceCertifyText,
      gstPayable:inWords.convert(gstAmount),
      invoiceAmount:inWords.convert(refundedAmount),
      customerName:customerName,
      invoiceBottomText:settingDetails.invoiceBottomText,
  };

  const creditNotesDir = path.join(__dirname, "..", "creditNotes");
  const outputPath = path.join(creditNotesDir, `${returnNumber}.pdf`);

  try {
    await generatePdfFromTemplate({
      templatePath: path.join(__dirname, "..", "utils", "creditNote.html"),
      data: templateData,
      outputPath,
      pdfOptions: {
        format: "A4",
        landscape: true,
        margin: { top: "5mm", right: "5mm", bottom: "5mm", left: "5mm" },
      },
    });
  } catch (error) {
    console.error(error);
  }
}

async function getShiprocketToken() {
  try {
    const response = await axios.post(
      "https://apiv2.shiprocket.in/v1/external/auth/login",
      {
        email: process.env.SHIPROCKET_EMAIL,
        password: process.env.SHIPROCKET_PASSWORD
      }
    );
    return response.data.token;
  } catch (error) {
    console.error("Shiprocket Auth Error:", error.response.data);
  }
}


async function shiprocketGet(path, token, params = undefined) {
  const resp = await axios.get(`https://apiv2.shiprocket.in/v1/external/${path}`, {
    params,
    headers: { Authorization: `Bearer ${token}` },
  });
  return resp.data;
}

async function shiprocketPost(path, token, data) {
  const resp = await axios.post(`https://apiv2.shiprocket.in/v1/external/${path}`, data, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return resp.data;
}





exports.createShipment_shiprocket = async( req, res) =>{
  try {
    const token = await getShiprocketToken();
    if (!token) {
      return res.status(500).json({
        message: "Shiprocket token not generated. Check SHIPROCKET_EMAIL/PASSWORD.",
      });
    }
    const pad2 = (n) => String(n).padStart(2, "0");
    const formatShiprocketDate = (d) =>
      `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

    const orderData = {
      order_id: `ORDER_${Date.now()}`,
      order_date: formatShiprocketDate(new Date()),
      pickup_location: process.env.SHIPROCKET_PICKUP_LOCATION || "Primary",
      billing_customer_name: "Rahul Sharma",
      billing_last_name: "Sharma",
      billing_address: "Jewellery Street",
      billing_city: "Delhi",
      billing_pincode: "110001",
      billing_state: "Delhi",
      billing_country: "India",
      billing_email: "test@test.com",
      billing_phone: "8878685813",
      shipping_is_billing: 1,
      order_items: [
        {
          name: "Gold Ring",
          sku: "RING001",
          units: 1,
          selling_price: 5000
        }
      ],
      payment_method: "Prepaid",
      sub_total: 5000,
      length: 10,
      breadth: 10,
      height: 5,
      weight: 0.5
    };
    const response = await axios.post(
      "https://apiv2.shiprocket.in/v1/external/orders/create/adhoc",
      orderData,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );
    const created = response.data;

    const shipmentId = created?.shipment_id;
    const shiprocketOrderId = created?.order_id;

    if (!shipmentId) {
      return res.status(500).json({
        message: "Shiprocket order created but shipment_id missing",
        created,
      });
    }

    const serviceability = await shiprocketGet(
      "courier/serviceability/",
      token,
      shiprocketOrderId
        ? { shipment_id: shipmentId, order_id: shiprocketOrderId }
        : { shipment_id: shipmentId }
    );

    const couriers =
      serviceability?.data?.available_courier_companies ||
      serviceability?.available_courier_companies ||
      [];

    if (!Array.isArray(couriers) || couriers.length === 0) {
      return res.json({
        created,
        serviceability,
        message: "No courier options returned by Shiprocket; cannot generate AWB.",
      });
    }

    const preferredCourierId = process.env.SHIPROCKET_COURIER_ID
      ? Number(process.env.SHIPROCKET_COURIER_ID)
      : null;

    const picked =
      (preferredCourierId
        ? couriers.find((c) => Number(c?.courier_company_id) === preferredCourierId)
        : null) || couriers[0];

    const courierCompanyId = picked?.courier_company_id;
    if (!courierCompanyId) {
      return res.json({
        created,
        serviceability,
        message: "Courier option missing courier_company_id; cannot generate AWB.",
      });
    }

    // 3) Generate AWB
    const awb = await shiprocketPost("courier/assign/awb", token, {
      shipment_id: shipmentId,
      courier_id: courierCompanyId,
    });

    return res.json({
      created,
      picked_courier: picked,
      awb,
      serviceability,
    });
  } catch (error) {
    const status = error?.response?.status || 500;
    const data = error?.response?.data;
    console.error("Shiprocket create order error:", status, data || error?.message);
    return res.status(status).json({
      message: error?.message || "Shiprocket order create failed",
      shiprocket: data || null,
    });
  }
}

