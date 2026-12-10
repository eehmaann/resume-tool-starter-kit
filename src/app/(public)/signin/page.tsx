import { Suspense } from "react";
import { SignInForm } from "@/components/sign-in-form";
import { firstParam, safeNextPath } from "@/lib/paths";

export const metadata = {
  title: "Sign in · [App name]",
};

export default function SignInPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading…</p>}>
      <SignInContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function SignInContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const signedOut = firstParam(params.signedOut) === "1";
  const linkExpired = firstParam(params.error) === "link";
  const nextPath = safeNextPath(firstParam(params.next), "/");

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      {signedOut ? (
        <p
          role="status"
          className="rounded-lg border border-note-line bg-note-bg px-4 py-3 text-sm text-note-ink"
        >
          You were signed out to keep your account safe. Everything you saved is still here. Sign
          in to pick up where you left off.
        </p>
      ) : null}
      <section>
        <p className="text-xs font-medium tracking-wide text-muted">SIGN IN</p>
        <div className="mt-2 rounded-xl border border-line bg-surface p-6 shadow-sm">
          <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
          <SignInForm
            nextPath={nextPath}
            notice={linkExpired ? "That link has expired. Request a new one." : undefined}
          />
        </div>
      </section>
    </div>
  );
}
