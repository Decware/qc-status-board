import { assertSafeUrl, POLL_PAGES } from "./guard";
import { isAdminOrdersPage, isLoginPage, mergeOrders, parseOrdersTable, type ParsedOrder } from "./parse";

const BASE = "https://orders.decware.com/";
const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36";

export class DecwareError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DecwareError";
  }
}

class CookieJar {
  private cookies = new Map<string, string>();

  store(response: Response) {
    const headers = response.headers as Headers & { getSetCookie?: () => string[] };
    const raw = headers.getSetCookie?.() ?? [];
    const fallback = response.headers.get("set-cookie");
    const list = raw.length ? raw : fallback ? [fallback] : [];
    for (const entry of list) {
      const pair = entry.split(";", 1)[0];
      const eq = pair.indexOf("=");
      if (eq <= 0) continue;
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      if (!name) continue;
      if (value === "" || /expires=Thu, 01 Jan 1970/i.test(entry)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  header(): string {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  clear() {
    this.cookies.clear();
  }
}

async function request(
  jar: CookieJar,
  method: "GET" | "POST",
  url: string,
  body?: URLSearchParams,
): Promise<{ response: Response; finalUrl: string; html: string }> {
  let current = assertSafeUrl(url, method).toString();
  let currentMethod = method;
  let currentBody = body;
  for (let hop = 0; hop < 6; hop += 1) {
    const headers: Record<string, string> = {
      "User-Agent": UA,
      Accept: "text/html,application/xhtml+xml,*/*",
    };
    const cookie = jar.header();
    if (cookie) headers.Cookie = cookie;
    if (currentMethod === "POST") {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
    }
    const response = await fetch(current, {
      method: currentMethod,
      headers,
      body: currentMethod === "POST" ? currentBody : undefined,
      redirect: "manual",
    });
    jar.store(response);
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new DecwareError("Redirect without a Location header.");
      const next = new URL(location, current).toString();
      current = assertSafeUrl(next, "GET").toString();
      if ([301, 302, 303].includes(response.status)) {
        currentMethod = "GET";
        currentBody = undefined;
      }
      continue;
    }
    const html = await response.text();
    return { response, finalUrl: current, html };
  }
  throw new DecwareError("Too many redirects from orders.decware.com.");
}

async function login(jar: CookieJar, username: string, password: string): Promise<void> {
  jar.clear();
  await request(jar, "GET", new URL("decwarelogin.php", BASE).toString());
  await request(
    jar,
    "POST",
    new URL("authenticate.php", BASE).toString(),
    new URLSearchParams({ username, passwd: password }),
  );
  const index = await request(jar, "GET", new URL("index.php", BASE).toString());
  if (index.response.status !== 200 || isLoginPage(index.html)) {
    throw new DecwareError("Login to orders.decware.com failed.");
  }
}

async function fetchAdminPage(
  jar: CookieJar,
  page: string,
  username: string,
  password: string,
): Promise<string> {
  const url = new URL(page, BASE).toString();
  let result = await request(jar, "GET", url);
  if (result.response.status !== 200 || !isAdminOrdersPage(result.html)) {
    await login(jar, username, password);
    result = await request(jar, "GET", url);
  }
  if (result.response.status !== 200) {
    throw new DecwareError(`GET ${page} returned HTTP ${result.response.status}.`);
  }
  if (!isAdminOrdersPage(result.html)) {
    throw new DecwareError(`GET ${page} did not return the admin orders table.`);
  }
  return result.html;
}

export function livePassword(): string {
  return process.env.DECWARE_WAITLIST_ADMIN_PASSWORD?.trim() ?? "";
}

export function liveUsername(): string {
  return process.env.DECWARE_WAITLIST_ADMIN_USERNAME?.trim() ?? "";
}

export function liveCredentialsReady(): boolean {
  return Boolean(liveUsername() && livePassword());
}

export async function fetchLiveOrders(): Promise<ParsedOrder[]> {
  const username = liveUsername();
  const password = livePassword();
  if (!username) {
    throw new DecwareError("DECWARE_WAITLIST_ADMIN_USERNAME is not set.");
  }
  if (!password) {
    throw new DecwareError("DECWARE_WAITLIST_ADMIN_PASSWORD is not set.");
  }
  const jar = new CookieJar();
  await login(jar, username, password);
  const batches: ParsedOrder[][] = [];
  for (const page of POLL_PAGES) {
    const html = await fetchAdminPage(jar, page, username, password);
    batches.push(parseOrdersTable(html, page));
  }
  const merged = mergeOrders(batches);
  if (merged.length === 0) {
    throw new DecwareError("Admin pages returned no orders.");
  }
  return merged;
}
