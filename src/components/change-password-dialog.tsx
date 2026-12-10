"use client";

import { useState } from "react";
import { useActionState } from "react";
import { updatePassword } from "@/app/(public)/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/text-field";

export function ChangePasswordDialog() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updatePassword, null);

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Change password
      </Button>
      <Dialog open={open} title="Change password" onClose={() => setOpen(false)}>
        <form action={action} className="flex flex-col gap-4">
          <TextField
            label="New password"
            name="password"
            type="password"
            autoComplete="new-password"
            error={state?.fieldErrors?.password}
          />
          <TextField
            label="Confirm password"
            name="confirm"
            type="password"
            autoComplete="new-password"
            error={state?.fieldErrors?.confirm}
          />
          {state?.error ? (
            <p role="alert" className="text-sm text-danger">
              {state.error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              data-safe-choice
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save password"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
