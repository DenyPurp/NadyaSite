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

function EyeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.4 12s3.6-6.4 9.6-6.4S21.6 12 21.6 12 18 18.4 12 18.4 2.4 12 2.4 12Z"
      />
      <circle
        cx="12"
        cy="12"
        r="2.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.4 12s3.6-6.4 9.6-6.4S21.6 12 21.6 12 18 18.4 12 18.4 2.4 12 2.4 12Z"
      />
      <circle
        cx="12"
        cy="12"
        r="2.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        d="M4.2 4.2 19.8 19.8"
      />
    </svg>
  );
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
        <div className="password-field">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            disabled={pending || navigating}
            key={state.error ? `pw-err-${state.error}` : "pw-ok"}
          />
          <button
            type="button"
            className="password-eye"
            aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
            aria-controls="password"
            aria-pressed={showPassword}
            disabled={pending || navigating}
            onClick={() => setShowPassword((visible) => !visible)}
          >
            {showPassword ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        </div>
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
