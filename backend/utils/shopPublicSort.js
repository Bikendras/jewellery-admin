import mongoose from "mongoose";
import HomePageSection from "../models/homePageSection.model.js";
import HomePageMedia from "../models/homePageMedia.model.js";

const CMS_NOT_RANKED = 99999;

/**
 * Homepage CMS “Best seller” section: product ids in carousel order (web + common).
 */
export async function loadCmsBestSellerProductIds() {
  const sections = await HomePageSection.find({
    section: "bestSeller",
    device: { $in: ["web", "common"] },
  })
    .select("_id")
    .lean();

  if (!sections.length) {
    return { objectIds: [], notRanked: CMS_NOT_RANKED };
  }

  const sectionIds = sections.map((s) => s._id);
  const mediaRows = await HomePageMedia.find({
    section: { $in: sectionIds },
    product: { $ne: null },
  })
    .sort({ order: 1 })
    .select("product")
    .lean();

  const orderedIds = [];
  const seen = new Set();
  for (const row of mediaRows) {
    const pid = row.product != null ? String(row.product) : "";
    if (!pid || seen.has(pid)) continue;
    seen.add(pid);
    orderedIds.push(pid);
  }

  const objectIds = orderedIds
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  return { objectIds, notRanked: CMS_NOT_RANKED };
}

/** $addFields: cmsBestSellerRank (lower = show first in shop “Best selling” sort). */
export function cmsBestSellerRankAddFields(cmsObjectIds, notRanked = CMS_NOT_RANKED) {
  if (!cmsObjectIds.length) {
    return { $addFields: { cmsBestSellerRank: notRanked } };
  }
  return {
    $addFields: {
      cmsBestSellerRank: {
        $let: {
          vars: { idx: { $indexOfArray: [cmsObjectIds, "$_id"] } },
          in: {
            $cond: [{ $gte: ["$$idx", 0] }, "$$idx", notRanked],
          },
        },
      },
    },
  };
}
