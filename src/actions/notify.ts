"use server";

import { getAuth } from "firebase-admin/auth";
import { sendEmail } from "@/lib/email";
import { getAdminDb } from "@/lib/firebaseAdmin"; // Ensure we use firebaseAdmin for server-side queries if needed
import { sendTicketExpiryEmail as sendTicketExpiryEmailForDriver } from "@/lib/ticketExpiryEmail";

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

async function getUserEmail(userId: string, userData?: FirebaseFirestore.DocumentData) {
  const profileEmail = typeof userData?.email === "string" ? userData.email.trim() : "";
  if (profileEmail) return profileEmail;
  return (await getAuth().getUser(userId)).email || "";
}

export async function sendBidStatusEmail(
  idToken: string,
  requestId: string,
  bidId: string,
  event: "bid-placed" | "bid-accepted"
) {
  try {
    if (!idToken || !requestId || !bidId) {
      return { success: false, error: "Missing bid notification details" };
    }

    const caller = await getAuth().verifyIdToken(idToken);
    const db = getAdminDb();
    const requestRef = db.collection("requests").doc(requestId);
    const bidRef = requestRef.collection("bids").doc(bidId);
    const [requestSnapshot, bidSnapshot] = await Promise.all([
      requestRef.get(),
      bidRef.get(),
    ]);

    if (!requestSnapshot.exists || !bidSnapshot.exists) {
      return { success: false, error: "Request or bid not found" };
    }

    const request = requestSnapshot.data()!;
    const bid = bidSnapshot.data()!;
    const driverId = typeof bid.driverId === "string" ? bid.driverId : "";
    const passengerId = typeof request.passengerId === "string" ? request.passengerId : "";
    let recipientId: string;
    let recipientName: string;
    let subject: string;
    let title: string;
    let message: string;
    let link: string;

    if (event === "bid-placed") {
      if (
        caller.uid !== driverId ||
        !passengerId ||
        request.status !== "open" ||
        bid.status === "withdrawn"
      ) {
        return { success: false, error: "Bid is not eligible for notification" };
      }

      recipientId = passengerId;
      recipientName = typeof request.passengerName === "string" ? request.passengerName : "Passenger";
      subject = "A driver placed a bid on your Nomo Cars request";
      title = "New bid received";
      message = `${typeof bid.driverName === "string" ? bid.driverName : "A driver"} placed a bid of ₦${Number(bid.amount || 0).toLocaleString()} on your ${typeof request.category === "string" ? request.category : "transport"} request.`;
      link = `/passenger/create-bid?tab=browse&highlight=${encodeURIComponent(requestId)}`;
    } else if (event === "bid-accepted") {
      if (
        caller.uid !== passengerId ||
        request.status !== "assigned" ||
        request.selectedBidId !== bidId ||
        request.selectedDriverId !== driverId ||
        !driverId
      ) {
        return { success: false, error: "Accepted bid is not eligible for notification" };
      }

      recipientId = driverId;
      recipientName = typeof bid.driverName === "string" ? bid.driverName : "Driver";
      subject = "Your Nomo Cars bid was accepted";
      title = "Bid accepted";
      message = `Your bid was accepted for a ${typeof request.category === "string" ? request.category : "transport"} request to ${typeof request.destinationCity === "string" ? request.destinationCity : "the passenger's destination"}.`;
      link = "/driver/bid-for-jobs";
    } else {
      return { success: false, error: "Unknown bid notification event" };
    }

    const recipientSnapshot = await db.collection("users").doc(recipientId).get();
    const email = await getUserEmail(recipientId, recipientSnapshot.data());
    if (!email) return { success: false, error: "Recipient has no email address" };

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://nomocars.com").replace(/\/+$/, "");
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #222;">
        <h2 style="color: #2563eb;">${escapeEmailHtml(title)}</h2>
        <p>Hello ${escapeEmailHtml(recipientName)},</p>
        <p>${escapeEmailHtml(message)}</p>
        <p><a href="${appUrl}${link}" style="display: inline-block; background: #2563eb; color: #fff; padding: 12px 20px; border-radius: 6px; text-decoration: none;">View on Nomo Cars</a></p>
      </div>
    `;

    const result = await sendEmail(email, subject, html, {
      idempotencyKey: `bid-${event}-${requestId}-${bidId}`,
    });
    return result.success
      ? { success: true }
      : { success: false, error: "Email provider rejected the notification" };
  } catch (error) {
    console.error("Error sending bid status email:", error);
    return { success: false, error: "Failed to send bid status email" };
  }
}

export async function sendTicketExpiredEmail(idToken: string) {
  try {
    if (!idToken) {
      return { success: false, error: "Missing authentication token" };
    }

    const caller = await getAuth().verifyIdToken(idToken);
    const db = getAdminDb();
    const userRef = db.collection("users").doc(caller.uid);
    const pricingRef = db.collection("adminSettings").doc("pricing");
    const [userSnapshot, pricingSnapshot] = await Promise.all([
      userRef.get(),
      pricingRef.get(),
    ]);

    if (!userSnapshot.exists) {
      return { success: false, error: "Driver profile not found" };
    }

    const pricingData = pricingSnapshot.exists ? pricingSnapshot.data() : undefined;
    return sendTicketExpiryEmailForDriver(caller.uid, userSnapshot.data()!, pricingData);
  } catch (error) {
    console.error("Error sending ticket-expiry email:", error);
    return { success: false, error: "Failed to send ticket-expiry email" };
  }
}

export async function sendApprovalEmail(userId: string, type: "driver" | "vehicle", itemName: string) {
  try {
    const db = getAdminDb();
    // We need the user's email. We can fetch it via Firebase Admin.
    const userDoc = await db.collection("users").doc(userId).get();
    if (!userDoc.exists) return { success: false, error: "User not found" };
    
    const userData = userDoc.data();
    const email = userData?.email;
    if (!email) return { success: false, error: "User has no email" };

    const subject = type === "driver" 
      ? "Account Approved - Welcome to Nomo Cars!" 
      : "Vehicle Approved - Nomo Cars";

    const htmlContent = type === "driver" 
      ? `
        <div style="font-family: Arial, sans-serif; max-w: 600px; margin: 0 auto; border: 1px solid #eaeaea; border-radius: 10px; overflow: hidden;">
          <div style="background-color: #10b981; padding: 20px; text-align: center; color: white;">
            <h1 style="margin: 0; font-size: 24px;">Account Approved!</h1>
          </div>
          <div style="padding: 20px; background-color: #ffffff;">
            <p style="font-size: 16px; color: #333;">Hello ${userData?.firstName || "Driver"},</p>
            <p style="font-size: 16px; color: #555; line-height: 1.5;">
              Great news! Your driver account on Nomo Cars has been successfully approved by our administrative team.
            </p>
            <p style="font-size: 16px; color: #555; line-height: 1.5;">
              You can now log in to your dashboard and start adding your vehicles to accept ride requests.
            </p>
            <div style="text-align: center; margin-top: 30px;">
              <a href="${process.env.NEXT_PUBLIC_APP_URL || 'https://nomocars.com'}/driver/dashboard" style="background-color: #10b981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">Go to Dashboard</a>
            </div>
          </div>
        </div>
      `
      : `
        <div style="font-family: Arial, sans-serif; max-w: 600px; margin: 0 auto; border: 1px solid #eaeaea; border-radius: 10px; overflow: hidden;">
          <div style="background-color: #10b981; padding: 20px; text-align: center; color: white;">
            <h1 style="margin: 0; font-size: 24px;">Vehicle Approved!</h1>
          </div>
          <div style="padding: 20px; background-color: #ffffff;">
            <p style="font-size: 16px; color: #333;">Hello ${userData?.firstName || "Driver"},</p>
            <p style="font-size: 16px; color: #555; line-height: 1.5;">
              Great news! Your vehicle <strong>${itemName}</strong> has been successfully reviewed and approved.
            </p>
            <p style="font-size: 16px; color: #555; line-height: 1.5;">
              It is now live on your profile and passengers can begin requesting rides and services from this vehicle.
            </p>
            <div style="text-align: center; margin-top: 30px;">
              <a href="${process.env.NEXT_PUBLIC_APP_URL || 'https://nomocars.com'}/driver/dashboard" style="background-color: #10b981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">View Vehicles</a>
            </div>
          </div>
        </div>
      `;

    await sendEmail(email, subject, htmlContent);
    return { success: true };
  } catch (error) {
    console.error("Error sending approval email:", error);
    return { success: false, error: String(error) };
  }
}

export async function notifyAdmins(title: string, message: string, link: string) {
  try {
    const db = getAdminDb();
    
    // 1. Get CEO
    const CEO_UID = process.env.NEXT_PUBLIC_ADMIN_UID || "";
    const adminIds = new Set<string>([CEO_UID]);

    // 2. Get all other admins from adminRoles collection
    const adminRolesSnap = await db.collection("adminRoles").get();
    adminRolesSnap.forEach(doc => {
      const data = doc.data();
      const routes = data.routes || [];
      if (
        routes.includes("all") ||
        routes.some((r: string) => r !== "/admin" && link.startsWith(r)) ||
        (link === "/admin" && routes.includes("/admin"))
      ) {
        adminIds.add(doc.id);
      }
    });

    // 3. Send notification to all admins
    const batch = db.batch();
    const notificationsRef = db.collection("user_notifications");

    adminIds.forEach(adminId => {
      const newRef = notificationsRef.doc();
      batch.set(newRef, {
        userId: adminId,
        type: "approval",
        title,
        message,
        read: false,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
        link
      });
    });

    await batch.commit();
    return { success: true };
  } catch (error) {
    console.error("Error notifying admins:", error);
    return { success: false, error: String(error) };
  }
}
