import axios from "axios";

const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || "v25.0";
const GRAPH_BASE_URL = `https://graph.facebook.com/${GRAPH_VERSION}`;
const REQUEST_TIMEOUT_MS = Number(process.env.WHATSAPP_TIMEOUT_MS || 15000);
const BATCH_SIZE = Number(process.env.WHATSAPP_BATCH_SIZE || 50);
const BATCH_DELAY_MS = Number(process.env.WHATSAPP_BATCH_DELAY || 1000);

function readWhatsAppConfig() {
  return {
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
    businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN || process.env.META_ACCESS_TOKEN || "",
    appId: process.env.META_APP_ID || "",
    appSecret: process.env.META_APP_SECRET || "",
  };
}

function assertRequiredConfig(config, keys) {
  const missing = keys.filter((key) => !config[key]);
  if (missing.length > 0) {
    const error = new Error(
      `WhatsApp configuration missing: ${missing.join(", ")}`,
    );
    error.isConfigError = true;
    throw error;
  }
}

function normalizePhoneNumber(phone, countryCode = "+91") {
  if (!phone) return "";
  const cleaned = String(phone).replace(/[\s\-\(\)]/g, "");
  if (cleaned.startsWith("+")) return cleaned;
  if (cleaned.startsWith("91") && cleaned.length > 10) return `+${cleaned}`;
  return `${countryCode}${cleaned}`.replace(/^\+/, "");
}

function formatPhoneForWhatsApp(phone, countryCode = "+91") {
  const normalized = normalizePhoneNumber(phone, countryCode);
  const digits = normalized.replace(/\D/g, "");
  if (digits.length < 10) return null;
  return digits;
}

function logMetaApiError(error, context = "") {
  try {
    const payload = {
      context,
      status: error?.response?.status,
      data: error?.response?.data,
      message: error?.message,
    };
    console.error("[WhatsApp Meta API]", JSON.stringify(payload, null, 2));
  } catch {
    console.error("[WhatsApp Meta API]", context, error?.message || error);
  }
}

function normalizeError(error) {
  if (error?.response?.data?.error) {
    const waError = error.response.data.error;
    const base = waError.message || "WhatsApp API request failed";
    const userMsg = waError.error_user_msg ? ` ${waError.error_user_msg}` : "";
    return {
      code: waError.code,
      message: `${base}${userMsg}`.trim(),
      errorSubcode: waError.error_subcode,
      type: waError.type,
      fbtraceId: waError.fbtrace_id,
    };
  }
  if (error?.response) {
    return {
      code: error.response.status,
      message: "WhatsApp API request failed",
    };
  }
  return {
    code: "NETWORK_ERROR",
    message: error?.message || "WhatsApp API request failed",
  };
}

async function postGraph(endpoint, params) {
  const config = readWhatsAppConfig();
  const url = `${GRAPH_BASE_URL}${endpoint}?access_token=${config.accessToken}`;
  const response = await axios.post(url, params, {
    timeout: REQUEST_TIMEOUT_MS,
  });
  return response.data;
}

async function getGraph(endpoint, queryParams = {}) {
  const config = readWhatsAppConfig();
  const queryString = new URLSearchParams({
    access_token: config.accessToken,
    ...queryParams,
  }).toString();
  const url = `${GRAPH_BASE_URL}${endpoint}?${queryString}`;
  const response = await axios.get(url, {
    timeout: REQUEST_TIMEOUT_MS,
  });
  return response.data;
}

async function sendTextMessage(to, text) {
  const config = readWhatsAppConfig();
  assertRequiredConfig(config, ["phoneNumberId", "accessToken"]);

  const phoneNumber = formatPhoneForWhatsApp(to);
  if (!phoneNumber) {
    throw new Error(`Invalid phone number: ${to}`);
  }

  try {
    const payload = {
      messaging_product: "whatsapp",
      to: phoneNumber,
      type: "text",
      text: { body: text },
    };
    const data = await postGraph(`/${config.phoneNumberId}/messages`, payload);

    return {
      messageId: data?.messages?.[0]?.id || "",
      status: "sent",
    };
  } catch (error) {
    const normalized = normalizeError(error);
    const e = new Error(`${normalized.message}`);
    e.code = normalized.code;
    e.whatsapp = normalized;
    throw e;
  }
}

async function sendTemplateMessage(to, templateName, components = [], languageCode = "en_US") {
  const config = readWhatsAppConfig();
  assertRequiredConfig(config, ["phoneNumberId", "accessToken"]);

  const phoneNumber = formatPhoneForWhatsApp(to);
  if (!phoneNumber) {
    throw new Error(`Invalid phone number: ${to}`);
  }

  const code = String(languageCode || "en_US").trim() || "en_US";

  try {
    const payload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: phoneNumber,
      type: "template",
      template: {
        name: templateName,
        language: { code },
      },
    };

    if (components.length > 0) {
      payload.template.components = components;
    }

    const data = await postGraph(`/${config.phoneNumberId}/messages`, payload);

    return {
      messageId: data?.messages?.[0]?.id || "",
      status: "sent",
    };
  } catch (error) {
    const normalized = normalizeError(error);
    const trace = normalized.fbtraceId ? ` (fbtrace_id: ${normalized.fbtraceId})` : "";
    const e = new Error(`${normalized.message}${trace}`);
    e.code = normalized.code;
    e.whatsapp = normalized;
    throw e;
  }
}

