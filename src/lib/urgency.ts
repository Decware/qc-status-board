import {
  TWO_BUSINESS_DAYS_MS,
  TWO_WEEKS_MS,
  WEEK_MS,
  businessMs,
} from "./time";

export type UrgencyLevel = "green" | "fade" | "red" | "flash";

export type Urgency = {
  level: UrgencyLevel;
  color: string;
  background: string;
  text: string;
  flash: boolean;
  fadeT: number;
  businessMs: number;
  elapsedMs: number;
};

const GREEN = { r: 34, g: 197, b: 94 };
const YELLOW = { r: 234, g: 179, b: 8 };
const ORANGE = { r: 249, g: 115, b: 22 };
const RED = { r: 239, g: 68, b: 68 };

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function mix(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }, t: number) {
  return { r: lerp(a.r, b.r, t), g: lerp(a.g, b.g, t), b: lerp(a.b, b.b, t) };
}

function rgb({ r, g, b }: { r: number; g: number; b: number }): string {
  return `rgb(${r}, ${g}, ${b})`;
}

function fadeColor(t: number): { r: number; g: number; b: number } {
  const clamped = Math.min(1, Math.max(0, t));
  if (clamped < 1 / 3) return mix(GREEN, YELLOW, clamped * 3);
  if (clamped < 2 / 3) return mix(YELLOW, ORANGE, (clamped - 1 / 3) * 3);
  return mix(ORANGE, RED, (clamped - 2 / 3) * 3);
}

export function fadeStartAt(statusSince: Date): Date {
  let lo = statusSince.getTime();
  let hi = statusSince.getTime() + 10 * 24 * 60 * 60 * 1000;
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2);
    if (businessMs(statusSince, new Date(mid)) >= TWO_BUSINESS_DAYS_MS) hi = mid;
    else lo = mid;
  }
  return new Date(hi);
}

export function urgencyAt(statusSince: Date, now: Date): Urgency {
  const elapsedMs = Math.max(0, now.getTime() - statusSince.getTime());
  const weekdayMs = businessMs(statusSince, now);

  if (elapsedMs >= TWO_WEEKS_MS) {
    return {
      level: "flash",
      color: rgb(RED),
      background: "rgb(127, 18, 18)",
      text: "#fff7f7",
      flash: true,
      fadeT: 1,
      businessMs: weekdayMs,
      elapsedMs,
    };
  }

  if (elapsedMs >= WEEK_MS) {
    return {
      level: "red",
      color: rgb(RED),
      background: "rgb(153, 27, 27)",
      text: "#fff7f7",
      flash: false,
      fadeT: 1,
      businessMs: weekdayMs,
      elapsedMs,
    };
  }

  if (weekdayMs < TWO_BUSINESS_DAYS_MS) {
    return {
      level: "green",
      color: rgb(GREEN),
      background: "rgb(20, 83, 45)",
      text: "#f0fdf4",
      flash: false,
      fadeT: 0,
      businessMs: weekdayMs,
      elapsedMs,
    };
  }

  const fadeStart = fadeStartAt(statusSince);
  const fadeEnd = statusSince.getTime() + WEEK_MS;
  const span = Math.max(1, fadeEnd - fadeStart.getTime());
  const fadeT = Math.min(1, Math.max(0, (now.getTime() - fadeStart.getTime()) / span));
  const tone = fadeColor(fadeT);
  return {
    level: "fade",
    color: rgb(tone),
    background: rgb({
      r: Math.round(tone.r * 0.38),
      g: Math.round(tone.g * 0.38),
      b: Math.round(tone.b * 0.38),
    }),
    text: "#fffbeb",
    flash: false,
    fadeT,
    businessMs: weekdayMs,
    elapsedMs,
  };
}
