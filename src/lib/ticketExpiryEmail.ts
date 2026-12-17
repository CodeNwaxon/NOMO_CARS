import "server-only";

import { getAuth } from "firebase-admin/auth";
import { freeTicketPlanDays, hasValidTicket, parseDateInput } from "@/lib/constants";
import { sendEmail } from "@/lib/email";
import { getAdminDb } from "@/lib/firebaseAdmin";

function escapeEmailHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

export async function sendTicketExpiryEmail(
  userId: string,
  userData: FirebaseFirestore.DocumentData,
  pricingData?: FirebaseFirestore.DocumentData
) {
  try {
    if (userData.role !== "driver" || userData.isApproved !== true) {
      return { success: true, sent: false };
    }

    const startTicketCollection = pricingData?.startTicketCollection ?? true;
    const ticketCollectionStartedAt = pricingData?.ticketCollectionStartedAt;
    const driverCreatedAt = userData.driverCreatedAt || userData.createdAt;

    if (hasValidTicket(
      userData.ticketExpiry,
      startTicketCollection,
      driverCreatedAt,
      ticketCollectionStartedAt
    )) {
      return { success: true, sent: false };
    }

    const collectionStart = parseDateInput(ticketCollectionStartedAt) || new Date();
    const driverStart = parseDateInput(driverCreatedAt) || collectionStart;
    const freePeriodEnd = Math.max(driverStart.getTime(), collectionStart.getTime())
      + freeTicketPlanDays * 24 * 60 * 60 * 1000;
    const purchasedTicketEnd = parseDateInput(userData.ticketExpiry)?.getTime() ?? 0;
    const expiredAt = Math.max(freePeriodEnd, purchasedTicketEnd);
    const db = getAdminDb();
    const notificationRef = db.collection("user_notifications")
      .doc(`ticket-expired-${userId}-${expiredAt}`);
    const now = Date.now();
    await db.runTransaction(async (transaction) => {
      const notificationSnapshot = await transaction.get(notificationRef);
      if (notificationSnapshot.exists) return;

      transaction.set(notificationRef, {
        userId,
        type: "ticket",
        title: "Driver ticket expired",
        message: "Your driver ticket has expired. Purchase a new ticket to continue using driver services.",
        read: false,
        createdAt: now,
        expiresAt: new Date(now + 180 * 24 * 60 * 60 * 1000),
        link: "/driver/ticket",
      });
    });

    const emailMarkerRef = db.collection("ticket_expiry_emails").doc(`${userId}_${expiredAt}`);
    const emailMarker = await emailMarkerRef.get();

    if (emailMarker.exists) {
      return { success: true, sent: false };
    }

    const profileEmail = typeof userData.email === "string" ? userData.email.trim() : "";
    const email = profileEmail || (await getAuth().getUser(userId)).email || "";
    if (!email) {
      return { success: false, sent: false, error: "Driver has no email address" };
    }

    const firstName = typeof userData.firstName === "string" ? userData.firstName : "Driver";
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://nomocars.com").replace(/\/+$/, "");
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #222;">
        <h2 style="color: #d97706;">Your Nomo Cars driver ticket has expired</h2>
        <p>Hello ${escapeEmailHtml(firstName)},</p>
        <p>Your driver ticket has expired. Purchase a new ticket to continue using driver services on Nomo Cars.</p>
        <p><a href="${appUrl}/driver/ticket" style="display: inline-block; background: #d97706; color: #fff; padding: 12px 20px; border-radius: 6px; text-decoration: none;">Purchase a ticket</a></p>
      </div>
    `;

    const result = await sendEmail(
      email,
      "Your Nomo Cars driver ticket has expired",
      html,
      { idempotencyKey: `ticket-expired-${userId}-${expiredAt}` }
    );
    if (!result.success) {
      return { success: false, sent: false, error: "Email provider rejected the ticket-expiry email" };
    }

    await emailMarkerRef.set({
      userId,
      expiredAt,
      sentAt: new Date().toISOString(),
    });

    return { success: true, sent: true };
  } catch (error) {
    console.error("Error sending ticket-expiry email:", error);
    return { success: false, sent: false, error: "Failed to send ticket-expiry email" };
  }
}
