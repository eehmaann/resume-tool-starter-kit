import { Suspense } from "react";
import Link from "next/link";
import { signOut } from "@/app/(app)/account/actions";
import { AccountForm } from "@/components/account-form";
import { ChangePasswordDialog } from "@/components/change-password-dialog";
import { DeleteAccountDialog } from "@/components/delete-account-dialog";
import { buttonClassName } from "@/components/ui/button";
import { getSignedInUser } from "@/lib/auth";
import { getAiSettings } from "@/lib/ai-settings";
import { getProfile, type Profile } from "@/lib/profile";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Account · [App name]",
};

export default function AccountPage() {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading account…</p>}>
      <AccountContent />
    </Suspense>
  );
}

async function AccountContent() {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/account");
  }

  const [{ profile, error }, ai] = await Promise.all([
    getProfile(user.id),
    getAiSettings(user.id),
  ]);
  const details: Profile = profile ?? {
    fullName: "",
    email: user.email,
    linkedinUrl: "",
    location: "",
    portfolioUrl: "",
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Account</h1>
        <p className="mt-2 text-sm text-muted">
          Your contact details appear at the top of every resume you make.
        </p>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Contact details</h2>
        <div className="mt-4">
          <AccountForm profile={details} />
        </div>
      </section>
      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold">AI</h2>
        <p className="mt-2 text-sm text-ink">
          {ai.settings?.connectedLabel ??
            "No model connected yet. Add your own key to use AI."}
        </p>
        {ai.error ? (
          <p role="alert" className="mt-2 text-sm text-danger">
            {ai.error}
          </p>
        ) : null}
        <Link href="/account/ai" className={`${buttonClassName("secondary")} mt-4`}>
          AI settings
        </Link>
      </section>
      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Sign-in and data</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          <ChangePasswordDialog />
          <form action={signOut}>
            <button type="submit" className={buttonClassName("secondary")}>
              Sign out
            </button>
          </form>
          <DeleteAccountDialog masterResumes={0} tailoredResumes={0} />
        </div>
      </section>
    </div>
  );
}
