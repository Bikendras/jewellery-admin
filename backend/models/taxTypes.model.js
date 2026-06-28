import mongoose from "mongoose";
const Schema = mongoose.Schema;

const TaxTypesSchema = new Schema(
  {
    created_user: {
      required: true,
      type: Object,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    image: {
      type: String,
      trim: true,
      default: "",
    },
    /** percent = % of variant final price; fixed = flat Rs per unit */
    valueType: {
      type: String,
      enum: ["percent", "fixed"],
      default: "percent",
    },
    defaultValue: {
      type: Number,
      required: true,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: "taxtypes",
    timestamps: true,
  }
);

TaxTypesSchema.index({ name: 1 });

const TaxTypes = mongoose.model("TaxTypes", TaxTypesSchema);

export default TaxTypes;
