import mongoose from "mongoose";
const Schema = mongoose.Schema;

const HomePageMediaSchema = new Schema(
  {
    created_user: {
      required: true,
      type: Object,
    },
    section:{
      type: Schema.Types.ObjectId,
      ref: 'HomePageSection',
      required: true,
      index:true
    },
    product: {
      type: Schema.Types.ObjectId,
      ref: "Products",
      default: null,
      index: true,
    },
    order:{
      type:Number,
      required: true
    },
    title: {
      type: String,
      trim: true,
    },
    sub_title: {
      type: String,
      trim: true,
    },
    image: {
        type: String,
        trim: true,
        default: "",
    },
    url:{
      type: String
    }
  },
  {
    timestamps: true,
  }
);

HomePageMediaSchema.pre("validate", function (next) {
  if (this.product) {
    return next();
  }
  if (!this.image || !String(this.image).trim()) {
    this.invalidate("image", "Image is required when no product is linked");
  }
  next();
});

const HomePageMedia = mongoose.model("HomePageMedia", HomePageMediaSchema);

export default HomePageMedia;
