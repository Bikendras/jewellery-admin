import express from "express";
import passport from "passport";

import Orderstatus from "../models/orderstatus.model.js";
import Returnstatus from "../models/orderReturnStatus.model.js";

const router = express.Router();
const exports = {};

const title = "Order Status";
const roleTitle = "orderstatus";

const canReadOrderStatusItem = (rolesControl) =>
  Boolean(
    rolesControl?.superadmin ||
      rolesControl?.[roleTitle + "/list"] ||
      rolesControl?.[roleTitle + "/id"] ||
      rolesControl?.[roleTitle + "/add"] ||
      rolesControl?.[roleTitle + "view"],
  );

// get all getAllReturnStatus
exports.getAllReturnStatus = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/list"]) {
      Returnstatus.find()
        .sort({ order: 1 })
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
      Returnstatus.find({
        "created_user.id": `${req.user._id}`,
      })
        .sort({ order: 1 })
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
      Returnstatus.find()
        .sort({ order: 1 })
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
exports.getAll = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/list"]) {
      Orderstatus.find()
        .sort({ order: 1 })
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
      Orderstatus.find({
        "created_user.id": `${req.user._id}`,
      })
        .sort({ order: 1 })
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
      Orderstatus.find()
        .sort({ order: 1 })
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

// post new items
exports.add = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/add"]) {
      const body = { ...(req.body || {}) };
      if (body.order != null && body.order !== "") {
        body.order = Number(body.order);
      }
      new Orderstatus(body)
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
exports.getById = (req, res) => {
    const rolesControl = req.user.role;
    if (canReadOrderStatusItem(rolesControl)) {
      Orderstatus.findById(req.params.id)
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Orderstatus.findOne({
        _id: req.params.id,
        "created_user.id": `${req.user._id}`,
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

// delete data by id
exports.deleteById = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "delete"]) {
      Orderstatus.findByIdAndDelete(req.params.id)
        .then(() =>
          res.json({
            messagge: title + " Deleted",
            variant: "info",
          })
        )
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Orderstatus.deleteOne({
        _id: req.params.id,
        "created_user.id": `${req.user._id}`,
      })
        .then((resdata) => {
          if (resdata.deletedCount > 0) {
            res.json({
              messagge: title + " delete",
              variant: "success",
            });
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

function buildOrderStatusUpdatePayload(body) {
  const payload = {};
  if (body.title != null && String(body.title).trim()) {
    payload.title = String(body.title).trim();
  }
  if (body.order != null && body.order !== "") {
    const n = Number(body.order);
    if (Number.isFinite(n)) payload.order = n;
  }
  if (body.colorCode != null) {
    payload.colorCode = String(body.colorCode).trim();
  }
  if (body.className != null) {
    payload.className = String(body.className).trim();
  }
  if (body.image != null && String(body.image).trim()) {
    payload.image = String(body.image).trim();
  }
  if (body.type != null && String(body.type).trim()) {
    payload.type = String(body.type).trim();
  }
  return payload;
}

// update data by id
exports.update = (req, res) => {
    const rolesControl = req.user.role;
    const payload = buildOrderStatusUpdatePayload(req.body || {});
    if (!Object.keys(payload).length) {
      return res.json({
        messagge: "No valid fields to update",
        variant: "error",
      });
    }
    const updateOpts = { new: true, runValidators: true };

    if (rolesControl[roleTitle + "/id"]) {
      Orderstatus.findByIdAndUpdate(req.params.id, { $set: payload }, updateOpts)
        .then((doc) => {
          if (!doc) {
            return res.json({
              messagge: "Order status not found",
              variant: "error",
            });
          }
          return res.json({
            messagge: title + " Update",
            variant: "success",
            data: doc,
          });
        })
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Orderstatus.findOneAndUpdate(
        {
          _id: req.params.id,
          "created_user.id": `${req.user._id}`,
        },
        { $set: payload },
        updateOpts
      )
        .then((resdata) => {
          if (resdata) {
            res.json({
              messagge: title + " Update",
              variant: "success",
              data: resdata,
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

export default exports;

