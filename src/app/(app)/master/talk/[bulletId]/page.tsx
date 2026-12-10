import { Suspense } from "react";
import { TalkThrough } from "@/components/master/talk-through";
import { getTalkPage } from "@/app/(app)/master/check-actions";

export const metadata = {
  title: "Talk it through · [App name]",
};

export default function TalkPage(props: { params: Promise<{ bulletId: string }> }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Starting the conversation…</p>}>
      <TalkContent params={props.params} />
    </Suspense>
  );
}

async function TalkContent({ params }: { params: Promise<{ bulletId: string }> }) {
  const { bulletId } = await params;
  const page = await getTalkPage(bulletId);

  if (!page) {
    return <p className="text-sm text-muted">That bullet could not be found.</p>;
  }

  return <TalkThrough {...page} />;
}
