import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import type { Role } from "@prisma/client";
import { authConfig } from "@/auth.config";
import { prisma } from "@/lib/prisma";

/**
 * Prefer AUTH_URL protocol for secure-cookie policy.
 *
 * next-auth's Server Action `signIn` builds a synthetic URL via createActionURL.
 * On some Next.js 16 setups, Server Action headers omit `x-forwarded-proto`, and
 * Auth.js falls back to `https`. That flips on `__Secure-` cookies for an HTTP
 * origin — the browser never stores/sends them, and login fails with a non-
 * CredentialsSignin AuthError (often masked as Configuration / CallbackRouteError).
 *
 * Pinning useSecureCookies from AUTH_URL (http → false) keeps local cookies
 * writable even when that protocol detection is wrong.
 */
function resolveUseSecureCookies(): boolean | undefined {
  const authUrl = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL;
  if (authUrl) {
    try {
      return new URL(authUrl).protocol === "https:";
    } catch {
      return undefined;
    }
  }
  if (process.env.NODE_ENV !== "production") {
    return false;
  }
  return undefined;
}

const useSecureCookies = resolveUseSecureCookies();

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  secret: process.env.AUTH_SECRET,
  ...(useSecureCookies === undefined ? {} : { useSecureCookies }),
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
          const user = await prisma.user.findUnique({
            where: { login: trimmedLogin },
          });

          if (!user) {
            return null;
          }

          const passwordOk = await compare(password, user.passwordHash);
          if (!passwordOk) {
            return null;
          }

          return {
            id: user.id,
            role: user.role,
            displayName: user.displayName,
            name: user.displayName,
          };
        } catch (error) {
          // Unexpected DB / runtime failures become CallbackRouteError (not
          // CredentialsSignin) — surface them in server logs for diagnosis.
          console.error("[auth] authorize failed", error);
          throw error;
        }
      },
    }),
  ],
  session: {
    strategy: "jwt",
  },
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role as Role;
        token.displayName = user.displayName;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as Role;
        session.user.displayName = token.displayName as string;
      }
      return session;
    },
  },
});
