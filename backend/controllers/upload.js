import express from "express";
import path from "path";
import multer from "multer";
import fs from "fs";
import passport from "passport";
import cloudinaryUploadService from "../services/cloudinaryUploadService.js";
import { v2 as cloudinary } from "cloudinary";

const router = express.Router();
const exports = {};


const uploadImage = async (req, res, next) => {
  try {
    if (req.body[0]) {
      // to declare some path to store your converted image
      const path =
        "./public/images/uploads/staff/" + Date.now() + ".png";

      const imgdata = req.body[0].thumbUrl;
      if (!imgdata) {
        return res.send("./public");
      }

      // to convert base64 format into random filename
      const base64Data = imgdata.replace(/^data:([A-Za-z-+/]+);base64,/, "");

      fs.writeFileSync(path, base64Data, { encoding: "base64" });

      return res.send(path);
    } else {
      return res.send("./public");
    }
  } catch (e) {
    next(e);
  }
};

exports.uploadstaffavatar = (req, res) => {
    const rolesControl = req.user.role;

    if (rolesControl["staff/add"]) {
      if (req.uploadedUrl) return res.send(req.uploadedUrl);
      return res.status(400).json({ messagge: "Image upload failed", variant: "error" });
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

exports.deletestaffavatar = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl["staff/id"]) {
      const imgPath = req.body?.path;
      if (!imgPath || typeof imgPath !== "string") {
        return res.json({ success: true });
      }
      // If it's a Cloudinary (or any absolute) URL, nothing to delete locally.
      if (/^https?:\/\//i.test(imgPath)) {
        return res.json({ success: true });
      }
      try {
        fs.unlinkSync("./public" + imgPath);
      } catch (e) {
        // ignore missing file
      }
      return res.json({ success: true });
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

export default exports;

const uploadImageCustomer = async (req, res, next) => {
  try {
    if (req.body[0]) {
      // to declare some path to store your converted image
      const path =
        "./public/images/uploads/customers/" + Date.now() + ".png";

      const imgdata = req.body[0].thumbUrl;
      if (!imgdata) {
        return res.send("./public");
      }

      // to convert base64 format into random filename
      const base64Data = imgdata.replace(/^data:([A-Za-z-+/]+);base64,/, "");

      fs.writeFileSync(path, base64Data, { encoding: "base64" });

      return res.send(path);
    } else {
      return res.send("./public");
    }
  } catch (e) {
    next(e);
  }
};

exports.uploadcustomersavatar = (req, res) => {
    const rolesControl = req.user.role;

    if (rolesControl["customers/add"]) {
      if (req.file) return res.json({ msg: "image successfully uploaded" });
      res.send("Image upload failed");
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

exports.deletecustomersavatar = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl["customers/id"]) {
      try {
        fs.unlinkSync("./public" + req.body.path);
      } catch (e) {
        console.log("not image");
      }
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

  //certificate image manage

const storagecertificate = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.normalize ("./public/images/uploads/certificate"));
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFiltercertificate = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimagecertificate = multer({
  storage: storagecertificate,
  fileFilter: fileFiltercertificate,
});

exports.uploadcertificateimage = (req, res) => {
    const rolesControl = req.user.role;
    //uploadimagecertificate.single("image")
    
    if (rolesControl["productimages/add"]) {
      if (req.file)
        return res.json({
          msg: "image successfully uploaded",
          path: req.file.path,
        });
      res.send("Image upload failed");
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

exports.deletecertificateimage = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl["productimages/id"]) {
      try {
        fs.unlinkSync("./public" + req.body.path);
      } catch (e) {
        console.log("not image");
      }
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

  exports.uploadmenuimage = (req, res) => {
    const rolesControl = req.user.role;
    //uploadimagecertificate.single("image")
    
    if (rolesControl["productimages/add"]) {
      (async () => {
        try {
          if (!req.file) {
            return res.status(400).json({
              messagge: "Image upload failed",
              variant: "error",
              success: false,
            });
          }

          const uploaded = await cloudinaryUploadService.uploadMulterFile(req.file, {
            folder: "menu/images",
            mimeType: req.file.mimetype,
          });

          return res.json({
            msg: "image successfully uploaded",
            path: uploaded.url,
            publicId: uploaded.publicId,
          });
        } catch (e) {
          return res.status(500).json({
            messagge: "Upload failed",
            variant: "error",
            success: false,
            error: String(e?.message || e),
          });
        }
      })();
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

exports.deletemenuimage = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl["productimages/id"]) {
      (async () => {
        try {
          const imgPath = req.body?.path;
          if (!imgPath || typeof imgPath !== "string") {
            return res.json({ success: true });
          }

          if (/^https?:\/\//i.test(imgPath)) {
            const publicId = publicIdFromCloudinaryUrl(imgPath);
            if (publicId) {
              await cloudinary.uploader.destroy(publicId);
            }
            return res.json({ success: true });
          }

          // Fallback: local delete (older records).
          try {
            fs.unlinkSync("./public" + imgPath);
          } catch (e) {
            // ignore missing file
          }

          return res.json({ success: true });
        } catch (e) {
          return res.status(500).json({
            success: false,
            message: "Delete failed",
            error: String(e?.message || e),
          });
        }
      })();
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }


exports.uploadproductimage = (req, res) => {
    const rolesControl = req.user.role;

    if (rolesControl["productimages/add"]) {
      if (req.file)
        var pathName = path.normalize(req.file.path);
        
        return res.json({
          msg: "image successfully uploaded",
          path: pathName,
          mimeType: req.file.mimetype
        });
      res.send("Image upload failed");
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

exports.deleteproductimage = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl["productimages/id"]) {
      try {
        fs.unlinkSync("./public" + req.body.path);
      } catch (e) {
        console.log("not image");
      }
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

//cargo image manage

const storageCargo = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/cargoes");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterCargo = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimagecargo = multer({
  storage: storageCargo,
  fileFilter: fileFilterCargo,
});

exports.uploadcargoimage = (req, res) => {
    const rolesControl = req.user.role;

    if (rolesControl["cargoes/add"]) {
      console.log(req.file);
      if (req.file)
        return res.json({
          msg: "image successfully uploaded",
          path: req.file.path,
        });
      res.send("Image upload failed");
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

exports.deletecargoimage = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl["cargoes/id"]) {
      try {
        fs.unlinkSync("./public" + req.body.path);
      } catch (e) {
        console.log("not image");
      }
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

//orderstatus image manage

const storageOrderstatus = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/orderstatus");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterOrderstatus = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
    "image/svg+xml",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimageorderstatus = multer({
  storage: storageOrderstatus,
  fileFilter: fileFilterOrderstatus,
});

exports.uploadorderstatusimage = (req, res) => {
    const rolesControl = req.user.role;

    if (rolesControl["orderstatus/add"]) {
      if (req.file)
        return res.json({
          msg: "image successfully uploaded",
          path: req.file.path,
        });
      res.send("Image upload failed");
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

exports.deleteorderstatusimage = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl["orderstatus/id"]) {
      try {
        fs.unlinkSync("./public" + req.body.path);
      } catch (e) {
        console.log("not image");
      }
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

//payment methods image manage

const storagePaymentmethods = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/paymentmethods");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterPaymentmethods = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
    "image/svg+xml",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimagepaymentmethods = multer({
  storage: storagePaymentmethods,
  fileFilter: fileFilterPaymentmethods,
});

exports.uploadpaymentmethodsimage = (req, res) => {
    const rolesControl = req.user.role;

    if (rolesControl["paymentmethods/add"]) {
      if (req.file)
        return res.json({
          msg: "image successfully uploaded",
          path: req.file.path,
        });
      res.send("Image upload failed");
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

exports.deletepaymentmethodsimage = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl["paymentmethods/id"]) {
      try {
        fs.unlinkSync("./public" + req.body.path);
      } catch (e) {
        console.log("not image");
      }
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

//brands image manage

const storageBrands = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/brands");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterBrands = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
    "image/svg+xml",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimageBrands = multer({
  storage: storageBrands,
  fileFilter: fileFilterBrands,
});

exports.uploadbrandsimage = (req, res) => {
    const rolesControl = req.user.role;

    if (rolesControl["brands/add"]) {
      if (req.file)
        return res.json({
          msg: "image successfully uploaded",
          path: req.file.path,
        });
      res.send("Image upload failed");
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

exports.deletebrandsimage = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl["brands/id"]) {
      try {
        fs.unlinkSync("./public" + req.body.path);
      } catch (e) {
        console.log("not image");
      }
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

//homeslider image manage

const storagehomeslider = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/homeslider");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterhomeslider = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimagehomeslider = multer({
  storage: storagehomeslider,
  fileFilter: fileFilterhomeslider,
});

exports.uploadhomesliderimage = (req, res) => {
    const rolesControl = req.user.role;

    if (rolesControl["homeslider/add"]) {
      if (req.file)
        return res.json({
          msg: "image successfully uploaded",
          path: req.file.path,
        });
      res.send("Image upload failed");
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

exports.deletehomesliderimage = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl["homeslider/id"]) {
      try {
        fs.unlinkSync("./public" + req.body.path);
      } catch (e) {
        console.log("not image");
      }
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }





//Logo image manage

const storageLogo = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/images/uploads/logo");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const fileFilterLogo = (req, file, cb) => {
  const allowedFileTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/GIF",
  ];
  if (allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

let uploadimagelogo = multer({
  storage: storageLogo,
  fileFilter: fileFilterLogo,
});

exports.uploadlogoimage = (req, res) => {
    const rolesControl = req.user.role;

    if (rolesControl["superadmin"]) {
      if (req.uploadedLogoUrl) {
        return res.json({
          msg: "image successfully uploaded",
          path: req.uploadedLogoUrl,
        });
      }
      if (req.file?.path) {
        return res.json({
          msg: "image successfully uploaded",
          path: req.file.path,
        });
      }
      return res.status(400).send("Image upload failed");
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

exports.deletelogoimage = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl["superadmin"]) {
      const imgPath = req.body?.path;
      if (!imgPath || typeof imgPath !== "string") {
        return res.json({ success: true });
      }
      if (/^https?:\/\//i.test(imgPath)) {
        return res.json({ success: true });
      }
      try {
        fs.unlinkSync("./public" + imgPath);
      } catch (e) {
        // ignore missing file
      }
      return res.json({ success: true });
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

  //certification image manage

exports.uploadtaxtypeimage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        messagge: "Image upload failed",
        variant: "error",
        success: false,
      });
    }

    const uploaded = await cloudinaryUploadService.uploadMulterFile(req.file, {
      folder: "taxtypes/images",
      mimeType: req.file.mimetype,
    });

    return res.json({
      msg: "image successfully uploaded",
      path: uploaded.url,
      publicId: uploaded.publicId,
    });
  } catch (e) {
    return res.status(500).json({
      messagge: "Upload failed",
      variant: "error",
      success: false,
      error: String(e?.message || e),
    });
  }
};

exports.uploadcertificationimage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        messagge: "Image upload failed",
        variant: "error",
        success: false,
      });
    }

    const uploaded = await cloudinaryUploadService.uploadMulterFile(req.file, {
      folder: "certifications/images",
      mimeType: req.file.mimetype,
    });

    return res.json({
      msg: "image successfully uploaded",
      path: uploaded.url,
      publicId: uploaded.publicId,
    });
  } catch (e) {
    return res.status(500).json({
      messagge: "Upload failed",
      variant: "error",
      success: false,
      error: String(e?.message || e),
    });
  }
};

exports.deletecertificationimage = async (req, res) => {
  try {
    const imgPath = req.body?.path;
    if (!imgPath || typeof imgPath !== "string") {
      return res.json({ success: true });
    }

    if (/^https?:\/\//i.test(imgPath)) {
      const publicId = publicIdFromCloudinaryUrl(imgPath);
      if (publicId) {
        await cloudinary.uploader.destroy(publicId);
      }
      return res.json({ success: true });
    }

    try {
      fs.unlinkSync("./public" + imgPath);
    } catch (e) {
      // ignore missing file
    }

    return res.json({ success: true });
  } catch (e) {
    return res.status(500).json({
      success: false,
      message: "Delete failed",
      error: String(e?.message || e),
    });
  }
};


//upload common image
exports.uploadcommonimage = (req, res) => {
  if (req.file)
    return res.json({
      msg: "image successfully uploaded",
      path: req.file.path,
    });
  res.send("Image upload failed");
}

exports.deletecommonimage = (req, res) => {
  try {
      fs.unlinkSync("./public" + req.body.path);
    } catch (e) {
      console.log("not image");
    }
}



//category image manage
function resourceTypeFromCloudinaryUrl(url) {
  if (!url || typeof url !== "string") return "image";
  if (/\/video\/upload\//i.test(url)) return "video";
  if (/\/raw\/upload\//i.test(url)) return "raw";
  return "image";
}

function publicIdFromCloudinaryUrl(imageUrl) {
  try {
    if (!imageUrl || typeof imageUrl !== "string") return null;
    if (!/^https?:\/\//i.test(imageUrl)) return null;

    const u = new URL(imageUrl);
    const parts = u.pathname.split("/").filter(Boolean);
    const uploadIdx = parts.lastIndexOf("upload");
    if (uploadIdx === -1) return null;

    let publicParts = parts.slice(uploadIdx + 1);
    if (publicParts[0] && /^v\d+$/i.test(publicParts[0])) {
      publicParts = publicParts.slice(1);
    }

    const filename = publicParts.pop();
    if (!filename) return null;

    const dotIdx = filename.lastIndexOf(".");
    const publicName = dotIdx >= 0 ? filename.slice(0, dotIdx) : filename;
    return [...publicParts, publicName].join("/");
  } catch {
    return null;
  }
}

exports.uploadCategoryImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        messagge: "Image upload failed",
        variant: "error",
        success: false,
      });
    }

    const uploaded = await cloudinaryUploadService.uploadMulterFile(req.file, {
      folder: "categories/images",
      mimeType: req.file.mimetype,
    });

    return res.json({
      msg: "image successfully uploaded",
      path: uploaded.url,
      publicId: uploaded.publicId,
    });
  } catch (e) {
    return res.status(500).json({
      messagge: "Upload failed",
      variant: "error",
      success: false,
      error: String(e?.message || e),
    });
  }
};

exports.deleteCategoryImage = async (req, res) => {
  try {
    const imgPath = req.body?.path;
    if (!imgPath || typeof imgPath !== "string") {
      return res.json({ success: true });
    }

    if (/^https?:\/\//i.test(imgPath)) {
      const publicId = publicIdFromCloudinaryUrl(imgPath);
      if (publicId) {
        await cloudinary.uploader.destroy(publicId);
      }
      return res.json({ success: true });
    }

    try {
      fs.unlinkSync("./public" + imgPath);
    } catch (e) {
      // ignore missing file
    }

    return res.json({ success: true });
  } catch (e) {
    return res.status(500).json({
      success: false,
      message: "Delete failed",
      error: String(e?.message || e),
    });
  }
};

//category banner manage
exports.uploadCategoryBanner = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        messagge: "Banner upload failed",
        variant: "error",
        success: false,
      });
    }

    const uploaded = await cloudinaryUploadService.uploadMulterFile(req.file, {
      folder: "categories/banners",
      mimeType: req.file.mimetype,
    });

    return res.json({
      msg: "image successfully uploaded",
      path: uploaded.url,
      publicId: uploaded.publicId,
    });
  } catch (e) {
    return res.status(500).json({
      messagge: "Upload failed",
      variant: "error",
      success: false,
      error: String(e?.message || e),
    });
  }
};

