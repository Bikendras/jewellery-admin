import express from "express";
import Turkey from "../models/turkey.model.js";

const router = express.Router();
const exports = {};

// get all items
exports.getAll = (req, res) => {
  Turkey.find().then((data) => res.json(data));
}

// get item
exports.getById = (req, res) => {
  Turkey.find({ name: req.params.id }).then((data) => res.json(data));
}

export default exports;

