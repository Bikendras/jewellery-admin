import mongoose from "mongoose";

const Schema = mongoose.Schema;

const recipientSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: "Customer" },
    phone: { type: String, required: true },
    status: {
      type: String,
      enum: ["pending", "sent", "delivered", "read", "failed"],
      default: "pending",
    },
    errorMessage: { type: String, default: "" },
    sentAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
  },
  { _id: false }
);

const WhatsAppCampaignSchema = new Schema(
  {
    name: { type: String, trim: true },
    templateName: { type: String, default: "hello_world" },
    templateLanguage: { type: String, trim: true, default: "" },
    categoryFilters: [{ type: String, enum: ["vip", "normal", "repeated"] }],
    recipients: [recipientSchema],
    totalRecipients: { type: Number, default: 0 },
    sentCount: { type: Number, default: 0 },
    deliveredCount: { type: Number, default: 0 },
    failedCount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["draft", "sending", "completed", "failed"],
      default: "draft",
    },
    created_user: {
      id: { type: String },
      name: { type: String },
    },
  },
  { timestamps: true }
);

const WhatsAppCampaign = mongoose.model(
  "WhatsAppCampaign",
  WhatsAppCampaignSchema
);

export default WhatsAppCampaign;