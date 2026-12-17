import { Suspense } from "react";
import {
  MasterJobsError,
  MasterResume,
  MasterUnavailable,
} from "@/components/master/master-resume";
import { loadMaster } from "@/lib/master-data";
import { firstParam } from "@/lib/paths";

export const metadata = {
  title: "Background · [App name]",
};

export default function MasterPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading the master resume…</p>}>
      <MasterContent searchParams={props.searchParams} requestedId={null} />
    </Suspense>
  );
}

export async function MasterContent({
  searchParams,
  requestedId,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  requestedId: string | null;
}) {
  const params = await searchParams;
  const data = await loadMaster(requestedId, firstParam(params.job) ?? null);

  if (data.status === "unavailable") {
    return <MasterUnavailable contact={data.contact} reason={data.reason} />;
  }

  if (data.status === "jobs-error") {
    return <MasterJobsError contact={data.contact} resumes={data.resumes} resume={data.resume} />;
  }

  return (
    <MasterResume
      contact={data.contact}
      resumes={data.resumes}
      resume={data.resume}
      jobs={data.jobs}
      education={data.education}
      skills={data.skills}
      inferred={data.inferred}
      inferredFailed={data.inferredFailed}
      selectedJobId={data.selectedJobId}
      hasModel={data.hasModel}
      target={data.target}
      gaps={data.gaps}
      gapsSetup={data.gapsSetup}
      standout={data.standout}
      keptPortfolios={data.keptPortfolios}
      keptNotice={firstParam(params.kept) ?? null}
    />
  );
}
