import express from "express";
import Country from "../models/country.model.js";

const router = express.Router();
const exports = {};

// get all items
exports.getAll = (req, res) => {
  Country.find().then((data) => res.json(data));
};

// get item
exports.getById = (req, res) => {
  Country.find({ name: req.params.id }).then((data) => res.json(data));
};

export default exports;
