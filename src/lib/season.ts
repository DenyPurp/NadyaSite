import { connection } from "next/server";
import { moscowTodayKey, partsFromDayKey } from "@/lib/moscow-time";

export type Season = "spring" | "summer" | "autumn" | "winter";

/** Three soft watercolor backgrounds per season under `/public/seasonal/`. */
export const SEASONAL_BG_COUNT = 3;

export function isSeason(value: string | undefined | null): value is Season {
  return Boolean(
    value &&
      (["spring", "summer", "autumn", "winter"] as readonly string[]).includes(
        value,
      ),
  );
}

/** Season from a 1-based calendar month (Europe/Moscow civil month). */
export function seasonFromMonth(month: number): Season {
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "autumn";
  return "winter";
}

/** Season for a concrete instant (Europe/Moscow civil month). */
export function currentSeason(now: Date): Season {
  const { month } = partsFromDayKey(moscowTodayKey(now));
  return seasonFromMonth(month);
}

/**
 * Deterministic 0-based index into the season's 3 backgrounds.
 * Stable for the whole Europe/Moscow calendar day.
 */
export function dailySeasonalBgIndex(
  dayKey: string,
  season: Season,
): number {
  let hash = 0;
  const seed = `${dayKey}:${season}`;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % SEASONAL_BG_COUNT;
}

/** Public URL for today's seasonal page background. */
export function seasonalBackgroundUrl(
  season: Season,
  dayKey: string,
): string {
  const index = dailySeasonalBgIndex(dayKey, season) + 1;
  const file = String(index).padStart(2, "0");
  return `/seasonal/${season}/${file}.jpg`;
}

/** Natural Moscow season — automatic only, no user override. */
export async function getNaturalSeason(): Promise<Season> {
  await connection();
  return currentSeason(new Date());
}
