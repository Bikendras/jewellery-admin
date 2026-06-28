import mongoose from "mongoose";
const Schema = mongoose.Schema;

import Products from "./products.model.js";

const ProductReviewSchema = new Schema(
  {
    product: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Products",
        required: true,
    },
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer",
        required: true,
    },
    rating: {
      type: Number,
      required: true,
    },
    images: [],
    videos: [],
    review:String,
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
  }
);

const ProductReview = mongoose.model("ProductReview", ProductReviewSchema);

ProductReview.getAverageUserReviews = async (productId) =>{
  var ratingDetails = await ProductReview.aggregate([
                        {$match: {product:mongoose.Types.ObjectId(productId), isActive: true}},
                        {$group: { 
                            _id: "$product",
                            rating:{$avg: "$rating"},
                            totalReviews:{$sum:1}
                        }}
                    ]);
  if(ratingDetails.length==1){
    return {
      rating: ratingDetails[0].rating,
      totalReviews: ratingDetails[0].totalReviews,
    }
  }  
  return null
}

ProductReview.canUserPostReview = async (productId, userId) =>{
  var canReview = false;

  //check if product exists
  var productDetails = await Products.findOne({_id: productId})
  if(productDetails){
    productId = productDetails._id;
    var hasReviewed = await ProductReview.findOne({
      product:productId,
      customer: userId
    })
    if(!hasReviewed)
      canReview= true;
  }
  return canReview;
}

export default ProductReview;
