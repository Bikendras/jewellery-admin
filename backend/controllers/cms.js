import WebFaqs from "../models/webFaq.model.js";
import WebFaqsCategory from "../models/webFaqCategory.model.js";
import Awards from "../models/awards.model.js";
import {
  canViewHomeContents,
  canEditHomeContents,
  canAddHomeContents,
  canDeleteHomeContents,
  forbidden403,
} from "../utils/homeContentsPermissions.js";
import { logActivity } from "../utils/activityLogger.js";

const exports = {};

const title = "Masters";
const roleTitle = "masters";

//-------------Awards Controllers----------------//
//getAwardsList
exports.getAwardsList = async (req, res) => {
  try {
    var list = await Awards.find().sort({ createdAt: -1 });
    return res.json({
      messagge: "Award Details fetched successfully",
      variant: "success",
      result: list,
    });
  } catch (error) {
    return res.json({
      messagge: "Error:( " + error.message,
      variant: "error",
    });
  }
};
// get all items
exports.getAllAwards = (req, res) => {
  const rolesControl = req.user.role;
  if (rolesControl[roleTitle + "/list"]) {
    Awards.find()
      .sort({ createdAt: -1 })
      .then((data) => {
        res.json(data);
      })
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          master: "error",
        }),
      );
  } else if (rolesControl[roleTitle + "onlyyou"]) {
    Awards.find({
      "created_user.id": `${req.user._id}`,
    })
      .sort({ createdAt: -1 })
      .then((data) => {
        res.json(data);
      })
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          master: "error",
        }),
      );
  } else {
    res.status(403).json({
      message: {
        messagge: "You are not authorized, go away!",
        master: "error",
      },
    });
  }
};

// post new items
exports.addAwards = (req, res) => {
  const rolesControl = req.user.role;
  if (rolesControl[roleTitle + "/add"]) {
    new Awards(req.body)
      .save()

      .then(() =>
        res.json({
          messagge: title + " Added",
          master: "success",
        }),
      )
      .catch((err) =>
        res.json({
          messagge: " Error: " + err,
          master: "error",
        }),
      );
  } else {
    res.status(403).json({
      message: {
        messagge: "You are not authorized, go away!",
        master: "error",
      },
    });
  }
};

// fetch data by id
exports.getByIdAwards = (req, res) => {
  const rolesControl = req.user.role;
  if (rolesControl[roleTitle + "/list"]) {
    Awards.findById(req.params.id)
      .then((data) => res.json(data))
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          master: "error",
        }),
      );
  } else if (rolesControl[roleTitle + "onlyyou"]) {
    Awards.findOne({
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
              master: "error",
            },
          });
        }
      })
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          master: "error",
        }),
      );
  } else {
    res.status(403).json({
      message: {
        messagge: "You are not authorized, go away!",
        master: "error",
      },
    });
  }
};

// delete data by id
exports.deleteByIdAwards = (req, res) => {
  const rolesControl = req.user.role;
  if (rolesControl[roleTitle + "delete"]) {
    Awards.findByIdAndDelete(req.params.id)
      .then(() =>
        res.json({
          messagge: title + " Deleted",
          master: "info",
        }),
      )
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          master: "error",
        }),
      );
  } else if (rolesControl[roleTitle + "onlyyou"]) {
    Awards.deleteOne({
      _id: req.params.id,
      "created_user.id": `${req.user._id}`,
    })
      .then((resdata) => {
        if (resdata.deletedCount > 0) {
          res.json({
            messagge: title + " delete",
            master: "success",
          });
        } else {
          res.status(403).json({
            message: {
              messagge: "You are not authorized, go away!",
              master: "error",
            },
          });
        }
      })
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          master: "error",
        }),
      );
  } else {
    res.status(403).json({
      message: {
        messagge: "You are not authorized, go away!",
        master: "error",
      },
    });
  }
};

// update data by id
exports.updateAwards = (req, res) => {
  const rolesControl = req.user.role;
  if (rolesControl[roleTitle + "/id"]) {
    Awards.findByIdAndUpdate(req.params.id, req.body)
      .then(() =>
        res.json({
          messagge: title + " Update",
          master: "success",
        }),
      )
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          master: "error",
        }),
      );
  } else if (rolesControl[roleTitle + "onlyyou"]) {
    Awards.findOneAndUpdate(
      {
        _id: req.params.id,
        "created_user.id": `${req.user._id}`,
      },
      req.body,
    )
      .then((resdata) => {
        if (resdata) {
          res.json({
            messagge: title + " Update",
            master: "success",
          });
        } else {
          res.json({
            messagge: " You are not authorized, go away!",
            master: "error",
          });
        }
      })
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          master: "error",
        }),
      );
  } else {
    res.status(403).json({
      message: {
        messagge: "You are not authorized, go away!",
        master: "error",
      },
    });
  }
};

