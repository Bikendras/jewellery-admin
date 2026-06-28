import mongoose from "mongoose";

const Schema = mongoose.Schema;

const platformStateSchema = new Schema(
  {
    selected: { type: Boolean, default: false },
    verified: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ["pending", "published", "failed", "skipped"],
      default: "skipped",
    },
    externalPostId: { type: String, default: "" },
    errorMessage: { type: String, default: "" },
    publishedAt: { type: Date, default: null },
  },
  { _id: false }
);

const SocialMediaCampaignSchema = new Schema(
  {
    description: { type: String, trim: true, required: true },
    image: { type: String, trim: true, default: "" },
    platforms: {
      facebook: { type: platformStateSchema, default: () => ({}) },
      instagram: { type: platformStateSchema, default: () => ({}) },
      whatsapp: { type: platformStateSchema, default: () => ({}) },
    },
    created_user: {
      id: { type: String },
      name: { type: String },
    },
  },
  { timestamps: true }
);


const SocialMediaCampaign = mongoose.model(
  "SocialMediaCampaign",
  SocialMediaCampaignSchema
);
export default SocialMediaCampaign;
