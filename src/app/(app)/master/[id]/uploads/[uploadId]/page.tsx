import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { UploadReview } from "@/components/master/upload-review";
import { uploadDraftSchema } from "@/agent/schemas/upload";
import { getSignedInUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Review your upload · [App name]",
};

export default function UploadReviewPage(props: { params: Promise<{ id: string; uploadId: string }> }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading the upload…</p>}>
      <UploadReviewContent params={props.params} />
    </Suspense>
  );
}

async function UploadReviewContent({ params }: { params: Promise<{ id: string; uploadId: string }> }) {
  const { id, uploadId } = await params;
  const user = await getSignedInUser();

  if (!user) {
    redirect(`/signin?next=/master/${id}/uploads/${uploadId}`);
  }

  const supabase = await createClient();
  const [upload, resume] = await Promise.all([
    supabase
      .from("uploads")
      .select("parsed, parse_status, check_after, master_id, kind")
      .eq("id", uploadId)
      .eq("master_id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("master_resumes").select("is_default").eq("id", id).eq("user_id", user.id).maybeSingle(),
  ]);

  if (!resume.data) {
    notFound();
  }

  const backHref = resume.data.is_default ? "/master" : `/master/${id}`;

  if (!upload.data) {
    return (
      <div className="mx-auto max-w-3xl">
        <p className="text-sm">That upload could not be found.</p>
        <Link href={backHref} className="mt-3 inline-flex text-sm text-link">
          Master resume
        </Link>
      </div>
    );
  }

  if (upload.data.kind === "artifact") {
    return (
      <div className="mx-auto max-w-3xl">
        <p className="text-sm">This portfolio is kept. It is not part of the master resume.</p>
        <Link href={backHref} className="mt-3 inline-flex text-sm text-link">
          Master resume
        </Link>
      </div>
    );
  }

  if (upload.data.parse_status !== "parsed") {
    return (
      <div className="mx-auto max-w-3xl">
        <p className="text-sm">This upload is already on the master resume.</p>
        <Link href={backHref} className="mt-3 inline-flex text-sm text-link">
          Master resume
        </Link>
      </div>
    );
  }

  const draft = uploadDraftSchema.safeParse(upload.data.parsed);

  if (!draft.success) {
    return (
      <div className="mx-auto max-w-3xl">
        <p role="alert" className="text-sm text-danger">
          This upload could not be read. Try the file again.
        </p>
      </div>
    );
  }

  return (
    <UploadReview
      masterId={id}
      uploadId={uploadId}
      backHref={backHref}
      checkAfter={upload.data.check_after}
      draft={draft.data}
    />
  );
}
