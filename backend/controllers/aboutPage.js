import AboutPage from "../models/aboutPage.model.js";
import {
  canViewHomeContents,
  canEditHomeContents,
  forbidden403,
} from "../utils/homeContentsPermissions.js";
import { logActivity } from "../utils/activityLogger.js";

const DEFAULT_CHANNEL = "web";

export function getDefaultAboutPage() {
  return {
    channel: DEFAULT_CHANNEL,
    hero: {
      backgroundImage: "/images/new/about.webp",
      eyebrow: "Crafting Timeless Treasures",
      titleBefore: "We're on a mission to",
      titleHighlight: "redefine luxury",
      description:
        "At Jewels, we curate exceptional pieces that tell your personal story, blending contemporary design with timeless craftsmanship, and elevate every moment of your life.",
    },
    timeline: [
      {
        year: "2000",
        title: "The Birth of the Brand",
        description:
          "The fashion brand was founded with a mission to bring a fresh perspective to the industry, blending creativity with practicality.",
        image: "/images/new/login.webp",
        order: 0,
      },
      {
        year: "2005",
        title: "Expanding Craftsmanship",
        description:
          "We expanded our craftsmanship techniques, introducing new materials and modern production approaches.",
        image: "/images/timeline-2.jpg",
        order: 1,
      },
      {
        year: "2010",
        title: "Global Recognition",
        description:
          "Our designs gained global recognition, featured in top fashion platforms and worn by influential personalities.",
        image: "/images/timeline-3.jpg",
        order: 2,
      },
      {
        year: "2015",
        title: "Innovation & Design",
        description:
          "We embraced innovation, blending technology with traditional artistry.",
        image: "/images/timeline-4.jpg",
        order: 3,
      },
      {
        year: "2020",
        title: "Modern Luxury Era",
        description:
          "We stepped into a new era of modern luxury, redefining elegance for the digital age.",
        image: "/images/timeline-5.jpg",
        order: 4,
      },
    ],
    vision: {
      label: "OUR VISION",
      heading: "Illuminating\nPersonal Narratives\nThrough Jewelry",
      linkText: "LEARN MORE",
      linkUrl: "",
      centerImage: "/images/new/girl.jpg",
      rightTitle: "Where Artistry",
      rightDescription:
        "Luminous Jewels doesn't just create jewelry we craft personal narratives, emotional landscapes, and timeless memories.",
      featuresHeading: "Personal Expression",
      features: [
        { title: "Quality", description: "Uncompromising standards" },
        { title: "Innovation", description: "Continuous exploration" },
        { title: "Authenticity", description: "Transparent approach" },
      ],
    },
    marquee: {
      items: [
        "Sustainable Elegance",
        "Artistic Craftsmanship",
        "Timeless Design",
        "Modern Luxury",
      ],
    },
    coreValues: {
      mainImage: "/images/home/women.jpg",
      floatingImage: "/images/new/c4.webp",
      badgeText: "JEWELRY IS A POWERFUL TOOL",
      title: "Core Values",
      descriptionHtml:
        "<p>We believe that jewelry should be a reflection of your personal journey, and accompany you through every twist and turn.</p>",
      linkText: "CONTACT US",
      linkUrl: "/contact",
    },
    cta: {
      imageTopLeft: "/images/shop/promo.webp",
      imageTopRight: "/images/home/collection2.png",
      imageBottomRight: "/images/home/exclusive2.png",
      imageBottomLeft: "/images/new/c2.webp",
      eyebrow: "SOLID GOLD AND DIAMONDS",
      title: "Our Jewelry Better for Everyone",
      description:
        "We never want to waste a scrap of precious metal. Our pieces are handcrafted from recycled materials.",
      buttonText: "SHOP ALL JEWELRY",
      buttonUrl: "/shop",
    },
    isActive: true,
  };
}

function normalizeTimeline(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item, index) => ({
      year: String(item?.year ?? "").trim(),
      title: String(item?.title ?? "").trim(),
      description: String(item?.description ?? ""),
      image: String(item?.image ?? "").trim(),
      order: Number.isFinite(Number(item?.order)) ? Number(item.order) : index,
    }))
    .filter((item) => item.year)
    .sort((a, b) => a.order - b.order);
}

function normalizeFeatures(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((f) => ({
      title: String(f?.title ?? "").trim(),
      description: String(f?.description ?? "").trim(),
    }))
    .filter((f) => f.title || f.description);
}

