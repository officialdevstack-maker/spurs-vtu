export type RecurrenceUnit = "days" | "weeks" | "months";

type CalendarParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

function calendarParts(date: Date, timeZone: string): CalendarParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second,
  };
}

function calendarEpoch(parts: CalendarParts): number {
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

function fromCalendarParts(parts: CalendarParts, timeZone: string): Date {
  const target = calendarEpoch(parts);
  let guess = target;
  const candidates: number[] = [];

  for (let i = 0; i < 4; i += 1) {
    const actual = calendarEpoch(calendarParts(new Date(guess), timeZone));
    const difference = target - actual;
    if (difference === 0) return new Date(guess);
    candidates.push(guess);
    guess += difference;
  }

  candidates.push(guess);
  const afterTarget = candidates
    .map((candidate) => ({ candidate, local: calendarEpoch(calendarParts(new Date(candidate), timeZone)) }))
    .filter(({ local }) => local >= target)
    .sort((a, b) => a.local - b.local);
  return new Date(afterTarget[0]?.candidate ?? guess);
}

export function nextBroadcastOccurrence(
  currentAt: Date,
  interval: number,
  unit: RecurrenceUnit,
  anchorDay: number,
  timeZone: string,
): Date {
  if (!Number.isInteger(interval) || interval < 1) throw new RangeError("Recurrence interval must be a positive integer.");
  const parts = calendarParts(currentAt, timeZone);

  if (unit === "months") {
    const monthIndex = parts.year * 12 + parts.month - 1 + interval;
    const year = Math.floor(monthIndex / 12);
    const month = monthIndex % 12;
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    parts.year = year;
    parts.month = month + 1;
    parts.day = Math.min(anchorDay, lastDay);
  } else {
    const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
    date.setUTCDate(date.getUTCDate() + interval * (unit === "weeks" ? 7 : 1));
    parts.year = date.getUTCFullYear();
    parts.month = date.getUTCMonth() + 1;
    parts.day = date.getUTCDate();
  }

  return fromCalendarParts(parts, timeZone);
}
