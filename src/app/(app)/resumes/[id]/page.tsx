import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { AskJobTitle } from "@/components/ask-job-title";
import { TailoredEditor } from "@/components/tailored-editor";
import { getSignedInUser } from "@/lib/auth";
import { tailoredSetupMessage } from "@/lib/database-setup";
import { getProfile } from "@/lib/profile";
import { loadTailored } from "@/lib/tailor-data";
import { contactEntries, resumeHeadings } from "@/rules/resume-format";
import { readingAreas } from "@/rules/tailor";
import { createdLabel, monthSpan } from "@/rules/tracking";

export const metadata = {
  title: "Tailored resume · [App name]",
};

export default function ResumePage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading the tailored resume…</p>}>
      <ResumeContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function ResumeContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getSignedInUser();
  const { id } = await params;
  const query = await searchParams;
  const scoreFlag = Array.isArray(query.score) ? query.score[0] : query.score;

  if (!user) {
    redirect(`/signin?next=/resumes/${id}`);
  }

  const [loaded, profile] = await Promise.all([loadTailored(user.id, id), getProfile(user.id)]);

  if (loaded.setup) {
    return <p className="text-sm text-danger">{tailoredSetupMessage}</p>;
  }

  if (!loaded.record) {
    notFound();
  }

  const record = loaded.record;
  const experience = record.content.jobs.filter((job) => job.section === "experience");
  const additional = record.content.jobs.filter((job) => job.section === "additional");
  const sections = [
    { section: resumeHeadings.experience, jobs: experience },
    { section: resumeHeadings.additional, jobs: additional },
  ].filter((section) => section.jobs.length > 0);
  const remaining = record.remaining.filter(
    (item, index, all) => all.findIndex((other) => other.fix === item.fix && other.message === item.message) === index,
  );
  const review = record.runs.find((run) => run.stage === "reviewing");
  const reviewNotes = (review?.scores.rounds ?? []).filter(
    (round) => round.score !== null && round.note.trim() !== "" && round.note !== "Every area passed.",
  );

  return (
    <>
      {record.title ? null : <AskJobTitle profileId={record.profileId} resumeId={record.id} />}
    <TailoredEditor
      resumeId={record.id}
      status={record.status}
      personName={profile.profile?.fullName ?? ""}
      roleTitle={record.title}
      contact={contactEntries({
        email: profile.profile?.email ?? "",
        linkedinUrl: profile.profile?.linkedinUrl ?? "",
        portfolioUrl: profile.profile?.portfolioUrl ?? "",
        location: profile.profile?.location ?? "",
      })}
      summary={record.summary}
      jobs={sections.map((section) => ({
        section: section.section,
        jobs: section.jobs.map((job) => ({
          id: job.id,
          title: job.title,
          company: job.company,
          context: job.context ?? "",
          dates: monthSpan(job.startDate, job.endDate, job.isCurrent),
          bullets: job.bullets.map((bullet) => ({
            id: bullet.id,
            text: bullet.text,
            sourceText: bullet.sourceText,
            reason: bullet.reason,
            change: bullet.change,
          })),
        })),
      }))}
      skills={record.content.skills}
      education={record.content.education.map((item) => ({
        id: item.id,
        school: item.school,
        detail: [item.degree, item.field].filter(Boolean).join(" "),
      }))}
      score={record.score === null ? null : Math.round(record.score)}
      scoreUsed={scoreFlag === "used"}
      reading={readingAreas(review?.scores.areas)}
      reviewNotes={reviewNotes.map((round) => ({ round: round.round, note: round.note }))}
      atsPct={record.atsPct === null ? null : Math.round(record.atsPct)}
      niceFound={record.content.ats?.niceFound ?? 0}
      provider={record.provider}
      model={record.model}
      remaining={remaining}
      createdLabel={createdLabel(record.createdAt)}
      reqNumber={record.reqNumber}
      masterName={record.masterName}
    />
    </>
  );
}
