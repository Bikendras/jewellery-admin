import dotenv from "dotenv";
import express from "express";
import passport from "passport";
import JWT from "jsonwebtoken";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";

import Users from "../models/users.model.js";
import Customer from "../models/customer.model.js";
import Settings from "../models/settings.model.js";
import WalletTransactions from "../models/walletTransactions.model.js";
import WalletTransactionType from "../models/walletTransactionType.model.js";

import utils from "../utils/index.js";
import {
  ACCOUNT_BLOCKED_MESSAGE,
  isCustomerAllowedPortalAccess,
} from "../utils/customerPortalAccess.js";
import phoneController from "./phoneController.js";
import whatsappController from "./whatsappController.js";
import emailController from "./email.js";
import fcmController from "./fcmCloudMessaging.js";
import { logActivity } from "../utils/activityLogger.js";

dotenv.config();

const router = express.Router();
const exports = {};

const { generateOtp } = utils;
const { sendOtpApi } = phoneController;
const { sendWelcomeWhatsappMessage, sendWhatsappOtpApi } = whatsappController;
const { sendEmail } = emailController;
const { sendWelcomeFcmNotification } = fcmController;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[A-Za-z]{2,}$/;
const BCRYPT_SALT_ROUNDS = 10;

const signToken = (userID) => {
  return JWT.sign(
    {
      iss: process.env.PASPORTJS_KEY,
      sub: userID,
    },
    process.env.PASPORTJS_KEY,
    { expiresIn: "30 days" }
  );

};

const getCashOnDeliverySetting = async () => {
  const settingDetails = await Settings.findOne({}).select("cashOnDelivery").lean();
  return settingDetails?.cashOnDelivery !== false;
};

exports.loginuser = async (req, res) => {
  if (!req.user) {
    return res.status(401).json({
      isAuthenticated: false,
      messagge: "Unauthorized",
      error: true,
    });
  }
  const fcmToken = req.body.fcmToken;
  const { _id, name } = req.user;
  const user = req.user;
  const userDetails = await Customer.findOne({ _id });
  if (!userDetails) {
    return res.status(401).json({
      isAuthenticated: false,
      messagge: "Incorrect email or password.",
      error: true,
    });
  }
  if (fcmToken) {
    userDetails.fcmToken = fcmToken;
    await userDetails.save();
  }
  const token = signToken(userDetails._id);
  const cashOnDelivery = await getCashOnDeliverySetting();
  res.cookie("access_token_user", token, {
    sameSite: true,
  });
  res.status(200).json({
    isAuthenticated: true,
    cashOnDelivery,
    user: {
      name: user.name,
      id: user._id,
      origPhoneInput: user.origPhoneInput,
      countryCode: user.countryCode,
      phone: user.phone,
      email: user.email,
      emailVerified: user.emailVerified,
      profilePic: user.profilePic,
      access_token: token,
      referralCode: user.referralCode,
      cashOnDelivery,
    },
  });
};


exports.login = (req, res) => {
  if (!req.user) {
    return res.status(401).json({
      isAuthenticated: false,
      messagge: "Unauthorized",
    });
  }
  const fcmToken =
    typeof req.body?.fcmToken === "string" ? req.body.fcmToken.trim() : "";
  const {
    _id,
    username,
    role,
    name,
    surname,
    company,
    isCustomer,
    isStaff,
    isManager,
    image,
    phone,
  } = req.user;

  // Save admin/staff/manager FCM token (multi-device)
  if (fcmToken) {
    Users.updateOne(
      { _id },
      { $addToSet: { fcmTokens: fcmToken } }
    ).catch((e) => console.log("admin fcmTokens save failed:", e?.message || e));
  }

  const token = signToken(_id);
  res.cookie("access_token_admin", token, {
    httpOnly: false,
    sameSite: "lax",
  });
  // Activity log: admin/staff/manager login
  void logActivity({
    req,
    action: "admin_login",
    entityType: "session",
    entityId: String(_id),
    description: "Logged in",
  });
  res.status(200).json({
    isAuthenticated: true,
    user: {
      username,
      role,
      id: _id,
      name: name + " " + surname,
      company: company,
      isCustomer: isCustomer,
      isStaff: isStaff,
      isManager: isManager,
      image: image,
      phone: phone,
      access_token: token,
    },
  });
};


