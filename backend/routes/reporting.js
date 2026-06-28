import express from "express";
import passport from "passport";
import "../passport.js";

import ReportingController from "../controllers/reporting.js";

const router = express.Router();



router.post(
            "/topSellingProducts", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.topSellingProducts
        );
        
router.post(
            "/topReturnedProducts", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.topReturnedProducts
        );

router.post(
            "/categorywiseProducts", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.categorywiseProducts
        );
router.post(
            "/metalwiseProducts", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.metalwiseProducts
        );
router.post(
            "/stonewiseProducts", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.stonewiseProducts
        );

router.post(
            "/averageOrderValue", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.averageOrderValue
        );

router.post(
            "/productStats", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.productStats
        );

router.post(
            "/orderStats", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.orderStats
        );
router.post(
            "/totalRevenue", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.totalRevenue
        );

router.post(
            "/monthlyTransactions", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.monthlyTransactions
        );
  
router.post(
            "/dailyTransactions", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.dailyTransactions
        );

router.post(
            "/paymentTransactionLogs",
            passport.authenticate("admin-jwt", { session: false }),
            ReportingController.paymentTransactionLogs
        );

router.post(
            "/customerStats", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.customerStats
        );
  
router.post(
            "/monthlyCustomerBase", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.monthlyCustomerBase
        );
  
router.post(
            "/dailyCustomerBase", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.dailyCustomerBase
        );

router.post(
            "/topReferralCustomer", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.topReferralCustomer
        );
        
router.post(
            "/newlyAddedCustomer", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.newlyAddedCustomer
        );

router.post(
            "/topPerformingCustomer", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.topPerformingCustomer
        );

router.post(
            "/recentOrder", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.recentOrder
        );
        
router.post(
            "/recentReturn", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.recentReturn
        );

router.post(
            "/recentContactUs", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.recentContactUs
        );
router.post(
            "/recentCustomize", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.recentCustomize
        );
router.post(
            "/recentBulkOrder", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.recentBulkOrder
        );
router.post(
            "/activityLogs",
            passport.authenticate("admin-jwt", { session: false }),
            ReportingController.activityLogs
        );
router.post(
            "/categoryWiseInventory", 
            passport.authenticate("admin-jwt", { session: false }), 
            ReportingController.categoryWiseInventory
        );
  

export default router;
