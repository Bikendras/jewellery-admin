import express from "express";
import passport from "passport";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { v4 as uuidv4 } from "uuid";

import Customers from "../models/customer.model.js";
import Users from "../models/users.model.js";
import Orders from "../models/orders.model.js";
import Address from "../models/address.model.js";
import GiftCard from "../models/giftCard.model.js";
import WalletTransactions from "../models/walletTransactions.model.js";
import WalletTransactionType from "../models/walletTransactionType.model.js";
import CustomizeJewellery from "../models/customizeJewellery.model.js";
import BulkOrder from "../models/bulkOrder.model.js";
import ContactQuery from "../models/contactQuery.model.js";

import RazorpayController from "./razorpay.js";
import PhonePeController from "./phonepe.js";
import emailController from "./email.js";

const { sendEmail } = emailController;

const router = express.Router();
const exports = {};
const title = "User";
const roleTitle = "customers";
const BCRYPT_SALT_ROUNDS = 10;

function getVipSpendingThreshold() {
  const n = Number(process.env.VIP_SPENDING_THRESHOLD);
  if (!Number.isFinite(n) || n < 0) return 50000;
  return n;
}

/** Spending / repeat / VIP for storefront customers only; persists is_VIP on Customer documents. */
async function enrichCustomerListRows(customerLean) {
  const docs = Array.isArray(customerLean) ? customerLean.map((c) => ({ ...c })) : [];
  if (docs.length === 0) return [];

  const vipThreshold = getVipSpendingThreshold();
  const spendAgg = await Orders.aggregate([
    {
      $match: {
        isCancelled: { $ne: true },
        customer: { $exists: true, $ne: null },
      },
    },
    {
      $group: {
        _id: "$customer",
        total: { $sum: { $ifNull: ["$payableAmount", 0] } },
        orderCount: { $sum: 1 },
      },
    },
  ]);
  const spendMap = new Map(
    spendAgg.map((s) => [String(s._id), Number(s.total) || 0])
  );
  const orderCountMap = new Map(
    spendAgg.map((s) => [String(s._id), Number(s.orderCount) || 0])
  );

  const custOps = [];
  const rows = docs.map((c) => {
    const id = String(c._id);
    const total = spendMap.get(id) || 0;
    const orderCount = orderCountMap.get(id) || 0;
    const isRepeatCustomer = orderCount > process.env.ISREPEATCUSTOMER;
    const isVip = total >= vipThreshold;
    if (mongoose.Types.ObjectId.isValid(id)) {
      custOps.push({
        updateOne: {
          filter: { _id: new mongoose.Types.ObjectId(id) },
          update: { $set: { is_VIP: isVip } },
        },
      });
    }
    return {
      ...c,
      listSource: "customer",
      listKey: `customer-${id}`,
      isCustomer: true,
      isStaff: false,
      isManager: false,
      surname: "",
      username: c.email || "",
      prefix: c.countryCode != null ? String(c.countryCode) : "",
      phone: c.phone != null ? String(c.phone) : "",
      totalSpending: total,
      isRepeatCustomer,
      is_VIP: isVip,
    };
  });

  try {
    if (custOps.length) {
      await Customers.bulkWrite(custOps, { ordered: false });
    }
  } catch (syncErr) {
    console.error("enrichCustomerListRows VIP sync:", syncErr);
  }

  return rows;
}


