import emailController from "../controllers/email.js";
import { createCustomerNotification } from "./notificationService.js";

const { sendEmail } = emailController;

/**
 * @param {object} userDetails - Customer document (expects _id, name, email, emailVerified)
 */
export async function notifyCustomerCommunication(userDetails, opts) {
  if (!userDetails?._id) return;
  const {
    type,
    title,
    body,
    data = {},
    emailTemplate = null,
    emailDataExtra = {},
  } = opts;

  try {
    await createCustomerNotification({
      customerId: userDetails._id,
      type,
      title,
      body,
      data,
      channel: "system",
    });
  } catch (e) {
    console.log("customer notification save failed:", e?.message || e);
  }

  if (userDetails.emailVerified && emailTemplate) {
    const emailData = {
      name: userDetails.name,
      email: userDetails.email,
      ...emailDataExtra,
      to: [userDetails.email],
    };
    try {
      await sendEmail(emailTemplate, emailData);
    } catch (e) {
      console.log("customer email failed:", e?.message || e);
    }
  }
}
