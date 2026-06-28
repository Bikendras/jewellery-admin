import axios from "axios";
import OrderProducts from "../models/orderProducts.model.js";
import { resolveOrderLineImageUrl } from "./orderLineImage.js";
import {
  coerceImageUrlString,
  isFetchableEmailImageUrl,
  normalizeAbsoluteImageUrl,
  toPublicProductImageUrl,
} from "./imageUrlUtils.js";

export { normalizeAbsoluteImageUrl, toPublicProductImageUrl } from "./imageUrlUtils.js";

/**
 * Finish-aware image from saved order lines first, then basket (if provided).
 */
export async function resolveProductImageForOrderEmail(orderDetails, basketDetails) {
  const orderId = orderDetails?._id ?? orderDetails?.id;
  if (orderId) {
    try {
      const lines = await OrderProducts.find({ order: orderId })
        .select("product inventoryBindingKey")
        .lean();
      for (const line of lines) {
        try {
          const img = await resolveOrderLineImageUrl(line);
          if (img) return img;
        } catch (e) {
          console.log("order line image resolve failed:", e?.message || e);
        }
      }
    } catch (e) {
      console.log("order products image lookup failed:", e?.message || e);
    }
  }
  const rows = basketDetails?.products;
  if (Array.isArray(rows)) {
    for (const p of rows) {
      try {
        const img = await resolveOrderLineImageUrl(p);
        if (img) return img;
      } catch (e) {
        console.log("basket line image resolve failed:", e?.message || e);
      }
    }
  }
  return null;
}

/** Resolve display URL for email <img> (Cloudinary/https only, never localhost). */
export function resolveEmailDisplayImageUrl(raw) {
  const s = coerceImageUrlString(raw);
  if (!s) return null;
  const absolute = normalizeAbsoluteImageUrl(s);
  if (absolute && isFetchableEmailImageUrl(absolute)) return absolute;
  const fromPublic = toPublicProductImageUrl(s);
  if (fromPublic && isFetchableEmailImageUrl(fromPublic)) return fromPublic;
  return null;
}

/**
 * Same image handling as order-delivered emails: inline CID when possible,
 * else https img src (e.g. Cloudinary). Never uses localhost URLs in templates.
 */
export async function attachOrderEmailProductImage(
  orderDetails,
  basketDetails = null,
  cid = "order_product",
) {
  const rawImage = await resolveProductImageForOrderEmail(orderDetails, basketDetails);
  const displayUrl = resolveEmailDisplayImageUrl(rawImage);
  if (!displayUrl) {
    return { productImage: null, productImageCid: null, attachments: undefined };
  }

  const inlineAttachment = await buildInlineImageAttachmentFromUrl(displayUrl, cid);
  if (inlineAttachment) {
    return {
      productImage: displayUrl,
      productImageCid: cid,
      attachments: [inlineAttachment],
    };
  }

  return {
    productImage: displayUrl,
    productImageCid: null,
    attachments: undefined,
  };
}

export async function buildInlineImageAttachmentFromUrl(url, cid) {
  const displayUrl = resolveEmailDisplayImageUrl(url) || normalizeAbsoluteImageUrl(url);
  if (!displayUrl || !isFetchableEmailImageUrl(displayUrl)) return null;
  const publicUrl = displayUrl;
  try {
    const resp = await axios.get(publicUrl, {
      responseType: "arraybuffer",
      timeout: 8000,
      maxContentLength: 5 * 1024 * 1024,
    });
    const contentType =
      (resp?.headers?.["content-type"] || "").toString().toLowerCase() ||
      "image/jpeg";
    const ext = contentType.includes("png")
      ? "png"
      : contentType.includes("webp")
        ? "webp"
        : contentType.includes("gif")
          ? "gif"
          : "jpg";
    return {
      filename: `product.${ext}`,
      content: Buffer.from(resp.data),
      contentType,
      cid,
      contentDisposition: "inline",
    };
  } catch (e) {
    console.log("inline email image fetch failed:", e?.message || e);
    return null;
  }
}
