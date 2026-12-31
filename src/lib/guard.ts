export class DeleteGuardError extends Error {
  constructor(message = "Refusing request: URL contains a delete parameter.") {
    super(message);
    this.name = "DeleteGuardError";
  }
}

export class DecwareGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DecwareGuardError";
  }
}

const ALLOWED_GET = new Set([
  "decwarelogin.php",
  "index.php",
  "amp_orders_new.php",
  "accelerated_new.php",
  "fastship_new.php",
  "in_shipping.php",
  "all_orders_packed.php",
  "list_view.php",
]);

const ALLOWED_POST = new Set(["authenticate.php"]);

function queryHasDel(query: string): boolean {
  const decoded = decodeURIComponent(query.replace(/\+/g, " "));
  for (const chunk of decoded.split(/[&;]/)) {
    if (!chunk) continue;
    const key = chunk.split("=", 1)[0]?.trim().toLowerCase();
    if (key === "del") return true;
  }
  const params = new URLSearchParams(query);
  for (const key of params.keys()) {
    if (key.trim().toLowerCase() === "del") return true;
  }
  return false;
}

export function urlHasDeleteParam(url: string): boolean {
  try {
    const parsed = new URL(url, "https://orders.decware.com/");
    const query = parsed.search.startsWith("?") ? parsed.search.slice(1) : parsed.search;
    if (queryHasDel(query)) return true;
    if (/(^|[?&;/])\s*del\s*=/i.test(decodeURIComponent(parsed.pathname + parsed.search))) return true;
    return false;
  } catch {
    return /(^|[?&;/])\s*del\s*=/i.test(url);
  }
}

export function assertSafeUrl(url: string, method: "GET" | "POST"): URL {
  const parsed = new URL(url, "https://orders.decware.com/");
  if (parsed.protocol !== "https:" || parsed.hostname !== "orders.decware.com") {
    throw new DecwareGuardError("Refusing request to a host other than orders.decware.com.");
  }
  if (urlHasDeleteParam(parsed.toString())) {
    throw new DeleteGuardError();
  }
  const path = parsed.pathname.replace(/^\//, "");
  if (method === "POST") {
    if (!ALLOWED_POST.has(path)) {
      throw new DecwareGuardError(`Refusing POST to ${path || "/"}.`);
    }
  } else if (!ALLOWED_GET.has(path)) {
    throw new DecwareGuardError(`Refusing GET to ${path || "/"}.`);
  }
  return parsed;
}

export const POLL_PAGES = [
  "amp_orders_new.php",
  "accelerated_new.php",
  "fastship_new.php",
  "in_shipping.php",
  "all_orders_packed.php",
] as const;
