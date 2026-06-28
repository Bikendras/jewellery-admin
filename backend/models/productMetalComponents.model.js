import mongoose from "mongoose";
const Schema = mongoose.Schema;

const ProductMetalComponentsSchema = new Schema(
  {
    created_user: {
      required: true,
      type: Object,
    },
    product:{
      type: mongoose.Schema.Types.ObjectId,
      ref: "Products",
      index: true
    },
    metalType: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Metals",
      index: true
    },
    metalPurity:{
      type: mongoose.Schema.Types.ObjectId,
      ref: "MetalPurity",
      index: true
    },
    metalColor:{
      type: mongoose.Schema.Types.ObjectId,
      ref: "MetalColors",
      index: true
    },
    /** Optional label for this metal line (e.g. band width, length). */
    componentSize: {
      type: String,
      trim: true,
      default: "",
    },
    /** How many of this metal component (pieces / units). */
    componentQty: {
      type: Number,
      default: 1,
      min: 0,
    },
    /** When multiple metal lines exist, one must be default for catalog listing price. */
    isDefault: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

const ProductMetalComponents = mongoose.model("ProductMetalComponents", ProductMetalComponentsSchema);

export default ProductMetalComponents;