exports.updatePasswordViaEmail = (req, res) => {
  Users.findOne({
    username: req.body.username,
    resetPasswordToken: req.body.resetPasswordToken,
    resetPasswordExpires: { $gte: Date.now() },
  }).then((user) => {
    if (user == null) {
      //console.error({message:"password reset link is invalid or has expired"});
      res
        .status(200)
        .send({ message: "password reset link is invalid or has expired" });
    } else if (user != null) {
      bcrypt
        .hash(req.body.password, BCRYPT_SALT_ROUNDS)
        .then((hashedPassword) => {
          Users.findOneAndUpdate(
            {
              username: req.body.username,
            },
            {
              password: hashedPassword,
              resetPasswordToken: null,
              resetPasswordExpires: null,
            }
          )
            .then((res) => console.log(res))
            .catch((err) => console.log(err));
        })
        .then(() => {
          console.log("password updated");
          res.status(200).send({ message: "password updated" });
        });
    } else {
      // console.error({message:"no user exists in db to update"});
      res.status(200).send({ message: "no user exists in db to update" });
    }
  });
}

exports.googleLogin = (req, res) => {
  const { credential } = req.body;

  console.log(JWT.decode(credential));
  res.status(200).send({ message: "no user exists in db to update" });
}

exports.sendOtp = async (req, res) => {
  try {
    const {
      phone,
      type
    } = req.body;
    if (phone) {
      var user = await Customer.findOne({ origPhoneInput: phone, isActive: true });
      if (user) {
        const allowed = await isCustomerAllowedPortalAccess(user);
        if (!allowed) {
          return res.status(200).json({
            messagge: ACCOUNT_BLOCKED_MESSAGE,
            error: true,
          });
        }
        if (type == "send") {
          //generate OTP
          var otp = generateOtp();
          user.otp = otp;
          await user.save();
        }
        //send OTP
        await sendOtpApi(user.countryCode, user.phone, user.otp);

        //send Whatsapp OTP
        await sendWhatsappOtpApi(user.countryCode, user.phone, user.otp);

        return res.status(200).json({
          messagge: "Otp Sent",
          error: false,
        });
      }
      return res.status(200).json({
        messagge: "Phone Number doesn't exists in our database. Please signup",
        error: true,
      });
    }
    return res.status(200).json({
      messagge: "Please Enter valid Phone Number",
      error: true,
    });
  }
  catch (err) {
    return res.status(200).json({
      messagge: "Error has occured " + err,
      error: true,
    });
  }
}

exports.verifyOtp = async (req, res) => {
  try {
    const {
      phone,
      otp,
      fcmToken
    } = req.body;
    console.log(req.body);
    if (phone && otp) {
      var user = await Customer.findOne({ origPhoneInput: phone, otp: otp });
      if (user) {
        //var user = checkPhoneOtp;
        if (user.phoneVerified == false) {
          //NEW USER
          user.phoneVerified = true;
          user.phoneVerifiedOn = new Date();
          user.isActive = true;

          if (user.referredBy) {
            var settingDetails = await Settings.findOne({});
            var refereeAmount = settingDetails?.refereeAmount;
            if (refereeAmount > 0) {
              var transactionType = await WalletTransactionType.findOne({ type: "refereecredit" });
              await WalletTransactions.creditAmount(user.referredBy, refereeAmount, transactionType);
            }
            var referralAmount = settingDetails?.referralAmount;
            if (referralAmount > 0) {
              var transactionType = await WalletTransactionType.findOne({ type: "referralcredit" });
              await WalletTransactions.creditAmount(user._id, referralAmount, transactionType);
            }
          }

          //send welcome whatsapp
          await sendWelcomeWhatsappMessage(user.countryCode, user.phone, user.name)

          //send fcm message
          if (fcmToken) {
            await sendWelcomeFcmNotification(fcmToken)
          }
        }
        if (fcmToken)
          user.fcmToken = fcmToken;
        await user.save();

        const allowed = await isCustomerAllowedPortalAccess(user);
        if (!allowed) {
          return res.status(200).json({
            messagge: ACCOUNT_BLOCKED_MESSAGE,
            error: true,
          });
        }

        const token = signToken(user._id);
        const cashOnDelivery = await getCashOnDeliverySetting();
        res.cookie("access_token_user", token, {
          //httpOnly: true,
          sameSite: true,
        });
        return res.status(200).json({
          isAuthenticated: true,
          cashOnDelivery,
          user: {
            name: user.name,
            id: user._id,
            origPhoneInput: user.origPhoneInput,
            countryCode: user.countryCode,
            phone: user.phone,
            email: user.email,
            emailVerified: user.emailVerified,
            profilePic: user.profilePic,
            access_token: token,
            referralCode: user.referralCode,
            cashOnDelivery,
          },
          error: false,
        });
      }
    }
    return res.status(200).json({
      messagge: "Please Enter valid OTP",
      error: true,
    });
  }
  catch (err) {
    return res.status(200).json({
      messagge: "Error has occured " + err,
      error: true,
    });
  }
}

