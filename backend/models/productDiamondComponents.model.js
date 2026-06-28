import mongoose from "mongoose";
const Schema = mongoose.Schema;

const ProductDiamondComponentsSchema = new Schema(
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
    diamondVariants:{
      type:[{
        variantMaster: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "DiamondVariants",
          index: true
        },
        variantValue: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "DiamondVariantList",
          index: true
        },
      }],
      index: true
    },
    componentSize: {
      type: String,
      trim: true,
      default: "",
    },
    componentQty: {
      type: Number,
      default: 1,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

const ProductDiamondComponents = mongoose.model("ProductDiamondComponents", ProductDiamondComponentsSchema);

export default ProductDiamondComponents;
