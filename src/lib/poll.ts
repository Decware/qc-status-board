import { sql } from "./db";
import { fetchLiveOrders, liveCredentialsReady, livePassword } from "./decware";
import { applyObservation, type StoredOrder } from "./history";
import { loadSampleOrders } from "./sample";
import { parseServerStamp } from "./time";
import type { ParsedOrder } from "./parse";

const POLL_MS = 4 * 60 * 1000;
const LOCK_MS = 90 * 1000;

type OrderRow = {
  id: number;
  customer: string;
  model: string;
  status: string;
  status_since: string | Date;
  seeded: boolean;
  active: boolean;
};

type SyncRow = {
  last_success_at: string | Date | null;
  last_attempt_at: string | Date | null;
  last_error: string | null;
  source: string | null;
  poll_lock_until: string | Date | null;
};

function asDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  return value instanceof Date ? value : new Date(value);
}

function redact(message: string): string {
  const password = livePassword();
  let text = message;
  if (password) text = text.split(password).join("[redacted]");
  return text.slice(0, 400);
}

async function readSync(): Promise<SyncRow> {
  const rows = await sql<SyncRow>("select last_success_at, last_attempt_at, last_error, source, poll_lock_until from sync_state where id = 1");
  return (
    rows[0] ?? {
      last_success_at: null,
      last_attempt_at: null,
      last_error: null,
      source: null,
      poll_lock_until: null,
    }
  );
}

async function acquireLock(now: Date): Promise<boolean> {
  const until = new Date(now.getTime() + LOCK_MS);
  const rows = await sql<{ id: number }>(
    `update sync_state
     set poll_lock_until = $1, last_attempt_at = $2
     where id = 1 and (poll_lock_until is null or poll_lock_until < $2)
     returning id`,
    [until.toISOString(), now.toISOString()],
  );
  return rows.length > 0;
}

async function releaseLock(): Promise<void> {
  await sql("update sync_state set poll_lock_until = null where id = 1");
}

async function loadStored(): Promise<Map<number, StoredOrder>> {
  const rows = await sql<OrderRow>(
    "select id, customer, model, status, status_since, seeded, active from orders",
  );
  const map = new Map<number, StoredOrder>();
  for (const row of rows) {
    map.set(row.id, {
      id: row.id,
      customer: row.customer,
      model: row.model,
      status: row.status,
      statusSince: asDate(row.status_since) ?? new Date(),
      seeded: row.seeded,
    });
  }
  return map;
}

async function persistObservation(orders: ParsedOrder[], now: Date, source: "live" | "sample"): Promise<void> {
  const stored = await loadStored();
  const seen = new Set<number>();

  for (const order of orders) {
    seen.add(order.id);
    const lastModifiedAt = parseServerStamp(order.lastModified);
    const decision = applyObservation(
      stored.get(order.id),
      {
        id: order.id,
        customer: order.customer,
        model: order.model,
        status: order.status,
        lastModifiedAt,
      },
      now,
    );

    await sql(
      `insert into orders (id, customer, model, status, status_since, seeded, last_modified_at, source_pages, active, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,true,$9)
       on conflict (id) do update set
         customer = excluded.customer,
         model = excluded.model,
         status = excluded.status,
         status_since = excluded.status_since,
         seeded = excluded.seeded,
         last_modified_at = excluded.last_modified_at,
         source_pages = excluded.source_pages,
         active = true,
         updated_at = excluded.updated_at`,
      [
        decision.id,
        decision.customer,
        decision.model,
        decision.status,
        decision.statusSince.toISOString(),
        decision.seeded,
        lastModifiedAt ? lastModifiedAt.toISOString() : null,
        order.page,
        now.toISOString(),
      ],
    );

    if (decision.created) {
      await sql(
        `insert into status_history (order_id, status, started_at, seeded)
         values ($1,$2,$3,$4)`,
        [decision.id, decision.status, decision.statusSince.toISOString(), true],
      );
    } else if (decision.changed) {
      await sql(
        `update status_history set ended_at = $1
         where order_id = $2 and ended_at is null`,
        [now.toISOString(), decision.id],
      );
      await sql(
        `insert into status_history (order_id, status, started_at, seeded)
         values ($1,$2,$3,false)`,
        [decision.id, decision.status, now.toISOString()],
      );
    }
  }

  if (seen.size > 0) {
    const ids = [...seen];
    await sql(
      `update orders set active = false, updated_at = $1
       where active = true and not (id = any($2::int[]))`,
      [now.toISOString(), ids],
    );
  }

  await sql(
    `update sync_state
     set last_success_at = $1, last_error = null, source = $2, poll_lock_until = null
     where id = 1`,
    [now.toISOString(), source],
  );
}

export async function pollIfNeeded(force = false): Promise<void> {
  const now = new Date();
  const sync = await readSync();
  const lastSuccess = asDate(sync.last_success_at);
  const stale = !lastSuccess || now.getTime() - lastSuccess.getTime() >= POLL_MS;
  if (!force && !stale) return;
  const locked = await acquireLock(now);
  if (!locked) return;

  const source: "live" | "sample" = liveCredentialsReady() ? "live" : "sample";
  try {
    const orders = source === "live" ? await fetchLiveOrders() : await loadSampleOrders();
    await persistObservation(orders, new Date(), source);
  } catch (error) {
    const message = redact(error instanceof Error ? error.message : "Poll failed.");
    await sql(
      `update sync_state set last_error = $1, poll_lock_until = null where id = 1`,
      [message],
    );
    throw error;
  } finally {
    await releaseLock().catch(() => undefined);
  }
}

export async function currentSync() {
  const sync = await readSync();
  return {
    lastSuccessAt: asDate(sync.last_success_at),
    lastAttemptAt: asDate(sync.last_attempt_at),
    lastError: sync.last_error,
    source: (sync.source as "live" | "sample" | null) ?? (liveCredentialsReady() ? "live" : "sample"),
  };
}
