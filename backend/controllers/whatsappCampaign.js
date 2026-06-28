import WhatsAppCampaign from "../models/whatsappCampaign.model.js";
import WhatsAppTemplate from "../models/whatsappTemplate.model.js";
import Customer from "../models/customer.model.js";
import Orders from "../models/orders.model.js";
import whatsappService from "../services/whatsappService.js";
import { buildTemplateComponents } from "../services/whatsappTemplateComponents.js";

const exports = {};

const REPEAT_ORDER_THRESHOLD = 3;

async function getRepeatedCustomerIds() {
  const repeatCustomers = await Orders.aggregate([
    {
      $match: {
        customer: { $ne: null },
      },
    },
    {
      $group: {
        _id: "$customer",
        orderCount: { $sum: 1 },
      },
    },
    {
      $match: {
        orderCount: { $gte: REPEAT_ORDER_THRESHOLD },
      },
    },
  ]);
  return repeatCustomers.map((c) => c._id);
}

async function getCustomersByCategories(categories = []) {
  const queries = [];

  if (categories.includes("vip")) {
    queries.push({ is_VIP: true });
  }
  if (categories.includes("normal")) {
    queries.push({ is_VIP: false });
  }
  if (categories.includes("repeated")) {
    const repeatedIds = await getRepeatedCustomerIds();
    if (repeatedIds.length > 0) {
      queries.push({ _id: { $in: repeatedIds } });
    }
  }

  if (queries.length === 0) {
    return [];
  }

  const customerQuery = { $or: queries };

  const customers = await Customer.find(customerQuery)
    .select("name phone countryCode phoneVerified is_VIP")
    .lean();

  return customers;
}

async function getTargetCustomers(categoryFilters) {
  const categorySet = new Set(categoryFilters || []);
  const targetIds = new Set();
  const customers = [];

  if (categorySet.size > 0) {
    const categoryCustomers = await getCustomersByCategories(
      Array.from(categorySet)
    );
    categoryCustomers.forEach((c) => {
      if (!targetIds.has(String(c._id))) {
        targetIds.add(String(c._id));
        customers.push(c);
      }
    });
  }

  return customers;
}

function buildRecipientsList(customers) {
  return customers
    .filter((c) => c.phoneVerified && c.phone)
    .map((c) => ({
      customerId: c._id,
      phone: `${c.countryCode || ""}${c.phone || ""}`.replace(/\s/g, "").replace(/^\+/, ""),
      status: "pending",
    }));
}

exports.getCustomers = async (req, res) => {
  try {
    const categories = req.query.categories
      ? String(req.query.categories).split(",").filter(Boolean)
      : [];

    const customers = await getTargetCustomers(categories);

    return res.json({
      success: true,
      customers,
      total: customers.length,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || String(error),
    });
  }
};

exports.list = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page || "1",10) || 1, 1);
    const pageSizeRaw = parseInt(req.query.pageSize || "10", 10) || 10;
    const pageSize = Math.min(Math.max(pageSizeRaw, 1), 100);
    const skip = (page - 1) * pageSize;

    const [total, list] = await Promise.all([
      WhatsAppCampaign.countDocuments({}),
      WhatsAppCampaign.find({})
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),
    ]);

    return res.json({
      success: true,
      result: list,
      total,
      page,
      pageSize,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || String(error),
    });
  }
};

