import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AiSettingsForm, RemoveAiSettings } from "@/components/ai-settings-form";
import { getSignedInUser } from "@/lib/auth";
import { getAiSettings } from "@/lib/ai-settings";

export const metadata = {
  title: "AI settings · [App name]",
};

export default function AiSettingsPage() {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading AI settings…</p>}>
      <AiSettingsContent />
    </Suspense>
  );
}

async function AiSettingsContent() {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/account/ai");
  }

  const { settings, error } = await getAiSettings(user.id);

  return (
    <div className="mx-auto w-full max-w-2xl">
      <p className="text-sm">
        <Link href="/account" className="text-link">
          Account
        </Link>
        <span className="text-muted"> / AI settings</span>
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">AI settings</h1>
      <p className="mt-2 max-w-xl text-sm text-muted">
        [App name] uses your own AI account. You choose the model, and your provider bills you for
        what you use. Your key is stored encrypted and is never shown again after you save it.
      </p>
      {settings?.connectedLabel ? (
        <p
          role="status"
          className="mt-4 rounded-lg border border-good-line bg-good-bg px-4 py-3 text-sm text-good-ink"
        >
          {settings.connectedLabel}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="mt-6">
        <AiSettingsForm settings={settings} />
        {settings ? <RemoveAiSettings /> : null}
      </div>
      <section className="mt-8 rounded-xl border border-line bg-surface p-6 text-sm shadow-sm">
        <h2 className="font-semibold">What the test can tell you</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-ink">
          <li>Key not accepted: check you copied all of it and picked the right provider.</li>
          <li>Model not found: check the spelling against your provider&apos;s list.</li>
          <li>No structured answers: this model can&apos;t be used. Pick a newer one from the same provider.</li>
          <li>Out of credit or rate limited: add credit or wait, then test again.</li>
        </ul>
      </section>
    </div>
  );
}
