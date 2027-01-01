export const DISPLAY_TZ = "America/Chicago";
export const SERVER_TZ = "America/New_York";

type ZonedParts = {
  weekday: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

export function zonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    weekday: get("weekday"),
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    second: Number(get("second")),
  };
}

export function zonedTimeToUtc(
  timeZone: string,
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): Date {
  let guess = Date.UTC(year, month - 1, day, hour, minute, second);
  for (let i = 0; i < 4; i += 1) {
    const parts = zonedParts(new Date(guess), timeZone);
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    const wanted = Date.UTC(year, month - 1, day, hour, minute, second);
    guess += wanted - asUtc;
  }
  return new Date(guess);
}

const STAMP_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/;

export function parseServerStamp(stamp: string | null | undefined, timeZone = SERVER_TZ): Date | null {
  if (!stamp) return null;
  const match = STAMP_RE.exec(stamp.trim());
  if (!match) return null;
  return zonedTimeToUtc(
    timeZone,
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6] ?? "0"),
  );
}

export function formatChicago(date: Date, options?: { seconds?: boolean }): string {
  const showSeconds = options?.seconds ?? true;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: DISPLAY_TZ,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...(showSeconds ? { second: "2-digit" as const } : {}),
    hour12: true,
  }).format(date) + " CT";
}

export function isWeekdayChicago(date: Date): boolean {
  const weekday = zonedParts(date, DISPLAY_TZ).weekday;
  return weekday !== "Sat" && weekday !== "Sun";
}

export function nextChicagoMidnight(date: Date): Date {
  const parts = zonedParts(date, DISPLAY_TZ);
  const noonUtc = zonedTimeToUtc(DISPLAY_TZ, parts.year, parts.month, parts.day, 12, 0, 0);
  const next = new Date(noonUtc.getTime() + 24 * 60 * 60 * 1000);
  const nextParts = zonedParts(next, DISPLAY_TZ);
  return zonedTimeToUtc(DISPLAY_TZ, nextParts.year, nextParts.month, nextParts.day, 0, 0, 0);
}

export function businessMs(start: Date, end: Date): number {
  if (!(start instanceof Date) || !(end instanceof Date) || end <= start) return 0;
  let total = 0;
  let cursor = start;
  while (cursor < end) {
    const sliceEnd = nextChicagoMidnight(cursor);
    const until = sliceEnd < end ? sliceEnd : end;
    if (isWeekdayChicago(cursor)) total += until.getTime() - cursor.getTime();
    cursor = until;
  }
  return total;
}

export const BUSINESS_DAY_MS = 24 * 60 * 60 * 1000;
export const TWO_BUSINESS_DAYS_MS = 2 * BUSINESS_DAY_MS;
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;

export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export type ElapsedClock = {
  days: number;
  hours: number;
  minutes: number;
  daysText: string;
  timeText: string;
  hourAngle: number;
  minuteAngle: number;
  label: string;
};

export function elapsedClock(ms: number): ElapsedClock {
  const totalSeconds = Math.max(0, ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const hourAngle = ((hours % 12) + minutes / 60 + seconds / 3600) * 30;
  const minuteAngle = (minutes + seconds / 60) * 6;
  const dayLabel = days === 1 ? "1 day" : `${days} days`;
  const hourLabel = hours === 1 ? "1 hour" : `${hours} hours`;
  const minuteLabel = minutes === 1 ? "1 minute" : `${minutes} minutes`;
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    days,
    hours,
    minutes,
    daysText: dayLabel,
    timeText: `${pad(hours)}:${pad(minutes)}`,
    hourAngle,
    minuteAngle,
    label: `${dayLabel}, ${hourLabel}, ${minuteLabel}`,
  };
}
