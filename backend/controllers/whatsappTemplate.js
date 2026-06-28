import whatsappService from "../services/whatsappService.js";
import WhatsAppTemplate from "../models/whatsappTemplate.model.js";
import { syncWhatsAppTemplatesFromMeta } from "../services/whatsappTemplateSync.js";

const exports = {};

function metaSyncErrorStatus(error) {
  if (error?.code === "SYNC_IN_PROGRESS") return 409;
  if (error?.isMetaAuthError) return 502;
  return 500;
}

exports.listTemplates = async (req, res) => {
  try {
    const { sync } = req.query;

    if (sync === "true") {
      try {
        const syncStats = await syncWhatsAppTemplatesFromMeta();
        const dbTemplates = await WhatsAppTemplate.find({})
          .sort({ name: 1, language: 1, createdAt: -1 })
          .lean();

        return res.json({
          success: true,
          result: dbTemplates,
          synced: true,
          totalFetched: syncStats.totalFetched,
          insertedCount: syncStats.insertedCount,
          updatedCount: syncStats.updatedCount,
          deactivatedCount: syncStats.deactivatedCount,
        });
      } catch (syncError) {
        const code = metaSyncErrorStatus(syncError);
        return res.status(code).json({
          success: false,
          message: syncError.message || String(syncError),
        });
      }
    }

    const dbTemplates = await WhatsAppTemplate.find({})
      .sort({ name: 1, language: 1, createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      result: dbTemplates,
      synced: false,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || String(error),
    });
  }
};

exports.createTemplate = async (req, res) => {
  try {
    const { name, category, language, bodyText } = req.body;

    if (!name || !category || !language || !bodyText) {
      return res.status(400).json({
        success: false,
        message: "name, category, language, and bodyText are required",
      });
    }

    let metaResult;
    try {
      metaResult = await whatsappService.createTemplate({
        name,
        category,
        language,
        bodyText,
      });
    } catch (metaError) {
      if (metaError.code === "DUPLICATE_TEMPLATE") {
        return res.status(409).json({
          success: false,
          message: "Template name already exists",
        });
      }
      if (metaError.isMetaAuthError) {
        return res.status(502).json({
          success: false,
          message: metaError.message || "Failed to create template on Meta",
        });
      }
      return res.status(400).json({
        success: false,
        message: metaError.message || "Failed to create template on Meta",
      });
    }

    const metaId = metaResult.id != null ? String(metaResult.id) : "";
    const template = await WhatsAppTemplate.findOneAndUpdate(
      { name, language: metaResult.language },
      {
        metaTemplateId: metaId,
        templateId: metaId,
        name: metaResult.name,
        status: metaResult.status,
        category: metaResult.category,
        language: metaResult.language,
        bodyText,
        components: [
          {
            type: "BODY",
            text: bodyText,
          },
        ],
        isActive: true,
        inactiveAt: null,
        lastSyncedAt: new Date(),
      },
      { upsert: true, new: true }
    );

    return res.status(201).json({
      success: true,
      result: template,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || String(error),
    });
  }
};

exports.syncTemplateStatus = async (req, res) => {
  try {
    const {
      totalFetched,
      insertedCount,
      updatedCount,
      deactivatedCount,
    } = await syncWhatsAppTemplatesFromMeta();

    return res.json({
      success: true,
      totalFetched,
      insertedCount,
      updatedCount,
      deactivatedCount,
    });
  } catch (error) {
    const code = metaSyncErrorStatus(error);
    return res.status(code).json({
      success: false,
      message: error.message || String(error),
    });
  }
};

export default exports;
