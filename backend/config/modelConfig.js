import mongoose from "mongoose";

mongoose.set('strictQuery', false);
mongoose.connect(process.env.MAINDB_URL, {
    useNewUrlParser: "true",
});
mongoose.connection.on("error", (err) => {
    console.log("mongoose connection error", err);
});
mongoose.connection.on("connected", async (res) => {
    console.log("mongoose connected successfully");
    try {
      const { seedOrderStatuses } = await import("../utils/seedOrderStatuses.js");
      const { seedReturnOrderStatuses } = await import(
        "../utils/seedReturnOrderStatuses.js",
      );
      await seedOrderStatuses();
      await seedReturnOrderStatuses();
    } catch (err) {
      console.log("status seed bootstrap failed:", err?.message || err);
    }
});