exports.sendVerificationEmail = async (req, res) => {
  const loginUser = req.user;
  const updateEmail = req.body.email;
  var checkEmailExists = await Customers.findOne({email: updateEmail, _id:{$ne:loginUser._id}});
  if(checkEmailExists){
    //email already taken by another user
    return res.send({
      success: false,
      message:"Email already linked with another user"
    })
  }
  var userDetails = await Customers.findOne({_id:loginUser._id});
  userDetails.email= updateEmail;
  await userDetails.save();
  const emailData = {
    name:userDetails.name,
    email:userDetails.email,
    emailToken:userDetails.emailVerificationToken,
    to: [userDetails.email]
  };
  await sendEmail('verifyEmail', emailData);
  return res.send({
    success: true,
    message:"Email successfully updated"
  })
}
exports.updateCustomerName = async (req, res) => {
  const loginUser = req.user;
  const updateName = req.body.name;

  var userDetails = await Customers.findOne({_id:loginUser._id});
  userDetails.name= updateName;
  await userDetails.save();
  return res.send({
    success: true,
    message:"Name updated Successfully"
  })
}
exports.updateProfilePic = async (req, res) => {
  const loginUser = req.user;
  const image = req.body.image;

  var userDetails = await Customers.findOne({_id:loginUser._id});
  userDetails.profilePic= image;
  await userDetails.save();
  return res.send({
    success: true,
    message:"Image updated Successfully"
  })
}
exports.getMyDetails = async (req, res) => {
  const loginUser = req.user;

  var userDetails = await Customers.findOne({_id:loginUser._id},"name email emailVerified origPhoneInput phoneVerified profilePic");
  
  return res.send({
    success: true,
    result:userDetails
  })
}

exports.updatePasswordCustomer = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl["customers/id"] || req.body._id == req.user._id) {
      Users.findOne({
        $and: [{ _id: req.body._id }, { isCustomer: true }],
      }).then((users) => {
        if (users != null) {
          console.log("user exists in db");
          bcrypt
            .hash(req.body.password, BCRYPT_SALT_ROUNDS)
            .then((hashedPassword) => {
              Users.findOneAndUpdate(
                {
                  _id: req.body._id,
                },
                {
                  password: hashedPassword,
                }
              )
                .then(() => {
                  res.json({
                    messagge: title + " Password Update",
                    variant: "success",
                  });
                })
                .catch((err) => {
                  console.log(err);
                  res.json({
                    messagge: "Error: " + err,
                    variant: "error",
                  });
                });
            });
        } else {
          console.error("no user exists in db to update");
          res.status(401).json("no user exists in db to update");
        }
      });
    } else {
      res.json({
        messagge: " You are not authorized, go away!",
        variant: "error",
      });
    }
  }

// get all customers — only from customers collection, no users/staff mixed in
exports.getAll = async (req, res) => {
    const rolesControl = req.user.role;
    try {
      if (rolesControl[roleTitle + "/list"]) {
        const customerDocs = await Customers.find(
          { isAccountDeleted: { $ne: true } },
          {
            name: 1,
            email: 1,
            phone: 1,
            countryCode: 1,
            origPhoneInput: 1,
            isActive: 1,
            _id: 1,
            is_VIP: 1,
            updatedAt: 1,
            createdAt: 1,
          }
        )
          .lean()
          .exec();
        const customerRows = await enrichCustomerListRows(customerDocs);
        return res.json(customerRows);
      }
      return res.status(403).json({
        message: { messagge: "You are not authorized, go away!", variant: "error" },
      });
    } catch (err) {
      return res.json({ messagge: "Error: " + err, variant: "error" });
    }
  }

// fetch data by id
exports.counts = async (req, res) => {
    try {
      const n = await Customers.countDocuments({
        isAccountDeleted: { $ne: true },
      });
      return res.json(n);
    } catch (err) {
      return res.status(400).json({
        messagge: "Error: " + err,
        variant: "error",
      });
    }
  }

