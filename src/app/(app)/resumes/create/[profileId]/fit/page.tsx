import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { AskJobTitle } from "@/components/ask-job-title";
import { FitCheck } from "@/components/fit-check";
import { getSignedInUser } from "@/lib/auth";
import { suggestPortfolio } from "@/lib/portfolio-suggestions";
import { jobProfilesSetupMessage } from "@/lib/database-setup";
import { loadJobProfile } from "@/lib/job-data";
import { runFit } from "@/lib/run-fit";
import type { ReadStatus } from "@/rules/read-posting";

export const metadata = {
  title: "Fit check · [App name]",
};

export default function FitPage(props: { params: Promise<{ profileId: string }> }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Comparing this role with your master resume…</p>}>
      <FitContent params={props.params} />
    </Suspense>
  );
}

async function FitContent({ params }: { params: Promise<{ profileId: string }> }) {
  const user = await getSignedInUser();
  const { profileId } = await params;

  if (!user) {
    redirect(`/signin?next=/resumes/create/${profileId}/fit`);
  }

  const loaded = await loadJobProfile(user.id, profileId);

  if (loaded.setup) {
    return <p className="text-sm text-danger">{jobProfilesSetupMessage}</p>;
  }

  if (!loaded.profile || loaded.profile.purpose !== "application") {
    notFound();
  }

  const fit = await runFit(user.id, loaded.profile);

  if (!fit) {
    notFound();
  }

  const portfolio = await suggestPortfolio(
    user.id,
    fit.masterId,
    fit.missing.map((row) => row.name),
  );

  const profile = loaded.profile;

  if (!profile.title.trim()) {
    return <AskJobTitle profileId={profile.id} />;
  }

  return (
    <FitCheck
      profileId={profile.id}
      masterId={fit.masterId}
      masterHref={fit.masterHref}
      title={profile.title}
      company={profile.company}
      tier={fit.tier}
      covered={fit.covered}
      total={fit.total}
      coveredPct={fit.coveredPct}
      rows={fit.rows}
      missing={fit.missing}
      recurring={fit.recurring}
      level={fit.level}
      field={fit.field}
      fieldSkipped={fit.fieldSkipped}
      problems={profile.likelyProblems}
      seniorityLabel={profile.seniority?.level ?? ""}
      seniorityEvidence={profile.seniority?.evidence ?? []}
      companyLines={profile.research.facts}
      companyNote={profile.research.note}
      postingLine={postingLine(profile.readStatus, Boolean(profile.sourceUrl))}
      sourceText={profile.sourceText}
      reason={fit.reason}
      portfolioSuggestions={portfolio.suggestions}
      portfolioJobs={portfolio.jobs}
    />
  );
}

function postingLine(status: ReadStatus, fromLink: boolean) {
  if (status === "full") {
    return fromLink ? "Read from the link." : "Read from the text you pasted or uploaded.";
  }

  if (status === "partial") {
    return "Read in part. The missing section was pasted in.";
  }

  if (status === "wrong_page") {
    return "The link was a list, a sign-in page, or an expired posting.";
  }

  return "The link could not be read. The text you pasted was used.";
}
