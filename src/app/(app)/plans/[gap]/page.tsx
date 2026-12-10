import { Suspense } from "react";
import { PlanThread } from "@/components/plan-thread";
import { readItems, readMessages } from "@/lib/plan-record";
import { getSignedInUser } from "@/lib/auth";
import { getAiSettings } from "@/lib/ai-settings";
import { loadHomeGaps } from "@/lib/application-data";
import { plansSetupMessage } from "@/lib/database-setup";
import { createClient } from "@/lib/supabase/server";
import { homeRecurringGaps } from "@/rules/tracking";

export const metadata = {
  title: "Form a plan · [App name]",
};

export default function PlanPage(props: { params: Promise<{ gap: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading the plan…</p>}>
      <PlanContent params={props.params} />
    </Suspense>
  );
}

async function PlanContent({ params }: { params: Promise<{ gap: string }> }) {
  const user = await getSignedInUser();
  const { gap } = await params;
  const label = decodeURIComponent(gap);

  if (!user) {
    return null;
  }

  const supabase = await createClient();
  const [plan, gapLoad, masters, ai] = await Promise.all([
    supabase.from("plans").select("messages, items").eq("user_id", user.id).eq("gap_label", label).maybeSingle(),
    loadHomeGaps(user.id),
    supabase.from("master_resumes").select("id, is_default").eq("user_id", user.id),
    getAiSettings(user.id),
  ]);
  const match = homeRecurringGaps(gapLoad.checks).find((item) => item.label.toLowerCase() === label.toLowerCase());
  const masterId = (masters.data ?? []).find((master) => master.is_default)?.id ?? masters.data?.[0]?.id ?? "";
  const count = match?.count ?? 0;
  const total = match?.total ?? gapLoad.checks.length;
  const opening = count > 0
    ? `${label} comes up in ${count} of ${total} job descriptions you are targeting. Let's find ways you could get hands-on experience with it. How much time do you have, and what kind of work do you enjoy?`
    : `${label} is a must-have from your job descriptions. Let's find ways you could get hands-on experience with it. How much time do you have, and what kind of work do you enjoy?`;

  return (
    <div className="flex flex-col gap-3">
      {plan.error ? <p className="text-sm text-danger">{plansSetupMessage}</p> : null}
      <PlanThread
        gap={label}
        count={count}
        total={total}
        company={match?.company ?? ""}
        messages={readMessages(plan.data?.messages)}
        items={readItems(plan.data?.items)}
        masterId={masterId}
        hasModel={Boolean(ai.settings?.connectedLabel)}
        opening={opening}
      />
    </div>
  );
}
