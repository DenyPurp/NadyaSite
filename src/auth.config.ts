import type { NextAuthConfig } from "next-auth";
import type { Role } from "@prisma/client";

/**
 * Edge-safe Auth.js config (no Prisma). Used by `src/proxy.ts`.
 * Credentials + password check live in `src/auth.ts`.
 * Session/jwt here map custom claims so middleware can read `role`.
 *
 * `trustHost: true` — Auth.js needs this when Host / X-Forwarded-* come from
 * the local dev server or a reverse proxy. Without it, `next start` (production)
 * fails with UntrustedHost once AUTH_URL / AUTH_TRUST_HOST are absent.
 */
export const authConfig = {
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  providers: [],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.login = user.login;
        token.role = user.role as Role;
        token.displayName = user.displayName;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id ?? token.sub) as string;
        session.user.login = (token.login as string | undefined) ?? "";
        session.user.role = token.role as Role;
        session.user.displayName = token.displayName as string;
      }
      return session;
    },
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isLoggedIn = Boolean(auth?.user);
      const isLoginPage = pathname.startsWith("/login");
      const isAdmin = pathname.startsWith("/admin");
      const role = auth?.user?.role;

      if (isLoginPage) {
        if (isLoggedIn) {
          const dest = role === "TEACHER" ? "/admin" : "/";
          return Response.redirect(new URL(dest, request.nextUrl));
        }
        return true;
      }

      if (!isLoggedIn) {
        return false;
      }

      if (isAdmin && role !== "TEACHER") {
        return Response.redirect(new URL("/", request.nextUrl));
      }

      const isPractice = pathname.startsWith("/practice");
      if (isPractice && role !== "STUDENT") {
        return Response.redirect(new URL("/admin", request.nextUrl));
      }

      // Student cabinet surfaces — defense in depth (pages also redirect).
      const isStudentSurface =
        pathname.startsWith("/materials") || pathname.startsWith("/student");
      if (isStudentSurface && role !== "STUDENT") {
        return Response.redirect(new URL("/admin", request.nextUrl));
      }

      if (!isAdmin && pathname === "/" && role === "TEACHER") {
        return Response.redirect(new URL("/admin", request.nextUrl));
      }

      return true;
    },
  },
} satisfies NextAuthConfig;