// post new items — admin may create Staff/Manager in Users only (customers come from storefront)
exports.add = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/add"]) {
      if (req.body.isCustomer === true || req.body.isCustomer === "true") {
        return res.status(403).json({
          messagge:
            "Customer accounts are created from the storefront only, not from the admin panel.",
          variant: "error",
        });
      }
      const phone = typeof req.body.phone === "string" ? req.body.phone.trim() : "";
      const prefix = typeof req.body.prefix === "string" ? req.body.prefix.trim() : "";
      if (!/^\d{10}$/.test(phone)) {
        return res.json({ messagge: "Phone must be 10 digits", variant: "error" });
      }
      if (!/^\d{1,4}$/.test(prefix)) {
        return res.json({ messagge: "Invalid phone prefix", variant: "error" });
      }
      const isMgr =
        req.body.isManager === true ||
        req.body.isManager === "true" ||
        req.body.role === "manager";
      const isStf =
        req.body.isStaff === true ||
        req.body.isStaff === "true" ||
        req.body.role === "staff";
      if (!isMgr && !isStf) {
        return res.json({
          messagge: "Choose Staff or Manager (customer creation is disabled here).",
          variant: "error",
        });
      }
      const payload = {
        ...req.body,
        isCustomer: false,
        isManager: !!isMgr,
        isStaff: !isMgr,
      };
      new Users(payload)
        .save()
        .then((data) =>
          res.json({
            messagge: title + " Added",
            variant: "success",
            data: data,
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

// toggle isActive for a customer — customers collection only
exports.updateActive = async (req, res) => {
    const rolesControl = req.user.role;
    if (!rolesControl[roleTitle + "/id"] && !rolesControl[roleTitle + "delete"]) {
      return res.status(403).json({
        message: { messagge: "You are not authorized, go away!", variant: "error" },
      });
    }
    try {
      const raw = req.body?.isActive;
      const isActive =
        typeof raw === "boolean" ? raw : raw === true || raw === "true";
      const cust = await Customers.findById(req.params.id).select("_id");
      if (!cust) {
        return res.status(404).json({ messagge: "Customer not found", variant: "error" });
      }
      await Customers.findByIdAndUpdate(req.params.id, { $set: { isActive } });
      return res.json({ messagge: title + " Update", variant: "success" });
    } catch (err) {
      return res.status(500).json({ messagge: "Error: " + err, variant: "error" });
    }
  }

// fetch customer by id — queries customers collection only
exports.getById = (req, res) => {
    const rolesControl = req.user.role;
    if (
      rolesControl[roleTitle + "/list"] ||
      String(req.user._id) === String(req.params.id)
    ) {
      Customers.findById(req.params.id)
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({ messagge: "Error: " + err, variant: "error" })
        );
    } else {
      res.status(403).json({
        message: { messagge: "You are not authorized, go away!", variant: "error" },
      });
    }
  }

// delete data by id — Customers collection (soft delete); staff/manager use DELETE /staff/:id
exports.deleteById = async (req, res) => {
    const rolesControl = req.user.role;
    if (
      !rolesControl[roleTitle + "delete"] &&
      !rolesControl[roleTitle + "onlyyou"] &&
      !rolesControl["staffdelete"]
    ) {
      return res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
    try {
      const cust = await Customers.findById(req.params.id).select("_id");
      if (!cust) {
        return res.status(404).json({
          messagge: "Customer not found",
          variant: "error",
        });
      }
      if (rolesControl[roleTitle + "onlyyou"]) {
        return res.status(403).json({
          message: {
            messagge: "You are not authorized, go away!",
            variant: "error",
          },
        });
      }
      await Customers.findByIdAndUpdate(req.params.id, {
        $set: { isAccountDeleted: true, isActive: false },
      });
      return res.json({
        messagge: title + " Deleted",
        variant: "info",
      });
    } catch (err) {
      return res.json({
        messagge: "Error: " + err,
        variant: "error",
      });
    }
  }

// update customer data — customers collection only
exports.update = (req, res) => {
    const rolesControl = req.user.role;
    if (
      rolesControl[roleTitle + "/id"] ||
      String(req.user._id) === String(req.params.id)
    ) {
      Customers.findByIdAndUpdate(req.params.id, req.body)
        .then(() => res.json({ messagge: title + " Update", variant: "success" }))
        .catch((err) =>
          res.json({ messagge: "Error: " + err, variant: "error" })
        );
    } else {
      res.status(403).json({
        message: { messagge: "You are not authorized, go away!", variant: "error" },
      });
    }
  }

exports.updatePasswordCustomerPublic = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/id"] || req.body._id == req.user._id) {
      Users.findOne({
        $and: [{ _id: req.body._id }, { isCustomer: true }],
      }).then((users) => {
        if (users != null) {
          console.log("user exists in db");
          bcrypt
            .hash(req.body.password, BCRYPT_SALT_ROUNDS)
            .then((hashedPassword) => {
              Users.findOneAndUpdate(
                {
                  _id: req.body._id,
                },
                {
                  password: hashedPassword,
                }
              )
                .then(() => {
                  res.json({
                    messagge: title + " Password Update",
                    variant: "success",
                  });
                })
                .catch((err) => {
                  console.log(err);
                  res.json({
                    messagge: "Error: " + err,
                    variant: "error",
                  });
                });
            });
        } else {
          console.error("no user exists in db to update");
          res.status(401).json("no user exists in db to update");
        }
      });
    } else {
      res.json({
        messagge: " You are not authorized, go away!",
        variant: "error",
      });
    }
  }

exports.changeMyPassword = async (req, res) => {
  try {
    const loginUser = req.user;
    if (!loginUser || !loginUser._id) {
      return res.status(401).json({
        messagge: "You are not authorized, please login again.",
        variant: "error",
      });
    }

    const currentPassword =
      typeof req.body?.currentPassword === "string"
        ? req.body.currentPassword
        : "";
    const newPassword =
      typeof req.body?.newPassword === "string" ? req.body.newPassword : "";

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        messagge: "Current and new password are required.",
        variant: "error",
      });
    }

    const PASSWORD_REGEX =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
    if (!PASSWORD_REGEX.test(newPassword)) {
      return res.status(400).json({
        messagge:
          "Use at least 8 characters, mixing upper, lower, numbers and symbols.",
        variant: "error",
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        messagge: "New password must be different from current password.",
        variant: "error",
      });
    }

    const customer = await Customers.findById(loginUser._id);
    if (!customer) {
      return res.status(404).json({
        messagge: "Account not found.",
        variant: "error",
      });
    }

    if (!customer.password) {
      return res.status(400).json({
        messagge:
          "No password is set on this account. Please use the forgot password flow to create one.",
        variant: "error",
      });
    }

    const isMatch = await bcrypt.compare(currentPassword, customer.password);
    if (!isMatch) {
      return res.status(400).json({
        messagge: "Your current password is incorrect.",
        variant: "error",
      });
    }

    customer.password = newPassword;
    await customer.save();

    return res.json({
      messagge: "Password updated successfully.",
      variant: "success",
    });
  } catch (err) {
    console.error("changeMyPassword error:", err);
    return res.status(500).json({
      messagge: "Error: " + (err?.message || err),
      variant: "error",
    });
  }
};

