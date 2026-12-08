export const OVERVIEW_RANGES = [7, 30, 90] as const;
export type OverviewRange = (typeof OVERVIEW_RANGES)[number];

export function parseOverviewRange(value: string | undefined): OverviewRange {
  if (value === "7") return 7;
  if (value === "90") return 90;
  return 30;
}
