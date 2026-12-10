import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CreateTailored } from "@/components/create-tailored";
import { getSignedInUser } from "@/lib/auth";
import { jobProfilesSetupMessage } from "@/lib/database-setup";
import { loadMasterChoices } from "@/lib/job-data";
import { getAiSettings } from "@/lib/ai-settings";

export const metadata = {
  title: "Create tailored resume · [App name]",
};

export default function CreateTailoredPage() {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading…</p>}>
      <CreateContent />
    </Suspense>
  );
}

async function CreateContent() {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/resumes/create");
  }

  const [masters, ai] = await Promise.all([loadMasterChoices(user.id), getAiSettings(user.id)]);

  return (
    <CreateTailored
      choices={masters.choices}
      hasModel={Boolean(ai.settings?.connectedLabel)}
      setupMessage={masters.setup ? jobProfilesSetupMessage : null}
    />
  );
}
