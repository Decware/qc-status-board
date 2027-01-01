import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyObservation } from "../src/lib/history.ts";
import { assertSafeUrl, urlHasDeleteParam } from "../src/lib/guard.ts";
import { boardGroup, isPhilStatus, shortCustomerName } from "../src/lib/statuses.ts";
import { businessMs, elapsedClock, parseServerStamp, TWO_BUSINESS_DAYS_MS, zonedTimeToUtc } from "../src/lib/time.ts";
import { urgencyAt } from "../src/lib/urgency.ts";

function chicago(y: number, m: number, d: number, hh = 0, mm = 0, ss = 0): Date {
  return zonedTimeToUtc("America/Chicago", y, m, d, hh, mm, ss);
}

describe("timezone", () => {
  it("parses Eastern server stamps into UTC", () => {
    const parsed = parseServerStamp("2026-12-31 17:29:02");
    assert.ok(parsed);
    assert.equal(parsed.toISOString(), "2026-12-31T22:29:02.000Z");
  });
});

describe("analog elapsed clock", () => {
  it("maps elapsed hours and minutes onto hands and keeps the day count", () => {
    const clock = elapsedClock(((16 * 24 + 8) * 60 + 45) * 60 * 1000);
    assert.equal(clock.days, 16);
    assert.equal(clock.hours, 8);
    assert.equal(clock.minutes, 45);
    assert.equal(clock.daysText, "16 days");
    assert.equal(clock.timeText, "08:45");
    assert.equal(clock.hourAngle, (8 + 45 / 60) * 30);
    assert.equal(clock.minuteAngle, 45 * 6);
    assert.equal(clock.label, "16 days, 8 hours, 45 minutes");
  });

  it("places noon and midnight on the same hour-hand angle", () => {
    assert.equal(elapsedClock(0).hourAngle, 0);
    assert.equal(elapsedClock(12 * 60 * 60 * 1000).hourAngle, 0);
    assert.equal(elapsedClock(3 * 60 * 60 * 1000).minuteAngle, 0);
  });

  it("writes one day in the singular and pads hours and minutes", () => {
    const clock = elapsedClock(((1 * 24 + 4) * 60 + 12) * 60 * 1000);
    assert.equal(clock.daysText, "1 day");
    assert.equal(clock.timeText, "04:12");
  });
});

describe("business days", () => {
  it("counts weekday time and skips the weekend", () => {
    const friday = chicago(2026, 12, 25, 10, 0, 0);
    const tuesday = chicago(2026, 12, 29, 10, 0, 0);
    assert.equal(businessMs(friday, tuesday), TWO_BUSINESS_DAYS_MS);
  });

  it("does not count Saturday or Sunday", () => {
    const saturday = chicago(2026, 12, 26, 9, 0, 0);
    const sundayNight = chicago(2026, 12, 27, 23, 0, 0);
    assert.equal(businessMs(saturday, sundayNight), 0);
  });
});

describe("color thresholds", () => {
  const start = chicago(2026, 12, 28, 10, 0, 0); // Monday

  it("stays green until 2 business days", () => {
    const justBefore = chicago(2026, 12, 30, 9, 59, 0); // Wednesday
    const urgency = urgencyAt(start, justBefore);
    assert.equal(urgency.level, "green");
    assert.equal(urgency.flash, false);
  });

  it("starts fading at 2 business days", () => {
    const atTwo = chicago(2026, 12, 30, 10, 0, 0);
    const urgency = urgencyAt(start, atTwo);
    assert.equal(urgency.level, "fade");
    assert.ok(urgency.fadeT < 0.05);
  });

  it("is midway through the fade before one week", () => {
    const mid = chicago(2027, 1, 1, 10, 0, 0); // Friday, 4 calendar days
    const urgency = urgencyAt(start, mid);
    assert.equal(urgency.level, "fade");
    assert.ok(urgency.fadeT > 0.3 && urgency.fadeT < 0.7);
  });

  it("is full red at 7 calendar days", () => {
    const week = chicago(2027, 1, 4, 10, 0, 0);
    const urgency = urgencyAt(start, week);
    assert.equal(urgency.level, "red");
    assert.equal(urgency.flash, false);
  });

  it("flashes red at 14 calendar days", () => {
    const twoWeeks = chicago(2027, 1, 11, 10, 0, 0);
    const urgency = urgencyAt(start, twoWeeks);
    assert.equal(urgency.level, "flash");
    assert.equal(urgency.flash, true);
  });

  it("keeps a Friday start green across the weekend until Tuesday", () => {
    const friday = chicago(2026, 12, 25, 15, 0, 0);
    const monday = chicago(2026, 12, 28, 15, 0, 0);
    assert.equal(urgencyAt(friday, monday).level, "green");
    const tuesday = chicago(2026, 12, 29, 15, 0, 0);
    assert.equal(urgencyAt(friday, tuesday).level, "fade");
  });
});