exports.create = async (req, res) => {
  try {
    const { categoryFilters, templateName, templateLanguage } = req.body;
    const resolvedTemplate =
      templateName && String(templateName).trim()
        ? String(templateName).trim()
        : "";
    const languageHint =
      templateLanguage && String(templateLanguage).trim()
        ? String(templateLanguage).trim()
        : "";

    if (!resolvedTemplate) {
      return res.status(400).json({
        success: false,
        message: "WhatsApp template is required",
      });
    }

    if (!categoryFilters || categoryFilters.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Select at least one category",
      });
    }

    let targetCustomers = [];
    try {
      targetCustomers = await getTargetCustomers(categoryFilters);
    } catch (queryError) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer filter: " + queryError.message,
      });
    }

    if (targetCustomers.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid customers found with given filters",
      });
    }

    const recipients = buildRecipientsList(targetCustomers);

    if (recipients.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No customers with verified phone numbers",
      });
    }

    let templateDoc = null;
    let templateLangForSend =
      languageHint ||
      (resolvedTemplate === "hello_world"
        ? process.env.WHATSAPP_HELLO_WORLD_LANG || "en_US"
        : "");

    if (resolvedTemplate !== "hello_world") {
      const activeTemplate = {
        $or: [{ isActive: true }, { isActive: { $exists: false } }],
      };

      if (languageHint) {
        templateDoc = await WhatsAppTemplate.findOne({
          name: resolvedTemplate,
          language: languageHint,
          ...activeTemplate,
        }).lean();
      }
      if (!templateDoc) {
        templateDoc = await WhatsAppTemplate.findOne({
          name: resolvedTemplate,
          ...activeTemplate,
        }).lean();
      }
      templateLangForSend =
        String(templateDoc?.language || "").trim() ||
        languageHint ||
        "en_US";
    } else if (!templateLangForSend) {
      templateLangForSend = "en_US";
    }

    const user = req.user || {};
    const campaign = await WhatsAppCampaign.create({
      templateName: resolvedTemplate,
      templateLanguage: templateLangForSend,
      categoryFilters: categoryFilters || [],
      recipients,
      totalRecipients: recipients.length,
      status: "sending",
      created_user: {
        id: user._id ? String(user._id) : "",
        name: user.name || user.username || "",
      },
    });

    const finalResults = [];
    let sentCount = 0;
    let failedCount = 0;

    for (const recipient of recipients) {
      const customer = targetCustomers.find(
        (c) => String(c._id) === String(recipient.customerId)
      );
      try {
        let templateComponents = [];
        if (resolvedTemplate !== "hello_world" && templateDoc?.components) {
          templateComponents = buildTemplateComponents(
            templateDoc.components,
            customer
          );
        }

        const result = await whatsappService.sendTemplateMessage(
          recipient.phone,
          resolvedTemplate,
          templateComponents,
          templateLangForSend
        );
        finalResults.push({
          customerId: recipient.customerId,
          phone: recipient.phone,
          status: "sent",
          messageId: result.messageId,
          errorMessage: "",
          sentAt: new Date(),
        });
        sentCount++;
      } catch (error) {
        finalResults.push({
          customerId: recipient.customerId,
          phone: recipient.phone,
          status: "failed",
          messageId: "",
          errorMessage: error.message,
        });
        failedCount++;
      }
    }

    campaign.recipients = finalResults;
    campaign.sentCount = sentCount;
    campaign.failedCount = failedCount;
    campaign.status = failedCount > 0 && sentCount === 0 ? "failed" : "completed";
    await campaign.save();

    return res.json({
      success: true,
      result: campaign,
      summary: {
        total: recipients.length,
        sent: sentCount,
        failed: failedCount,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || String(error),
    });
  }
};

exports.getCategories = async (req, res) => {
  try {
    const repeatedIds = await getRepeatedCustomerIds();

    const [vipCount, normalCount, repeatedCount] = await Promise.all([
      Customer.countDocuments({ is_VIP: true, phoneVerified: true }),
      Customer.countDocuments({ is_VIP: false, phoneVerified: true }),
      Customer.countDocuments({
        _id: { $in: repeatedIds },
        phoneVerified: true,
      }),
    ]);

    return res.json({
      success: true,
      categories: [
        { key: "vip", label: "VIP", count: vipCount },
        { key: "normal", label: "Normal", count: normalCount },
        { key: "repeated", label: "Repeated (3+ orders)", count: repeatedCount },
      ],
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || String(error),
    });
  }
};

export default exports;
