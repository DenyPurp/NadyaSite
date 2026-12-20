"use client";

import { useActionState, useEffect, useState } from "react";
import { loginAction, type LoginState } from "@/app/actions/auth";

const initialState: LoginState = {};

function russianValidityMessage(input: HTMLInputElement): string {
  if (input.validity.valueMissing) {
    return input.name === "password"
      ? "Введите пароль."
      : "Введите логин.";
  }
  return "Проверьте это поле.";
}

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, initialState);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!state.redirectTo) return;
    // Full reload so the next document request carries the new session cookie
    // and does not re-enter the broken post-Server-Action cookies() path.
    window.location.assign(state.redirectTo);
  }, [state.redirectTo]);

  const navigating = Boolean(state.redirectTo);

  return (
    <form
      action={formAction}
      className="login-form"
      noValidate
      onInvalid={(e) => {
        const target = e.target;
        if (!(target instanceof HTMLInputElement)) return;
        target.setCustomValidity(russianValidityMessage(target));
      }}
      onInput={(e) => {
        const target = e.target;
        if (target instanceof HTMLInputElement) {
          target.setCustomValidity("");
        }
      }}
    >
      <div className="field">
        <label htmlFor="login">Логин</label>
        <input
          id="login"
          name="login"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          autoFocus
          disabled={pending || navigating}
          defaultValue={state.login ?? ""}
          key={state.error ? `login-err-${state.login ?? ""}` : "login-ok"}
        />
      </div>
      <div className="field">
        <label htmlFor="password">Пароль</label>
        <input
          id="password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          required
          disabled={pending || navigating}
          key={state.error ? `pw-err-${state.error}` : "pw-ok"}
        />
        <label className="password-reveal" htmlFor="show-password">
          <input
            id="show-password"
            type="checkbox"
            checked={showPassword}
            disabled={pending || navigating}
            onChange={(e) => setShowPassword(e.target.checked)}
          />
          Показать пароль
        </label>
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
