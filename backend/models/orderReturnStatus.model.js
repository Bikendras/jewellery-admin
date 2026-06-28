import mongoose from "mongoose";
const Schema = mongoose.Schema;

const ReturnstatusSchema = new Schema(
  {
    created_user: {
      required: true,
      type: Object,
    },
    title: {
      required: true,
      type: String,
      unique: true,
      trim: true,
    },
    type: {
      type: String,
      required: true,
    },
    order: {
      type: Number,
      default: 0,
    },
    colorCode: String,
    className:String,
    image: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

const Returnstatus = mongoose.model("Returnstatus", ReturnstatusSchema);

export default Returnstatus;
