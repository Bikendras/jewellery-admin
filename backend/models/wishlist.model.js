import mongoose from "mongoose";
const Schema = mongoose.Schema;
const WishlistSchema = new Schema(
  {
    customer_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true
    },
    product_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Products",
      required: true
    },
    selectedVariant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductVariants",
      required: true
    },
    seo: {
      type: String,
      required: true,
    },
    /** When set, wishlist UI uses this metal line's final price and images (default variant). */
    metalComponent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductMetalComponents",
      default: null,
    },
  },

  {
    timestamps: true,
  }
);

const Wishlist = mongoose.model("Wishlist", WishlistSchema);

export default Wishlist;
