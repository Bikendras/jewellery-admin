import express from "express";
import passport from "passport";
import bcrypt from "bcryptjs";

import Users from "../models/users.model.js";

const router = express.Router();
const exports = {};
const BCRYPT_SALT_ROUNDS = 10;

const title = "Staff";

// get all items
exports.getAll = (req, res) => {
    const rolesControl = req.user.role;

    if (rolesControl["superadmin"]) {
      Users.find({
        $and: [
          { role: { $exists: true } },
          { $or: [{ isStaff: true }, { isCustomer: false }] },
        ],
      })
        .then((data) => {
          res.json(data);
        })
        .catch((err) =>
          res.json({ messagge: "Error: " + err, variant: "error" })
        );
    } else if (rolesControl["staff/list"]) {
      Users.find({
        $and: [
          { role: { $exists: true } },
          { "role.superadmin": { $exists: false } },
          { $or: [{ isStaff: true }, { isCustomer: false }] },
        ],
      })
        .then((data) => {
          res.json(data);
        })
        .catch((err) =>
          res.json({ messagge: "Error: " + err, variant: "error" })
        );
    } else if (rolesControl["staffonlyyou"]) {
      Users.find({
        $and: [
          { $or: [{ _id: req.user._id }, { "created_user.id": `${req.user._id}` }] },
          { $or: [{ isStaff: true }, { isCustomer: false }] },
        ],
      })
        .then((data) => {
          res.json(data);
        })
        .catch((err) =>
          res.json({ messagge: "Error: " + err, variant: "error" })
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

// post new items
exports.add = (req, res) => {
    const rolesControl = req.user.role;

    rolesControl["superadmin"] = false;

    if (rolesControl["staff/add"]) {
      const body = { ...req.body };
      body.isCustomer = false;
      const isMgr =
        body.isManager === true || body.isManager === "true" || body.role === "manager";
      if (isMgr) {
        body.isManager = true;
        body.isStaff = false;
      } else {
        body.isManager = false;
        body.isStaff =
          body.isStaff === true ||
          body.isStaff === "true" ||
          body.role === "staff" ||
          body.isStaff === undefined;
      }
      new Users(body)
        .save()
        .then((data) =>
          res.json({
            messagge: title + " Added",
            variant: "success",
            data: data,
          })
        )
        .catch((err) =>
          res.json({ messagge: " Error: " + err, variant: "error" })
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
exports.getById = (req, res) => {
    const rolesControl = req.user.role;

    if (rolesControl["staff/list"]) {
      Users.findById(req.params.id)
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({ messagge: "Error: " + err, variant: "error" })
        );
    } else if (rolesControl["staffonlyyou"]) {
      Users.findOne({ "created_user.id": `${req.user._id}` })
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
          res.status(400).json({ messagge: "Error: " + err, variant: "error" })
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

    if (req.params.id == req.user._id) {
      return res.json({
        messagge: " Can not delete yourself.",
        variant: "error",
      });
    }

    if (rolesControl["staffdelete"]) {
      Users.findById(req.params.id)
        .then((target) => {
          if (!target) {
            return res.status(404).json({
              messagge: "User not found",
              variant: "error",
            });
          }
          if (
            target.isCustomer ||
            (!target.isStaff && !target.isManager)
          ) {
            return res.status(400).json({
              messagge: "Only staff or manager accounts can be deleted from here",
              variant: "error",
            });
          }
          return Users.findByIdAndDelete(req.params.id).then(() =>
            res.json({
              messagge: title + " Deleted",
              variant: "info",
            })
          );
        })
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl["staffonlyyou"]) {
      Users.findOne({
        _id: req.params.id,
        "created_user.id": `${req.user._id}`,
      })
        .then((target) => {
          if (
            !target ||
            target.isCustomer ||
            (!target.isStaff && !target.isManager)
          ) {
            return res.status(403).json({
              messagge: "You are not authorized, go away!",
              variant: "error",
            });
          }
          return Users.deleteOne({ _id: req.params.id }).then((resdata) => {
            if (resdata.deletedCount > 0) {
              res.json({
                messagge: title + " delete",
                variant: "success",
              });
            } else {
              res.status(403).json({
                messagge: "You are not authorized, go away!",
                variant: "error",
              });
            }
          });
        })
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else {
      res.status(403).json({
        messagge: "You are not authorized, go away!",
        variant: "error",
      });
    }
  }

exports.updatePasswordSuperadmin =(req, res) => {
    const rolesControl = req.user.role;
    const targetId = String(req.body?._id || "");
    const requesterId = String(req.user?._id || "");
    const isSelf = targetId && requesterId && targetId === requesterId;
    const canManageStaffPassword = Boolean(rolesControl["superadmin"] || rolesControl["staff/id"] || isSelf);

    if (!canManageStaffPassword) {
      return res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }

    Users.findOne({ _id: targetId })
      .then((users) => {
        if (users == null) {
          console.error("no user exists in db to update");
          return res.status(401).json("no user exists in db to update");
        }

        // Never allow non-superadmin to change a superadmin password.
        if (users?.role?.superadmin && !rolesControl["superadmin"]) {
          return res.status(403).json({
            message: {
              messagge: "You are not authorized, go away!",
              variant: "error",
            },
          });
        }

        return bcrypt.hash(req.body.password, BCRYPT_SALT_ROUNDS).then((hashedPassword) => {
          return Users.findOneAndUpdate(
            { _id: targetId },
            { password: hashedPassword }
          )
            .then(() => {
              res.json({
                messagge: title + " Password Update",
                variant: "success",
              });
            })
            .catch((err) => {
              res.json({
                messagge: "Error: " + err,
                variant: "error",
              });
            });
        });
      })
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  }

/// Update password customer
exports.updatePasswordCustomer = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl["customers/id"] || req.body._id == req.user._id) {
      Users.findOne({
        $and: [{ _id: req.body._id }, { isCustomer: true }],
      }).then((users) => {
        if (users != null) {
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

// update data by id
exports.update = (req, res) => {
    const rolesControl = req.user.role;
    const isAdminUser = Boolean(
      rolesControl?.superadmin ||
        (req.user &&
          req.user.isCustomer === false &&
          req.user.isStaff === false &&
          req.user.isManager === false)
    );
    const targetId = String(req.params.id || "");
    const requesterId = String(req.user?._id || "");
    const isSelf = targetId && requesterId && targetId === requesterId;
    const updateBody = { ...req.body };

    // Non-admin users must never be able to change email for any staff/manager account.
    if (!isAdminUser) {
      delete updateBody.username;
    }
    // Manager/Staff should not be able to change their own permissions/role.
    if (!isAdminUser && isSelf) {
      delete updateBody.role;
    }
    if (rolesControl["staff/id"]) {
      Users.findByIdAndUpdate(req.params.id, updateBody)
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
    } else if (rolesControl["staffonlyyou"]) {
      Users.findOneAndUpdate(
        {
          _id: req.params.id,
          "created_user.id": `${req.user._id}`,
        },
        updateBody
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

// post new items
exports.register = (req, res) => {
  new Users(req.body)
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
}

export default exports;

