import type { User } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** Fold a login for case-insensitive comparison. Stored logins stay as written. */
export function foldLogin(login: string): string {
  return login.trim().toLowerCase();
}

export const LOGIN_CASE_CONFLICT_ERROR =
  "Несколько аккаунтов совпадают с этим логином без учёта регистра. Вход не выполнен.";

export type LoginLookup =
  | { kind: "none" }
  | { kind: "one"; user: User }
  | { kind: "conflict"; logins: string[] };

/**
 * Find users whose stored login matches `login` ignoring letter case.
 * Prisma `mode: "insensitive"` uses ILIKE, and `_` in a login is an ILIKE
 * wildcard, so matches are confirmed in JS with exact folded equality.
 * Does not rewrite stored logins or passwords.
 */
export async function lookupUsersByLoginIgnoreCase(
  login: string,
): Promise<LoginLookup> {
  const trimmed = login.trim();
  if (!trimmed) {
    return { kind: "none" };
  }

  const folded = foldLogin(trimmed);
  const rows = await prisma.user.findMany({
    where: {
      login: { equals: trimmed, mode: "insensitive" },
    },
  });
  const matches = rows.filter((row) => foldLogin(row.login) === folded);

  if (matches.length === 0) {
    return { kind: "none" };
  }
  if (matches.length > 1) {
    return { kind: "conflict", logins: matches.map((row) => row.login) };
  }
  return { kind: "one", user: matches[0] };
}