async function sendBulkMessages(recipients, messageTemplate, onProgress) {
  const config = readWhatsAppConfig();
  assertRequiredConfig(config, ["phoneNumberId", "accessToken"]);

  const results = [];
  const total = recipients.length;

  for (let i = 0; i < total; i++) {
    const recipient = recipients[i];
    const { phone, customerId } = recipient;

    try {
      const result = await sendTextMessage(phone, messageTemplate);
      results.push({
        customerId,
        phone,
        status: "sent",
        messageId: result.messageId,
        sentAt: new Date(),
      });
    } catch (error) {
      results.push({
        customerId,
        phone,
        status: "failed",
        errorMessage: error.message,
      });
    }

    if (onProgress) {
      onProgress({
        sent: results.filter((r) => r.status === "sent").length,
        failed: results.filter((r) => r.status === "failed").length,
        total,
        current: i + 1,
      });
    }

    if ((i + 1) % BATCH_SIZE === 0 && i < total - 1) {
      await new Promise((resolve) => setTimeout(resolve, BATCH_DELAY_MS));
    }
  }

  return results;
}

async function fetchTemplates({
  limit = 100,
  after = null,
  strictAuth = false,
} = {}) {
  const config = readWhatsAppConfig();
  assertRequiredConfig(config, ["accessToken"]);

  const endpoints = [];
  if (
    config.businessAccountId &&
    config.businessAccountId !== "YOUR_BUSINESS_ACCOUNT_ID_HERE"
  ) {
    endpoints.push(`/${config.businessAccountId}/message_templates`);
  }
  if (config.phoneNumberId) {
    endpoints.push(`/${config.phoneNumberId}/message_templates`);
  }

  if (endpoints.length === 0) {
    throw new Error(
      "No valid business account ID or phone number ID configured"
    );
  }

  let lastError = null;
  for (const endpoint of endpoints) {
    try {
      const params = { limit };
      if (after) params.after = after;

      const data = await getGraph(endpoint, params);

      const templates = (data.data || []).map((t) => ({
        id: t.id,
        name: t.name,
        status: t.status,
        category: t.category,
        language: t.language,
        components: t.components || [],
        bodyText: t.components?.find((c) => c.type === "BODY")?.text || "",
      }));

      return {
        templates,
        paging: data.paging || null,
        next: data.paging?.next || null,
      };
    } catch (error) {
      lastError = error;
      const status = error?.response?.status;

      if (strictAuth && (status === 401 || status === 403)) {
        logMetaApiError(error, `fetchTemplates ${endpoint}`);
        const msg =
          status === 401
            ? "Meta API returned 401 (invalid or expired access token)."
            : "Meta API returned 403 (token valid but missing permissions for this WABA / resource).";
        const e = new Error(msg);
        e.code = status;
        e.isMetaAuthError = true;
        e.whatsapp = normalizeError(error);
        throw e;
      }

      continue;
    }
  }

  if (lastError) {
    logMetaApiError(lastError, "fetchTemplates (all endpoints failed)");
  }
  const normalized = normalizeError(lastError);
  const e = new Error(`Failed to fetch templates: ${normalized.message}`);
  e.code = normalized.code;
  e.whatsapp = normalized;
  throw e;
}

async function fetchAllTemplates(options = {}) {
  const { strictAuth = false } = options;
  let allTemplates = [];
  let hasMore = true;
  let after = null;

  while (hasMore) {
    const result = await fetchTemplates({ limit: 100, after, strictAuth });
    allTemplates = [...allTemplates, ...result.templates];

    if (result.next) {
      try {
        const url = new URL(result.next);
        after = url.searchParams.get("after");
        if (!after) hasMore = false;
      } catch {
        hasMore = false;
      }
    } else {
      hasMore = false;
    }
  }

  return allTemplates;
}

async function createTemplate({ name, category, language, bodyText }) {
  const config = readWhatsAppConfig();
  assertRequiredConfig(config, ["businessAccountId", "accessToken"]);

  if (!name || !category || !language || !bodyText) {
    throw new Error("name, category, language, and bodyText are required");
  }

  const allowedCategories = ["MARKETING", "UTILITY"];
  if (!allowedCategories.includes(category)) {
    throw new Error(`category must be one of: ${allowedCategories.join(", ")}`);
  }

  try {
    const payload = {
      name,
      language,
      category,
      components: [
        {
          type: "BODY",
          text: bodyText,
        },
      ],
    };

    const data = await postGraph(
      `/${config.businessAccountId}/message_templates`,
      payload
    );

    return {
      id: data.id,
      status: data.status || "PENDING",
      name: data.name || name,
      category: data.category || category,
      language: data.language || language,
    };
  } catch (error) {
    const status = error?.response?.status;
    if (status === 401 || status === 403) {
      logMetaApiError(error, "createTemplate");
      const msg =
        status === 401
          ? "Meta API returned 401 (invalid or expired access token)."
          : "Meta API returned 403 (missing permission to create templates).";
      const e = new Error(msg);
      e.code = status;
      e.isMetaAuthError = true;
      e.whatsapp = normalizeError(error);
      throw e;
    }

    const normalized = normalizeError(error);

    if (normalized.code === 100 || normalized.errorSubcode === 2018105) {
      const e = new Error("Template name already exists");
      e.code = "DUPLICATE_TEMPLATE";
      e.whatsapp = normalized;
      throw e;
    }

    const e = new Error(`Failed to create template: ${normalized.message}`);
    e.code = normalized.code;
    e.whatsapp = normalized;
    throw e;
  }
}

export default {
  sendTextMessage,
  sendTemplateMessage,
  sendBulkMessages,
  formatPhoneForWhatsApp,
  normalizePhoneNumber,
  fetchTemplates,
  fetchAllTemplates,
  createTemplate,
  logMetaApiError,
};
