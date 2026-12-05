"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/auth";

export type LoginState = {
  error?: string;
};

function isNextRedirectError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}

function authErrorDetail(error: AuthError): string {
  const cause = error.cause;
  if (cause && typeof cause === "object" && "message" in cause) {
    const message = (cause as { message?: unknown }).message;
    if (message != null && String(message)) {
      return `${error.type}: ${String(message)}`;
    }
  }
  if (cause != null && String(cause)) {
    return `${error.type}: ${String(cause)}`;
  }
  return error.type;
}

/** Auth.js config failures return the callback route URL instead of throwing. */
function looksLikeAuthCallbackUrl(url: string): boolean {
  try {
    const path = url.startsWith("http") ? new URL(url).pathname : url;
    return path.includes("/api/auth/");
  } catch {
    return url.includes("/api/auth/");
  }
}

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const login = String(formData.get("login") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!login || !password) {
    return { error: "Введите логин и пароль." };
  }

  // Surface Auth.js diagnostics on localhost even if NODE_ENV was set to
  // "production" in .env (a common Windows mistake that hides error.type).
  const showAuthDebug =
    process.env.AUTH_DEBUG === "1" || process.env.NODE_ENV !== "production";

  if (!process.env.AUTH_SECRET) {
    return {
      error: showAuthDebug
        ? "Не удалось войти. (MissingSecret: задайте AUTH_SECRET в .env)"
        : "Не удалось войти. Попробуйте ещё раз.",
    };
  }

  let result: string | undefined;
  try {
    // redirect: false — do not follow Auth.js Location (may be https://localhost
    // when x-forwarded-proto is missing). Relative redirect("/") below is safe;
    // proxy.ts sends teachers to /admin.
    //
    // Do not call auth() here to "verify" the session: cookies set via
    // cookies().set() in signIn are on the outgoing response and are not
    // always visible to a subsequent auth() read in the same Server Action
    // (especially with Cache Components / Next 16.5). That false-negative
    // produced the generic AuthError-looking message after a successful login.
    result = await signIn("credentials", {
      login,
      password,
      redirectTo: "/",
      redirect: false,
    });
  } catch (error) {
    if (isNextRedirectError(error)) {
      throw error;
    }
    if (error instanceof AuthError) {
      if (error.type === "CredentialsSignin") {
        return { error: "Неверный логин или пароль." };
      }
      console.error("[loginAction] AuthError", error.type, error.cause);
      if (showAuthDebug) {
        return {
          error: `Не удалось войти. Попробуйте ещё раз. (${authErrorDetail(error)})`,
        };
      }
      return { error: "Не удалось войти. Попробуйте ещё раз." };
    }
    // Unexpected (e.g. cookies() InvariantError during a nested render): log and
    // show a hint so the form does not look like a silent auth misconfig.
    console.error("[loginAction] non-AuthError", error);
    if (showAuthDebug) {
      const message =
        error instanceof Error ? error.message : String(error);
      return {
        error: `Не удалось войти. Попробуйте ещё раз. (${message.slice(0, 160)})`,
      };
    }
    throw error;
  }

  if (typeof result === "string" && looksLikeAuthCallbackUrl(result)) {
    return {
      error: showAuthDebug
        ? "Не удалось войти. (конфиг Auth.js — проверьте AUTH_SECRET / AUTH_URL / trustHost)"
        : "Не удалось войти. Попробуйте ещё раз.",
    };
  }

  redirect("/");
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
