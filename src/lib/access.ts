import { createHmac, timingSafeEqual } from "node:crypto";

export const ACCESS_COOKIE = "qc_board_access";
export const ACCESS_MAX_AGE = 60 * 60 * 24 * 400;

export function boardCode(): string {
  return process.env.DECWARE_QC_BOARD_CODE?.trim() ?? "";
}

export function isPublishedApp(): boolean {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
}

export function localPreviewOpen(): boolean {
  return !boardCode() && !isPublishedApp();
}

export function accessCookieValue(code: string): string {
  return createHmac("sha256", code).update("qc-board-access-v1").digest("hex");
}

export function codesMatch(given: string, expected: string): boolean {
  const left = Buffer.from(given);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function cookieUnlocks(cookieValue: string | undefined, code: string): boolean {
  if (!cookieValue || !code) return false;
  return codesMatch(cookieValue, accessCookieValue(code));
}

export function requestHasAccess(cookieValue: string | undefined): boolean {
  if (localPreviewOpen()) return true;
  return cookieUnlocks(cookieValue, boardCode());
}

export function sameOriginRequest(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return true;
  if (site) return false;
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return false;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}