exports.addAddressPublic = (req, res) => {
    Users.findOneAndUpdate(
      { username: req.user.username },
      { $set: { address: req.body } }
    )
      .then((data) => {
        res.json(data.address);
      })
      .catch((err) =>
        res.json({
          messagge: "Error:( " + err,
          variant: "error",
        })
      );
  }

//manage address controller
exports.getdefaultAddress = async (req, res) => {
  if(req.isAuthenticated()){
    try{
      var userId = req.user._id;
      var defaultAddress = await Address.findOne({customer: userId, defaultAddress: true});
      return res.json({
        messagge: "Success",
        variant: "success",
        result: defaultAddress
      });

    }
    catch(error){
      return res.json({
        messagge: "Error:( " + error.message,
        variant: "error",
      })
    }
  }
  return res.status(401).json("no user exists in db");
}

exports.getAllAddress = async (req, res) => {
  if(req.isAuthenticated()){
    try{
      var userId = req.user._id;
      var addresses = await Address.find({customer: userId}).populate("state");
      return res.json({
        messagge: "Success",
        variant: "success",
        result: addresses
      });

    }
    catch(error){
      return res.json({
        messagge: "Error:( " + error.message,
        variant: "error",
      })
    }
  }
  return res.status(401).json("no user exists in db");
}
exports.getAddressDetails = async (req, res) => {
  if(req.isAuthenticated()){
    try{
      var userId = req.user._id;
      var addressId = req.params.id;
      var addresses = await Address.findOne({customer: userId, _id: addressId});
      return res.json({
        messagge: "Success",
        variant: "success",
        result: addresses
      });

    }
    catch(error){
      return res.json({
        messagge: "Error:( " + error.message,
        variant: "error",
      })
    }
  }
  return res.status(401).json("no user exists in db");
}

