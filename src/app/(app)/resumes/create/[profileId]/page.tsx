import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { JobProfileView } from "@/components/job-profile-view";
import { getSignedInUser } from "@/lib/auth";
import { jobProfilesSetupMessage } from "@/lib/database-setup";
import { loadJobProfile } from "@/lib/job-data";

export const metadata = {
  title: "Job profile · [App name]",
};

export default function JobProfilePage(props: { params: Promise<{ profileId: string }> }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading the job profile…</p>}>
      <ProfileContent params={props.params} />
    </Suspense>
  );
}

async function ProfileContent({ params }: { params: Promise<{ profileId: string }> }) {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/resumes/create");
  }

  const { profileId } = await params;
  const loaded = await loadJobProfile(user.id, profileId);

  if (loaded.setup) {
    return <p className="text-sm text-danger">{jobProfilesSetupMessage}</p>;
  }

  if (!loaded.profile || loaded.profile.purpose !== "application") {
    notFound();
  }

  return <JobProfileView profile={loaded.profile} />;
}
