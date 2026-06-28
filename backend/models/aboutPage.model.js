import mongoose from "mongoose";

const Schema = mongoose.Schema;

const FeatureSchema = new Schema(
  {
    title: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const TimelineItemSchema = new Schema(
  {
    year: { type: String, trim: true, required: true },
    title: { type: String, trim: true, default: "" },
    description: { type: String, default: "" },
    image: { type: String, default: "" },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const AboutPageSchema = new Schema(
  {
    channel: { type: String, required: true, unique: true, trim: true, default: "web" },
    hero: {
      backgroundImage: { type: String, default: "/images/new/about.webp" },
      eyebrow: { type: String, default: "Crafting Timeless Treasures" },
      titleBefore: { type: String, default: "We're on a mission to" },
      titleHighlight: { type: String, default: "redefine luxury" },
      description: { type: String, default: "" },
    },
    timeline: { type: [TimelineItemSchema], default: [] },
    vision: {
      label: { type: String, default: "OUR VISION" },
      heading: { type: String, default: "" },
      linkText: { type: String, default: "LEARN MORE" },
      linkUrl: { type: String, default: "" },
      centerImage: { type: String, default: "/images/new/girl.jpg" },
      rightTitle: { type: String, default: "Where Artistry" },
      rightDescription: { type: String, default: "" },
      featuresHeading: { type: String, default: "Personal Expression" },
      features: { type: [FeatureSchema], default: [] },
    },
    marquee: {
      items: { type: [String], default: [] },
    },
    coreValues: {
      mainImage: { type: String, default: "/images/home/women.jpg" },
      floatingImage: { type: String, default: "/images/new/c4.webp" },
      badgeText: { type: String, default: "JEWELRY IS A POWERFUL TOOL" },
      title: { type: String, default: "Core Values" },
      descriptionHtml: { type: String, default: "" },
      linkText: { type: String, default: "CONTACT US" },
      linkUrl: { type: String, default: "/contact" },
    },
    cta: {
      imageTopLeft: { type: String, default: "/images/shop/promo.webp" },
      imageTopRight: { type: String, default: "/images/home/collection2.png" },
      imageBottomRight: { type: String, default: "/images/home/exclusive2.png" },
      imageBottomLeft: { type: String, default: "/images/new/c2.webp" },
      eyebrow: { type: String, default: "SOLID GOLD AND DIAMONDS" },
      title: { type: String, default: "Our Jewelry Better for Everyone" },
      description: { type: String, default: "" },
      buttonText: { type: String, default: "SHOP ALL JEWELRY" },
      buttonUrl: { type: String, default: "/shop" },
    },
    created_user: { type: Object },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const AboutPage = mongoose.model("AboutPage", AboutPageSchema);

export default AboutPage;
