import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { moscowTodayKey, partsFromDayKey } from "@/lib/moscow-time";

export type Season = "spring" | "summer" | "autumn" | "winter";

/** Cookie for temporary season switcher (dev/test). */
export const SEASON_COOKIE = "nadyasite-season-override";

const SEASONS: readonly Season[] = ["spring", "summer", "autumn", "winter"];

/** Three soft watercolor backgrounds per season under `/public/seasonal/`. */
export const SEASONAL_BG_COUNT = 3;

export function isSeason(value: string | undefined | null): value is Season {
  return Boolean(value && (SEASONS as readonly string[]).includes(value));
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
 * Stable for the whole Europe/Moscow calendar day (and season override).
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

function parseCookieHeader(
  header: string,
  name: string,
): string | undefined {
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    if (key !== name) continue;
    return decodeURIComponent(trimmed.slice(eq + 1));
  }
  return undefined;
}

function isCookiesInvariantError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes("mutableCookies") ||
    message.includes("underlying cookies object")
  );
}

/**
 * Read the season override without throwing when Next.js leaves cookies() in a
 * bad post-Server-Action state (InvariantError: underlying object is neither
 * `cookies` nor `mutableCookies`). Falls back to parsing the Cookie header.
 * Prerender-time cookies()/headers() rejections are expected and silent.
 */
export async function readSeasonOverride(): Promise<Season | null> {
  try {
    const cookieStore = await cookies();
    const override = cookieStore.get(SEASON_COOKIE)?.value;
    return isSeason(override) ? override : null;
  } catch (error) {
    if (isCookiesInvariantError(error)) {
      console.warn(
        "[season] cookies() InvariantError after Server Action; trying Cookie header",
      );
    }
  }

  try {
    const headerStore = await headers();
    const raw = headerStore.get("cookie") ?? "";
    const override = parseCookieHeader(raw, SEASON_COOKIE);
    return isSeason(override) ? override : null;
  } catch (error) {
    if (isCookiesInvariantError(error)) {
      console.warn(
        "[season] Cookie header also hit InvariantError; using natural season",
      );
    }
    return null;
  }
}

/**
 * Request-time season for Server Components.
 * Awaits `connection()` so `new Date()` is not evaluated during prerender.
 * Optional cookie override powers the temporary season switcher (dev/test).
 *
 * Must not throw if `cookies()` hits the Next.js post-action invariant — the
 * root layout's SeasonShell runs after login/logout and would otherwise blank
 * the app (or look like a failed login).
 */
export async function getCurrentSeason(): Promise<Season> {
  await connection();
  const override = await readSeasonOverride();
  if (override) {
    return override;
  }
  return currentSeason(new Date());
}

/** Natural Moscow season without cookie override (for switcher label). */
export async function getNaturalSeason(): Promise<Season> {
  await connection();
  return currentSeason(new Date());
}