exports.verifyEmail = async (req, res) => {
  try {
    const {
      token
    } = req.body;
    if (token) {
      var user = await Customer.findOne({ emailVerificationToken: token });
      if (user) {
        if (!user.email) {
          return res.status(200).json({
            messagge: "Sorry no email linked with this account",
            error: true,
          });
        }
        if (user.emailVerified == false) {
          user.emailVerified = true;
          user.isActive = true;
          user.emailVerifiedOn = new Date();
          await user.save();
        }
        return res.status(200).json({
          messagge: "Email verified successfully",
          error: false,
        });
      }
    }
    return res.status(200).json({
      messagge: "Invalid Token",
      error: true,
    });
  }
  catch (err) {
    return res.status(200).json({
      messagge: "Error has occured " + err,
      error: true,
    });
  }
}

exports.register = async (req, res) => {
  const {
    origPhoneInput,
    phone,
    country,
    countryCode,
    email,
    password,
    name } = req.body;

  try {
    const normalizedEmail = email?.trim().toLowerCase();
    if (!normalizedEmail) {
        return res.status(400).json({
          message: "Email is required",
          error: true,
        });
    }
    if (normalizedEmail) {
      if (normalizedEmail.length > 254) {
        return res.status(400).json({
          message: "Email address is too long",
          error: true,
        });
      }else if (!EMAIL_REGEX.test(normalizedEmail)) {
        return res.status(400).json({
          message: "Please enter a valid email address",
          error: true,
        });
      }
    }
    var doesEmailExists = await Customer.findOne({ email: normalizedEmail });
    if (!doesEmailExists) {
      var otp = generateOtp();
      //register user
      var userDetails = {
        origPhoneInput,
        phone,
        country,
        countryCode,
        password,
        name,
        otp
      }
      if (normalizedEmail && normalizedEmail != "")
        userDetails.email = normalizedEmail;
      console.log(req.cookies)
      var referralUserCode = req.cookies['referralUserCode'];
      if (referralUserCode) {
        var referredBy = await Customer.findOne({ referralCode: referralUserCode });
        if (referredBy) {
          userDetails.referredBy = referredBy;

        }

      }
      var user = await new Customer(userDetails).save();
      //send welcome email
      if (user.email) {
        const emailData = {
          name: user.name,
          email: user.email,
          emailToken: user.emailVerificationToken,
          to: [user.email]
        };
        await sendEmail('verifyEmail', emailData);
      }
      //send OTP
      await sendOtpApi(countryCode, phone, otp);
      return res.status(201).json({
        messagge: "Your account has been created successfully. Please verify your email address.",
        error: false,
      });
    }
    else {
      return res.status(201).json({
        messagge: "Email Address already registered. Please enter different email address",
        error: true,
      });
    }
  }
  catch (err) {
    return res.status(500).json({
      messagge: "Error has occured " + err,
      error: true,
    });
  }


  /* Customer.findOne({ email }).then((user) => {
    if (user)
      res.status(201).json({
        messagge: "E-mail is already taken",
        error: true,
      });
    else {
      new Customer({
        email,
        password,
        name,
      }).save((err) => {
        if (err)
          res.status(500).json({
            messagge: "Error has occured " + err,
            error: true,
          });
        else
          res.status(201).json({
            messagge: "Account successfully created",
            error: false,
          });
      });
    }
  }); */
}

exports.reset = (req, res) => {
  Users.findOne({
    resetPasswordToken: req.query.resetPasswordToken,
    resetPasswordExpires: { $gte: Date.now() },
  }).then((user) => {
    if (user == null) {
      console.error("password reset link is invalid or has expired");
      res.status(403).send("password reset link is invalid or has expired");
    } else {
      res.status(200).send({
        username: user.username,
        message: "password reset link a-ok",
      });
    }
  });
}

