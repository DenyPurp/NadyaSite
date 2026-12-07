/** Calendar timezone for NadyaSite (plan §1.3 / risks). */
export const CALENDAR_TZ = "Europe/Moscow";

const mskDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: CALENDAR_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's calendar date in Europe/Moscow as `YYYY-MM-DD`. */
export function moscowTodayKey(now: Date = new Date()): string {
  return mskDateFormatter.format(now);
}

/** Year/month parts for a Moscow calendar day key. */
export function partsFromDayKey(dayKey: string): { year: number; month: number; day: number } {
  const [y, m, d] = dayKey.split("-").map(Number);
  return { year: y, month: m, day: d };
}

/**
 * Prisma `@db.Date` values arrive as UTC midnight for that calendar day.
 * Normalize to `YYYY-MM-DD` without shifting the civil date.
 */
export function lessonDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** UTC Date at midnight for a civil `YYYY-MM-DD` (safe for Prisma Date columns). */
export function utcDateFromDayKey(dayKey: string): Date {
  return new Date(`${dayKey}T00:00:00.000Z`);
}

/** Shift a Moscow day key by N days. */
export function shiftDayKey(dayKey: string, deltaDays: number): string {
  const { year, month, day } = partsFromDayKey(dayKey);
  const utc = Date.UTC(year, month - 1, day + deltaDays);
  const d = new Date(utc);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

/** First day key of a month (1-based month). */
export function monthStartKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

/** Last day key of a month (1-based month). */
export function monthEndKey(year: number, month: number): string {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
}

const monthTitleFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

export function formatMonthTitle(year: number, month: number): string {
  const label = monthTitleFormatter.format(new Date(Date.UTC(year, month - 1, 1)));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const longDateFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function formatLongDay(dayKey: string): string {
  const { year, month, day } = partsFromDayKey(dayKey);
  const label = longDateFormatter.format(new Date(Date.UTC(year, month - 1, day)));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Calendar open days for 10/20 chest assignments (Europe/Moscow civil dates). */
export const CHEST_OPEN_DAYS = [10, 20] as const;

export function isChestOpenDay(day: number): boolean {
  return day === 10 || day === 20;
}

function dayKeyFromParts(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Next 10/20 open day on or after `dayKey` (same civil calendar). */
export function nextChestOpenDayKey(dayKey: string): string {
  const { year, month, day } = partsFromDayKey(dayKey);
  for (const open of CHEST_OPEN_DAYS) {
    if (day <= open) {
      return dayKeyFromParts(year, month, open);
    }
  }
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return dayKeyFromParts(nextYear, nextMonth, 10);
}

/** The following 10/20 slot after a given open day. */
export function followingChestOpenDayKey(openDayKey: string): string {
  const { year, month, day } = partsFromDayKey(openDayKey);
  if (day === 10) {
    return dayKeyFromParts(year, month, 20);
  }
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return dayKeyFromParts(nextYear, nextMonth, 10);
}

/** Short Russian label: «10 числа» / «20 числа» (+ месяц if not current). */
export function formatChestOpenLabel(
  openDayKey: string,
  todayKey: string = moscowTodayKey(),
): string {
  const open = partsFromDayKey(openDayKey);
  const today = partsFromDayKey(todayKey);
  const dayWord = `${open.day} числа`;
  if (open.year === today.year && open.month === today.month) {
    return dayWord;
  }
  if (
    (open.year === today.year && open.month === today.month + 1) ||
    (today.month === 12 && open.year === today.year + 1 && open.month === 1)
  ) {
    return `${dayWord} следующего месяца`;
  }
  const monthLabel = formatMonthTitle(open.year, open.month);
  return `${dayWord} (${monthLabel})`;
}

/** Teacher form options: upcoming 10/20 dates (current + next slots). */
export function upcomingChestOpenOptions(
  todayKey: string = moscowTodayKey(),
  count = 4,
): { dayKey: string; label: string }[] {
  const options: { dayKey: string; label: string }[] = [];
  let cursor = nextChestOpenDayKey(todayKey);
  for (let i = 0; i < count; i += 1) {
    options.push({
      dayKey: cursor,
      label: formatChestOpenLabel(cursor, todayKey),
    });
    cursor = followingChestOpenDayKey(cursor);
  }
  return options;
}
