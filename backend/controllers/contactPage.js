import ContactPage from "../models/contactPage.model.js";
import {
  canViewHomeContents,
  canEditHomeContents,
  forbidden403,
} from "../utils/homeContentsPermissions.js";
import { logActivity } from "../utils/activityLogger.js";

const DEFAULT_CHANNEL = "web";

const DEFAULT_CONTENT_HTML = `<p>Whether you have a question about an order, need styling advice, or want to share feedback — we are here to help. Fill out the form and we will get back to you shortly.</p>
<ul>
<li>We typically reply within one business day.</li>
<li>For order updates, you can also check your account after signing in.</li>
</ul>`;

function defaultDoc() {
  return {
    channel: DEFAULT_CHANNEL,
    eyebrow: "Get in touch",
    title: "Contact us",
    contentHtml: DEFAULT_CONTENT_HTML,
    location: {
      placeName: "",
      address: "",
      latitude: null,
      longitude: null,
    },
    isActive: true,
  };
}

/** User site: no DB row yet — do not expose hardcoded marketing copy */
function emptyPublicDoc() {
  return {
    channel: DEFAULT_CHANNEL,
    eyebrow: "",
    title: "",
    contentHtml: "",
    location: {
      placeName: "",
      address: "",
      latitude: null,
      longitude: null,
    },
    isActive: true,
  };
}

function normalizePayload(body) {
  const loc = body?.location || {};
  const lat = loc.latitude;
  const lng = loc.longitude;
  return {
    eyebrow: String(body.eyebrow ?? "Get in touch").trim(),
    title: String(body.title ?? "Contact us").trim(),
    contentHtml: String(body.contentHtml ?? ""),
    location: {
      placeName: String(loc.placeName ?? "").trim(),
      address: String(loc.address ?? "").trim(),
      latitude:
        lat === "" || lat == null || Number.isNaN(Number(lat))
          ? null
          : Number(lat),
      longitude:
        lng === "" || lng == null || Number.isNaN(Number(lng))
          ? null
          : Number(lng),
    },
    isActive: body.isActive !== false,
    created_user: body.created_user,
  };
}

export const getPublic = async (req, res) => {
  try {
    const channel = String(req.params.channel || DEFAULT_CHANNEL).trim() || DEFAULT_CHANNEL;
    let doc = await ContactPage.findOne({ channel, isActive: true }).lean();
    if (!doc) {
      doc = emptyPublicDoc();
    }
    return res.json(doc);
  } catch (err) {
    return res.status(500).json({
      message: "Error: " + err,
      variant: "error",
    });
  }
};

export const getAdmin = async (req, res) => {
  if (!canViewHomeContents(req.user)) {
    return forbidden403(res);
  }
  try {
    const channel = String(req.params.channel || DEFAULT_CHANNEL).trim() || DEFAULT_CHANNEL;
    let doc = await ContactPage.findOne({ channel }).lean();
    if (!doc) {
      doc = defaultDoc();
    }
    return res.json(doc);
  } catch (err) {
    return res.status(500).json({
      messagge: "Error: " + err,
      variant: "error",
    });
  }
};

export const save = async (req, res) => {
  if (!canEditHomeContents(req.user)) {
    return forbidden403(res);
  }
  try {
    const channel = String(req.params.channel || DEFAULT_CHANNEL).trim() || DEFAULT_CHANNEL;
    const existed = await ContactPage.exists({ channel });
    const payload = normalizePayload(req.body);
    const doc = await ContactPage.findOneAndUpdate(
      { channel },
      { $set: { ...payload, channel } },
      { upsert: true, new: true }
    );
    const pageTitle = payload.title || "Contact us";
    await logActivity({
      req,
      action: existed ? "cms_contact_updated" : "cms_contact_created",
      entityType: "cms_contact",
      entityId: doc?._id,
      description: existed
        ? "Updated Contact us page"
        : `Created Contact us page - "${pageTitle}"`,
      metadata: { channel, title: pageTitle },
    });
    return res.json({
      data: doc,
      messagge: "Contact page saved",
      variant: "success",
      master: "success",
    });
  } catch (err) {
    return res.json({
      messagge: "Error: " + err,
      variant: "error",
      master: "error",
    });
  }
};
