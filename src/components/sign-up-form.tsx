"use client";

import { useActionState } from "react";
import { signUp } from "@/app/(public)/actions";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, null);

  return (
    <form action={action} className="flex flex-col gap-4">
      <TextField label="Full name" name="fullName" autoComplete="name" error={state?.fieldErrors?.fullName} />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        spellCheck={false}
        error={state?.fieldErrors?.email}
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        error={state?.fieldErrors?.password}
      />
      <TextField
        label="LinkedIn profile"
        name="linkedinUrl"
        autoComplete="url"
        spellCheck={false}
        error={state?.fieldErrors?.linkedinUrl}
      />
      <TextField
        label="General location"
        name="location"
        autoComplete="address-level2"
        hint="City and state or region. No street address needed."
        error={state?.fieldErrors?.location}
      />
      <TextField
        label="Portfolio link (optional)"
        name="portfolioUrl"
        autoComplete="url"
        spellCheck={false}
        error={state?.fieldErrors?.portfolioUrl}
      />
      {state?.error ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      {state?.message ? (
        <p role="status" className="text-sm text-ink">
          {state.message}
        </p>
      ) : null}
      <Button type="submit" fullWidth disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
