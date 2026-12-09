export type Compared = { current: number; previous: number };

export type OverviewPulse = {
  revenue: Compared;
  transactions: Compared;
  grossProfitToday: number | null;
  grossProfitUnknownRows: number;
  month: Compared;
};

export type AttentionTone = "urgent" | "review";

export type AttentionItem = {
  id: string;
  label: string;
  hint: string;
  actionLabel: string;
  oldestAt: string | null;
  count: number;
  href: string;
  tone: AttentionTone;
};

export function percentChange({ current, previous }: Compared): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export function ageLabel(from: Date, now = new Date()): string {
  const minutes = Math.floor(Math.max(0, now.getTime() - from.getTime()) / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} hr`;
  return `${Math.floor(hours / 24)} days`;
}
