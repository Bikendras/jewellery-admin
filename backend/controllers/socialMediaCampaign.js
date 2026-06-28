import SocialMediaCampaign from "../models/socialMediaCampaign.model.js";
import metaPublisher from "../services/metaPublisher.js";

const exports = {};

function normalizePlatforms(body) {
  const fb = !!body.facebook;
  const ig = !!body.instagram;
  const wa = !!body.whatsapp;
  return {
    facebook: {
      selected: fb,
      verified: false,
      status: fb ? "pending" : "skipped",
      externalPostId: "",
      errorMessage: "",
      publishedAt: null,
    },
    instagram: {
      selected: ig,
      verified: false,
      status: ig ? "pending" : "skipped",
      externalPostId: "",
      errorMessage: "",
      publishedAt: null,
    },
    whatsapp: {
      selected: wa,
      verified: false,
      status: "skipped",
      externalPostId: "",
      errorMessage: wa
        ? "WhatsApp publishing is not implemented yet"
        : "",
      publishedAt: null,
    },
  };
}

function markPlatformPublished(platform, externalPostId = "") {
  return {
    ...platform,
    verified: true,
    status: "published",
    externalPostId: externalPostId || "",
    errorMessage: "",
    publishedAt: new Date(),
  };
}

function markPlatformFailed(platform, errorMessage) {
  return {
    ...platform,
    verified: false,
    status: "failed",
    errorMessage: errorMessage || "Publish failed",
    publishedAt: null,
  };
}

function readErrorMessage(error, fallback) {
  return (
    error?.meta?.message ||
    error?.response?.data?.error?.message ||
    error?.response?.data?.messagge ||
    error?.message ||
    fallback
  );
}

exports.list = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page || "1", 10) || 1, 1);
    const pageSizeRaw = parseInt(req.query.pageSize || "10", 10) || 10;
    const pageSize = Math.min(Math.max(pageSizeRaw, 1), 100);
    const skip = (page - 1) * pageSize;

    const [total, list] = await Promise.all([
      SocialMediaCampaign.countDocuments({}),
      SocialMediaCampaign.find({})
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),
    ]);

    return res.json({
      success: true,
      result: list,
      total,
      page,
      pageSize,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      messagge: error.message || String(error),
    });
  }
};

exports.create = async (req, res) => {
  try {
    const { description, image } = req.body;
    if (!description || !String(description).trim()) {
      return res.status(400).json({
        success: false,
        messagge: "Description is required",
      });
    }
    const platforms = normalizePlatforms(req.body);
    const hasAny =
      platforms.facebook.selected ||
      platforms.instagram.selected ||
      platforms.whatsapp.selected;
    if (!hasAny) {
      return res.status(400).json({
        success: false,
        messagge: "Select at least one platform",
      });
    }
    const imageUrl = image ? String(image).trim() : "";
    if (platforms.instagram.selected && !imageUrl) {
      return res.status(400).json({
        success: false,
        messagge: "Instagram requires an image",
      });
    }
    if (
      platforms.whatsapp.selected &&
      !platforms.facebook.selected &&
      !platforms.instagram.selected
    ) {
      return res.status(400).json({
        success: false,
        messagge:
          "WhatsApp publishing is not implemented yet. Select Facebook or Instagram.",
      });
    }

    const publishSummary = {};
    const resolvedPlatforms = { ...platforms };

    if (platforms.facebook.selected) {
      try {
        const fbResult = await metaPublisher.publishFacebook({
          message: String(description).trim(),
          imageUrl,
        });
        resolvedPlatforms.facebook = markPlatformPublished(
          resolvedPlatforms.facebook,
          fbResult.externalPostId
        );
      } catch (error) {
        resolvedPlatforms.facebook = markPlatformFailed(
          resolvedPlatforms.facebook,
          readErrorMessage(error, "Facebook publish failed")
        );
      }
    }

    if (platforms.instagram.selected) {
      try {
        const igResult = await metaPublisher.publishInstagram({
          caption: String(description).trim(),
          imageUrl,
        });
        resolvedPlatforms.instagram = markPlatformPublished(
          resolvedPlatforms.instagram,
          igResult.externalPostId
        );
      } catch (error) {
        resolvedPlatforms.instagram = markPlatformFailed(
          resolvedPlatforms.instagram,
          readErrorMessage(error, "Instagram publish failed")
        );
      }
    }

    const user = req.user || {};
    const doc = await SocialMediaCampaign.create({
      description: String(description).trim(),
      image: imageUrl,
      platforms: resolvedPlatforms,
      created_user: {
        id: user._id ? String(user._id) : "",
        name: user.name || user.username || "",
      },
    });

    ["facebook", "instagram", "whatsapp"].forEach((key) => {
      const state = resolvedPlatforms[key];
      publishSummary[key] = {
        status: state?.status || "skipped",
        externalPostId: state?.externalPostId || "",
        errorMessage: state?.errorMessage || "",
      };
    });

    const selectedKeys = ["facebook", "instagram", "whatsapp"].filter(
      (key) => resolvedPlatforms[key]?.selected
    );
    const failedKeys = selectedKeys.filter(
      (key) => resolvedPlatforms[key]?.status !== "published"
    );
    const partial = failedKeys.length > 0;

    return res.json({
      success: true,
      result: doc,
      publishSummary,
      partial,
      messagge: partial
        ? "Campaign saved with partial publish result"
        : "Campaign published successfully",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      messagge: error.message || String(error),
    });
  }
};

export default exports;
