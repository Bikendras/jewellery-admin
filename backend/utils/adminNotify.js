import Users from "../models/users.model.js";
import emailController from "../controllers/email.js";
import { createUserNotification } from "./notificationService.js";

const { sendEmail } = emailController;

async function getAdminUsers() {
  return await Users.find({
    isCustomer: { $ne: true },
    isStaff: { $ne: true },
    isManager: { $ne: true },
    isActive: { $ne: false },
  })
    .select("_id username name surname")
    .lean();
}

export async function notifyAdmins({
  type,
  title,
  body,
  data = {},
  emailTemplate = null,
  emailData = null,
}) {
  const admins = await getAdminUsers();
  if (!admins?.length) return;

  await Promise.all(
    admins.map((a) =>
      createUserNotification({
        userId: a._id,
        type,
        title,
        body,
        data,
        channel: "system",
      }).catch(() => null)
    )
  );

  if (emailTemplate && emailData) {
    const to = admins
      .map((a) => (a.username ? String(a.username).trim() : ""))
      .filter((v) => v && v.includes("@"));
    if (to.length) {
      await sendEmail(emailTemplate, { ...emailData, to });
    }
  }
}

