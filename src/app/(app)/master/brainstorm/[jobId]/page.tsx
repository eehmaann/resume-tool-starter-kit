import { Suspense } from "react";
import { getBrainstormPage } from "@/app/(app)/master/brainstorm-actions";
import { BrainstormJob } from "@/components/master/brainstorm-job";

export const metadata = {
  title: "Brainstorm · CBI",
};

export default function BrainstormPage(props: { params: Promise<{ jobId: string }> }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Starting the conversation…</p>}>
      <BrainstormContent params={props.params} />
    </Suspense>
  );
}

async function BrainstormContent({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  const page = await getBrainstormPage(jobId);

  if (!page) {
    return <p className="text-sm text-muted">That job could not be found.</p>;
  }

  return <BrainstormJob {...page} />;
}
