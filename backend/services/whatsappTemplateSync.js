import WhatsAppTemplate from "../models/whatsappTemplate.model.js";
import whatsappService from "./whatsappService.js";

let syncInProgress = false;

/**
 * Full sync: upsert all templates returned by Meta, soft-deactivate DB rows
 * whose (name, language) no longer appear on Meta (after a successful full fetch).
 */
export async function syncWhatsAppTemplatesFromMeta() {
  if (syncInProgress) {
    const e = new Error(
      "WhatsApp template sync is already running. Try again in a few seconds."
    );
    e.code = "SYNC_IN_PROGRESS";
    throw e;
  }
  syncInProgress = true;

  try {
    await WhatsAppTemplate.updateMany(
      { isActive: { $exists: false } },
      { $set: { isActive: true } }
    );

    const allFromMeta = await whatsappService.fetchAllTemplates({
      strictAuth: true,
    });
    const totalFetched = allFromMeta.length;
    const now = new Date();

    let insertedCount = 0;
    let updatedCount = 0;

    for (const tpl of allFromMeta) {
      const filter = { name: tpl.name, language: tpl.language };
      const existing = await WhatsAppTemplate.findOne(filter)
        .select("_id")
        .lean();

      const metaId = tpl.id != null ? String(tpl.id) : "";
      const updateDoc = {
        metaTemplateId: metaId,
        templateId: metaId,
        name: tpl.name,
        language: tpl.language,
        status: tpl.status != null ? String(tpl.status) : "UNKNOWN",
        category: tpl.category != null ? String(tpl.category) : "",
        components: Array.isArray(tpl.components) ? tpl.components : [],
        bodyText: tpl.bodyText != null ? String(tpl.bodyText) : "",
        isActive: true,
        inactiveAt: null,
        lastSyncedAt: now,
      };

      await WhatsAppTemplate.updateOne(
        filter,
        { $set: updateDoc },
        { upsert: true }
      );

      if (existing) {
        updatedCount += 1;
      } else {
        insertedCount += 1;
      }
    }

    let deactivatedCount = 0;

    if (totalFetched === 0) {
      const res = await WhatsAppTemplate.updateMany(
        {
          isActive: true,
          $or: [
            { metaTemplateId: { $exists: true, $nin: [null, ""] } },
            { templateId: { $exists: true, $nin: [null, ""] } },
            { lastSyncedAt: { $ne: null } },
          ],
        },
        { $set: { isActive: false, inactiveAt: now } }
      );
      deactivatedCount = res.modifiedCount || 0;
    } else {
      const norConditions = allFromMeta.map((t) => ({
        name: t.name,
        language: t.language,
      }));

      const res = await WhatsAppTemplate.updateMany(
        {
          isActive: true,
          $nor: norConditions,
        },
        { $set: { isActive: false, inactiveAt: now } }
      );
      deactivatedCount = res.modifiedCount || 0;
    }

    return {
      totalFetched,
      insertedCount,
      updatedCount,
      deactivatedCount,
    };
  } finally {
    syncInProgress = false;
  }
}
