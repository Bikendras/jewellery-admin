import mongoose from "mongoose";
const Schema = mongoose.Schema;

const WalletTransactionTypeSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
    },
    type:{
      type: String,
      required: true
    },
    description: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

const WalletTransactionType = mongoose.model("WalletTransactionType", WalletTransactionTypeSchema);

export default WalletTransactionType;