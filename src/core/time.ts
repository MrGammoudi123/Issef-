/** Calendar-correct "time since we began", independent of the device timezone. */

function zoneOffsetMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** Returns the UTC instant of a wall-clock date/time in a zone, or null if invalid. */
export function zonedInstant(date: string, time: string | null, timeZone: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time ?? "00:00");
  if (!d || !t) return null;
  const [y, m, day] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [h, mi, s] = [Number(t[1]), Number(t[2]), Number(t[3] ?? 0)];
  if (h > 23 || mi > 59 || s > 59) return null;
  const wall = Date.UTC(y, m - 1, day, h, mi, s);
  const check = new Date(wall);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== day) return null;
  try {
    let utc = wall - zoneOffsetMs(wall, timeZone);
    utc = wall - zoneOffsetMs(utc, timeZone);
    return utc;
  } catch {
    return null; // unknown timezone
  }
}

export interface Elapsed {
  future: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/** Always recomputed from the reference instant — never incremented. */
export function elapsedSince(start: number, now: number): Elapsed {
  const diff = now - start;
  let s = Math.floor(Math.abs(diff) / 1000);
  const days = Math.floor(s / 86400);
  s -= days * 86400;
  const hours = Math.floor(s / 3600);
  s -= hours * 3600;
  const minutes = Math.floor(s / 60);
  return { future: diff < 0, days, hours, minutes, seconds: s - minutes * 60 };
}

/** dd · mm · yyyy of the n-th day of the story (1 = the first day). */
export function storyDayLabel(startDate: string, n: number): string {
  const [y, m, d] = startDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + n - 1));
  const p = (v: number) => String(v).padStart(2, "0");
  return `${p(date.getUTCDate())} · ${p(date.getUTCMonth() + 1)} · ${date.getUTCFullYear()}`;
}

/** 0..23.99 wall-clock hour in a zone. */
export function tunisHour(now: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(now));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return (get("hour") % 24) + get("minute") / 60;
}

/** Story day number of a calendar date (start date = 1). */
export function dayNumberOf(startDate: string, date: string): number {
  const utc = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((utc(date) - utc(startDate)) / 86400000) + 1;
}
