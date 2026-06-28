import mongoose from "mongoose";

const Schema = mongoose.Schema;

const ContactPageSchema = new Schema(
  {
    /** e.g. "web" — one document per channel */
    channel: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      default: "web",
    },
    eyebrow: {
      type: String,
      trim: true,
      default: "Get in touch",
    },
    title: {
      type: String,
      trim: true,
      default: "Contact us",
    },
    contentHtml: {
      type: String,
      default: "",
    },
    location: {
      placeName: { type: String, trim: true, default: "" },
      address: { type: String, trim: true, default: "" },
      latitude: { type: Number, default: null },
      longitude: { type: Number, default: null },
    },
    created_user: {
      type: Object,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

const ContactPage = mongoose.model("ContactPage", ContactPageSchema);

export default ContactPage;
