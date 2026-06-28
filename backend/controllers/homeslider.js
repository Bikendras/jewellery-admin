import express from "express";
import passport from "passport";

import Homeslider from "../models/homeslider.model.js";
import HomePageSection from "../models/homePageSection.model.js";
import HomePageMedia from "../models/homePageMedia.model.js";
import Testimonial from "../models/testimonial.model.js";
import Blog from "../models/blog.model.js";
import Stats from "../models/stats.model.js";
import Categories from "../models/categories.model.js";
import Promises from "../models/promises.model.js";
import Occassions from "../models/occassions.model.js";
import Products from "../models/products.model.js";
import ProductMetalComponents from "../models/productMetalComponents.model.js";
import ProductVariantMetalDetails from "../models/productVariantMetalDetails.model.js";
import {
  canViewHomeContents,
  canEditHomeContents,
  canDeleteHomeContents,
  forbidden403,
} from "../utils/homeContentsPermissions.js";
import { enrichProductForBestSellerDisplay } from "../utils/listingPrice.js";

const bestSellerModels = {
  ProductMetalComponents,
  ProductVariantMetalDetails,
};

async function enrichBestSellerSection(data) {
  if (!data?.media?.length) return data;
  const plain = data.toObject ? data.toObject() : { ...data };
  for (let i = 0; i < plain.media.length; i++) {
    const row = plain.media[i];
    if (row?.product) {
      plain.media[i] = {
        ...row,
        product: await enrichProductForBestSellerDisplay(
          row.product,
          bestSellerModels,
        ),
      };
    }
  }
  return plain;
}

async function enrichBestSellerSectionsInList(sections) {
  if (!Array.isArray(sections) || !sections.length) return sections;
  for (let si = 0; si < sections.length; si++) {
    const section = sections[si];
    if (section?.section !== "bestSeller" || !Array.isArray(section.media)) {
      continue;
    }
    const plainSection = section.toObject
      ? section.toObject({ virtuals: true })
      : { ...section };
    for (let i = 0; i < plainSection.media.length; i++) {
      const row = plainSection.media[i];
      if (row?.product) {
        plainSection.media[i] = {
          ...(row.toObject ? row.toObject({ virtuals: true }) : row),
          product: await enrichProductForBestSellerDisplay(
            row.product,
            bestSellerModels,
          ),
        };
      }
    }
    sections[si] = plainSection;
  }
  return sections;
}

/** Root categories only (matches storefront “OUR CATEGORIES” / parent=null in admin). */
const rootCategoryMatch = {
  $or: [{ categories_id: null }, { categories_id: { $exists: false } }],
};

const router = express.Router();
const exports = {};

const title = "Home Slider";

async function ensureNoHomeSectionDeletionWithoutPermission({
  canDelete,
  sectionDetails,
  sectionType,
  newIds,
}) {
  if (canDelete) return;
  if (!sectionDetails?._id) return;
  const normalizedNew = new Set(
    (Array.isArray(newIds) ? newIds : [])
      .filter(Boolean)
      .map((id) => String(id))
  );

  let Model;
  switch (sectionType) {
    case "media":
      Model = HomePageMedia;
      break;
    case "blog":
      Model = Blog;
      break;
    case "testimonial":
      Model = Testimonial;
      break;
    case "stats":
      Model = Stats;
      break;
    default:
      return;
  }

  const existing = await Model.find({ section: sectionDetails._id })
    .select("_id")
    .lean();
  const existingIds = (existing || []).map((d) => String(d._id));
  const removed = existingIds.filter((id) => !normalizedNew.has(id));
  if (removed.length) {
    const err = new Error("Delete not allowed");
    // attach a flag so caller can turn into a 403 response
    err.code = "HOME_SLIDER_DELETE_FORBIDDEN";
    throw err;
  }
}

async function syncBestSellerMediaFromProduct(media) {
  const rawId =
    media.product && media.product._id ? media.product._id : media.product;
  if (!rawId) {
    throw new Error("Product is required for each Best Seller item");
  }
  const prod = await Products.findById(rawId)
    .populate({ path: "allImages" })
    .populate({ path: "variant_products" })
    .lean();
  if (!prod) {
    throw new Error("Product not found");
  }
  const imgs = (prod.allImages || [])
    .slice()
    .sort((a, b) => (a.order || 0) - (b.order || 0));
  let imgPath = imgs[0]?.image || "";
  if (!imgPath && media._id) {
    const existing = await HomePageMedia.findById(media._id)
      .select("image")
      .lean();
    if (existing?.image) imgPath = existing.image;
  }
  const webBase = (
    process.env.WEB_URL ||
    process.env.EMAIL_PUBLIC_WEB_URL ||
    ""
  ).replace(/\/$/, "");
  const productPath = `/product/${prod.seo}`;
  const fullUrl = webBase ? `${webBase}${productPath}` : productPath;
  return {
    ...media,
    product: rawId,
    image: imgPath || "",
    url: fullUrl,
  };
}