exports.forgotPassword = (req, res) => {
  if (req.body.username === "") {
    res.status(400).send("email required");
  }

  Users.findOne({ username: req.body.username }).then((user) => {
    if (user === null) {
      res.send("email not in db");
    } else {
      const token = crypto.randomBytes(20).toString("hex");
      Users.updateOne(
        {
          username: req.body.username,
        },
        {
          resetPasswordToken: token,
          resetPasswordExpires: Date.now() + 3600000,
        }
      )
        .then((res) => console.log(res + " added"))
        .catch((err) => console.log(err));

      const transporter = nodemailer.createTransport(maillerConfig);

      const mailOptions = {
        to: `${req.body.username}`,
        from: `${maillerConfig.auth.user}`,
        subject: "Link To Reset Password",
        text:
          "You are receiving this because you (or someone else) have requested the reset of the password for your account.\n\n" +
          "Please click on the following link, or paste this into your browser to complete the process within one hour of receiving it:\n\n" +
          `${process.env.ADMIN_SITE}/resetpassword/?token=${token}\n\n` +
          "If you did not request this, please ignore this email and your password will remain unchanged.\n",
      };

      console.log("sending mail password" + req.body.username);

      transporter.sendMail(mailOptions, (err, response) => {
        if (err) {
          console.error("there was an error: ", err);
        } else {
          console.log("here is the res: ", response);
          res.status(200).json("recovery email sent");
        }
      });
    }
  });
}

function getCustomerStorefrontUrl() {
  const raw =
    process.env.EMAIL_PUBLIC_WEB_URL ||
    process.env.WEB_URL;
  return String(raw).trim().replace(/\/+$/, "");
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

exports.forgotpasswordcustomer = async (req, res) => {
  const email = String(req.body.email || req.body.username || "").trim();

  if (!email) {
    return res.status(400).json({
      success: false,
      message: "Email is required",
    });
  }

  try {
    const customer = await Customer.findOne({
      email: { $regex: new RegExp(`^${escapeRegex(email)}$`, "i") },
      isAccountDeleted: { $ne: true },
    });

    if (!customer) {
      return res.status(200).json({
        success: false,
        message: "Email not registered",
      });
    }

    const allowed = await isCustomerAllowedPortalAccess(customer);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: ACCOUNT_BLOCKED_MESSAGE,
      });
    }

    const token = crypto.randomBytes(20).toString("hex");
    const storefrontUrl = getCustomerStorefrontUrl();
    const resetPasswordUrl = `${storefrontUrl}/reset-password?reset_token=${token}`;

    customer.resetPasswordToken = token;
    customer.resetPasswordExpires = Date.now() + 3600000;
    await customer.save();

    await sendEmail("forgotPassword", {
      to: [customer.email],
      resetToken: token,
      resetPasswordUrl,
      name: customer.name || "Customer",
    });

    return res.status(200).json({
      success: true,
      message: "recovery email sent",
    });
  } catch (err) {
    console.error("forgotpasswordcustomer failed:", err?.message || err);
    return res.status(500).json({
      success: false,
      message: "Unable to send reset email. Please try again later.",
    });
  }
};

exports.verifyCustomerResetToken = async (req, res) => {
  const token = String(
    req.query.reset_token || req.query.resetPasswordToken || ""
  ).trim();

  if (!token) {
    return res.status(400).json({
      success: false,
      message: "Reset token is required",
    });
  }

  try {
    const customer = await Customer.findOne({
      resetPasswordToken: token,
      resetPasswordExpires: { $gte: Date.now() },
      isAccountDeleted: { $ne: true },
    }).select("email");

    if (!customer) {
      return res.status(403).json({
        success: false,
        message: "password reset link is invalid or has expired",
      });
    }

    return res.status(200).json({
      success: true,
      email: customer.email,
      message: "password reset link a-ok",
    });
  } catch (err) {
    console.error("verifyCustomerResetToken failed:", err?.message || err);
    return res.status(500).json({
      success: false,
      message: "Unable to verify reset link",
    });
  }
};

