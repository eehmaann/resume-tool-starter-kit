"use client";

import { useActionState } from "react";
import { updateProfile } from "@/app/(app)/account/actions";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import type { Profile } from "@/lib/profile";

export function AccountForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState(updateProfile, null);

  return (
    <form action={action} className="flex flex-col gap-4">
      <TextField
        label="Full name"
        name="fullName"
        autoComplete="name"
        defaultValue={profile.fullName}
        error={state?.fieldErrors?.fullName}
      />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        spellCheck={false}
        defaultValue={profile.email}
        error={state?.fieldErrors?.email}
      />
      <TextField
        label="LinkedIn profile"
        name="linkedinUrl"
        autoComplete="url"
        spellCheck={false}
        defaultValue={profile.linkedinUrl}
        error={state?.fieldErrors?.linkedinUrl}
      />
      <TextField
        label="General location"
        name="location"
        autoComplete="address-level2"
        hint="City and state or region. No street address needed."
        defaultValue={profile.location}
        error={state?.fieldErrors?.location}
      />
      <TextField
        label="Portfolio link (optional)"
        name="portfolioUrl"
        autoComplete="url"
        spellCheck={false}
        defaultValue={profile.portfolioUrl}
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
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? "Saving…" : "Save changes"}
      </Button>
    </form>
  );
}
