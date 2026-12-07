import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import type { NextFetchEvent, NextRequest } from "next/server";
import { authConfig } from "@/auth.config";

/**
 * Next.js 16 proxy (formerly middleware): protect app routes via Auth.js.
 * Edge-safe — uses auth.config only (no Prisma).
 *
 * Host note: next-auth's middleware calls `reqWithEnvURL`, which rewrites the
 * request origin to AUTH_URL. If the browser is on http://127.0.0.1:3000 while
 * AUTH_URL is http://localhost:3000 (or the reverse), session cookies and
 * callbackUrl drift across hosts. Canonicalize *before* invoking Auth.js.
 *
 * Case folds for App Router paths also live here (not next.config redirects):
 * Next's redirects() matcher is case-insensitive, so `/Materials` → `/materials`
 * would infinite-loop on the already-lowercase `/materials`.
 */
const { auth } = NextAuth(authConfig);

/** Auth.js middleware invoke — overloaded types mix NextRequest / NextApiRequest. */
const runAuth = auth as unknown as (
  request: NextRequest,
  event: NextFetchEvent,
) => ReturnType<typeof auth>;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/** App paths that are case-sensitive in the App Router. */
const CASE_FOLD_PREFIXES = [
  "/login",
  "/admin",
  "/materials",
  "/student",
  "/practice",
] as const;

function readAuthOrigin(): URL | null {
  const raw = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL;
  if (!raw) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

function foldKnownPathcase(pathname: string): string | null {
  if (pathname === pathname.toLowerCase()) return null;
  const lower = pathname.toLowerCase();
  if (lower === "/") return null;
  for (const prefix of CASE_FOLD_PREFIXES) {
    if (lower === prefix || lower.startsWith(`${prefix}/`)) {
      return lower;
    }
  }
  return null;
}

/**
 * Redirect to AUTH_URL's host when the browser used the other loopback name,
 * and fold `/Materials` → `/materials` (App Router is case-sensitive).
 */
function canonicalizeRequest(request: NextRequest): NextResponse | null {
  const url = request.nextUrl.clone();
  let changed = false;

  const authOrigin = readAuthOrigin();
  if (authOrigin) {
    const reqHost = url.hostname;
    const authHost = authOrigin.hostname;
    if (
      LOCAL_HOSTS.has(reqHost) &&
      LOCAL_HOSTS.has(authHost) &&
      reqHost !== authHost
    ) {
      url.protocol = authOrigin.protocol;
      url.hostname = authHost;
      url.port = authOrigin.port;
      changed = true;
    }
  }

  const folded = foldKnownPathcase(url.pathname);
  if (folded && folded !== url.pathname) {
    url.pathname = folded;
    changed = true;
  }

  if (!changed) return null;

  // Guard against no-op 307s (same path+host) which browsers report as
  // ERR_TOO_MANY_REDIRECTS.
  if (
    url.pathname === request.nextUrl.pathname &&
    url.hostname === request.nextUrl.hostname &&
    url.port === request.nextUrl.port
  ) {
    return null;
  }

  return NextResponse.redirect(url);
}

export default async function proxy(
  request: NextRequest,
  event: NextFetchEvent,
) {
  const early = canonicalizeRequest(request);
  if (early) return early;

  // Auth.js middleware (authorized callback + session). Keep after host fold so
  // reqWithEnvURL does not paper over a localhost ↔ 127.0.0.1 mismatch.
  return runAuth(request, event);
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