describe("status history", () => {
  const now = chicago(2026, 12, 31, 16, 0, 0);
  const earlier = chicago(2026, 12, 30, 9, 0, 0);

  it("seeds a first-seen order from Last Modified Time", () => {
    const decision = applyObservation(
      undefined,
      {
        id: 90023,
        customer: "Wynn S.",
        model: "SEWE300B",
        status: "Quality Control",
        lastModifiedAt: earlier,
      },
      now,
    );
    assert.equal(decision.created, true);
    assert.equal(decision.statusSince.toISOString(), earlier.toISOString());
    assert.equal(decision.seeded, true);
  });

  it("does not reset the clock when Last Modified Time changes but status stays", () => {
    const decision = applyObservation(
      {
        id: 90023,
        customer: "Wynn S.",
        model: "SEWE300B",
        status: "Quality Control",
        statusSince: earlier,
        seeded: true,
      },
      {
        id: 90023,
        customer: "Wynn S.",
        model: "SEWE300B",
        status: "Quality Control",
        lastModifiedAt: now,
      },
      now,
    );
    assert.equal(decision.changed, false);
    assert.equal(decision.statusSince.toISOString(), earlier.toISOString());
  });

  it("resets the clock only when status changes", () => {
    const decision = applyObservation(
      {
        id: 90023,
        customer: "Wynn S.",
        model: "SEWE300B",
        status: "Testing",
        statusSince: earlier,
        seeded: true,
      },
      {
        id: 90023,
        customer: "Wynn S.",
        model: "SEWE300B",
        status: "Quality Control",
        lastModifiedAt: now,
      },
      now,
    );
    assert.equal(decision.changed, true);
    assert.equal(decision.statusSince.toISOString(), now.toISOString());
    assert.equal(decision.seeded, false);
  });
});

describe("Phil board groups", () => {
  it("shows Testing and Quality Control as main columns", () => {
    assert.equal(boardGroup("Testing"), "testing");
    assert.equal(boardGroup("Quality Control"), "qc");
  });

  it("keeps post-QC finishing statuses in the dim secondary group", () => {
    assert.equal(boardGroup("Passed Quality Control"), "secondary");
    assert.equal(boardGroup("In final finishing"), "secondary");
  });

  it("drops Packing & Shipping, Packed, and Shipped off the board", () => {
    assert.equal(boardGroup("Packing & Shipping Dept."), null);
    assert.equal(boardGroup("Packed"), null);
    assert.equal(boardGroup("Shipped"), null);
    assert.equal(isPhilStatus("Packing & Shipping Dept."), false);
  });

  it("shortens a full customer name", () => {
    assert.equal(shortCustomerName("Avery Quinn"), "Avery Q.");
    assert.equal(shortCustomerName("Avery Q."), "Avery Q.");
    assert.equal(shortCustomerName("Quinn, Avery"), "Avery Q.");
    assert.equal(shortCustomerName("avery@example.com"), "Unknown");
  });
});

describe("read-only guards", () => {
  it("allows model= query strings and blocks del=", () => {
    assert.equal(urlHasDeleteParam("https://orders.decware.com/amp_orders_new.php?model=SE34"), false);
    assert.equal(urlHasDeleteParam("https://orders.decware.com/all_orders.php?del=123"), true);
    assert.throws(() => assertSafeUrl("https://orders.decware.com/all_orders.php?del=9", "GET"));
  });

  it("allows only login POST and the poll GET pages", () => {
    assert.doesNotThrow(() => assertSafeUrl("https://orders.decware.com/authenticate.php", "POST"));
    assert.throws(() => assertSafeUrl("https://orders.decware.com/form.php", "POST"));
    assert.doesNotThrow(() => assertSafeUrl("https://orders.decware.com/amp_orders_new.php", "GET"));
    assert.throws(() => assertSafeUrl("https://orders.decware.com/form.php?id=1", "GET"));
  });
});
