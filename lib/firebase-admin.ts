import "server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";

type FirebaseServiceAccount = {
  projectId: string;
  clientEmail: string;
  privateKey: string;
};

let cachedServiceAccount: { raw: string; account: FirebaseServiceAccount | null } | null = null;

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
      "[firebase-admin] Service account configuration is invalid",
      error instanceof Error ? error.name : "Unknown error",
    );
  }

  cachedServiceAccount = { raw, account };
  return account;
}

export function isFirebaseAdminConfigured(): boolean {
  return getFirebaseServiceAccount() !== null;
}

export function getFirebaseAdminApp(name: string): App | null {
  const account = getFirebaseServiceAccount();
  if (!account) return null;
  return (
    getApps().find((candidate) => candidate.name === name) ??
    initializeApp(
      {
        credential: cert({
          projectId: account.projectId,
          clientEmail: account.clientEmail,
          privateKey: account.privateKey,
        }),
      },
      name,
    )
  );
}
