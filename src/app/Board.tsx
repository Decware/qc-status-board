"use client";

import { useEffect, useMemo, useState } from "react";
import AnalogClock from "./AnalogClock";
import { formatChicago } from "@/lib/time";
import { urgencyAt } from "@/lib/urgency";

type BoardCard = {
  id: number;
  customer: string;
  model: string;
  status: string;
  statusSince: string;
};

type BoardPayload = {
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

function Card({
  card,
  now,
  compact,
  showStatus,
}: {
  card: BoardCard;
  now: Date;
  compact?: boolean;
  showStatus?: boolean;
}) {
  const since = new Date(card.statusSince);
  const urgency = urgencyAt(since, now);
  const clockColor = urgency.flash ? "#fff" : urgency.color;
  return (
    <article
      className={`card ${compact ? "compact" : ""} ${urgency.flash ? "flash" : ""}`}
      style={{
        background: urgency.background,
        borderColor: urgency.color,
        color: urgency.text,
      }}
    >
      <div className="card-top">
        <div className="who">{card.customer}</div>
        <div className="order">#{card.id}</div>
      </div>
      <div className="model">{card.model}</div>
      {showStatus ? <div className="status">{card.status}</div> : null}
      <AnalogClock elapsedMs={now.getTime() - since.getTime()} color={clockColor} />
    </article>
  );
}

function Column({
  title,
  cards,
  now,
}: {
  title: string;
  cards: BoardCard[];
  now: Date;
}) {
  return (
    <section className="column">
      <header className="column-head">
        <h2>{title}</h2>
        <span>{cards.length}</span>
      </header>
      <div className={`stack ${cards.length > 12 ? " densest" : cards.length > 8 ? " denser" : cards.length > 4 ? " dense" : ""}`}>
        {cards.length === 0 ? <p className="empty">None waiting</p> : null}
        {cards.map((card) => (
          <Card key={card.id} card={card} now={now} compact={cards.length > 6} />
        ))}
      </div>
    </section>
  );
}

export default function Board() {
  const [board, setBoard] = useState<BoardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const tick = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/board", { cache: "no-store" });
        if (response.status === 401) {
          window.location.reload();
          return;
        }
        if (!response.ok) throw new Error(`Board request failed (${response.status})`);
        const payload = (await response.json()) as BoardPayload;
        if (!cancelled) {
          setBoard(payload);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Board request failed");
      }
    }
    load();
    const poll = window.setInterval(load, 15000);
    return () => {
      cancelled = true;
      window.clearInterval(poll);
    };
  }, []);

  const synced = useMemo(() => {
    if (!board?.lastSyncedAt) return "never";
    return formatChicago(new Date(board.lastSyncedAt));
  }, [board?.lastSyncedAt]);

  const warning = error || board?.warning || null;

  return (
    <div className="board">
      <header className="top">
        <div>
          <p className="eyebrow">Decware · Quality Control</p>
          <h1>Status timers</h1>
        </div>
        <div className="meta">
          <div>Last synced {synced}</div>
          <div>{board?.sampleMode ? "Sample data" : "Live orders"}</div>
          <div>{formatChicago(now, { seconds: false })}</div>
        </div>
      </header>

      {warning ? <div className={`banner ${board?.lastError || error ? "bad" : "note"}`}>{warning}</div> : null}

      <div className="legend">
        <span className="swatch green">Green under 2 business days</span>
        <span className="swatch fade">Fades to red by 7 days</span>
        <span className="swatch red">Red at 1 week</span>
        <span className="swatch flash">Flashing red at 2 weeks</span>
      </div>

      <main className="columns">
        <Column title="Testing" cards={board?.testing ?? []} now={now} />
        <Column title="Quality Control" cards={board?.qualityControl ?? []} now={now} />
      </main>

      {(board?.secondary.length ?? 0) > 0 ? (
        <section className="secondary">
          <header className="column-head dim">
            <h2>Passed Quality Control / In final finishing</h2>
            <span>{board?.secondary.length}</span>
          </header>
          <div className="secondary-row">
            {board?.secondary.map((card) => (
              <Card key={card.id} card={card} now={now} compact showStatus />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
