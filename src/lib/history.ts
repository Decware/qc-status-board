export type StoredOrder = {
  id: number;
  customer: string;
  model: string;
  status: string;
  statusSince: Date;
  seeded: boolean;
};

export type ObservedOrder = {
  id: number;
  customer: string;
  model: string;
  status: string;
  lastModifiedAt: Date | null;
};

export type HistoryDecision = {
  id: number;
  customer: string;
  model: string;
  status: string;
  statusSince: Date;
  seeded: boolean;
  changed: boolean;
  created: boolean;
};

export function applyObservation(
  previous: StoredOrder | undefined,
  observed: ObservedOrder,
  now: Date,
): HistoryDecision {
  if (!previous) {
    const seed = observed.lastModifiedAt ?? now;
    return {
      id: observed.id,
      customer: observed.customer,
      model: observed.model,
      status: observed.status,
      statusSince: seed,
      seeded: true,
      changed: false,
      created: true,
    };
  }

  const statusChanged = previous.status !== observed.status;
  return {
    id: observed.id,
    customer: observed.customer || previous.customer,
    model: observed.model || previous.model,
    status: observed.status,
    statusSince: statusChanged ? now : previous.statusSince,
    seeded: statusChanged ? false : previous.seeded,
    changed: statusChanged,
    created: false,
  };
}
