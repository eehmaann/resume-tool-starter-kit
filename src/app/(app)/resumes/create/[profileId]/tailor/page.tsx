import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ensureTailoredResume } from "@/app/(app)/resumes/tailor-actions";
import { getSignedInUser } from "@/lib/auth";
import { jobProfilesSetupMessage, tailoredSetupMessage } from "@/lib/database-setup";

export const metadata = {
  title: "Tailoring · [App name]",
};

export default function TailorPage(props: { params: Promise<{ profileId: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Starting tailoring…</p>}>
      <Start params={props.params} />
    </Suspense>
  );
}

async function Start({ params }: { params: Promise<{ profileId: string }> }) {
  const user = await getSignedInUser();
  const { profileId } = await params;

  if (!user) {
    redirect(`/signin?next=/resumes/create/${profileId}/tailor`);
  }

  const result = await ensureTailoredResume(user.id, profileId);

  if ("setup" in result && result.setup === "profiles") {
    return <p className="text-sm text-danger">{jobProfilesSetupMessage}</p>;
  }

  if ("setup" in result && result.setup === "tailored") {
    return <p className="text-sm text-danger">{tailoredSetupMessage}</p>;
  }

  if ("missing" in result) {
    notFound();
  }

  if ("error" in result && result.error) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
        <p role="alert" className="text-sm text-danger">
          {result.error}
        </p>
        <p className="text-sm">
          <Link href="/account/ai" className="text-link">
            AI settings
          </Link>
        </p>
      </div>
    );
  }

  if (!("resumeId" in result) || !result.resumeId) {
    return <p className="text-sm text-danger">{tailoredSetupMessage}</p>;
  }

  redirect(`/resumes/${result.resumeId}/progress`);
}
