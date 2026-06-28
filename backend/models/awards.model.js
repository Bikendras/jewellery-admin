import mongoose from "mongoose";
const Schema = mongoose.Schema;
const AwardsSchema = new Schema(
  {
    
    date: Date,
    title: String,
    organization: String,
    image: String,
  },
  {
    timestamps: true,
  }
);

const Awards = mongoose.model("Awards", AwardsSchema);

export default Awards;