import express from "express";
import CronJobsController from "../controllers/cronJobs.js";
import CartRemindersController from "../controllers/cartReminders.js";

const router = express.Router();



router.get("/updateProductPrice",CronJobsController.updateProductPriceController);
router.get("/updateTrackingStatus",CronJobsController.updateTrackingStatus);
router.get("/cartReminders", CartRemindersController.runCartRemindersController);

export default router;