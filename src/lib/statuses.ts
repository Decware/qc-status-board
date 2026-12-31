export const MAIN_STATUSES = ["Testing", "Quality Control"] as const;

export const SECONDARY_STATUSES = [
  "Passed Quality Control",
  "Passed Quality Control - Awaiting Payment",
  "Final Listening Room Evaluation",
  "Completed waiting for wood base",
  "In final finishing",
] as const;

export const LEFT_BOARD_STATUSES = [
  "Packing & Shipping Dept.",
  "Packed",
  "Shipped",
] as const;

const MAIN = new Set<string>(MAIN_STATUSES);
const SECONDARY = new Set<string>(SECONDARY_STATUSES);

export function boardGroup(status: string): "testing" | "qc" | "secondary" | null {
  if (status === "Testing") return "testing";
  if (status === "Quality Control") return "qc";
  if (SECONDARY.has(status)) return "secondary";
  return null;
}

export function isPhilStatus(status: string): boolean {
  return MAIN.has(status) || SECONDARY.has(status);
}

export function shortCustomerName(raw: string): string {
  let name = raw.replace(/\s+/g, " ").trim();
  if (!name) return "Unknown";
  if (name.includes("@")) return "Unknown";
  if (name.includes(",")) {
    const [last, first] = name.split(",", 2).map((part) => part.trim());
    name = `${first} ${last}`.trim();
  }
  const parts = name.split(" ").filter(Boolean);
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1].replace(/\./g, "");
  if (!last) return parts[0];
  return `${parts[0]} ${last.charAt(0).toUpperCase()}.`;
}
