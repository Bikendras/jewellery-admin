import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "path";
import compression from "compression";
import mongoSanitize from "express-mongo-sanitize";
import helmet from "helmet";
import ejs from "ejs";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import cron from "node-cron";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

await import("./config/modelConfig.js");

const app = express();
app.engine("html", ejs.renderFile);
const port = process.env.PORT || 5000;
app.set("etag", false);

//app.disable('x-powered-by');
//app.use(express.static(path.join(__dirname, "../admin/public")));
app.use(express.static(path.join(__dirname, "public")));
app.use(helmet());

app.use(mongoSanitize());
app.use(compression());
app.use(cookieParser());
app.use(cors({ origin: true, credentials: true }));
// Never cache API responses (prevents stale user data after login switch)
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  next();
});
// Single JSON parser with a generous limit (staff avatar sends base64 in JSON; avoid 413)
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use(express.json({ limit: "10mb" }));

// app.use(express.json());
// app.use(bodyParser.json({ limit: "1gb", parameterLimit: 50000 }));
// app.use(
//   bodyParser.urlencoded({ limit: "1gb", extended: true, parameterLimit: 50000 })
// );


// const uri = process.env.MAINDB_URL;
// mongoose.set('strictQuery', false);
// mongoose.connect(uri);

// const connection = mongoose.connection;
// connection.once("open", () => {
//   console.log("connection MongoDB");
// });

import apiRoutes from "./routes/index.js";

// Health check endpoint
app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use("/api/", apiRoutes);

function isTrueEnv(v) {
  if (v == null) return false;
  const s = String(v).trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes" || s === "on";
}

if (isTrueEnv(process.env.ENABLE_INTERNAL_CRON)) {
  const schedule = process.env.CART_REMINDERS_CRON || "*/15 * * * *";
  cron.schedule(schedule, async () => {
    try {
      const CartReminders = (await import("./controllers/cartReminders.js")).default;
      console.log('---call---1---')
      if (CartReminders?.runCartReminders) {
        console.log('---call---2---')
        await CartReminders.runCartReminders();
      }
    } catch (e) {
      console.log("cartReminders cron failed:", e?.message || e);
    }
  });
  console.log(`Internal cron enabled: cartReminders (${schedule})`);
}

if (isTrueEnv(process.env.ENABLE_WHATSAPP_TEMPLATE_SYNC_CRON)) {
  const waSchedule =
    process.env.WHATSAPP_TEMPLATE_SYNC_CRON || "15 */6 * * *";
  const cronOpts = process.env.CRON_TZ
    ? { timezone: process.env.CRON_TZ }
    : {};
  cron.schedule(
    waSchedule,
    async () => {
      try {
        const { syncWhatsAppTemplatesFromMeta } = await import(
          "./services/whatsappTemplateSync.js"
        );
        const stats = await syncWhatsAppTemplatesFromMeta();
        console.log(
          "WhatsApp template sync (cron):",
          JSON.stringify(stats)
        );
      } catch (e) {
        console.error(
          "WhatsApp template sync cron failed:",
          e?.message || e
        );
      }
    },
    cronOpts
  );
  console.log(
    `Internal cron enabled: WhatsApp template sync (${waSchedule})`
  );
}

export default app;

if (import.meta.url === `file://${process.argv[1]}`) {
  app.listen(port, () => console.log(`Server started on port ${port}`));
}