exports.manageAddress = async (req, res) => {
  if(req.isAuthenticated()){
    try{
      var userId = req.user._id;
      var addressId = req?.params?.id;
      var addressDetails = req.body;
      addressDetails.customer = userId;
      if(addressId){
        await Address.updateOne({
          customer: userId,
          _id: addressId
        },{
          $set: addressDetails
        });
      }
      else{
        var newAddress = await new Address(addressDetails).save();
        addressId = newAddress._id;
      }
      if(addressDetails.defaultAddress){
        await Address.updateMany({customer: userId,_id:{$ne: addressId}},{$set:{defaultAddress: false}});
      }
      return res.json({
        messagge: addressId?"Address updated successfully": "Address created successfuly",
        variant: "success"
      });

    }
    catch(error){
      console.log(error)
      return res.json({
        messagge: "Error:( " + error.message,
        variant: "error",
      })
    }
  }
  return res.status(401).json("no user exists in db");
}

exports.searchCustomer = async (req, res)=>{
  var searchText = req.body.search;
  try{
    const rgx = (pattern) => new RegExp(`.*${pattern}.*`);
    const searchRgx = rgx(searchText);
    var customerList = await Customers.find({
      $or: [
        { name: { $regex: searchRgx, $options: "i" } },
        { email: { $regex: searchRgx, $options: "i" } },
        { phone: { $regex: searchRgx, $options: "i" } },
      ]
    }).limit(10);
    res.json(customerList)
  }
  catch(error){
    return res.json({
      messagge: "Error:( " + error.message,
      variant: "error",
    })
  }
  

}


//Gift card controls
exports.createGiftCardOrder = async (req, res) => {
  if(req.isAuthenticated()){
    try{
      var userId = req.user._id;
      const {
        amount,
        receiverName,
        receiverEmail,
        receiverPhoneNumber,
        receiverCountryCode,
        receiverMessage,
      } = req.body;

      //create new gift card order
      var giftCardDetails = await new GiftCard({
        amount,
        receiverName,
        receiverEmail,
        receiverPhoneNumber,
        receiverCountryCode,
        receiverMessage,
        boughtBy: userId,
        requestedOn: new Date()
      }).save();
      if(!giftCardDetails){
        return res.json({
          messagge: "Error: There is some error please try again after some time",
          variant: "error",
        })
      }
      /* var razorpayOrder = await RazorpayController.createOrder(amount, giftCardDetails._id);
      giftCardDetails.paymentGatewayOrderDetails = razorpayOrder; */
      
      var phonepeOrder = await PhonePeController.createOrder(amount,giftCardDetails._id, userId, `/cart/paymentConfirm/${giftCardDetails._id}`);
      giftCardDetails.paymentGatewayOrderDetails = phonepeOrder;
      
      await giftCardDetails.save();

      return res.json({
        messagge: "Giftcard Order Created Successfully",
        variant: "success",
        result: giftCardDetails
      });

    }
    catch(error){
      console.log(error)
      return res.json({
        messagge: "Error:( " + error.message,
        variant: "error",
      })
    }
  }
  return res.status(401).json("no user exists in db");
}

