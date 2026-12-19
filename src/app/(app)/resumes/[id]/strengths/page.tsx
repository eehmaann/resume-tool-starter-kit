import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { AskJobTitle } from "@/components/ask-job-title";
import { ChooseStrengths } from "@/components/choose-strengths";
import { getSignedInUser } from "@/lib/auth";
import { tailoredSetupMessage } from "@/lib/database-setup";
import { loadTailored } from "@/lib/tailor-data";
import { isPatternStrength, isVaguePatternName, resumePatterns } from "@/rules/tailor";

export const metadata = {
  title: "Choose strengths · [App name]",
};

export default function StrengthsPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading strengths…</p>}>
      <StrengthsContent params={props.params} />
    </Suspense>
  );
}

async function StrengthsContent({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSignedInUser();
  const { id } = await params;

  if (!user) {
    redirect(`/signin?next=/resumes/${id}/strengths`);
  }

  const loaded = await loadTailored(user.id, id);

  if (loaded.setup) {
    return <p className="text-sm text-danger">{tailoredSetupMessage}</p>;
  }

  if (!loaded.record) {
    notFound();
  }

  const record = loaded.record;
  const heading = [record.company, record.title || record.name].filter(Boolean).join(" – ") || record.name;
  const acrossBullets = record.strengths.filter((item) => isPatternStrength(item));
  const storedPatterns = acrossBullets.filter((item) => !isVaguePatternName(item.name));
  const patterns = storedPatterns.length > 0 ? storedPatterns : resumePatterns(record.content.jobs);

  return (
    <>
      {record.title ? null : <AskJobTitle profileId={record.profileId} resumeId={record.id} />}
      <ChooseStrengths
        resumeId={record.id}
        heading={heading}
        summary={record.summary}
        strengths={patterns}
        droppedAccomplishments={record.strengths.length - acrossBullets.length}
        droppedVague={acrossBullets.length - storedPatterns.length}
        missing={record.content.missingStrengths}
        canRewrite={Boolean(record.title) && (record.runState === "done" || record.runState === "stopped")}
      />
    </>
  );
}
