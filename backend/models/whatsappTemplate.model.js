import mongoose from "mongoose";

const Schema = mongoose.Schema;

const WhatsAppTemplateSchema = new Schema(
  {
    metaTemplateId: { type: String, trim: true, default: "" },
    /** @deprecated use metaTemplateId; kept for legacy BSON documents */
    templateId: { type: String, trim: true, default: "" },
    name: { type: String, required: true, trim: true },
    status: { type: String, trim: true, default: "UNKNOWN" },
    category: { type: String, trim: true, default: "" },
    language: { type: String, required: true, trim: true },
    bodyText: { type: String },
    components: { type: Schema.Types.Mixed, default: [] },
    lastSyncedAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    inactiveAt: { type: Date, default: null },
  },
  { timestamps: true }
);

WhatsAppTemplateSchema.index({ name: 1, language: 1 }, { unique: true });
WhatsAppTemplateSchema.index({ status: 1 });
WhatsAppTemplateSchema.index({ isActive: 1 });
WhatsAppTemplateSchema.index({ lastSyncedAt: -1 });

const WhatsAppTemplate = mongoose.model(
  "WhatsAppTemplate",
  WhatsAppTemplateSchema
);

export default WhatsAppTemplate;
