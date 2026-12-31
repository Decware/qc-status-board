import * as cheerio from "cheerio";
import { shortCustomerName } from "./statuses";

export type ParsedOrder = {
  id: number;
  customer: string;
  model: string;
  status: string;
  lastModified: string | null;
  page: string;
};

const ID_RE = /form\.php\?id=(\d+)/i;

function clean(text: string): string {
  return text.replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").trim();
}

function headerKey(header: string): string {
  return header.toLowerCase().replace(/-/g, "_").replace(/\s+/g, "_");
}

export function isLoginPage(html: string): boolean {
  return html.includes("loginform") || html.includes('class="form loginform"');
}

export function isAdminOrdersPage(html: string): boolean {
  return /last modified time/i.test(html) && !isLoginPage(html);
}

export function parseOrdersTable(html: string, page: string): ParsedOrder[] {
  const $ = cheerio.load(html);
  const table = $("#example2").length ? $("#example2") : $("table.table").first();
  if (!table.length) return [];

  const heads = table
    .find("thead th")
    .toArray()
    .map((th) => headerKey(clean($(th).text())));

  const rows: ParsedOrder[] = [];
  const bodyRows = table.find("tbody tr").length ? table.find("tbody tr") : table.find("tr");
  bodyRows.each((_, tr) => {
    const cells = $(tr).find("td");
    if (!cells.length) return;
    const rec: Record<string, string> = {};
    let id: number | null = null;
    $(tr)
      .find("a[href]")
      .each((__, a) => {
        const href = $(a).attr("href") ?? "";
        const match = ID_RE.exec(href);
        if (match && id === null) id = Number(match[1]);
      });
    cells.each((index, td) => {
      const key = heads[index] || `col${index}`;
      if (!key || key === "actions") return;
      rec[key] = clean($(td).text());
    });
    if (id === null) return;
    const status =
      rec.status ||
      (page === "in_shipping.php"
        ? "Packing & Shipping Dept."
        : page === "all_orders_packed.php"
          ? "Packed"
          : "");
    const customer = shortCustomerName(rec.name || rec.customer || rec.for || rec.col1 || "");
    const model = rec.model || "";
    const lastModified = rec.last_modified_time || rec.last_modified || null;
    rows.push({
      id,
      customer,
      model,
      status,
      lastModified,
      page,
    });
  });
  return rows;
}

export function mergeOrders(batches: ParsedOrder[][]): ParsedOrder[] {
  const byId = new Map<number, ParsedOrder>();
  for (const batch of batches) {
    for (const order of batch) {
      const prev = byId.get(order.id);
      if (!prev) {
        byId.set(order.id, { ...order });
        continue;
      }
      byId.set(order.id, {
        id: order.id,
        customer: order.customer || prev.customer,
        model: order.model || prev.model,
        status: order.status || prev.status,
        lastModified: order.lastModified || prev.lastModified,
        page: `${prev.page},${order.page}`,
      });
    }
  }
  return [...byId.values()];
}
