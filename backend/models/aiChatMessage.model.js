import mongoose from "mongoose";

const AiChatMessageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ["user", "assistant", "system"],
      required: true,
      index: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
    },
    model: {
      type: String,
      default: null,
    },
    metadata: {
      type: Object,
      default: {},
    },
  },
  { collection: "aiChatMessages", timestamps: true }
);

AiChatMessageSchema.index({ userId: 1, createdAt: -1 });

const AiChatMessage = mongoose.model("AiChatMessage", AiChatMessageSchema);
export default AiChatMessage;

