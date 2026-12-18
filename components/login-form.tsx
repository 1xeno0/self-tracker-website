"use client";

import { useActionState } from "react";
import { login, type FormState } from "@/app/actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});
  return (
    <div className="narrow login">
      <h1>sign in</h1>
      <form action={action} className="form">
        <label className="field">
          <span>password</span>
          <input type="password" name="password" required autoComplete="current-password" autoFocus />
        </label>
        {state.error && (
          <p className="form-error" role="alert">
            {state.error}
          </p>
        )}
        <div className="form-actions">
          <button className="btn btn--primary" type="submit" disabled={pending}>
            {pending ? "checking" : "sign in"}
          </button>
        </div>
      </form>
    </div>
  );
}
