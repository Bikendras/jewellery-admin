import mongoose from "mongoose";
const Schema = mongoose.Schema;

const ProductimagesSchema = new Schema(
  {
    created_user: {
      type: Object,
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    product_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Products",
      default: null,
      required: true,
    },
    /** When set, this media is shown for that SKU (e.g. color/size). When null, shared across all variants. */
    productVariant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductVariants",
      default: null,
      index: true,
    },
    /** Tag media to one material row (mutually exclusive with productVariant for new uploads). */
    metalComponent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductMetalComponents",
      default: null,
      index: true,
    },
    diamondComponent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductDiamondComponents",
      default: null,
      index: true,
    },
    stoneComponent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductStoneComponents",
      default: null,
      index: true,
    },
    title: {
      type: String,
      trim: true,
    },
    order: {
      type: Number,
      required: true,
    },
    image: {
      type: String,
      required: true,
    },
    mimeType: String
  },
  {
    collection: "productimages",
    timestamps: true,
  }
);

const Productimages = mongoose.model("Productimages", ProductimagesSchema);

export default Productimages;
