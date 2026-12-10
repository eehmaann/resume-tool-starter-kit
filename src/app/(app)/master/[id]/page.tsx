import { Suspense } from "react";
import { MasterContent } from "@/app/(app)/master/page";

export const metadata = {
  title: "Master resume · [App name]",
};

export default function MasterByIdPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading the master resume…</p>}>
      <MasterById params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function MasterById({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  return <MasterContent searchParams={searchParams} requestedId={id} />;
}
