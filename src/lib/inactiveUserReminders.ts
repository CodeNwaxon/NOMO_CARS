import { randomUUID } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import { sendEmail } from "@/lib/email";

const MAX_REMINDERS = 3;
const CLAIM_LEASE_MS = 30 * 60 * 1000;

function toMillis(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value !== "object" || value === null) return null;

  const timestamp = value as {
    toMillis?: () => number;
    toDate?: () => Date;
    seconds?: number;
    _seconds?: number;
  };
  if (typeof timestamp.toMillis === "function") return timestamp.toMillis();
  if (typeof timestamp.toDate === "function") return timestamp.toDate().getTime();
  if (typeof timestamp.seconds === "number") return timestamp.seconds * 1000;
  if (typeof timestamp._seconds === "number") return timestamp._seconds * 1000;
  return null;
}

function addCalendarMonths(timestamp: number, months: number): number {
  const date = new Date(timestamp);
  const originalDay = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDayOfMonth = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)
  ).getUTCDate();
  date.setUTCDate(Math.min(originalDay, lastDayOfMonth));
  return date.getTime();
}

function escapeHtml(value: string): string {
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

async function releaseClaim(
  db: Firestore,
  userRef: FirebaseFirestore.DocumentReference,
  claimId: string
): Promise<void> {
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(userRef);
    if (!snapshot.exists || snapshot.data()?.inactiveReminderClaim !== claimId) return;
    transaction.update(userRef, {
      inactiveReminderClaim: null,
      inactiveReminderClaimedAt: null,
    });
  });
}

export async function sendInactiveUserReminders(db: Firestore, now: number) {
  const users = await db.collection("users").get();
  const firebaseAuth = getAuth();
  let sentCount = 0;
  let failedCount = 0;
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://nomocars.com").replace(/\/+$/, "");

  for (const userDoc of users.docs) {
    const initialData = userDoc.data();
    if (initialData.role === "admin" || initialData.isDisabled === true) continue;

    let email = typeof initialData.email === "string" ? initialData.email.trim() : "";
    let lastActiveAt = toMillis(initialData.lastActiveAt);
    let authUser;

    if (!email || lastActiveAt === null) {
      try {
        authUser = await firebaseAuth.getUser(userDoc.id);
      } catch (error) {
        console.error("Could not load auth metadata for inactive profile:", userDoc.id, error);
        continue;
      }

      email ||= authUser.email?.trim() || "";
      if (lastActiveAt === null) {
        const authLastActiveAt =
          toMillis(authUser.metadata.lastSignInTime) ??
          toMillis(authUser.metadata.creationTime);
        if (authLastActiveAt === null) continue;

        lastActiveAt = await db.runTransaction(async (transaction) => {
          const current = await transaction.get(userDoc.ref);
          if (!current.exists) return null;
          const currentLastActiveAt = toMillis(current.data()?.lastActiveAt);
          if (currentLastActiveAt !== null) return currentLastActiveAt;

          transaction.update(userDoc.ref, { lastActiveAt: authLastActiveAt });
          return authLastActiveAt;
        });
      }
    }

    if (!email || lastActiveAt === null) continue;

    const claimId = randomUUID();
    let claim: {
      email: string;
      firstName: string;
      reminderNumber: number;
    } | null;

    try {
      claim = await db.runTransaction(async (transaction) => {
        const current = await transaction.get(userDoc.ref);
        if (!current.exists) return null;

        const data = current.data() || {};
        if (data.role === "admin" || data.isDisabled === true) return null;

        const activeAt = toMillis(data.lastActiveAt) ?? lastActiveAt;
        const lastSentAt = toMillis(data.inactiveReminderLastSentAt);
        const storedCount =
          typeof data.inactiveReminderCount === "number" &&
          Number.isInteger(data.inactiveReminderCount) &&
          data.inactiveReminderCount >= 0
            ? data.inactiveReminderCount
            : 0;
        const reminderCount =
          lastSentAt !== null && activeAt > lastSentAt ? 0 : storedCount;
        if (reminderCount >= MAX_REMINDERS) return null;

        const dueAt =
          reminderCount === 0
            ? addCalendarMonths(activeAt, 6)
            : lastSentAt === null
              ? null
              : addCalendarMonths(lastSentAt, 2);
        if (dueAt === null || now < dueAt) return null;

        const recipientEmail =
          typeof data.email === "string" ? data.email.trim() || email : email;
        if (!recipientEmail) return null;

        const claimedAt = toMillis(data.inactiveReminderClaimedAt);
        if (claimedAt !== null && now - claimedAt < CLAIM_LEASE_MS) return null;

        transaction.update(userDoc.ref, {
          inactiveReminderClaim: claimId,
          inactiveReminderClaimedAt: now,
        });
        return {
          email: recipientEmail,
          firstName: typeof data.firstName === "string" ? data.firstName : "",
          reminderNumber: reminderCount + 1,
        };
      });
    } catch (error) {
      console.error("Could not claim inactive profile reminder:", userDoc.id, error);
      failedCount++;
      continue;
    }

    if (!claim?.email) continue;

    const greeting = claim.firstName ? escapeHtml(claim.firstName) : "there";
    const html = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #222;">
        <h2 style="color: #2563eb;">We miss you at Nomo Cars</h2>
        <p>Hi ${greeting},</p>
        <p>It has been a while since you last used Nomo Cars. Your account is still here whenever you are ready to return.</p>
        <p><a href="${appUrl}" style="display: inline-block; background: #2563eb; color: #fff; padding: 12px 20px; border-radius: 6px; text-decoration: none;">Visit Nomo Cars</a></p>
        <p style="color: #666; font-size: 13px;">Reminder ${claim.reminderNumber} of ${MAX_REMINDERS}. We will stop sending these reminders after the third one.</p>
      </div>
    `;

    try {
      const result = await sendEmail(
        claim.email,
        `A reminder from Nomo Cars (${claim.reminderNumber} of ${MAX_REMINDERS})`,
        html,
        { idempotencyKey: `inactive-profile-${userDoc.id}-${claim.reminderNumber}` }
      );

      if (!result.success) {
        failedCount++;
        try {
          await releaseClaim(db, userDoc.ref, claimId);
        } catch (releaseError) {
          console.error("Could not release inactive reminder claim:", userDoc.id, releaseError);
        }
        continue;
      }

      const finalized = await db.runTransaction(async (transaction) => {
        const current = await transaction.get(userDoc.ref);
        if (!current.exists || current.data()?.inactiveReminderClaim !== claimId) return false;
        transaction.update(userDoc.ref, {
          inactiveReminderCount: claim.reminderNumber,
          inactiveReminderLastSentAt: now,
          inactiveReminderClaim: null,
          inactiveReminderClaimedAt: null,
        });
        return true;
      });

      if (finalized) {
        sentCount++;
      } else {
        failedCount++;
        console.error("Sent inactive reminder but could not finalize its record:", userDoc.id);
      }
    } catch (error) {
      failedCount++;
      console.error("Failed inactive profile reminder:", userDoc.id, error);
      try {
        await releaseClaim(db, userDoc.ref, claimId);
      } catch (releaseError) {
        console.error("Could not release inactive reminder claim:", userDoc.id, releaseError);
      }
    }
  }

  return { sentCount, failedCount };
}