exports.resetPasswordCustomer = async (req, res) => {
  const token = String(
    req.body.reset_token || req.body.resetPasswordToken || ""
  ).trim();
  const password = String(req.body.password || "");

  if (!token || !password) {
    return res.status(400).json({
      success: false,
      message: "Reset token and password are required",
    });
  }

  if (password.length < 6) {
    return res.status(400).json({
      success: false,
      message: "Password must be at least 6 characters",
    });
  }

  try {
    const customer = await Customer.findOne({
      resetPasswordToken: token,
      resetPasswordExpires: { $gte: Date.now() },
      isAccountDeleted: { $ne: true },
    });

    if (!customer) {
      return res.status(403).json({
        success: false,
        message: "password reset link is invalid or has expired",
      });
    }

    customer.password = password;
    customer.resetPasswordToken = null;
    customer.resetPasswordExpires = null;
    await customer.save();

    return res.status(200).json({
      success: true,
      message: "password updated",
    });
  } catch (err) {
    console.error("resetPasswordCustomer failed:", err?.message || err);
    return res.status(500).json({
      success: false,
      message: "Unable to reset password. Please try again later.",
    });
  }
};

exports.logout = (req, res) => {
  const fcmToken =
    (typeof req.query?.fcmToken === "string" ? req.query.fcmToken.trim() : "") ||
    (typeof req.body?.fcmToken === "string" ? req.body.fcmToken.trim() : "");
  const userId = req.user?._id;
  // Activity log: admin/staff/manager logout
  if (userId) {
    void logActivity({
      req,
      action: "admin_logout",
      entityType: "session",
      entityId: String(userId),
      description: "Logged out",
    });
  }
  if (userId && fcmToken) {
    Users.updateOne({ _id: userId }, { $pull: { fcmTokens: fcmToken } }).catch((e) =>
      console.log("admin fcmTokens remove failed:", e?.message || e)
    );
  }
  res.clearCookie("access_token_admin");
  res.json({
    user: {
      username: "",
      role: "",
      id: "",
      name: "",
      company: "",
      isCustomer: "",
      phone: "",
    },
    success: true,
  });
}
exports.logoutUser = (req, res) => {
  res.clearCookie("access_token_user");
  // res.removeCookie("access_token_user");

  res.json({
    user: {
      username: "",
      role: "",
      id: "",
      name: "",
      company: "",
      isCustomer: "",
      phone: "",
    },
    success: true,
  });
}

exports.deleteUserAccount = async (req, res) => {
  const user = req.user;

  var userDetails = await Customer.findOne({ _id: user._id });
  if (userDetails) {
    userDetails.isActive = false;
    userDetails.isAccountDeleted = true;
    userDetails.accountDeletedOn = new Date();
    userDetails.email = userDetails.email + "-del";
    userDetails.origPhoneInput = userDetails.origPhoneInput + "-del";
    userDetails.phone = userDetails.phone + "-del";

    await userDetails.save();
  }


  res.json({
    success: true,
    message: "Account deleted successfully"
  });
}

exports.admin = (req, res) => {
  if (req.Users.role === "admin") {
    res.status(200).json({
      message: { msgBody: "You are an admin", msgError: false },
    });
  } else {
    res.status(403).json({
      message: {
        msgBody: "You're not an admin,go away",
        msgError: true,
      },
    });
  }
}


exports.authenticateduser = async (req, res) => {
  const user = req.user;
  const cashOnDelivery = await getCashOnDeliverySetting();
  var response = {
    isAuthenticated: true,
    cashOnDelivery,
    user: {
      name: user.name,
      id: user._id,
      origPhoneInput: user.origPhoneInput,
      countryCode: user.countryCode,
      phone: user.phone,
      email: user.email,
      emailVerified: user.emailVerified,
      profilePic: user.profilePic,
      referralCode: user.referralCode,
      cashOnDelivery,
    },
  }
  res.status(200).json(response);
}


exports.authenticated = (req, res) => {
  const {
    username,
    role,
    _id,
    name,
    surname,
    company,
    isCustomer,
    isStaff,
    isManager,
    image,
    prefix,
    phone,
  } = req.user;
  res.status(200).json({
    isAuthenticated: true,
    user: {
      username,
      role,
      id: _id,
      name: name,
      surname,
      company: company,
      isCustomer: isCustomer,
      isStaff: isStaff,
      isManager: isManager,
      image: image,
      prefix: prefix,
      phone: phone,
    },
  });
}

export default exports;
