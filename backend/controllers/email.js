import nodemailer from "nodemailer";
import Transport from "nodemailer-brevo-transport";
import ejs from "ejs";
import path from "path";
import { fileURLToPath } from "url";

import emailLog from "../models/emailLog.js";
import { getStorefrontBaseUrl } from "../utils/storefrontBaseUrl.js";
import { storefrontOrderTrackUrl } from "../utils/storefrontOrderUrls.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const exports = {};

global.emailTest = false;

function getSmtpConfig() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;

  const isConfigured = Boolean(host && user && pass);
  return { isConfigured, host, port, user, pass, from };
}

function getBrevoApiKey() {
  return process.env.BREVO_API_KEY || process.env.SEND_IN_BLUE_API_KEY || "";
}

function createTransportState() {
  const smtp = getSmtpConfig();
  if (smtp.isConfigured) {
    return {
      transporter: nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.port === 465, // 465 = SSL, 587 = STARTTLS
        auth: { user: smtp.user, pass: smtp.pass },
        pool: true,
        maxConnections: 5,
        maxMessages: 100,
      }),
      from: smtp.from,
      mode: "smtp",
    };
  }

  const apiKey = getBrevoApiKey();
  if (apiKey) {
    return {
      transporter: nodemailer.createTransport(new Transport({ apiKey })),
      from: '"Godachi" <contact@godachi.com>',
      mode: "brevo",
    };
  }

  return { transporter: null, from: "", mode: "none" };
}

const emailTransport = createTransportState();

function isLikelyPublicWebUrl(url) {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local")) return false;
    if (h === "127.0.0.1" || h === "0.0.0.0") return false;
    if (/^192\.168\.\d+\.\d+$/.test(h)) return false;
    if (/^10\.\d+\.\d+\.\d+$/.test(h)) return false;
    const m = h.match(/^172\.(\d+)\.\d+\.\d+$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n >= 16 && n <= 31) return false;
    }
    return true;
  } catch {
    return false;
  }
}

// Send email with specified template and body
exports.sendEmail = async (template, data) => {
  if (!emailTransport.transporter) {
    throw new Error(
      "Email transport is not configured. Set SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS (recommended) or BREVO_API_KEY."
    );
  }
  const storefrontBase = getStorefrontBaseUrl();
  data.baseURL = storefrontBase;
  const orderNumber = data.orderId ?? data.orderOrgId;
  if (orderNumber != null && String(orderNumber).trim() !== "") {
    data.trackOrderUrl = storefrontOrderTrackUrl(storefrontBase, orderNumber);
  }
  const hostedCandidate =
    process.env.EMAIL_PUBLIC_WEB_URL || storefrontBase || "";
  data.emailHostedAssetsBase = isLikelyPublicWebUrl(hostedCandidate)
    ? hostedCandidate.replace(/\/$/, "")
    : "";
  const emailsRoot = path.join(__dirname, "..", "emails");

  const subjectPath = path.join(emailsRoot, template, "subject.ejs");
  const htmlPath = path.join(emailsRoot, template, "html.ejs");

  const recipients = (Array.isArray(data.to) ? data.to : [])
    .map((e) => (typeof e === "string" ? e.trim() : ""))
    .filter(Boolean);
  if (!recipients.length) {
    console.log(`sendEmail[${template}]: no valid recipients, skipping`);
    return;
  }
  data.to = recipients;

  if (orderNumber != null && String(orderNumber).trim() !== "" && !data.trackOrderUrl) {
    data.trackOrderUrl = storefrontOrderTrackUrl(data.baseURL || "", orderNumber);
  }

  let subject;
  let html;
  try {
    [subject, html] = await Promise.all([
      ejs.renderFile(subjectPath, { data }),
      ejs.renderFile(htmlPath, { data }),
    ]);
  } catch (error) {
    console.error(`sendEmail[${template}] template render failed:`, error?.message || error);
    throw error;
  }

  const failures = [];
  for (const receiver of data.to) {
    // Log sent emails
    try {
      const log = await new emailLog({
        emailType: template,
        to: receiver,
        time: new Date()
      }).save();
      data._id = log._id;
    } catch (error) {
      console.error(error);
    }
    try {
      const mailOptions = {
        from: emailTransport.from,
        to: receiver,
        subject,
        html,
      };
      if (data._id) {
        mailOptions.headers = { "In-Reply-To": String(data._id) };
      }
      if (Array.isArray(data.attachments) && data.attachments.length > 0) {
        mailOptions.attachments = data.attachments;
      }
      await emailTransport.transporter.sendMail(mailOptions);
    } catch (error) {
      console.error("sendMail failed:", error?.message || error);
      failures.push({ to: receiver, error: error?.message || String(error) });
    }

  }

  if (failures.length) {
    const msg = `Email send failed for ${failures.length} recipient(s): ${failures.map((f) => f.to).join(", ")}`;
    console.error(`sendEmail[${template}]: ${msg}`);
    throw new Error(msg);
  }
}

export default exports;
