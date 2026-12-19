"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import {
  type AuthState,
  acceptInviteAction,
  forgotPasswordAction,
  loginAction,
  resetPasswordAction,
  signupAction,
} from "@/app/(auth)/actions";

function ErrorNote({ state }: { state: AuthState }) {
  if (!state?.error) return null;
  return (
    <p className="rounded-md border border-bad/20 bg-bad/5 px-3 py-2 text-sm text-bad" role="alert">
      {state.error}
    </p>
  );
}

function Submit({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <button type="submit" className="btn btn-primary h-10 w-full" disabled={pending}>
      {pending ? "Please wait…" : children}
    </button>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <label className="label">
        Email
        <input
          name="email"
          type="email"
          className="input h-10"
          autoComplete="email"
          defaultValue={state?.email}
          required
        />
      </label>
      <label className="label">
        <span className="flex justify-between">
          Password
          <Link href="/forgot-password" className="font-normal text-brand hover:underline">
            Forgot password?
          </Link>
        </span>
        <input
          name="password"
          type="password"
          className="input h-10"
          autoComplete="current-password"
          required
        />
      </label>
      <ErrorNote state={state} />
      <Submit pending={pending}>Log in</Submit>
    </form>
  );
}

export function SignupForm({ first }: { first: boolean }) {
  const [state, action, pending] = useActionState(signupAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="label">
        Your name
        <input name="name" className="input h-10" autoComplete="name" required />
      </label>
      <label className="label">
        Work email
        <input name="email" type="email" className="input h-10" autoComplete="email" required />
      </label>
      <label className="label">
        Password
        <input
          name="password"
          type="password"
          className="input h-10"
          autoComplete="new-password"
          minLength={8}
          required
        />
        <span className="hint">At least 8 characters.</span>
      </label>
      {first && (
        <label className="label">
          Company or team name <span className="hint">(optional)</span>
          <input name="workspace" className="input h-10" placeholder="Acme" />
        </label>
      )}
      <ErrorNote state={state} />
      <Submit pending={pending}>Create account</Submit>
    </form>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, undefined);
  if (state?.sent)
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <CheckCircle2 className="text-good" size={28} />
        <p className="text-sm text-text-2">
          If an account exists for <span className="font-medium text-text">{state.email}</span>, a
          reset link is on its way. It works for one hour.
        </p>
        <p className="rounded-md bg-muted px-3 py-2 text-xs text-text-2">
          Self-hosted without email? The link is printed in the server log.
        </p>
      </div>
    );
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="label">
        Email
        <input name="email" type="email" className="input h-10" autoComplete="email" required />
      </label>
      <ErrorNote state={state} />
      <Submit pending={pending}>Send reset link</Submit>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <label className="label">
        New password
        <input
          name="password"
          type="password"
          className="input h-10"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </label>
      <label className="label">
        Repeat it
        <input
          name="confirm"
          type="password"
          className="input h-10"
          autoComplete="new-password"
          required
        />
      </label>
      <ErrorNote state={state} />
      <Submit pending={pending}>Save password</Submit>
    </form>
  );
}

export function InviteForm({ token, email }: { token: string; email: string }) {
  const [state, action, pending] = useActionState(acceptInviteAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <label className="label">
        Email
        <input className="input h-10 opacity-70" value={email} readOnly />
      </label>
      <label className="label">
        Your name
        <input name="name" className="input h-10" autoComplete="name" required />
      </label>
      <label className="label">
        Password
        <input
          name="password"
          type="password"
          className="input h-10"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </label>
      <ErrorNote state={state} />
      <Submit pending={pending}>Join workspace</Submit>
    </form>
  );
}
