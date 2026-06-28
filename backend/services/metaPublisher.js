import axios from "axios";

const GRAPH_VERSION = process.env.META_GRAPH_VERSION || "v25.0";
const GRAPH_BASE_URL = `https://graph.facebook.com/${GRAPH_VERSION}`;
const REQUEST_TIMEOUT_MS = Number(process.env.META_TIMEOUT_MS || 15000);
const metaCache = {
  pageTokenByPageId: {},
};

function readMetaConfig() {
  return {
    accessToken: process.env.META_ACCESS_TOKEN || "",
    pageId: process.env.META_FACEBOOK_PAGE_ID || "",
    instagramAccountId: process.env.META_INSTAGRAM_ACCOUNT_ID || "",
    appId: process.env.META_APP_ID || "",
    appSecret: process.env.META_APP_SECRET || "",
  };
}

function assertRequiredConfig(config, keys) {
  const missing = keys.filter((key) => !config[key]);
  if (missing.length > 0) {
    const error = new Error(`Meta configuration missing: ${missing.join(", ")}`);
    error.isMetaConfigError = true;
    throw error;
  }
}

function normalizeMetaError(error) {
  const metaError = error?.response?.data?.error;
  if (metaError) {
    return {
      code: metaError.code,
      subcode: metaError.error_subcode,
      message: metaError.message || "Meta API request failed",
      type: metaError.type,
      traceId: metaError.fbtrace_id,
      raw: error?.response?.data,
    };
  }

  if (error?.response) {
    return {
      code: error.response.status,
      message: "Meta API request failed",
      raw: error.response.data,
    };
  }

  return {
    code: "NETWORK_ERROR",
    message: error?.message || "Meta API request failed",
    raw: null,
  };
}

function buildMetaRequestError(prefix, error) {
  const normalized = normalizeMetaError(error);
  const e = new Error(`${prefix}: ${normalized.message}`);
  e.meta = normalized;
  return e;
}

async function postGraph(endpoint, params) {
  const url = `${GRAPH_BASE_URL}${endpoint}`;
  const response = await axios.post(url, null, {
    params,
    timeout: REQUEST_TIMEOUT_MS,
  });
  return response.data;
}

async function getGraph(endpoint, params) {
  const url = `${GRAPH_BASE_URL}${endpoint}`;
  const response = await axios.get(url, {
    params,
    timeout: REQUEST_TIMEOUT_MS,
  });
  return response.data;
}

function isCloudinaryUrl(url) {
  return typeof url === "string" && /res\.cloudinary\.com/i.test(url);
}

function addCloudinarySquareTransform(url) {
  if (!isCloudinaryUrl(url)) return url;
  if (url.includes("/upload/c_fill,g_auto,w_1080,h_1080/")) return url;
  return url.replace(
    "/upload/",
    "/upload/c_fill,g_auto,w_1080,h_1080,q_auto,f_auto/"
  );
}

function messageContainsPublishActions(errorMessage) {
  return (
    typeof errorMessage === "string" &&
    errorMessage.toLowerCase().includes("publish_actions")
  );
}

async function getPageAccessToken(baseAccessToken, pageId) {
  if (metaCache.pageTokenByPageId[pageId]) {
    return metaCache.pageTokenByPageId[pageId];
  }

  try {
    const data = await getGraph("/me/accounts", {
      access_token: baseAccessToken,
      fields: "id,access_token",
      limit: 200,
    });
    const list = Array.isArray(data?.data) ? data.data : [];
    const match = list.find((item) => String(item?.id) === String(pageId));
    if (!match?.access_token) {
      return "";
    }
    metaCache.pageTokenByPageId[pageId] = match.access_token;
    return match.access_token;
  } catch {
    return "";
  }
}

async function publishFacebook({ message, imageUrl }) {
  const config = readMetaConfig();
  assertRequiredConfig(config, ["accessToken", "pageId"]);

  const resolvedPageToken =
    (await getPageAccessToken(config.accessToken, config.pageId)) ||
    config.accessToken;
  const params = {
    access_token: resolvedPageToken,
  };
  if (message) params.message = message;

  try {
    if (imageUrl) {
      params.url = imageUrl;
      const data = await postGraph(`/${config.pageId}/photos`, params);
      return {
        status: "published",
        externalPostId: data?.post_id || data?.id || "",
      };
    }

    const data = await postGraph(`/${config.pageId}/feed`, params);
    return {
      status: "published",
      externalPostId: data?.id || "",
    };
  } catch (error) {
    const normalized = normalizeMetaError(error);
    if (messageContainsPublishActions(normalized?.message)) {
      const e = new Error(
        "Facebook publish failed: deprecated permission token used. Please provide a Page Access Token with pages_manage_posts/pages_read_engagement."
      );
      e.meta = normalized;
      throw e;
    }
    throw buildMetaRequestError("Facebook publish failed", error);
  }
}

async function publishInstagram({ caption, imageUrl }) {
  if (!imageUrl) {
    const e = new Error("Instagram requires an image URL");
    e.meta = { code: "VALIDATION_ERROR", message: e.message };
    throw e;
  }

  const config = readMetaConfig();
  assertRequiredConfig(config, ["accessToken", "instagramAccountId"]);

  try {
    let effectiveImageUrl = imageUrl;
    let creation;
    try {
      creation = await postGraph(`/${config.instagramAccountId}/media`, {
        access_token: config.accessToken,
        image_url: effectiveImageUrl,
        caption: caption || "",
      });
    } catch (error) {
      const normalized = normalizeMetaError(error);
      const ratioError =
        normalized?.message &&
        /aspect ratio/i.test(normalized.message);
      if (!ratioError || !isCloudinaryUrl(imageUrl)) {
        throw error;
      }
      effectiveImageUrl = addCloudinarySquareTransform(imageUrl);
      creation = await postGraph(`/${config.instagramAccountId}/media`, {
        access_token: config.accessToken,
        image_url: effectiveImageUrl,
        caption: caption || "",
      });
    }

    const creationId = creation?.id;
    if (!creationId) {
      const e = new Error("Instagram media container creation failed");
      e.meta = {
        code: "INVALID_RESPONSE",
        message: "Instagram media container id missing",
        raw: creation,
      };
      throw e;
    }

    const published = await postGraph(`/${config.instagramAccountId}/media_publish`, {
      access_token: config.accessToken,
      creation_id: creationId,
    });

    return {
      status: "published",
      externalPostId: published?.id || "",
      creationId,
      effectiveImageUrl,
    };
  } catch (error) {
    if (error?.meta) throw error;
    throw buildMetaRequestError("Instagram publish failed", error);
  }
}

export default {
  publishFacebook,
  publishInstagram,
};