exports.onPlaceGiftCardOrder = async (req, res) => {
  if(req.isAuthenticated()){
    try{
      var userId = req.user._id;
      var {
        gifCardId,
        type,
        result
      } = req.body;

      //check gift card exists
      var giftCardDetails = await GiftCard.findOne({_id: gifCardId});
      
      if(!giftCardDetails){
        return res.json({
          messagge: "Error: There is some error please try again after some time",
          variant: "error",
        })
      }

      giftCardDetails.paymentGatewayStatus = type;
      giftCardDetails.paymentGatewayResponse = result;
      
      if(type=="success"){
        //generate gift card number
        //let giftCode = uuidv4();
        let giftCode = await GiftCard.createUniqueCode();
        giftCardDetails.giftCode = giftCode;
        giftCardDetails.giftCodeGenerated = true;
        giftCardDetails.boughtOn = new Date();
        //send gift card to receiver email or sms
        res.json({
          success: true,
          message: "Gift Code Generated Successfully"
        })
      }
      else{
        res.json({
          success: false,
          message: "Payment Failed"
        })
      }
      await giftCardDetails.save();
      return;

    }
    catch(error){
      console.log(error)
      return res.json({
        messagge: "Error:( " + error.message,
        variant: "error",
      })
    }
  }
  return res.status(401).json("no user exists in db");
}
exports.redeemGiftCard = async (req, res) => {
  if(req.isAuthenticated()){
    try{
      var userId = req.user._id;
      var {
        giftCode
      } = req.body;

      //check gift card exists
      var giftCardDetails = await GiftCard.findOne({giftCode: { $regex : new RegExp(`^${giftCode}$`, "i") }});
      if(!giftCardDetails){
        return res.json({
          messagge: "Error: Please Enter a valid Gift Code",
          variant: "error",
        })
      }
      if(giftCardDetails.isClaimed){
        return res.json({
          messagge: "Error: Sorry this gift card is already claimed",
          variant: "error",
        })
      }
      
      //add credits to user wallet
      var transactionType = await WalletTransactionType.findOne({type:"giftcard"});
      var walletTransaction = await WalletTransactions.creditAmount(userId, giftCardDetails.amount, transactionType);
      if(walletTransaction){
        giftCardDetails.isClaimed= true;
        giftCardDetails.claimedBy= userId;
        giftCardDetails.claimedTransaction= walletTransaction;
        giftCardDetails.claimedOn= new Date();

        await giftCardDetails.save();
        return res.json({
          messagge: "Gift Card calimed successfully",
          variant: "success",
          result: giftCardDetails
        })
      }
      else{
        return res.json({
          messagge: "Error: Sorry some error occurred. PLease try again after some time",
          variant: "error",
        })
      }
    }
    catch(error){
      console.log(error)
      return res.json({
        messagge: "Error:( " + error.message,
        variant: "error",
      })
    }
  }
  return res.status(401).json("no user exists in db");
}

exports.myGiftCardBuyHistory = async(req,res) =>{
  if(req.isAuthenticated()){
    try{
      var userId = req.user._id;
      
      var giftCardDetails = await GiftCard.find(
                                                {boughtBy: userId, giftCodeGenerated: true},
                                                {
                                                  amount: 1,
                                                  receiverName:1,
                                                  receiverEmail:1,
                                                  receiverPhoneNumber:1,
                                                  receiverCountryCode:1,
                                                  receiverMessage:1,
                                                  boughtOn: 1,
                                                  giftCode: 1
                                                }
                                              );
      
      return res.json({
        messagge: "Gift Card fetched successfully",
        variant: "success",
        result: giftCardDetails
      })
    }
    catch(error){
      console.log(error)
      return res.json({
        messagge: "Error:( " + error.message,
        variant: "error",
      })
    }
  }
  return res.status(401).json("no user exists in db");
}
exports.myWalletDetails = async(req,res) =>{
  if(req.isAuthenticated()){
    try{
      var userId = req.user._id;
      var customerDetails = await Customers.findOne({_id:userId});

      var walletHistory = await WalletTransactions.find({customer: userId})
                                                  .populate("transactionType")
                                                  .sort({createdAt:-1});
      
      return res.json({
        messagge: "Wallet Details fetched successfully",
        variant: "success",
        result: {
          balance: customerDetails.walletBalance,
          walletHistory: walletHistory
        }
      })
    }
    catch(error){
      console.log(error)
      return res.json({
        messagge: "Error:( " + error.message,
        variant: "error",
      })
    }
  }
  return res.status(401).json("no user exists in db");
}