exports.deleteCategoryBanner = async (req, res) => {
  try {
    const imgPath = req.body?.path;
    if (!imgPath || typeof imgPath !== "string") {
      return res.json({ success: true });
    }

    if (/^https?:\/\//i.test(imgPath)) {
      const publicId = publicIdFromCloudinaryUrl(imgPath);
      if (publicId) {
        await cloudinary.uploader.destroy(publicId);
      }
      return res.json({ success: true });
    }

    try {
      fs.unlinkSync("./public" + imgPath);
    } catch (e) {
      // ignore missing file
    }

    return res.json({ success: true });
  } catch (e) {
    return res.status(500).json({
      success: false,
      message: "Delete failed",
      error: String(e?.message || e),
    });
  }
};
//Promise image manage
exports.uploadPromiseImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        messagge: "Image upload failed",
        variant: "error",
        success: false,
      });
    }

    const uploaded = await cloudinaryUploadService.uploadMulterFile(req.file, {
      folder: "promises/images",
      mimeType: req.file.mimetype,
    });

    return res.json({
      msg: "image successfully uploaded",
      path: uploaded.url,
      publicId: uploaded.publicId,
    });
  } catch (e) {
    return res.status(500).json({
      messagge: "Upload failed",
      variant: "error",
      success: false,
      error: String(e?.message || e),
    });
  }
};

