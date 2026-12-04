import "server-only";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging, type Messaging } from "firebase-admin/messaging";
import { sendNotification, setVapidDetails } from "web-push";
import {
  deleteByEndpoint,
  deleteFcmToken,
  listFcmTokens,
  listWebSubscriptions,
  touchEndpoint,
  touchFcmToken,
} from "@/lib/db/push";

type FirebaseServiceAccount = {
  projectId: string;
  clientEmail: string;
  privateKey: string;
};

let cachedServiceAccount: { raw: string; account: FirebaseServiceAccount | null } | null = null;
let messagingClient: Messaging | null = null;

function getFirebaseServiceAccount(): FirebaseServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) {
    cachedServiceAccount = null;
    return null;
  }
  if (cachedServiceAccount?.raw === raw) return cachedServiceAccount.account;

  let account: FirebaseServiceAccount | null = null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Invalid service account.");
    }
    const value = parsed as Record<string, unknown>;
    if (
      typeof value.project_id !== "string" ||
      typeof value.client_email !== "string" ||
      typeof value.private_key !== "string"
    ) {
      throw new Error("Invalid service account.");
    }
    account = {
      projectId: value.project_id,
      clientEmail: value.client_email,
      privateKey: value.private_key,
    };
  } catch (error) {
    console.error(
      "[push] Firebase service account configuration is invalid",
      error instanceof Error ? error.name : "Unknown error",
    );
  }

  cachedServiceAccount = { raw, account };
  return account;
}

function webPushConfigured(): boolean {
  return !!process.env.VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY && !!process.env.VAPID_SUBJECT;
}

function getFirebaseMessaging(): Messaging | null {
  const account = getFirebaseServiceAccount();
  if (!account) return null;
  if (messagingClient) return messagingClient;

  const app =
    getApps().find((candidate) => candidate.name === "spur-vtu-push") ??
    initializeApp(
      {
        credential: cert({
          projectId: account.projectId,
          clientEmail: account.clientEmail,
          privateKey: account.privateKey,
        }),
      },
      "spur-vtu-push",
    );
  messagingClient = getMessaging(app);
  return messagingClient;
}

export const pushConfigured = () => webPushConfigured() || !!getFirebaseServiceAccount();

let ready = false;
function init() {
  if (ready) return;
  setVapidDetails(process.env.VAPID_SUBJECT!, process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  ready = true;
}

export type PushMessage = { title: string; body: string; url?: string; tag?: string };

async function sendWebPush(
  customerId: string,
  message: PushMessage,
): Promise<"sent" | "failed" | "skipped"> {
  const subs = await listWebSubscriptions(customerId);
  if (subs.length === 0) return "skipped";
  init();

  const payload = JSON.stringify({
    title: message.title.slice(0, 100),
    body: message.body.slice(0, 300),
    url: message.url ?? "/dashboard/notifications",
    tag: message.tag,
  });

  const results = await Promise.all(
    subs.map(async (sub) => {
      try {
        await sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
          { TTL: 86_400, timeout: 10_000 },
        );
        await touchEndpoint(sub.endpoint).catch(() => undefined);
        return true;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await deleteByEndpoint(sub.endpoint).catch(() => undefined);
        else console.error("[push] Send failed", customerId, status ?? (error instanceof Error ? error.message : error));
        return false;
      }
    }),
  );
  return results.some(Boolean) ? "sent" : "failed";
}

async function sendFcmPush(
  customerId: string,
  message: PushMessage,
): Promise<"sent" | "failed" | "skipped"> {
  const messaging = getFirebaseMessaging();
  if (!messaging) return "skipped";
  const tokens = await listFcmTokens(customerId);
  if (tokens.length === 0) return "skipped";

  const data: Record<string, string> = {};
  if (message.url) data.url = message.url;
  if (message.tag) data.tag = message.tag;

  let result;
  try {
    result = await messaging.sendEachForMulticast({
      tokens,
      notification: { title: message.title.slice(0, 100), body: message.body.slice(0, 300) },
      android: { priority: "high", notification: { channelId: "default" } },
      ...(Object.keys(data).length > 0 ? { data } : {}),
    });
  } catch (error) {
    console.error("[push] FCM send failed", customerId, error instanceof Error ? error.name : "Unknown error");
    return "failed";
  }

  await Promise.all(
    result.responses.map(async (response, index) => {
      const token = tokens[index];
      if (response.success) {
        await touchFcmToken(token).catch((error) => {
          console.error("[push] Could not update FCM token activity", error instanceof Error ? error.name : "Unknown error");
        });
        return;
      }

      const code = response.error?.code;
      if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") {
        await deleteFcmToken(token).catch((error) => {
          console.error("[push] Could not remove invalid FCM token", error instanceof Error ? error.name : "Unknown error");
        });
      } else {
        console.error("[push] FCM token send failed", customerId, code ?? "unknown_error");
      }
    }),
  );

  if (result.successCount > 0) return "sent";
  return result.failureCount > 0 ? "failed" : "skipped";
}

export async function pushToCustomer(
  customerId: string,
  message: PushMessage,
): Promise<"sent" | "failed" | "skipped"> {
  const deliveries: Promise<"sent" | "failed" | "skipped">[] = [];
  if (webPushConfigured()) deliveries.push(sendWebPush(customerId, message));
  if (getFirebaseServiceAccount()) deliveries.push(sendFcmPush(customerId, message));
  if (deliveries.length === 0) return "skipped";

  const results = await Promise.allSettled(deliveries);
  let failed = false;
  for (const result of results) {
    if (result.status === "rejected") {
      failed = true;
      console.error(
        "[push] Provider delivery failed",
        customerId,
        result.reason instanceof Error ? result.reason.name : "Unknown error",
      );
    } else if (result.value === "sent") {
      return "sent";
    } else if (result.value === "failed") {
      failed = true;
    }
  }
  return failed ? "failed" : "skipped";
}