exports.getBanner = async (req,res)=>{
  var section = req.params.section;
  var device = req.params.device;
  if (!canViewHomeContents(req.user)) {
    return forbidden403(res);
  }
  try{
    let populate;
    switch (section) {
      case "blog":
        populate = "blog"
        break;
      case "testimonial":
        populate = "testimonial"
        break;
      case "stats":
        populate = "stats"
        break;
      default:
        populate = "media"
        break;
    }
    let query = HomePageSection.findOne({ section: section, device: device });
    if (populate === "media" && section === "bestSeller") {
      query = query.populate({
        path: "media",
        options: { sort: { order: 1 } },
        populate: {
          path: "product",
          populate: [
            { path: "allImages" },
            { path: "variant_products" },
          ],
        },
      });
    } else if (populate === "media") {
      query = query.populate({
        path: "media",
        options: { sort: { order: 1 } },
      });
    } else {
      query = query.populate(populate);
    }
    var data = await query;
    if (section === "bestSeller" && data) {
      data = await enrichBestSellerSection(data);
    }
    res.json(data);
  }
  catch(err){
    return res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
}

exports.addBanner = async(req,res) =>{
  var section = req.params.section;
  var device = req.params.device;
  const canEdit = canEditHomeContents(req.user);
  const canDelete = canDeleteHomeContents(req.user);
  if (!canEdit && !canDelete) {
    return forbidden403(res);
  }
  try{
    var mediaDetails = req.body.media;
    var blogDetails = req.body.blog;
    var testimonialDetails = req.body.testimonial;
    var statDetails = req.body.stats;

    if (!canEdit) {
      const sectionDetails = await HomePageSection.findOne({
        section,
        device,
      });
      if (!sectionDetails) {
        return forbidden403(res);
      }
      const assertDeleteOnlyIds = (items, label) => {
        if (!Array.isArray(items)) return;
        if (items.some((row) => !row?._id)) {
          const err = new Error(`Add not allowed (${label})`);
          err.code = "HOME_SLIDER_EDIT_FORBIDDEN";
          throw err;
        }
      };
      assertDeleteOnlyIds(mediaDetails, "media");
      assertDeleteOnlyIds(blogDetails, "blog");
      assertDeleteOnlyIds(testimonialDetails, "testimonial");
      assertDeleteOnlyIds(statDetails, "stats");

      if (mediaDetails) {
        await ensureNoHomeSectionDeletionWithoutPermission({
          canDelete: true,
          sectionDetails,
          sectionType: "media",
          newIds: mediaDetails.map((m) => m?._id).filter(Boolean),
        });
        const mediaIds = mediaDetails.map((m) => m._id).filter(Boolean);
        if (mediaIds.length) {
          await HomePageMedia.deleteMany({
            section: sectionDetails,
            _id: { $nin: mediaIds },
          });
        } else {
          await HomePageMedia.deleteMany({ section: sectionDetails });
        }
      } else if (blogDetails) {
        await ensureNoHomeSectionDeletionWithoutPermission({
          canDelete: true,
          sectionDetails,
          sectionType: "blog",
          newIds: blogDetails.map((b) => b?._id).filter(Boolean),
        });
        const blogIds = blogDetails.map((b) => b._id).filter(Boolean);
        if (blogIds.length) {
          await Blog.deleteMany({
            section: sectionDetails,
            _id: { $nin: blogIds },
          });
        } else {
          await Blog.deleteMany({ section: sectionDetails });
        }
      } else if (testimonialDetails) {
        await ensureNoHomeSectionDeletionWithoutPermission({
          canDelete: true,
          sectionDetails,
          sectionType: "testimonial",
          newIds: testimonialDetails.map((t) => t?._id).filter(Boolean),
        });
        const testimonialIds = testimonialDetails
          .map((t) => t._id)
          .filter(Boolean);
        if (testimonialIds.length) {
          await Testimonial.deleteMany({
            section: sectionDetails,
            _id: { $nin: testimonialIds },
          });
        } else {
          await Testimonial.deleteMany({ section: sectionDetails });
        }
      } else if (statDetails) {
        await ensureNoHomeSectionDeletionWithoutPermission({
          canDelete: true,
          sectionDetails,
          sectionType: "stats",
          newIds: statDetails.map((s) => s?._id).filter(Boolean),
        });
        const statIds = statDetails.map((s) => s._id).filter(Boolean);
        if (statIds.length) {
          await Stats.deleteMany({
            section: sectionDetails,
            _id: { $nin: statIds },
          });
        } else {
          await Stats.deleteMany({ section: sectionDetails });
        }
      } else {
        const err = new Error("Edit not allowed");
        err.code = "HOME_SLIDER_EDIT_FORBIDDEN";
        throw err;
      }
      return res.json({
        messagge: title + " Updated",
        master: "success",
      });
    }

    var sectionDetails = await HomePageSection.findOneAndUpdate(
                                    {section: section, device:device},
                                    {$set:req.body},
                                    {
                                      upsert:true,
                                      new: true
                                    }
                                  );
    if(mediaDetails){
      await ensureNoHomeSectionDeletionWithoutPermission({
        canDelete,
        sectionDetails,
        sectionType: "media",
        newIds: mediaDetails.map((m) => m?._id).filter(Boolean),
      });
      var mediaIds = [];
      for(const mediaRaw of mediaDetails){
        let media = { ...mediaRaw };
        media.created_user = req.body.created_user;
        if (media.product && typeof media.product === "object" && media.product._id) {
          media.product = media.product._id;
        }
        if (section === "bestSeller") {
          try {
            media = await syncBestSellerMediaFromProduct(media);
          } catch (e) {
            return res.json({
              messagge: String(e.message || e),
              variant: "error",
              master: "error",
            });
          }
        }
        let mediaId;
        if(media._id){
          mediaId = media._id;
          await HomePageMedia.updateOne({_id: media._id},{$set:media})
        }
        else{
          media.section = sectionDetails
          var newMedia = await new HomePageMedia(media).save();
          mediaId = newMedia._id;
        }
        
        mediaIds.push(mediaId);
      }
      if(mediaIds.length>0)
        await HomePageMedia.deleteMany({section:sectionDetails, _id:{$nin:mediaIds}});
    }
    else if(blogDetails){
      await ensureNoHomeSectionDeletionWithoutPermission({
        canDelete,
        sectionDetails,
        sectionType: "blog",
        newIds: blogDetails.map((b) => b?._id).filter(Boolean),
      });
      var blogIds = [];
      for(const blog of blogDetails){
        let blogId;
        blog.created_user = req.body.created_user;
        if(blog._id){
          blogId = blog._id;
          await Blog.updateOne({_id: blog._id},{$set:blog})
        }
        else{
          blog.section = sectionDetails
          var newMedia = await new Blog(blog).save();
          blogId = newMedia._id;
        }
        
        blogIds.push(blogId);
      }
      if(blogIds.length>0)
        await Blog.deleteMany({section:sectionDetails, _id:{$nin:blogIds}});
    }
    else if(testimonialDetails){
      await ensureNoHomeSectionDeletionWithoutPermission({
        canDelete,
        sectionDetails,
        sectionType: "testimonial",
        newIds: testimonialDetails.map((t) => t?._id).filter(Boolean),
      });
      var testimonialIds = [];
      for(const testimonial of testimonialDetails){
        let testimonialId;
        testimonial.created_user = req.body.created_user;
        if(testimonial._id){
          testimonialId = testimonial._id;
          await Testimonial.updateOne({_id: testimonial._id},{$set:testimonial})
        }
        else{
          testimonial.section = sectionDetails
          var newMedia = await new Testimonial(testimonial).save();
          testimonialId = newMedia._id;
        }
        
        testimonialIds.push(testimonialId);
      }
      if(testimonialIds.length>0)
        await Testimonial.deleteMany({section:sectionDetails, _id:{$nin:testimonialIds}});
    }
    else if(statDetails){
      await ensureNoHomeSectionDeletionWithoutPermission({
        canDelete,
        sectionDetails,
        sectionType: "stats",
        newIds: statDetails.map((s) => s?._id).filter(Boolean),
      });
      var statIds = [];
      for(const stat of statDetails){
        let statId;
        stat.created_user = req.body.created_user;
        if(stat._id){
          statId = stat._id;
          await Stats.updateOne({_id: stat._id},{$set:stat})
        }
        else{
          stat.section = sectionDetails
          var newMedia = await new Stats(stat).save();
          statId = newMedia._id;
        }
        
        statIds.push(statId);
      }
      if(statIds.length>0)
        await Stats.deleteMany({section:sectionDetails, _id:{$nin:statIds}});
    }
    
    return res.json({
      messagge: title + " Added",
      master: "success",
    })
  }
  catch(err){
    if (
      err?.code === "HOME_SLIDER_DELETE_FORBIDDEN" ||
      err?.code === "HOME_SLIDER_EDIT_FORBIDDEN"
    ) {
      return res.status(403).json({
        message: {
          messagge:
            err?.code === "HOME_SLIDER_EDIT_FORBIDDEN"
              ? "You are not authorized to edit Home Contents"
              : "You are not authorized to delete Home Contents",
          variant: "error",
        },
      });
    }
    return res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
}

exports.getWebHomePage = async (req,res) =>{
  try{
    // Must sort by `order` — otherwise .limit(10) returns an arbitrary 10 docs and the
    // storefront misses or mis-orders categories (e.g. orders 1–5 vs 6–15).
    var categoryData = await Categories.find({
      showOnWeb: true,
      ...rootCategoryMatch,
    })
      .sort({ order: 1 })
      .limit(100)
      .lean();
    var promiseData = await Promises.find({showOnWeb:true});
    var occassionData = await Occassions.find({showOnWeb:true});
    var sectionData = await HomePageSection
                            .find({device:{$in:["web","common"]}})
                            .populate({
                              path: "media",
                              options: { sort: { order: 1 } },
                              populate: {
                                path: "product",
                                populate: [
                                  { path: "allImages" },
                                  { path: "variant_products" },
                                ],
                              },
                            })
                            .populate("blog")
                            .populate("testimonial")
                            .populate("stats");

    await enrichBestSellerSectionsInList(sectionData);

    var premiumProducts = await Products.aggregate([
      {
        $match: { isActive: true, isDeleted:{$ne:true}, features:"premium" },
      },
      {
        $lookup: {
          from: "productvariants",
          localField: "_id",
          foreignField: "product",
          as: "variantProduct",
        }
      },
      {
        $lookup: {
          from: "productimages",
          localField: "_id",
          foreignField: "product_id",
          as: "allImages",
        },
      },
      { $limit: 8 },
    ])

    var onSaleProducts = await Products.aggregate([
      {
        $match: { isActive: true, isDeleted:{$ne:true}, features:"featured" },
      },
      {
        $lookup: {
          from: "productvariants",
          localField: "_id",
          foreignField: "product",
          as: "variantProduct",
        }
      },
      {
        $lookup: {
          from: "productimages",
          localField: "_id",
          foreignField: "product_id",
          as: "allImages",
        },
      },
      { $limit: 8 },
    ])

    res.json({
      category: categoryData,
      promise: promiseData,
      occassion: occassionData,
      section: sectionData,
      onSaleProducts,
      premiumProducts
    })
  }
  catch(err){
    return res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
}

exports.getAppHomePage = async (req,res) =>{
  try{
    var categoryData = await Categories.find({
      showOnApp: true,
      ...rootCategoryMatch,
    })
      .sort({ order: 1 })
      .limit(100)
      .lean();
    var promiseData = await Promises.find({showOnApp:true});
    var occassionData = await Occassions.find({showOnApp:true});
    var sectionData = await HomePageSection
                            .find({device:{$in:["app","common"]}})
                            .populate("media")
                            .populate("blog")
                            .populate("testimonial")
                            .populate("stats");

    var premiumProducts = await Products.aggregate([
      {
        $match: { isActive: true, isDeleted:{$ne:true}, features:"premium" },
      },
      {
        $lookup: {
          from: "productvariants",
          localField: "_id",
          foreignField: "product",
          as: "variantProduct",
        }
      },
      {
        $lookup: {
          from: "productimages",
          localField: "_id",
          foreignField: "product_id",
          as: "allImages",
        },
      },
      { $limit: 4 },
    ])

    var onSaleProducts = await Products.aggregate([
      {
        $match: { isActive: true, isDeleted:{$ne:true}, features:"featured" },
      },
      {
        $lookup: {
          from: "productvariants",
          localField: "_id",
          foreignField: "product",
          as: "variantProduct",
        }
      },
      {
        $lookup: {
          from: "productimages",
          localField: "_id",
          foreignField: "product_id",
          as: "allImages",
        },
      },
      { $limit: 4 },
    ])

    res.json({
      category: categoryData,
      promise: promiseData,
      occassion: occassionData,
      section: sectionData,
      onSaleProducts,
      premiumProducts
    })
  }
  catch(err){
    return res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
}

// get all items
exports.getAll = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/list"]) {
      Homeslider.find()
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
      Homeslider.find({
        "created_user.id": `${req.user._id}`,
      })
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

// update active data by id
exports.updateActive = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/id"]) {
      Homeslider.findByIdAndUpdate(req.params.id, req.body)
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
      new Homeslider(req.body)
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
    if (rolesControl[roleTitle + "/list"]) {
      Homeslider.findById(req.params.id)
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Homeslider.findOne({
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
      Homeslider.findByIdAndDelete(req.params.id)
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
      Homeslider.deleteOne({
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

// update data by id
exports.update = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/id"]) {
      Homeslider.findByIdAndUpdate(req.params.id, req.body)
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
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Homeslider.findOneAndUpdate(
        {
          _id: req.params.id,
          "created_user.id": `${req.user._id}`,
        },
        req.body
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

exports.getAllPublic = (req, res) => {
  Homeslider.find(
    { isActive: true },
    { title: 1, description: 1, link: 1, image: 1, _id: 1, categories_id: 1 }
  )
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
}

export default exports;
