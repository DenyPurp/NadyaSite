import type { CSSProperties, ReactNode } from "react";
import { moscowTodayKey } from "@/lib/moscow-time";
import {
  getNaturalSeason,
  seasonalBackgroundUrl,
  type Season,
} from "@/lib/season";

type SeasonShellProps = {
  children: ReactNode;
};

function seasonShellStyle(season: Season, dayKey: string): CSSProperties {
  const bgUrl = seasonalBackgroundUrl(season, dayKey);
  return {
    "--season-bg": `url(${bgUrl})`,
  } as CSSProperties;
}

/**
 * Root layout season wrapper — **natural Moscow season only**.
 * Must not call cookies()/headers() here: after login Server Actions those APIs
 * can throw InvariantError and blank the whole app (looks like failed login).
 * Dev season override stays on dashboard controls via readSeasonOverride().
 */
export async function SeasonShell({ children }: SeasonShellProps) {
  let season: Season;
  try {
    season = await getNaturalSeason();
  } catch {
    season = "autumn";
  }
  const dayKey = moscowTodayKey();
  return (
    <div
      className="season-shell"
      data-season={season}
      data-season-bg={seasonalBackgroundUrl(season, dayKey)}
      style={seasonShellStyle(season, dayKey)}
    >
      {children}
    </div>
  );
}

/** Static fallback while Moscow season resolves (no photo until day+season resolve). */
export function SeasonShellFallback({ children }: SeasonShellProps) {
  return (
    <div className="season-shell" data-season="autumn">
      {children}
    </div>
  );
}