function normalizePayload(body) {
  const defaults = getDefaultAboutPage();
  const hero = { ...defaults.hero, ...(body?.hero || {}) };
  const vision = { ...defaults.vision, ...(body?.vision || {}) };
  const coreValues = { ...defaults.coreValues, ...(body?.coreValues || {}) };
  const cta = { ...defaults.cta, ...(body?.cta || {}) };
  const marqueeItems = Array.isArray(body?.marquee?.items)
    ? body.marquee.items.map((s) => String(s || "").trim()).filter(Boolean)
    : defaults.marquee.items;

  return {
    hero: {
      backgroundImage: String(hero.backgroundImage ?? "").trim(),
      eyebrow: String(hero.eyebrow ?? "").trim(),
      titleBefore: String(hero.titleBefore ?? "").trim(),
      titleHighlight: String(hero.titleHighlight ?? "").trim(),
      description: String(hero.description ?? ""),
    },
    timeline: normalizeTimeline(body?.timeline),
    vision: {
      label: String(vision.label ?? "").trim(),
      heading: String(vision.heading ?? ""),
      linkText: String(vision.linkText ?? "").trim(),
      linkUrl: String(vision.linkUrl ?? "").trim(),
      centerImage: String(vision.centerImage ?? "").trim(),
      rightTitle: String(vision.rightTitle ?? "").trim(),
      rightDescription: String(vision.rightDescription ?? ""),
      featuresHeading: String(vision.featuresHeading ?? "").trim(),
      features: normalizeFeatures(vision.features),
    },
    marquee: { items: marqueeItems },
    coreValues: {
      mainImage: String(coreValues.mainImage ?? "").trim(),
      floatingImage: String(coreValues.floatingImage ?? "").trim(),
      badgeText: String(coreValues.badgeText ?? "").trim(),
      title: String(coreValues.title ?? "").trim(),
      descriptionHtml: String(coreValues.descriptionHtml ?? ""),
      linkText: String(coreValues.linkText ?? "").trim(),
      linkUrl: String(coreValues.linkUrl ?? "").trim(),
    },
    cta: {
      imageTopLeft: String(cta.imageTopLeft ?? "").trim(),
      imageTopRight: String(cta.imageTopRight ?? "").trim(),
      imageBottomRight: String(cta.imageBottomRight ?? "").trim(),
      imageBottomLeft: String(cta.imageBottomLeft ?? "").trim(),
      eyebrow: String(cta.eyebrow ?? "").trim(),
      title: String(cta.title ?? "").trim(),
      description: String(cta.description ?? ""),
      buttonText: String(cta.buttonText ?? "").trim(),
      buttonUrl: String(cta.buttonUrl ?? "").trim(),
    },
    isActive: body?.isActive !== false,
    created_user: body?.created_user,
  };
}

export function getEmptyPublicAboutPage() {
  return {
    channel: DEFAULT_CHANNEL,
    hero: {
      backgroundImage: "",
      eyebrow: "",
      titleBefore: "",
      titleHighlight: "",
      description: "",
    },
    timeline: [],
    vision: {
      label: "",
      heading: "",
      linkText: "",
      linkUrl: "",
      centerImage: "",
      rightTitle: "",
      rightDescription: "",
      featuresHeading: "",
      features: [],
    },
    marquee: { items: [] },
    coreValues: {
      mainImage: "",
      floatingImage: "",
      badgeText: "",
      title: "",
      descriptionHtml: "",
      linkText: "",
      linkUrl: "",
    },
    cta: {
      imageTopLeft: "",
      imageTopRight: "",
      imageBottomRight: "",
      imageBottomLeft: "",
      eyebrow: "",
      title: "",
      description: "",
      buttonText: "",
      buttonUrl: "",
    },
    isActive: true,
  };
}

export const getPublic = async (req, res) => {
  try {
    const channel =
      String(req.params.channel || DEFAULT_CHANNEL).trim() || DEFAULT_CHANNEL;
    let doc = await AboutPage.findOne({ channel, isActive: true }).lean();
    if (!doc) doc = getEmptyPublicAboutPage();
    return res.json(doc);
  } catch (err) {
    return res.status(500).json({ message: "Error: " + err, variant: "error" });
  }
};

export const getAdmin = async (req, res) => {
  if (!canViewHomeContents(req.user)) {
    return forbidden403(res);
  }
  try {
    const channel =
      String(req.params.channel || DEFAULT_CHANNEL).trim() || DEFAULT_CHANNEL;
    let doc = await AboutPage.findOne({ channel }).lean();
    if (!doc) doc = getDefaultAboutPage();
    return res.json(doc);
  } catch (err) {
    return res.status(500).json({ messagge: "Error: " + err, variant: "error" });
  }
};

export const save = async (req, res) => {
  if (!canEditHomeContents(req.user)) {
    return forbidden403(res);
  }
  try {
    const channel =
      String(req.params.channel || DEFAULT_CHANNEL).trim() || DEFAULT_CHANNEL;
    const existed = await AboutPage.exists({ channel });
    const payload = normalizePayload(req.body);
    const doc = await AboutPage.findOneAndUpdate(
      { channel },
      { $set: { ...payload, channel } },
      { upsert: true, new: true }
    );
    const sectionKey = String(req.body?.sectionKey || "").trim();
    const sectionLabelMap = {
      hero: "Hero Banner",
      timeline: "Timeline",
      vision: "Vision",
      marquee: "Scroling text",
      coreValues: "Core values",
      cta: "Shop CTA",
    };
    const sectionLabel = sectionLabelMap[sectionKey] || "Page";
    const pageTitle =
      [payload.hero?.titleBefore, payload.hero?.titleHighlight]
        .filter(Boolean)
        .join(" ")
        .trim() || "About us";
    await logActivity({
      req,
      action: existed ? "cms_about_updated" : "cms_about_created",
      entityType: "cms_about",
      entityId: doc?._id,
      description: existed
        ? `Updated About us page - "${sectionLabel}"`
        : `Created About us page - "${pageTitle}"`,
      metadata: { channel, title: pageTitle, sectionKey, sectionLabel },
    });
    return res.json({
      data: doc,
      messagge: "About page saved",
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