exports.getMyWalletBalance = async(req,res) =>{
  if(req.isAuthenticated()){
    try{
      var userId = req.user._id;
      var customerDetails = await Customers.findOne({_id:userId});
      
      return res.json({
        messagge: "Wallet Balance fetched successfully",
        variant: "success",
        result: customerDetails.walletBalance? customerDetails.walletBalance: 0
      })
    }
    catch(error){
      console.log(error)
      return res.json({
        messagge: "Error:( " + error.message,
        variant: "error",
      })
    }
  }
  return res.status(401).json("no user exists in db");
}

//forms control
exports.customizeJewelleryRequest = async (req, res) => {
  try{
    var data = req.body;
    var request = await new CustomizeJewellery(data).save();
    return res.json({
      success: true,
    })
  }
  catch(error){
    return res.json({
      success: false,
      error: error
    })
  }
}

exports.getCustomizeJewelleryRequest = async (req, res) => {
  try{
    var data = req.body;
    var request = await CustomizeJewellery.find({}).sort({createdAt:-1});
    return res.json({
      success: true,
      result: request
    })
  }
  catch(error){
    return res.json({
      success: false,
      error: error
    })
  }
}

exports.bulkOrderRequest = async (req, res) => {
  try{
    var data = req.body;
    var request = await new BulkOrder(data).save();
    return res.json({
      success: true,
    })
  }
  catch(error){
    return res.json({
      success: false,
      error: error
    })
  }
}

exports.getBulkOrderRequest = async (req, res) => {
  try{
    var data = req.body;
    var request = await BulkOrder.find({}).sort({createdAt:-1});
    return res.json({
      success: true,
      result: request
    })
  }
  catch(error){
    return res.json({
      success: false,
      error: error
    })
  }
}

const CONTACT_TYPES = new Set(["General", "Feedback", "Support", "Footer Newsletter"]);

exports.contactRequest = async (req, res) => {
  try {
    const name = String(req.body?.name ?? "").trim();
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const phone = String(req.body?.phone ?? "").trim().replace(/\s+/g, "");
    let countryCode = String(req.body?.countryCode ?? "+91").trim();
    if (!countryCode.startsWith("+")) countryCode = `+${countryCode}`;
    const type = String(req.body?.type ?? "General").trim();
    const comments = String(req.body?.comments ?? "").trim();

    if (!name || name.length > 120) {
      return res.status(400).json({
        success: false,
        message: "Please enter your name.",
      });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address.",
      });
    }
    if (!phone || !/^\d{6,15}$/.test(phone)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid phone number (digits only).",
      });
    }
    if (!CONTACT_TYPES.has(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request type.",
      });
    }
    if (!comments || comments.length < 3) {
      return res.status(400).json({
        success: false,
        message: "Please enter a message (at least a few characters).",
      });
    }
    if (comments.length > 5000) {
      return res.status(400).json({
        success: false,
        message: "Message is too long.",
      });
    }

    await new ContactQuery({
      name,
      email,
      countryCode,
      phone,
      type,
      comments,
    }).save();

    return res.status(201).json({
      success: true,
      message: "Thank you. We have received your message and will get back to you soon.",
    });
  } catch (error) {
    console.error("contactRequest:", error?.message || error);
    return res.status(500).json({
      success: false,
      message: "Something went wrong. Please try again later.",
    });
  }
};

exports.getContactRequest = async (req, res) => {
  try{
    var data = req.body;
    var request = await ContactQuery.find({}).sort({createdAt:-1});
    return res.json({
      success: true,
      result: request
    })
  }
  catch(error){
    console.log(error)
    return res.json({
      success: false,
      error: error
    })
  }
}

export default exports;