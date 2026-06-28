import express from "express";
import passport from "passport";
import "../passport.js";

import MastersController from "../controllers/masters.js";
 
const router = express.Router();

router.get("/getStates", MastersController.getStates);

//-------------Purchase Include Routes----------------//
// get all items
router.route("/purchaseIncludes/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllPurchaseInclude);
// post new items
router.route("/purchaseIncludes/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addPurchaseInclude);
// fetch data by id
router.route("/purchaseIncludes/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdPurchaseInclude);
// delete data by id
router.route("/purchaseIncludes/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdPurchaseInclude);
// update data by id
router.route("/purchaseIncludes/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updatePurchaseInclude);


//-------------Promise Routes----------------//
// get all items
router.route("/promises/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllPromise);
// post new items
router.route("/promises/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addPromise);
// fetch data by id
router.route("/promises/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdPromise);
// delete data by id
router.route("/promises/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdPromise);
// update data by id
router.route("/promises/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updatePromise);


//-------------Occassion Routes----------------//
// get all items
router.route("/occassions/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllOccassion);
// post new items
router.route("/occassions/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addOccassion);
// fetch data by id
router.route("/occassions/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdOccassion);
// delete data by id
router.route("/occassions/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdOccassion);
// update data by id
router.route("/occassions/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateOccassion);

//-------------Tags Routes----------------//
// get all items
router.route("/tags/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllTags);
// post new items
router.route("/tags/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addTags);
// fetch data by id
router.route("/tags/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdTags);
// delete data by id
router.route("/tags/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdTags);
// update data by id
router.route("/tags/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateTags);

//-------------Tax Types Routes----------------//
router.route("/taxTypes/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllTaxTypes);
router.route("/taxTypes/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addTaxTypes);
router.route("/taxTypes/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdTaxTypes);
router.route("/taxTypes/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdTaxTypes);
router.route("/taxTypes/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateTaxTypes);

//-------------Certification Routes----------------//
// get all items
router.route("/certifications/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllCertification);
// post new items
router.route("/certifications/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addCertification);
// fetch data by id
router.route("/certifications/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdCertification);
// delete data by id
router.route("/certifications/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdCertification);
// update data by id
router.route("/certifications/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateCertification);


//-------------Metals Routes----------------//
// get all items
router.route("/metalsWithVariants/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllMetalsWithVariants);
router.route("/metals/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllMetals);
// post new items
router.route("/metals/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addEditMetals);
// fetch data by id
router.route("/metals/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdMetals);
// delete data by id
router.route("/metals/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdMetals);
// update data by id
router.route("/metals/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateMetals);



//-------------Metal Colors Routes----------------//
// get all items
router.route("/metalcolors/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllMetalColors);
// post new items
router.route("/metalcolors/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addMetalColors);
// fetch data by id
router.route("/metalcolors/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdMetalColors);
// delete data by id
router.route("/metalcolors/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdMetalColors);
// update data by id
router.route("/metalcolors/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateMetalColors);


//-------------Stones Routes----------------//
// get all items
router.route("/stonesWithVariants/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllStonesWithVariants);
router.route("/stonesWithVariantsPricing/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllStonesWithVariantsPricing);
router.route("/stones/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllStones);
// post new items
router.route("/stones/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addStones);
// fetch data by id
router.route("/stones/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdStones);
// delete data by id
router.route("/stones/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdStones);
// update data by id
router.route("/stones/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateStones);

//-------------Stones Variant Routes----------------//
// get all items
router.route("/stoneVariants/:stoneId/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllStoneVariants);
// post new items
router.route("/stoneVariants/:stoneId/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addStoneVariants);
// fetch data by id
router.route("/stoneVariants/:stoneId/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdStoneVariants);
// delete data by id
router.route("/stoneVariants/:stoneId/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdStoneVariants);
// update data by id
router.route("/stoneVariants/:stoneId/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateStoneVariants);

//-------------Stone Colors Routes----------------//
// get all items
router.route("/stonecolors/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllStoneColors);
// post new items
router.route("/stonecolors/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addStoneColors);
// fetch data by id
router.route("/stonecolors/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdStoneColors);
// delete data by id
router.route("/stonecolors/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdStoneColors);
// update data by id
router.route("/stonecolors/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateStoneColors);


//-------------Diamond Variant Routes----------------//
// get all items
router.route("/diamondVariants/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllDiamondVariants);
// post new items
router.route("/diamondVariants/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addDiamondVariants);
// fetch data by id
router.route("/diamondVariants/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdDiamondVariants);
// delete data by id
router.route("/diamondVariants/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdDiamondVariants);
// update data by id
router.route("/diamondVariants/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateDiamondVariants);

//-------------Purity Routes----------------//
// get all items
router.route("/purity/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllPurity);
// post new items
router.route("/purity/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addPurity);
// fetch data by id
router.route("/purity/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdPurity);
// delete data by id
router.route("/purity/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdPurity);
// update data by id
router.route("/purity/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updatePurity);

//-------------Faq Routes----------------//
// get all items
router.route("/faqs/:category_id?").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllFaqsByCategory);
router.route("/faqsByCategory/:category_id").get(MastersController.getPubFaqsByCategory);
// post new items
router.route("/faqs/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addFaqs);
// fetch data by id
//router.route("/faqs/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdFaqs);
// delete data by id
router.route("/faqs/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdFaqs);
// update data by id
//router.route("/faqs/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateFaqs);


//-------------Pricing Routes----------------//
// Metal Pricing
router.route("/pricing/metal").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateMetalPricing);
router.route("/pricing/stone").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateStonePricing);
router.route("/pricing/stone").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getStonePricing);
router.route("/pricing/diamond").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateDiamondPricing);
router.route("/pricing/diamond").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getDiamondPricing);
router.route("/diamondWithVariantsPricing/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllDiamondWithVariantsPricing);

//-------------Vendors Routes----------------//
// get all items
router.route("/vendors/").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getAllVendors);
// post new items
router.route("/vendors/add").post(passport.authenticate("admin-jwt", { session: false }), MastersController.addVendors);
// fetch data by id
router.route("/vendors/:id").get(passport.authenticate("admin-jwt", { session: false }), MastersController.getByIdVendors);
// delete data by id
router.route("/vendors/:id").delete(passport.authenticate("admin-jwt", { session: false }), MastersController.deleteByIdVendors);
// update data by id
router.route("/vendors/:id").post(passport.authenticate("admin-jwt", { session: false }), MastersController.updateVendors);



export default router;
