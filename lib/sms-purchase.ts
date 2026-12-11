export const SMS_PATH = "/dashboard/bulk-sms";
export const SMS_ADMIN_PATH = "/admin/products/sms";
export const SENDER_PATTERN = /^[A-Za-z0-9]{3,11}$/;
export const MAX_MESSAGE = 1000;
export const CHUNK_SIZE = 100;

const GSM_BASIC = new Set(Array.from(
  " @£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà",
));
const GSM_EXTENDED = new Set(["^", "{", "}", "\\", "[", "~", "]", "|", "€"]);
const LOCAL_PHONE = /^0[789][01]\d{8}$/;

export function smsPages(message: string): number {
  let septets = 0;
  let isGsm = true;
  for (const character of message) {
    if (GSM_BASIC.has(character)) septets += 1;
    else if (GSM_EXTENDED.has(character)) septets += 2;
    else {
      isGsm = false;
      break;
    }
  }
  if (isGsm) return septets <= 160 ? 1 : Math.ceil(septets / 153);
  return message.length <= 70 ? 1 : Math.ceil(message.length / 67);
}

export function smsPrice(recipients: number, pages: number, unitPrice: number): number {
  return Math.round(recipients * pages * unitPrice * 100) / 100;
}

export function normalizeSmsNumber(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  const local = digits.length === 13 && digits.startsWith("234") ? `0${digits.slice(3)}` : digits;
  return LOCAL_PHONE.test(local) ? local : null;
}

export function toInternational(local: string): string {
  if (!LOCAL_PHONE.test(local)) throw new Error("Expected a valid local Nigerian mobile number.");
  return `234${local.slice(1)}`;
}

export function parseSmsRecipients(input: string | string[]): { numbers: string[]; invalid: boolean } {
  const values = typeof input === "string" ? input.split(/[\s,;]+/).filter(Boolean) : input;
  const numbers: string[] = [];
  let invalid = false;
  for (const value of values) {
    if (typeof value !== "string" || !value.trim()) {
      invalid = true;
      continue;
    }
    const number = normalizeSmsNumber(value);
    if (!number) invalid = true;
    else numbers.push(number);
  }
  return { numbers: [...new Set(numbers)], invalid };
}

export function chunk<T>(items: T[], size = CHUNK_SIZE): T[][] {
  if (!Number.isInteger(size) || size <= 0) throw new Error("Chunk size must be a positive integer.");
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}
