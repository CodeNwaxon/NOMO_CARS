import { Resend } from "resend";

export const sendEmail = async (
  to: string,
  subject: string,
  html: string,
  options?: { idempotencyKey?: string }
) => {
  try {
    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) throw new Error("RESEND_API_KEY is required to send email");

    const resend = new Resend(resendApiKey);
    const { data, error } = await resend.emails.send({
      from: "Nomo Cars <noreply@nomocars.com>",
      to: [to],
      subject,
      html,
    }, options);
    if (error) {
      console.error("Failed to send email:", error);
      return { success: false as const, error };
    }

    console.log("Email sent successfully:", data);
    return { success: true as const, data };
  } catch (error) {
    console.error("Failed to send email:", error);
    return { success: false as const, error };
  }
};
