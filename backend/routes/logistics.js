import express from "express";
import LogisticsController from "../controllers/logistics.js";

const router = express.Router();

router.post("/checkPinCode", LogisticsController.checkPinCode);
router.get("/trackOrder/:wayBill", LogisticsController.trackOrder);
router.get("/printShipment/:wayBill", LogisticsController.printShipment);
router.get("/printManifest/:wayBill", LogisticsController.printManifest);

export default router;