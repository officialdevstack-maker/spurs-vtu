import "server-only";
import { getPaymentPointCredentials } from "@/lib/db/payment-providers";

type PaymentPointAccount = {
  accountNumber: string;
  bankName: string;
  accountName: string;
  reservedAccountId: string | null;
};

type PaymentPointAccountInput = {
  email: string;
  name: string;
  phoneNumber: string;
  bvn: string;
};

export class PaymentPointApiError extends Error {
  constructor(
    readonly status: number,
    readonly providerMessage: string,
    readonly accountMayExist = status < 400 || status >= 500,
  ) {
    super(`PaymentPoint API returned HTTP ${status}: ${providerMessage}`);
    this.name = "PaymentPointApiError";
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

class PaymentPointResponseParser {
  constructor(private readonly secrets: readonly string[]) {}

  accountFrom(body: Record<string, unknown> | null): PaymentPointAccount | null {
    const seen = new Set<string>();
    for (const value of this.bankAccountsFrom(body).accounts) {
      const account = this.accountDetails(value);
      if (!account) continue;
      const key = `${account.bankName.toLowerCase()}\u0000${account.accountNumber}`;
      if (seen.has(key)) continue;
      seen.add(key);
      return account;
    }
    return null;
  }

  hasProviderErrors(body: Record<string, unknown> | null): boolean {
    return this.errorText(body?.errors).length > 0;
  }

  safeProviderMessage(body: unknown, responseText = ""): string {
    const message = this.errorText(body).join("; ") || responseText || "No error details were returned.";
    let safeMessage = message.replace(/[\r\n\t]+/g, " ").trim();
    for (const secret of this.secrets) {
      if (secret) safeMessage = safeMessage.split(secret).join("[redacted]");
    }
    safeMessage = safeMessage
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted email]")
      .replace(/(?:\+?\d[\d\s().-]{6,}\d)/g, "[redacted number]");
    return safeMessage.slice(0, 500);
  }

  responseShape(body: Record<string, unknown> | null): string {
    const data = asRecord(body?.data);
    const { raw: rawBankAccounts, accounts: bankAccounts } = this.bankAccountsFrom(body);
    const firstAccount = asRecord(bankAccounts[0]);
    const providerErrors = this.errorText(body?.errors);
    return [
      `provider status: ${typeof body?.status === "string" ? body.status : "not present"}`,
      `response keys: ${Object.keys(body ?? {}).slice(0, 20).join(",") || "none"}`,
      `bankAccounts type: ${Array.isArray(rawBankAccounts) ? "array" : typeof rawBankAccounts}`,
      `bankAccounts count: ${bankAccounts.length}`,
      `first account keys: ${Object.keys(firstAccount ?? {}).slice(0, 20).join(",") || "none"}`,
      `data keys: ${Object.keys(data ?? {}).slice(0, 20).join(",") || "none"}`,
      `provider errors: ${
        providerErrors.length > 0
          ? this.safeProviderMessage(body?.errors)
          : "none returned"
      }`,
    ].join("; ");
  }

  private accountDetails(value: unknown): PaymentPointAccount | null {
    const account = asRecord(value);
    const accountNumber = account?.accountNumber;
    const bankName = account?.bankName;
    const accountName = account?.accountName;
    const reservedAccountId = account?.Reserved_Account_Id;
    if (
      typeof accountNumber !== "string" ||
      !/^\d{8,20}$/.test(accountNumber) ||
      typeof bankName !== "string" ||
      !bankName.trim()
    ) {
      return null;
    }
    return {
      accountNumber,
      bankName: bankName.trim(),
      accountName: typeof accountName === "string" ? accountName : "",
      reservedAccountId: typeof reservedAccountId === "string" ? reservedAccountId : null,
    };
  }

  private errorText(value: unknown, depth = 0): string[] {
    if (depth > 4) return [];
    if (typeof value === "string") return [value];
    if (Array.isArray(value)) {
      return value.slice(0, 8).flatMap((item) => this.errorText(item, depth + 1));
    }
    const record = asRecord(value);
    if (!record) return [];
    const knownFields = ["message", "error", "detail", "errors", "code"];
    const knownValues = knownFields.flatMap((field) => this.errorText(record[field], depth + 1));
    if (knownValues.length > 0) return knownValues;
    return Object.values(record)
      .slice(0, 8)
      .flatMap((item) => this.errorText(item, depth + 1));
  }

  private bankAccountsFrom(
    body: Record<string, unknown> | null,
  ): { raw: unknown; accounts: unknown[] } {
    const data = asRecord(body?.data);
    const raw = body?.bankAccounts ?? data?.bankAccounts;
    const accounts = Array.isArray(raw)
      ? raw
      : raw === undefined || raw === null
        ? []
        : [raw];
    return { raw, accounts };
  }
}

export class PaymentPointAccountService {
  constructor(
    private readonly credentialLoader: typeof getPaymentPointCredentials = getPaymentPointCredentials,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async create(input: PaymentPointAccountInput): Promise<PaymentPointAccount> {
    let credentials: Awaited<ReturnType<typeof getPaymentPointCredentials>>;
    try {
      credentials = await this.credentialLoader();
    } catch (error) {
      const reason = error instanceof Error ? error.name : "Unknown error";
      throw new PaymentPointApiError(
        0,
        `PaymentPoint settings could not be loaded (${reason}).`,
        false,
      );
    }
    if (!credentials) {
      throw new PaymentPointApiError(0, "PaymentPoint is not configured or is disabled.", false);
    }

    const parser = new PaymentPointResponseParser([
      credentials.apiKey,
      credentials.apiSecret,
      credentials.businessId,
      input.email,
      input.name,
      input.phoneNumber,
      input.bvn,
    ]);
    const response = await this.fetcher("https://api.paymentpoint.co/api/v1/createVirtualAccount", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credentials.apiSecret}`,
        "api-key": credentials.apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: input.email,
        name: input.name,
        phoneNumber: input.phoneNumber,
        bankCode: ["20946", "20897"],
        businessId: credentials.businessId,
        idType: "bvn",
        idNumber: input.bvn,
      }),
      signal: AbortSignal.timeout(15000),
    });

    let responseText: string;
    try {
      responseText = (await response.text()).slice(0, 4096);
    } catch {
      throw new PaymentPointApiError(response.status, "Could not read the response body.");
    }

    let payload: unknown;
    try {
      payload = JSON.parse(responseText);
    } catch {
      throw new PaymentPointApiError(
        response.status,
        parser.safeProviderMessage(null, responseText),
      );
    }

    const body = asRecord(payload);
    const account = parser.accountFrom(body);
    if (!response.ok || !account) {
      throw new PaymentPointApiError(
        response.status,
        `${parser.safeProviderMessage(body, responseText)}; ${parser.responseShape(body)}`,
      );
    }

    if (parser.hasProviderErrors(body)) {
      console.warn("[paymentpoint] Account created with provider warnings", {
        status: response.status,
        providerMessage: parser.safeProviderMessage(body?.errors),
      });
    }
    return account;
  }
}

const paymentPointAccountService = new PaymentPointAccountService();

export async function createPaymentPointAccount(
  input: PaymentPointAccountInput,
): Promise<PaymentPointAccount> {
  return paymentPointAccountService.create(input);
}