//-------------Web Faq Category Controllers------------//
//get faq category
exports.getFaqsCategory = async (req, res) => {
  if (!canViewHomeContents(req.user)) {
    return forbidden403(res);
  }
  try {
    var allCategories = await WebFaqsCategory.find({});
    return res.json({
      success: true,
      message: "Success",
      result: allCategories,
    });
  } catch (error) {
    return res.json({
      success: false,
      message: error,
    });
  }
};
//get by id
exports.getFaqsCategoryById = async (req, res) => {
  if (!canViewHomeContents(req.user)) {
    return forbidden403(res);
  }
  try {
    var id = req.params.id;
    var allCategories = await WebFaqsCategory.findOne({ _id: id });
    return res.json({
      success: true,
      message: "Success",
      result: allCategories,
    });
  } catch (error) {
    return res.json({
      success: false,
      message: error,
    });
  }
};
//add faq category
exports.addFaqsCategory = async (req, res) => {
  const id = req.params.id;
  const isUpdate = Boolean(id && String(id).trim());
  if (isUpdate) {
    if (!canEditHomeContents(req.user)) return forbidden403(res);
  } else if (!canAddHomeContents(req.user)) {
    return forbidden403(res);
  }
  try {
    var { name, created_user } = req.body;
    if (isUpdate) {
      await WebFaqsCategory.updateOne(
        { _id: id },
        { $set: { name: name, created_user: created_user } },
      );
      await logActivity({
        req,
        action: "cms_faq_category_updated",
        entityType: "cms_faq_category",
        entityId: id,
        description: `Updated category in FAQ - ${String(name || "").trim()} (${id})`,
        metadata: { categoryId: id, categoryName: String(name || "").trim() },
      });
    } else {
      const created = await new WebFaqsCategory({
        name: name,
        created_user: created_user,
      }).save();
      await logActivity({
        req,
        action: "cms_faq_category_created",
        entityType: "cms_faq_category",
        entityId: created?._id,
        description: `Added new category in FAQ - ${String(name || "").trim()} (${created?._id})`,
        metadata: {
          categoryId: created?._id,
          categoryName: String(name || "").trim(),
        },
      });
    }
    return res.json({
      success: true,
      message: "Success",
    });
  } catch (error) {
    return res.json({
      success: false,
      message: error,
    });
  }
};
//delete faq category
exports.deleteFaqsCategoryById = async (req, res) => {
  if (!canEditHomeContents(req.user)) {
    return forbidden403(res);
  }
  try {
    var id = req.params.id;
    const cat = await WebFaqsCategory.findById(id).select("name").lean();
    const categoryName = String(cat?.name || "").trim() || id;
    await WebFaqsCategory.deleteOne({ _id: id });
    await logActivity({
      req,
      action: "cms_faq_category_deleted",
      entityType: "cms_faq_category",
      entityId: id,
      description: `Deleted FAQ category - ${categoryName} (${id})`,
      metadata: { categoryId: id, categoryName },
    });
    return res.json({
      success: true,
      message: "Success",
    });
  } catch (error) {
    return res.json({
      success: false,
      message: error,
    });
  }
};

//-------------Faqs Controllers----------------//
// get all items
exports.getAllFaqsByCategory = (req, res) => {
  const category_id = req.params.category_id;
  if (!canViewHomeContents(req.user)) {
    return forbidden403(res);
  }
  WebFaqs.find({ typeId: category_id })
    .sort({ createdAt: -1 })
    .then((data) => {
      res.json(data);
    })
    .catch((err) =>
      res.json({
        messagge: "Error: " + err,
        master: "error",
      }),
    );
};

