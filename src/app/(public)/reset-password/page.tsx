import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/reset-password-form";
import { getSignedInUser } from "@/lib/auth";

export const metadata = {
  title: "Reset password · [App name]",
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading…</p>}>
      <ResetPasswordContent />
    </Suspense>
  );
}

async function ResetPasswordContent() {
  const user = await getSignedInUser();
  const choosing = Boolean(user);

  return (
    <div className="mx-auto w-full max-w-md">
      <p className="text-xs font-medium tracking-wide text-muted">FORGOT PASSWORD</p>
      <div className="mt-2 rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h1 className="text-2xl font-semibold tracking-tight">
          {choosing ? "Choose a new password" : "Reset your password"}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {choosing
            ? "Enter a new password. You'll use it the next time you sign in."
            : "Enter the email you signed up with and we'll send you a link to set a new password."}
        </p>
        <ResetPasswordForm mode={choosing ? "choose" : "request"} />
      </div>
    </div>
  );
}
