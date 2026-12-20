import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { Auth, raw, skipCSRFCheck } from "@auth/core";
import type { NextAuthConfig } from "next-auth";
import { compare } from "bcryptjs";
import { cookies, headers } from "next/headers";
import type { Role } from "@prisma/client";
import { authConfig } from "@/auth.config";
import { lookupUsersByLoginIgnoreCase } from "@/lib/login-lookup";
import { prisma } from "@/lib/prisma";

/**
 * Secure-cookie policy from AUTH_URL. Default **false** when unset so local
 * HTTP (Windows localhost:3000) never emits `__Secure-` cookies if Server Action
 * headers omit x-forwarded-proto and Auth.js would otherwise assume https.
 */
function resolveUseSecureCookies(): boolean {
  const authUrl = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL;
  if (authUrl) {
    try {
      return new URL(authUrl).protocol === "https:";
    } catch {
      return false;
    }
  }
  return false;
}

/** Origin for synthetic Auth.js requests — never default localhost to https. */
export function resolveAuthOrigin(headerList: Headers): string {
  const authUrl = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL;
  if (authUrl) {
    try {
      return new URL(authUrl).origin;
    } catch {
      /* fall through */
    }
  }
  const host =
    headerList.get("x-forwarded-host") ??
    headerList.get("host") ??
    "localhost:3000";
  const isLocal =
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.startsWith("[::1]");
  const proto =
    headerList.get("x-forwarded-proto")?.split(",")[0]?.trim() ??
    (isLocal ? "http" : "https");
  return `${proto}://${host}`;
}

const authOptions = {
  ...authConfig,
  secret: process.env.AUTH_SECRET,
  useSecureCookies: resolveUseSecureCookies(),
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        login: { label: "Login", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const login = credentials?.login;
        const password = credentials?.password;

        if (typeof login !== "string" || typeof password !== "string") {
          return null;
        }

        const trimmedLogin = login.trim();
        if (!trimmedLogin || !password) {
          return null;
        }

        try {
          const lookup = await lookupUsersByLoginIgnoreCase(trimmedLogin);
          if (lookup.kind !== "one") {
            if (lookup.kind === "conflict") {
              console.error(
                "[auth] login case conflict",
                trimmedLogin,
                lookup.logins,
              );
            }
            return null;
          }

          const user = lookup.user;
          const passwordOk = await compare(password, user.passwordHash);
          if (!passwordOk) {
            return null;
          }

          return {
            id: user.id,
            login: user.login,
            role: user.role,
            displayName: user.displayName,
            name: user.displayName,
          };
        } catch (error) {
          console.error("[auth] authorize failed", error);
          throw error;
        }
      },
    }),
  ],
  session: {
    strategy: "jwt" as const,
  },
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.login = user.login;
        token.role = user.role as Role;
        token.displayName = user.displayName;
      }

      // Heal frozen JWT id after migrate reset / reseed (login is stable).
      const login =
        typeof token.login === "string" && token.login.trim()
          ? token.login.trim()
          : null;
      if (login) {
        try {
          const dbUser = await prisma.user.findUnique({
            where: { login },
            select: { id: true, role: true, displayName: true, login: true },
          });
          if (dbUser) {
            token.id = dbUser.id;
            token.login = dbUser.login;
            token.role = dbUser.role;
            token.displayName = dbUser.displayName;
          }
        } catch (error) {
          console.error("[auth] jwt login refresh failed", error);
        }
      } else if (typeof token.id === "string" && token.id) {
        try {
          const dbUser = await prisma.user.findUnique({
            where: { id: token.id },
            select: { id: true, role: true, displayName: true, login: true },
          });
          if (dbUser) {
            token.login = dbUser.login;
            token.role = dbUser.role;
            token.displayName = dbUser.displayName;
          }
        } catch (error) {
          console.error("[auth] jwt id backfill failed", error);
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        // Prefer custom id; Auth.js also sets sub from authorize's user.id.
        session.user.id = (token.id ?? token.sub) as string;
        session.user.login = (token.login as string | undefined) ?? "";
        session.user.role = token.role as Role;
        session.user.displayName = token.displayName as string;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;

export const { handlers, auth, signIn, signOut } = NextAuth(authOptions);

/**
 * Credentials login that bypasses next-auth's Server Action `signIn()`.
 *
 * That helper builds a synthetic URL via createActionURL and can assume https
 * when x-forwarded-proto is missing (Next 16 + Turbopack), which breaks cookies
 * on http://localhost:3000. We build the callback URL from AUTH_URL / host with
 * an explicit localhost→http rule, then call Auth() + cookies().set ourselves.
 */
export async function establishCredentialsSession(
  login: string,
  password: string,
): Promise<string> {
  const incoming = await headers();
  const headerBag = new Headers(incoming);
  headerBag.delete("content-length");
  headerBag.delete("transfer-encoding");
  headerBag.set("Content-Type", "application/x-www-form-urlencoded");

  const origin = resolveAuthOrigin(headerBag);
  const callbackUrl = `${origin}/`;
  const url = `${origin}/api/auth/callback/credentials`;
  const body = new URLSearchParams({ login, password, callbackUrl });
  const req = new Request(url, { method: "POST", headers: headerBag, body });

  const res = await Auth(req, {
    ...authOptions,
    raw,
    skipCSRFCheck,
  });

  // assertConfig failures return a Response instead of throwing under raw.
  if (res instanceof Response) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `AuthConfigResponse ${res.status}${text ? `: ${text.slice(0, 200)}` : ""}`,
    );
  }

  const cookieJar = await cookies();
  for (const c of res.cookies ?? []) {
    cookieJar.set(c.name, c.value, c.options);
  }

  const redirectTo = res.redirect ?? "/";
  try {
    const path = new URL(redirectTo, origin).pathname || "/";
    return path;
  } catch {
    return "/";
  }
}
