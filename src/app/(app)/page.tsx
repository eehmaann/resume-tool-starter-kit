import { Suspense } from "react";
import Link from "next/link";
import { WhereTheyStand } from "@/components/where-they-stand";
import { buttonClassName } from "@/components/ui/button";
import { StatusSelect } from "@/components/ui/status-select";
import { getSignedInUser } from "@/lib/auth";
import { loadApplications, loadHomeGaps, loadPlanCounts } from "@/lib/application-data";
import { plansSetupMessage, tailoredSetupMessage } from "@/lib/database-setup";
import { getProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { applicationStatuses, createdLabel, dayLabel, homeRecurringGaps, jobsApplied } from "@/rules/tracking";

export const metadata = {
  title: "Home · CBI",
};

export default function HomePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading your job search…</p>}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  const user = await getSignedInUser();

  if (!user) {
    return null;
  }

  const supabase = await createClient();
  const masters = await supabase.from("master_resumes").select("id, is_default").eq("user_id", user.id);
  const masterRows = masters.data ?? [];

  if (masterRows.length === 0) {
    const profile = await getProfile(user.id);
    const first = profile.profile?.fullName.split(" ")[0] || "there";
    return <Welcome firstName={first} />;
  }

  const [applications, gapLoad, planLoad] = await Promise.all([
    loadApplications(user.id),
    loadHomeGaps(user.id),
    loadPlanCounts(user.id),
  ]);
  const rows = applications.rows;
  const defaultMaster = masterRows.find((master) => master.is_default)?.id ?? masterRows[0]?.id ?? "";

  if (rows.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        {applications.missing ? <p className="text-sm text-danger">{tailoredSetupMessage}</p> : null}
        <EmptySearch />
      </div>
    );
  }

  const today = new Date();
  const gaps = homeRecurringGaps(gapLoad.checks);
  const recent = [...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 7);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Your job search</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/master" className={buttonClassName("secondary")}>Edit master resume</Link>
            <Link href="/resumes/create" className={buttonClassName()}>Create tailored resume</Link>
          </div>
        </div>
        <div className="flex gap-8">
          <Total value={jobsApplied(rows.map((row) => row.status))} label="Jobs applied to" />
          <Total value={rows.length} label="Tailored resumes created" />
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-base font-semibold">Recent activity</h2>
            <Link href="/resumes" className="text-sm text-link">See all {rows.length} resumes</Link>
          </div>
          <p className="mt-1 text-sm text-muted">Change a status here as soon as you hear back.</p>
          <ul className="mt-3 flex flex-col gap-3">
            {recent.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <div className="text-sm">
                  <Link href={`/resumes/${row.id}`} className="font-medium text-link">{row.title || row.name || "Tailored resume"}</Link>
                  <p className="text-muted">
                    {row.company ? `${row.company} · ` : ""}
                    {row.status === "Not applied yet" ? "Resume created" : `Marked ${row.status}`} · {dayLabel(row.status === "Not applied yet" ? row.createdAt : row.updatedAt, today)}
                  </p>
                </div>
                <StatusSelect resumeId={row.id} status={row.status} />
              </li>
            ))}
          </ul>
        </section>
        <WhereTheyStand
          groups={applicationStatuses.map((status) => ({
            status,
            rows: rows
              .filter((row) => row.status === status)
              .map((row) => ({
                id: row.id,
                title: row.title || row.name,
                company: row.company,
                createdLabel: row.status === "Not applied yet" ? `Created ${createdLabel(row.createdAt)}` : createdLabel(row.updatedAt),
                status: row.status,
              })),
          }))}
        />
      </div>
      <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold">Recurring gaps</h2>
          <p className="text-sm text-muted">From the fit checks on your {gapLoad.checks.length} job descriptions</p>
        </div>
        <p className="mt-1 text-sm text-muted">Must-haves that keep coming up and are not in your master resume yet. Add experience you have, or form a plan to get it.</p>
        {planLoad.missing ? <p className="mt-2 text-sm text-danger">{plansSetupMessage}</p> : null}
        {gaps.length === 0 ? <p className="mt-3 text-sm text-muted">No recurring gaps yet. They show up when the same must-have is missing in two or more fit checks.</p> : null}
        <ul className="mt-3 flex flex-col gap-4">
          {gaps.map((gap) => {
            const ideas = planLoad.counts.get(gap.label.toLowerCase()) ?? 0;
            return (
              <li key={gap.label} className="border-t border-line pt-3 text-sm">
                <p className="font-medium">{gap.label}</p>
                <p className="text-muted">
                  Must-have skill · Asked for in {gap.count} of {gap.total}
                  {gap.company ? ` · Most recently ${gap.company}` : ""}
                  {ideas > 0 ? ` · Plan in progress · ${ideas} ${ideas === 1 ? "idea" : "ideas"} saved` : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a href={`/master${defaultMaster ? `/${defaultMaster}` : ""}#add-a-job`} className={buttonClassName("ghost", false, "sm")}>Add experience</a>
                  <Link href={`/plans/${encodeURIComponent(gap.label)}`} className={buttonClassName("ghost", false, "sm")}>
                    {ideas > 0 ? "Continue plan" : "Form plan"}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Total({ value, label }: { value: number; label: string }) {
  return (
    <p className="text-right">
      <span className="block text-3xl font-semibold">{value}</span>
      <span className="text-sm text-muted">{label}</span>
    </p>
  );
}

function Welcome({ firstName }: { firstName: string }) {
  return (
    <div className="mx-auto w-full max-w-3xl rounded-xl border border-line bg-surface p-6 shadow-sm">
      <h1 className="text-3xl font-semibold tracking-tight">Welcome, {firstName}</h1>
      <p className="mt-2 text-sm">Everything starts with your master resume: every job and accomplishment in one place. Tailored resumes are built from it, so the more you put in, the better they get.</p>
      <ol className="mt-4 flex flex-col gap-4 text-sm">
        <li>
          <p className="font-medium">1. Build your master resume</p>
          <p className="text-muted">Upload a resume you already have and we will sort it into jobs and bullets for you to review. Or start from scratch and talk it through.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Link href="/master" className={buttonClassName()}>Upload document</Link>
            <Link href="/master#add-a-job" className={buttonClassName("secondary")}>Start from scratch</Link>
          </div>
        </li>
        <li>
          <p className="font-medium text-muted">2. Create a tailored resume</p>
          <p className="text-muted">Paste a job description. You will get a fit check, then a resume shaped for that job. Available once your master resume has at least one job.</p>
        </li>
        <li>
          <p className="font-medium text-muted">3. Track where each application stands</p>
          <p className="text-muted">Your totals, recent activity, and recurring gaps show up here as you go.</p>
        </li>
      </ol>
    </div>
  );
}

function EmptySearch() {
  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight">Your job search</h1>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          <Link href="/master" className={buttonClassName("secondary")}>Edit master resume</Link>
          <Link href="/resumes/create" className={buttonClassName()}>Create tailored resume</Link>
        </div>
        <div className="flex gap-8">
          <Total value={0} label="Jobs applied to" />
          <Total value={0} label="Tailored resumes created" />
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
          <h2 className="text-base font-semibold">Recent activity</h2>
          <p className="mt-2 text-sm text-muted">Nothing yet. Found a job you like? Paste its link and you will see how well you fit before anything is written.</p>
          <Link href="/resumes/create" className={`${buttonClassName("secondary")} mt-3`}>Create your first tailored resume</Link>
        </section>
        <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
          <h2 className="text-base font-semibold">Where they stand</h2>
          <p className="mt-2 text-sm text-muted">Your applications are grouped by status here once you have made a tailored resume.</p>
          <h2 className="mt-4 text-base font-semibold">Recurring gaps</h2>
          <p className="mt-2 text-sm text-muted">When the same requirement is missing across several fit checks, it shows up here with ways to close the gap.</p>
        </section>
      </div>
    </div>
  );
}