exports.deletePromiseImage = async (req, res) => {
  try {
    const imgPath = req.body?.path;
    if (!imgPath || typeof imgPath !== "string") {
      return res.json({ success: true });
    }

    if (/^https?:\/\//i.test(imgPath)) {
      const publicId = publicIdFromCloudinaryUrl(imgPath);
      if (publicId) {
        await cloudinary.uploader.destroy(publicId);
      }
      return res.json({ success: true });
    }

    try {
      fs.unlinkSync("./public" + imgPath);
    } catch (e) {
      // ignore missing file
    }

    return res.json({ success: true });
  } catch (e) {
    return res.status(500).json({
      success: false,
      message: "Delete failed",
      error: String(e?.message || e),
    });
  }
};

//Occassion image manage
exports.uploadOccassionImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        messagge: "Image upload failed",
        variant: "error",
        success: false,
      });
    }

    const uploaded = await cloudinaryUploadService.uploadMulterFile(req.file, {
      folder: "occassions/images",
      mimeType: req.file.mimetype,
    });

    return res.json({
      msg: "image successfully uploaded",
      path: uploaded.url,
      publicId: uploaded.publicId,
    });
  } catch (e) {
    return res.status(500).json({
      messagge: "Upload failed",
      variant: "error",
      success: false,
      error: String(e?.message || e),
    });
  }
};

