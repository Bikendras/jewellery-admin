import express from "express";
import FilterMasterController from "../controllers/filterMaster.js";

const router = express.Router();

// get all items
router.route("/web").post(FilterMasterController.getWebMaster);
router.route("/app").post(FilterMasterController.getAppMaster);
router.route("/adminFilterList").post(FilterMasterController.adminFilterList);
router.route("/adminProductFilters").post(FilterMasterController.adminProductFilters);

export default router;
