import mongoose from "mongoose";
import moment from "moment";

const Schema = mongoose.Schema;

const OrderProductsSchema = new Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Orders",
      required: true
    },
    orderReturn: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "OrderReturn",
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Products",
      required: true
    },
    variant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductVariants",
      required: true
    },
    qty: {
      type: Number,
      required: true,
      default: 1,
    },
    listedPrice:{
      type: Number,
      required: true
    },
    price:{
      type: Number,
      required: true
    },
    offerPrice:{
      type: Number,
      required: true
    },
    discount:{
      type: Number,
      default: 0
    },
    overalldiscount: {
      type: Number,
      default: 0,
    },
    total:{
      type: Number,
      required: true
    },
    gst:{
      type: Number,
      required: true
    },
    taxName:{
      type: String,
      trim: true,
      default: "",
    },
    taxValueType:{
      type: String,
      default: "percent",
    },
    taxValue:{
      type: Number,
      default: 0,
    },
    offerDetails:{},
    /** metal:componentId when customer bought a specific finish row */
    inventoryBindingKey: {
      type: String,
      default: "",
    },
    /** Display label for the finish/variant the customer selected (e.g. "White Gold"). */
    finishLabel: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);


const OrderProducts = mongoose.model("OrderProducts", OrderProductsSchema);

export default OrderProducts;
