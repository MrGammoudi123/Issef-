// node --test tests/time.test.mjs
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({ configFile: false, server: { middlewareMode: true }, appType: "custom", logLevel: "silent", optimizeDeps: { noDiscovery: true } });
const { zonedInstant, elapsedSince, storyDayLabel } = await server.ssrLoadModule("/src/core/time.ts");
after(() => server.close());

const start = zonedInstant("2026-09-01", null, "Africa/Tunis");

test("midnight in Tunis is 23:00 UTC the day before", () => {
  assert.equal(new Date(start).toISOString(), "2026-08-31T23:00:00.000Z");
});

test("result does not depend on the device timezone", () => {
  const old = process.env.TZ;
  for (const tz of ["Pacific/Kiritimati", "America/Los_Angeles", "UTC"]) {
    process.env.TZ = tz;
    assert.equal(zonedInstant("2026-09-01", null, "Africa/Tunis"), start);
  }
  process.env.TZ = old;
});

test("configured hour is respected", () => {
  assert.equal(zonedInstant("2026-09-01", "21:30", "Africa/Tunis") - start, 21.5 * 3600e3);
});

test("days, hours, minutes, seconds", () => {
  const e = elapsedSince(start, start + (40 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000 + 999);
  assert.deepEqual(e, { future: false, days: 40, hours: 3, minutes: 4, seconds: 5 });
});

test("long durations and leap years", () => {
  const e = elapsedSince(start, zonedInstant("2036-09-01", null, "Africa/Tunis"));
  assert.equal(e.days, 3653);
});

test("future start dates are flagged", () => {
  assert.equal(elapsedSince(start, start - 1000).future, true);
});

test("invalid input returns null", () => {
  for (const [d, t, z] of [["2026-02-30", null, "Africa/Tunis"], ["yesterday", null, "Africa/Tunis"], ["2026-09-01", "25:00", "Africa/Tunis"], ["2026-09-01", null, "Mars/Olympus"]])
    assert.equal(zonedInstant(d, t, z), null);
});

test("day labels cross calendar boundaries", () => {
  assert.equal(storyDayLabel("2026-09-01", 1), "01 · 09 · 2026");
  assert.equal(storyDayLabel("2026-09-01", 31), "01 · 10 · 2026");
  assert.equal(storyDayLabel("2026-09-01", 123), "01 · 01 · 2027");
});
