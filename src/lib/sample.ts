import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseServerStamp } from "./time";
import type { ParsedOrder } from "./parse";
import { shortCustomerName } from "./statuses";

type SampleFile = {
  captured_at: string;
  orders: Array<{
    id: number;
    customer: string;
    model: string;
    status: string;
    "Last Modified Time": string;
    last_modified_central_inferred?: string;
    pages?: string[];
  }>;
};

export async function loadSampleOrders(): Promise<ParsedOrder[]> {
  const file = path.join(process.cwd(), "data", "sample-orders.json");
  const raw = JSON.parse(await readFile(file, "utf8")) as SampleFile;
  return raw.orders.map((order) => ({
    id: order.id,
    customer: shortCustomerName(order.customer),
    model: order.model,
    status: order.status,
    lastModified: order["Last Modified Time"] ?? null,
    page: (order.pages ?? ["sample"]).join(","),
  }));
}

export function sampleLastModified(order: ParsedOrder): Date | null {
  return parseServerStamp(order.lastModified);
}
