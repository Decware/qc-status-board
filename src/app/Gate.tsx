"use client";

import { FormEvent, useState } from "react";

export default function Gate() {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/unlock", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!response.ok) {
        setError("That code did not work.");
        return;
      }
      window.location.reload();
    } catch {
      setError("Could not check the code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="gate">
      <form className="gate-card" onSubmit={onSubmit}>
        <p className="eyebrow">Decware · Quality Control</p>
        <h1>Status timers</h1>
        <label htmlFor="board-code">Enter the shop code</label>
        <input
          id="board-code"
          name="code"
          type="password"
          autoComplete="current-password"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          autoFocus
        />
        <button type="submit" disabled={busy || !code.trim()}>
          Open board
        </button>
        {error ? <p className="gate-error">{error}</p> : null}
      </form>
    </main>
  );
}
