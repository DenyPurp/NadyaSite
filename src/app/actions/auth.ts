"use server";

import { AuthError } from "next-auth";
import { establishCredentialsSession, signOut } from "@/auth";
import {
  LOGIN_CASE_CONFLICT_ERROR,
  lookupUsersByLoginIgnoreCase,
} from "@/lib/login-lookup";

export type LoginState = {
  error?: string;
  /** Kept after a failed attempt so the student does not retype the login. */
  login?: string;
  /** Set on success — client does a full navigation to avoid post-action cookies() bugs. */
  redirectTo?: string;
};

/** Duck-type AuthError — Turbopack can break `instanceof` across bundles. */
function readAuthErrorType(error: unknown): string | null {
  if (error instanceof AuthError) {
    return error.type;
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    typeof (error as { type: unknown }).type === "string"
  ) {
    const type = (error as { type: string }).type;
    if (
      type === "CredentialsSignin" ||
      type === "CallbackRouteError" ||
      type === "AccessDenied" ||
      type === "Configuration" ||
      type === "MissingSecret" ||
      type === "UntrustedHost" ||
      type === "MissingCSRF"
    ) {
      return type;
    }
  }
  return null;
}

function authErrorDetail(error: unknown, type: string): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "cause" in error &&
    (error as { cause?: unknown }).cause != null
  ) {
    const cause = (error as { cause: unknown }).cause;
    if (typeof cause === "object" && cause !== null && "message" in cause) {
      const message = (cause as { message?: unknown }).message;
      if (message != null && String(message)) {
        return `${type}: ${String(message)}`;
      }
    }
    if (typeof cause === "object" && cause !== null && "err" in cause) {
      const err = (cause as { err?: unknown }).err;
      if (err instanceof Error && err.message) {
        return `${type}: ${err.message}`;
      }
    }
    const asString = String(cause);
    if (asString && asString !== "[object Object]") {
      return `${type}: ${asString}`;
    }
  }
  return type;
}

/**
 * Temporary: surface Auth.js error.type on the login form by default so Windows
 * localhost debugging works even if NODE_ENV=production was set in .env.
 * Set AUTH_DEBUG=0 to hide details.
 */
function showAuthDebug(): boolean {
  if (process.env.AUTH_DEBUG === "0") return false;
  return true;
}

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const login = String(formData.get("login") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!login || !password) {
    return { error: "Введите логин и пароль.", login };
  }

  try {
    const lookup = await lookupUsersByLoginIgnoreCase(login);
    if (lookup.kind === "conflict") {
      console.error("[loginAction] login case conflict", login, lookup.logins);
      return { error: LOGIN_CASE_CONFLICT_ERROR, login };
    }
  } catch (error) {
    console.error("[loginAction] login lookup failed", error);
    const debugLookup = showAuthDebug();
    if (debugLookup) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        login,
        error: `Не удалось войти. Попробуйте ещё раз. (${message.slice(0, 160)})`,
      };
    }
    return { error: "Не удалось войти. Попробуйте ещё раз.", login };
  }

  const debug = showAuthDebug();

  if (!process.env.AUTH_SECRET) {
    return {
      login,
      error: debug
        ? "Не удалось войти. (MissingSecret: задайте AUTH_SECRET в .env)"
        : "Не удалось войти. Попробуйте ещё раз.",
    };
  }

  try {
    // Bypass next-auth signIn() Server Action (createActionURL https fallback).
    await establishCredentialsSession(login, password);
  } catch (error) {
    const type = readAuthErrorType(error);
    if (type === "CredentialsSignin") {
      return { error: "Неверный логин или пароль.", login };
    }
    if (type) {
      console.error("[loginAction] AuthError", type, error);
      if (debug) {
        return {
          login,
          error: `Не удалось войти. Попробуйте ещё раз. (${authErrorDetail(error, type)})`,
        };
      }
      return { error: "Не удалось войти. Попробуйте ещё раз.", login };
    }

    console.error("[loginAction] non-AuthError", error);
    if (debug) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        login,
        error: `Не удалось войти. Попробуйте ещё раз. (${message.slice(0, 160)})`,
      };
    }
    throw error;
  }

  // Full document navigation from the client — avoids rendering `/` in the
  // same Server Action request where cookies()/auth() can hit InvariantError
  // under Cache Components (even on Next 16.5.0 with a stale Turbopack overlay).
  return { redirectTo: "/" };
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
