import { sql } from "./db";
import { boardGroup, shortCustomerName } from "./statuses";
import { currentSync, pollIfNeeded } from "./poll";
import { liveCredentialsReady } from "./decware";

export type BoardCard = {
  id: number;
  customer: string;
  model: string;
  status: string;
  statusSince: string;
};

export type BoardPayload = {
  now: string;
  source: "live" | "sample";
  sampleMode: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
  warning: string | null;
  testing: BoardCard[];
  qualityControl: BoardCard[];
  secondary: BoardCard[];
};

type OrderRow = {
  id: number;
  customer: string;
  model: string;
  status: string;
  status_since: string | Date;
};

function sortLongest(a: BoardCard, b: BoardCard): number {
  return new Date(a.statusSince).getTime() - new Date(b.statusSince).getTime();
}

export async function getBoard(options?: { poll?: boolean }): Promise<BoardPayload> {
  let pollError: string | null = null;
  if (options?.poll !== false) {
    try {
      await pollIfNeeded();
    } catch (error) {
      pollError = error instanceof Error ? error.message : "Poll failed.";
    }
  }

  const sync = await currentSync();
  const rows = await sql<OrderRow>(
    "select id, customer, model, status, status_since from orders where active = true",
  );

  const testing: BoardCard[] = [];
  const qualityControl: BoardCard[] = [];
  const secondary: BoardCard[] = [];

  for (const row of rows) {
    const group = boardGroup(row.status);
    if (!group) continue;
    const card: BoardCard = {
      id: row.id,
      customer: shortCustomerName(row.customer),
      model: row.model,
      status: row.status,
      statusSince: new Date(row.status_since).toISOString(),
    };
    if (group === "testing") testing.push(card);
    else if (group === "qc") qualityControl.push(card);
    else secondary.push(card);
  }

  testing.sort(sortLongest);
  qualityControl.sort(sortLongest);
  secondary.sort(sortLongest);

  const sampleMode = !liveCredentialsReady();
  const lastError = sync.lastError || pollError;
  let warning: string | null = null;
  if (lastError) {
    warning = `Polling failed: ${lastError}`;
  } else if (sampleMode) {
    warning = "Sample data — add the build-sheet admin login to poll live orders.";
  }

  return {
    now: new Date().toISOString(),
    source: sampleMode ? "sample" : "live",
    sampleMode,
    lastSyncedAt: sync.lastSuccessAt ? sync.lastSuccessAt.toISOString() : null,
    lastError,
    warning,
    testing,
    qualityControl,
    secondary,
  };
}