// post new items
exports.addFaqs = async (req, res) => {
  try {
    var typeId = req.body.typeId != "" ? req.body.typeId : null;
    var allFaqs = req.body.faqs || [];
    const hasNew = allFaqs.some((faq) => !faq._id);
    const hasUpdates = allFaqs.some((faq) => faq._id);

    if (hasNew && !canAddHomeContents(req.user)) {
      return forbidden403(res);
    }
    if (hasUpdates && !canEditHomeContents(req.user)) {
      return forbidden403(res);
    }
    if (!hasNew && !hasUpdates) {
      return forbidden403(res);
    }

    var allFaqIds = [];
    for (const faq of allFaqs) {
      let faqId;
      if (typeId) faq.typeId = typeId;
      faq.created_user = req.body.created_user;
      if (faq._id) {
        if (!canEditHomeContents(req.user)) return forbidden403(res);
        faqId = faq._id;
        await WebFaqs.findByIdAndUpdate(faqId, faq);
      } else {
        if (!canAddHomeContents(req.user)) return forbidden403(res);
        const newFaq = await new WebFaqs(faq).save();
        faqId = newFaq._id;
      }
      allFaqIds.push(faqId);
    }
    if (allFaqIds.length > 0 && !canDeleteHomeContents(req.user)) {
      const existing = await WebFaqs.find({ typeId }).select("_id").lean();
      const removed = existing.some(
        (row) => !allFaqIds.find((id) => String(id) === String(row._id)),
      );
      if (removed) return forbidden403(res);
    }
    if (allFaqIds.length > 0) {
      await WebFaqs.deleteMany({ typeId, _id: { $nin: allFaqIds } });
    }

    let created = 0;
    let updated = 0;
    for (const faq of allFaqs) {
      let faqId;
      if (typeId) faq.typeId = typeId;
      faq.created_user = req.body.created_user;
      if (faq._id) {
        faqId = faq._id;
        await WebFaqs.findByIdAndUpdate(faqId, faq);
        updated += 1;
      } else {
        var newFaq = await new WebFaqs(faq).save();
        faqId = newFaq._id;
        created += 1;
      }
      allFaqIds.push(faqId);
    }
    let removed = 0;
    if (allFaqIds.length > 0) {
      const del = await WebFaqs.deleteMany({
        typeId: typeId,
        _id: { $nin: allFaqIds },
      });
      removed = del?.deletedCount || 0;
    }
    let categoryName = "General";
    if (typeId) {
      const cat = await WebFaqsCategory.findById(typeId).select("name").lean();
      if (cat?.name) categoryName = String(cat.name).trim();
    }
    let description = "";
    if (!typeId && created > 0) {
      // FAQs saved without selecting category
      description = "Added new FAQ";
    } else if (created > 0) {
      description = `Added new FAQs for ${categoryName} (${typeId})`;
    } else if (updated > 0 || removed > 0) {
      description = `Updated  FAQs for "${categoryName}" (${typeId})`;
    } else {
      description = `Updated  FAQs for "${categoryName}" (${typeId})`;
    }
    await logActivity({
      req,
      action: "cms_faqs_updated",
      entityType: "cms_faq",
      entityId: typeId,
      description,
      metadata: { typeId, categoryName, created, updated, removed },
    });

    return res.json({
      messagge: title + " Added",
      master: "success",
    });
  } catch (error) {
    return res.json({
      messagge: " Error: " + error,
      master: "error",
    });
  }
};

// fetch data by id
exports.getByIdFaqs = (req, res) => {
  const rolesControl = req.user.role;
  if (rolesControl[roleTitle + "/list"]) {
    WebFaqs.findById(req.params.id)
      .then((data) => res.json(data))
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          master: "error",
        }),
      );
  } else if (rolesControl[roleTitle + "onlyyou"]) {
    WebFaqs.findOne({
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
              master: "error",
            },
          });
        }
      })
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          master: "error",
        }),
      );
  } else {
    res.status(403).json({
      message: {
        messagge: "You are not authorized, go away!",
        master: "error",
      },
    });
  }
};

// delete data by id
  exports.deleteByIdFaqs = (req, res) => {
    if (!canDeleteHomeContents(req.user)) {
      return forbidden403(res);
    }
    WebFaqs.findByIdAndDelete(req.params.id)
      .then(() =>
        res.json({
          messagge: title + " Deleted",
          master: "info",
        })
      )
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          master: "error",
        })
      );
  };
 
// update data by id
exports.updateFaqs = (req, res) => {
  const rolesControl = req.user.role;
  if (rolesControl[roleTitle + "/id"]) {
    WebFaqs.findByIdAndUpdate(req.params.id, req.body)
      .then(() =>
        res.json({
          messagge: title + " Update",
          master: "success",
        }),
      )
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          master: "error",
        }),
      );
  } else if (rolesControl[roleTitle + "onlyyou"]) {
    WebFaqs.findOneAndUpdate(
      {
        _id: req.params.id,
        "created_user.id": `${req.user._id}`,
      },
      req.body,
    )
      .then((resdata) => {
        if (resdata) {
          res.json({
            messagge: title + " Update",
            master: "success",
          });
        } else {
          res.json({
            messagge: " You are not authorized, go away!",
            master: "error",
          });
        }
      })
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          master: "error",
        }),
      );
  } else {
    res.status(403).json({
      message: {
        messagge: "You are not authorized, go away!",
        master: "error",
      },
    });
  }
};

// get all items
exports.allFaqs = async (req, res) => {
  try {
    var allCategories = await WebFaqsCategory.aggregate([
      {
        $lookup: {
          from: "webfaqs",
          localField: "_id",
          foreignField: "typeId",
          as: "faqs",
        },
      },
    ]);
    return res.json({
      success: true,
      result: allCategories,
    });
  } catch (error) {
    return res.json({
      messagge: "Error: " + err,
      master: "error",
      success: false,
    });
  }
};

export default exports;
