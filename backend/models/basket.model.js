import mongoose from "mongoose";
const Schema = mongoose.Schema;
const BasketSchema = new Schema(
  {
    customer_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      default: null,
      unique: true,
    },
    shipping_address: {
      type: Object,
    },
    isShippable:{
      type:Boolean,
      default: false
    },
    billing_address: {
      type: Object,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Orders",
    },
    shipToDiffAddress:{
      type: Boolean,
      default: false
    },
    useWalletCredits:{
      type: Boolean,
      default: false
    },
    products: [
      {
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
        qty: {
          type: Number,
          required: true,
          default: 1,
        },
        seo: {
          type: String,
          required: true,
        },
        inventoryBindingKey: {
          type: String,
          default: "",
        },
        /** Human-readable finish / variant label (e.g. "Rose Gold") for cart & checkout UI. */
        finishLabel: {
          type: String,
          default: "",
        },
        img: String,
        title: String,
        category: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Categories",
          default: null,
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
        total:{
          type: Number,
          required: true
        },
        gst:{
          type: Number,
          required: true
        },
        // Per-line payment preference (e.g. "gateway" | "cash"). Basket-level paymentType stays the default.
        paymentType: {
          type: String,
        },
      },
    ],
    paymentType: String,
    listedPrice:{
      type: Number,
      required: true
    },
    price:{
      type: Number,
      required: true
    },
    couponDiscount:{
      type: Number,
      default: 0
    },
    couponCode:String,
    couponId:{
      type: mongoose.Schema.Types.ObjectId,
      ref: "Coupons",
    },
    // Whether the customer has opted into a complimentary-style gift wrap and the
    // flat charge applied for it (kept on the basket so the price stays in sync
    // across cart drawer / cart page / checkout summary).
    giftWrap:{
      type: Boolean,
      default: false,
    },
    giftWrapType:{
      type: String,
      trim: true,
      default: "",
    },
    giftWrapName:{
      type: String,
      trim: true,
      default: "",
    },
    giftWrapCharge:{
      type: Number,
      default: 0,
    },
    // Free-form delivery / order note from the customer (carried into the order).
    note:{
      type: String,
      trim: true,
      default: "",
    },
    shippingCharge:{
      type: Number,
      required: true
    },
    priceWithoutGst:{
      type: Number,
      required: true
    },
    gst:{
      type: Number,
      required: true
    },
    walletCredits:{
      type: Number,
      required: true
    },
    finalPrice:{
      type: Number,
      required: true
    },
    payableAmount:{
      type: Number,
      required: true
    },
  },

  {
    timestamps: true,
  }
);

const Basket = mongoose.model("Basket", BasketSchema);

Basket.emptyBasket = async (userId)=>{
  await Basket.deleteOne({customer_id:userId});
  return;
}

export default Basket;


