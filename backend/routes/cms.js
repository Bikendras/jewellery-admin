import express from "express";
import passport from "passport";
import "../passport.js";

import CmsController from "../controllers/cms.js";

const router = express.Router();

//-------------Awards Routes----------------//
// get all items
router.route("/awards/").get(passport.authenticate("admin-jwt", { session: false }), CmsController.getAllAwards);
// post new items
router.route("/awards/add").post(passport.authenticate("admin-jwt", { session: false }), CmsController.addAwards);
// fetch data by id
router.route("/awards/:id").get(passport.authenticate("admin-jwt", { session: false }), CmsController.getByIdAwards);
// delete data by id
router.route("/awards/:id").delete(passport.authenticate("admin-jwt", { session: false }), CmsController.deleteByIdAwards);
// update data by id
router.route("/awards/:id").post(passport.authenticate("admin-jwt", { session: false }), CmsController.updateAwards);

router.route("/awardsList/").get(CmsController.getAwardsList);


// faq category routes
router.get("/faqCategory",passport.authenticate("admin-jwt", { session: false }), CmsController.getFaqsCategory);
router.get("/faqCategory/:id",passport.authenticate("admin-jwt", { session: false }), CmsController.getFaqsCategoryById);
router.post("/faqCategory",passport.authenticate("admin-jwt", { session: false }), CmsController.addFaqsCategory);
router.post("/faqCategory/:id",passport.authenticate("admin-jwt", { session: false }), CmsController.addFaqsCategory);
router.delete("/faqCategory/:id",passport.authenticate("admin-jwt", { session: false }), CmsController.deleteFaqsCategoryById);

// faq routes
/* router.get("/faq",passport.authenticate("admin-jwt", { session: false }), CmsController.getFaqs);
router.get("/faq/:id",passport.authenticate("admin-jwt", { session: false }), CmsController.getFaqsById);
router.post("/faq",passport.authenticate("admin-jwt", { session: false }), CmsController.addFaqs);
router.put("/faq/:id",passport.authenticate("admin-jwt", { session: false }), CmsController.addFaqs);
router.delete("/faq/:id",passport.authenticate("admin-jwt", { session: false }), CmsController.deleteFaqsById); */

//-------------Faq Routes----------------//
// get all items
router.route("/faqs/:category_id?").get(passport.authenticate("admin-jwt", { session: false }), CmsController.getAllFaqsByCategory);
router.route("/allFaqs").get(CmsController.allFaqs);
// post new items
router.route("/faqs/add").post(passport.authenticate("admin-jwt", { session: false }), CmsController.addFaqs);
// fetch data by id
//router.route("/faqs/:id").get(passport.authenticate("admin-jwt", { session: false }), CmsController.getByIdFaqs);
// delete data by id
router.route("/faqs/:id").delete(passport.authenticate("admin-jwt", { session: false }), CmsController.deleteByIdFaqs);
// update data by id
//router.route("/faqs/:id").post(passport.authenticate("admin-jwt", { session: false }), CmsController.updateFaqs);


export default router;