exports.deleteOccassionImage = async (req, res) => {
  try {
    const imgPath = req.body?.path;
    if (!imgPath || typeof imgPath !== "string") {
      return res.json({ success: true });
    }

    if (/^https?:\/\//i.test(imgPath)) {
      const publicId = publicIdFromCloudinaryUrl(imgPath);
      if (publicId) {
        await cloudinary.uploader.destroy(publicId);
      }
      return res.json({ success: true });
    }

    // Fallback: local delete (older records).
    try {
      fs.unlinkSync("./public" + imgPath);
    } catch (e) {
      // ignore missing file
    }

    return res.json({ success: true });
  } catch (e) {
    return res.status(500).json({
      success: false,
      message: "Delete failed",
      error: String(e?.message || e),
    });
  }
};

function guessMimeFromOriginalName(name) {
  const ext = path.extname(name || "").toLowerCase();
  const map = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".avif": "image/avif",
    ".mp4": "video/mp4",
    ".mov": "video/quicktime",
    ".webm": "video/webm",
    ".m4v": "video/mp4",
  };
  return map[ext] || null;
}

//Banner / homepage media (images + video e.g. Web → Video section) — Cloudinary
exports.uploadBannerImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        messagge: "Media upload failed (invalid type or file too large)",
        variant: "error",
        success: false,
      });
    }

    const rawMime = req.file.mimetype || "";
    const ambiguous =
      !rawMime ||
      rawMime === "application/octet-stream" ||
      rawMime === "binary/octet-stream";
    const guessed = guessMimeFromOriginalName(req.file.originalname);
    const effectiveMime =
      ambiguous && guessed ? guessed : rawMime || guessed || "image/jpeg";

    const isVideo = effectiveMime.startsWith("video/");
    const sec = String(
      req.body?.homeSection || req.query?.homeSection || ""
    ).trim();
    const dev = String(req.body?.device || req.query?.device || "").trim();
    // Homepage Manage * sections (banner.js) send homeSection; organize by area in Cloudinary.
    const homepageImageFolder = {
      newArrival: "homepage/new-arrival",
      trending: "homepage/trending",
      bestSeller: "homepage/best-seller",
      explore: "homepage/explore",
      offers: "homepage/offers",
      listing: "homepage/listing",
      brands: "homepage/common-brands",
      blog: "homepage/common-blog",
      testimonial: "homepage/common-testimonials",
      story: "homepage/common-story",
      news: "homepage/common-news",
    };
    let folder = "banners/images";
    if (isVideo) {
      folder = dev === "app" ? "homepage/app-videos" : "homepage/videos";
    } else if (sec === "slider" && dev === "app") {
      folder = "homepage/app-slider";
    } else if (sec === "newArrival" && dev === "app") {
      folder = "homepage/app-new-arrival";
    } else if (sec === "trending" && dev === "app") {
      folder = "homepage/app-trending";
    } else if (sec === "bestSeller" && dev === "app") {
      folder = "homepage/app-best-seller";
    } else if (sec === "explore" && dev === "app") {
      folder = "homepage/app-explore";
    } else if (sec === "offers" && dev === "app") {
      folder = "homepage/app-offers";
    } else if (homepageImageFolder[sec]) {
      folder = homepageImageFolder[sec];
    }
    const safePublicId = `hp_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
    const uploaded = await cloudinaryUploadService.uploadMulterFile(req.file, {
      folder,
      mimeType: effectiveMime,
      publicId: safePublicId,
    });

    return res.json({
      msg: isVideo ? "video successfully uploaded" : "image successfully uploaded",
      path: uploaded.url,
      publicId: uploaded.publicId,
    });
  } catch (e) {
    return res.status(500).json({
      messagge: "Upload failed",
      variant: "error",
      success: false,
      error: String(e?.message || e),
    });
  }
};

exports.deleteBannerImage = async (req, res) => {
  try {
    const imgPath = req.body?.path;
    if (!imgPath || typeof imgPath !== "string") {
      return res.json({ success: true });
    }

    if (/^https?:\/\//i.test(imgPath)) {
      const publicId = publicIdFromCloudinaryUrl(imgPath);
      if (publicId) {
        const resourceType = resourceTypeFromCloudinaryUrl(imgPath);
        try {
          await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
        } catch (e) {
          // Best-effort delete: never fail the CMS save flow because of Cloudinary issues.
        }
      }
      return res.json({ success: true });
    }

    try {
      fs.unlinkSync("./public" + imgPath);
    } catch (e) {
      // ignore missing file
    }

    return res.json({ success: true });
  } catch (e) {
    // Best-effort delete: do not error the client.
    return res.json({ success: true });
  }
};

//variant pdf manage
exports.uploadVariantPdf = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        messagge: "Pdf upload failed",
        variant: "error",
        success: false,
      });
    }

    const uploaded = await cloudinaryUploadService.uploadMulterFile(req.file, {
      folder: "variants/pdfs",
      mimeType: req.file.mimetype,
    });

    return res.json({
      msg: "pdf successfully uploaded",
      path: uploaded.url,
      publicId: uploaded.publicId,
    });
  } catch (e) {
    return res.status(500).json({
      messagge: "Pdf upload failed",
      variant: "error",
      success: false,
      error: String(e?.message || e),
    });
  }
};

exports.deleteVariantPdf = async (req, res) => {
  try {
    const pdfPath = req.body?.path;
    if (!pdfPath || typeof pdfPath !== "string") {
      return res.json({ success: true });
    }

    if (/^https?:\/\//i.test(pdfPath)) {
      const publicId = publicIdFromCloudinaryUrl(pdfPath);
      if (publicId) {
        await cloudinary.uploader.destroy(publicId);
      }
      return res.json({ success: true });
    }

    try {
      fs.unlinkSync("./public" + pdfPath);
    } catch (e) {
      // ignore missing file
    }

    return res.json({ success: true });
  } catch (e) {
    return res.status(500).json({
      success: false,
      message: "Delete failed",
      error: String(e?.message || e),
    });
  }
};

//upload return images
exports.uploadReturnImage = (req, res) => {
  if (req.files)
    return res.json({
      msg: "images successfully uploaded",
      path: req.files.map((file)=>file.path),
    });
  res.send("images upload failed");
}

//upload review images
exports.uploadReviewImage = (req, res) => {
  if (req.files)
    return res.json({
      msg: "images successfully uploaded",
      path: req.files.map((file)=>file.path),
    });
  res.send("Pdf upload failed");
}
exports.uploadProfileImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ msg: "Image upload failed", variant: "error" });
    }
    const folderBase = process.env.FOLDER_NAME || "uploads";
    const uploaded = await cloudinaryUploadService.uploadMulterFile(req.file, {
      folder: `${folderBase}/profile`,
      mimeType: req.file.mimetype,
    });
    return res.json({
      msg: "image successfully uploaded",
      path: uploaded.url,
      publicId: uploaded.publicId,
    });
  } catch (e) {
    return res.status(500).json({
      msg: e?.message || "Upload failed",
      variant: "error",
    });
  }
};

//upload review images
exports.getGodachiCss = (req, res) => {
  const buffer = fs.readFileSync("./public/godachi.css");
  const fileContent = buffer.toString();
  res.json(fileContent)
}

exports.updateGodachiCss = async (req, res) => {
  await fs.writeFileSync("./public/godachi.css", req.body.content);
  
  res.json({
    success: true
  })
}
exports.getGodachiAdminCss = (req, res) => {
  const buffer = fs.readFileSync("./public/godachiAdmin.css");
  const fileContent = buffer.toString();
  res.json(fileContent)
}

exports.updateGodachiAdminCss = async (req, res) => {
  await fs.writeFileSync("./public/godachiAdmin.css", req.body.content);
  
  res.json({
    success: true
  })
}
