"use client";

import { useActionState, useEffect } from "react";
import { loginAction, type LoginState } from "@/app/actions/auth";

const initialState: LoginState = {};

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, initialState);

  useEffect(() => {
    if (!state.redirectTo) return;
    // Full reload so the next document request carries the new session cookie
    // and does not re-enter the broken post-Server-Action cookies() path.
    window.location.assign(state.redirectTo);
  }, [state.redirectTo]);

  const navigating = Boolean(state.redirectTo);

  return (
    <form action={formAction} className="login-form" noValidate>
      <div className="field">
        <label htmlFor="login">Логин</label>
        <input
          id="login"
          name="login"
          type="text"
          autoComplete="username"
          required
          autoFocus
          disabled={pending || navigating}
        />
      </div>
      <div className="field">
        <label htmlFor="password">Пароль</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={pending || navigating}
        />
      </div>
      {state.error ? (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        className="login-submit"
        disabled={pending || navigating}
      >
        {pending || navigating ? "Входим…" : "Войти"}
      </button>
    </form>
  );
}
