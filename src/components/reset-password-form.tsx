"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, updatePassword } from "@/app/(public)/actions";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";

export function ResetPasswordForm({ mode }: { mode: "request" | "choose" }) {
  const [requestState, requestAction, requestPending] = useActionState(requestPasswordReset, null);
  const [passwordState, passwordAction, passwordPending] = useActionState(updatePassword, null);

  if (mode === "choose") {
    return (
      <form action={passwordAction} className="mt-4 flex flex-col gap-4">
        <TextField
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          error={passwordState?.fieldErrors?.password}
        />
        <TextField
          label="Confirm password"
          name="confirm"
          type="password"
          autoComplete="new-password"
          error={passwordState?.fieldErrors?.confirm}
        />
        {passwordState?.error ? (
          <p role="alert" className="text-sm text-danger">
            {passwordState.error}
          </p>
        ) : null}
        <Button type="submit" disabled={passwordPending}>
          {passwordPending ? "Saving…" : "Save password"}
        </Button>
      </form>
    );
  }

  return (
    <form action={requestAction} className="mt-4 flex flex-col gap-4">
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        spellCheck={false}
        error={requestState?.fieldErrors?.email}
      />
      {requestState?.message ? (
        <p role="status" className="text-sm text-ink">
          {requestState.message}
        </p>
      ) : null}
      {requestState?.error ? (
        <p role="alert" className="text-sm text-danger">
          {requestState.error}
        </p>
      ) : null}
      <Button type="submit" disabled={requestPending}>
        {requestPending ? "Sending…" : "Send reset link"}
      </Button>
      <Link
        href="/signin"
        className="inline-flex min-h-11 items-center self-start text-sm text-link focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Back to sign in
      </Link>
    </form>
  );
}
