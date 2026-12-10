import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { ChooseStrengths } from "@/components/choose-strengths";
import { getSignedInUser } from "@/lib/auth";
import { tailoredSetupMessage } from "@/lib/database-setup";
import { loadTailored } from "@/lib/tailor-data";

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

  return (
    <ChooseStrengths
      resumeId={record.id}
      heading={heading}
      summary={record.summary}
      strengths={record.strengths}
      missing={record.content.missingStrengths}
      canRewrite={record.runState === "done" || record.runState === "stopped"}
    />
  );
}
