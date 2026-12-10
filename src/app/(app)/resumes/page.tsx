import { Suspense } from "react";
import Link from "next/link";
import { buttonClassName } from "@/components/ui/button";
import { StatusSelect } from "@/components/ui/status-select";
import { getSignedInUser } from "@/lib/auth";
import { loadApplications } from "@/lib/application-data";
import { tailoredSetupMessage } from "@/lib/database-setup";
import { firstParam } from "@/lib/paths";
import { applicationStatuses, createdLabel, isApplicationStatus, jobsApplied, pageSlice, type ApplicationStatus } from "@/rules/tracking";

export const metadata = {
  title: "Tailored resumes · [App name]",
};

export default function TailoredResumesPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading tailored resumes…</p>}>
      <TailoredTable searchParams={props.searchParams} />
    </Suspense>
  );
}

async function TailoredTable({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getSignedInUser();
  const params = await searchParams;
  const statusParam = firstParam(params.status) ?? "";
  const status = isApplicationStatus(statusParam) ? statusParam : "";
  const query = (firstParam(params.q) ?? "").trim().toLowerCase();
  const oldest = firstParam(params.sort) === "oldest";
  const page = Number(firstParam(params.page) ?? "1") || 1;

  if (!user) {
    return null;
  }

  const loaded = await loadApplications(user.id);

  if (loaded.missing) {
    return <p className="text-sm text-danger">{tailoredSetupMessage}</p>;
  }

  if (loaded.rows.length === 0) {
    return <NoneYet />;
  }

  const counts = new Map<ApplicationStatus, number>(applicationStatuses.map((item) => [item, loaded.rows.filter((row) => row.status === item).length]));
  const filtered = loaded.rows
    .filter((row) => (status ? row.status === status : true))
    .filter((row) => {
      if (!query) {
        return true;
      }

      return [row.company, row.title, row.reqNumber, row.name].join(" ").toLowerCase().includes(query);
    })
    .sort((a, b) => (oldest ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)));
  const sliced = pageSlice(filtered, page);
  const applied = jobsApplied(loaded.rows.map((row) => row.status));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <h1 className="text-3xl font-semibold tracking-tight">Tailored resumes</h1>
      <p className="text-sm text-muted">{loaded.rows.length} resumes · {applied} applied. Each resume carries its own status.</p>
      <Link href="/resumes/create" className={buttonClassName()}>Create tailored resume</Link>
      <form action="/resumes" className="flex flex-wrap items-center gap-2">
        {status ? <input type="hidden" name="status" value={status} /> : null}
        {oldest ? <input type="hidden" name="sort" value="oldest" /> : null}
        <label className="sr-only" htmlFor="resume-search">Search company, position or req #</label>
        <input id="resume-search" name="q" defaultValue={query} placeholder="Search company, position or req #" className="min-h-11 w-72 rounded-full border border-line bg-surface px-4 text-sm" />
        <FilterLink href={hrefFor({ q: query, oldest })} current={!status} count={loaded.rows.length} label="All" />
        {applicationStatuses.map((item) => (
          <FilterLink key={item} href={hrefFor({ status: item, q: query, oldest })} current={status === item} count={counts.get(item) ?? 0} label={item} />
        ))}
      </form>
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface p-4 text-sm">
          <p className="font-medium">No resumes with {status ? `the status ${status}` : "that search"}.</p>
          <p className="mt-1 text-muted">When you hear good news, change a resume&apos;s status to {status || "a status"} from Home or this page.</p>
          <Link href="/resumes" className="mt-2 inline-flex text-link">Show all resumes</Link>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="px-3 py-3 font-medium">Resume name</th>
                <th className="px-3 py-3 font-medium">Company</th>
                <th className="px-3 py-3 font-medium">Position</th>
                <th className="px-3 py-3 font-medium">
                  <Link href={hrefFor({ status, q: query, oldest: !oldest, page: 1 })} className="text-link">Date created {oldest ? "↑" : "↓"}</Link>
                </th>
                <th className="px-3 py-3 font-medium">Req #</th>
                <th className="px-3 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {sliced.rows.map((row) => (
                <tr key={row.id} className="border-t border-line">
                  <td className="px-3 py-3">
                    <Link href={`/resumes/${row.id}`} className="text-link">{row.company || row.title ? `${row.company} – ${row.title}` : row.name || "Tailored resume"}</Link>
                  </td>
                  <td className="px-3 py-3">{row.company}</td>
                  <td className="px-3 py-3">{row.title}</td>
                  <td className="px-3 py-3">{createdLabel(row.createdAt)}</td>
                  <td className="px-3 py-3">{row.reqNumber || "Not added"}</td>
                  <td className="px-3 py-3"><StatusSelect resumeId={row.id} status={row.status} compact /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center justify-between gap-3 text-sm text-muted">
        <p>Showing {filtered.length === 0 ? 0 : (sliced.page - 1) * 25 + 1}–{(sliced.page - 1) * 25 + sliced.rows.length} of {filtered.length} · newest first</p>
        <div className="flex gap-2">
          <PageLink href={hrefFor({ status, q: query, oldest, page: sliced.page - 1 })} disabled={sliced.page <= 1}>Previous</PageLink>
          <PageLink href={hrefFor({ status, q: query, oldest, page: sliced.page + 1 })} disabled={sliced.page * 25 >= filtered.length}>Next</PageLink>
        </div>
      </div>
    </div>
  );
}

function NoneYet() {
  return (
    <div className="mx-auto w-full max-w-3xl rounded-xl border border-line bg-surface p-6 shadow-sm">
      <h1 className="text-3xl font-semibold tracking-tight">Tailored resumes</h1>
      <p className="mt-2 text-sm">Each resume you tailor to a job is kept here with its fit check and where the application stands.</p>
      <Link href="/resumes/create" className={`${buttonClassName()} mt-4`}>Create tailored resume</Link>
    </div>
  );
}

function FilterLink({ href, current, count, label }: { href: string; current: boolean; count: number; label: string }) {
  return (
    <Link href={href} className={`inline-flex min-h-11 items-center rounded-full border px-3 text-sm ${current ? "border-ink bg-ink text-white" : "border-line bg-surface"}`} aria-current={current ? "true" : undefined}>
      {label} {count}
    </Link>
  );
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: string }) {
  if (disabled) {
    return <span className="inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-muted">{children}</span>;
  }

  return <Link href={href} className="inline-flex min-h-11 items-center rounded-lg border border-line bg-surface px-3">{children}</Link>;
}

function hrefFor(input: { status?: string; q?: string; oldest?: boolean; page?: number }) {
  const params = new URLSearchParams();

  if (input.status) {
    params.set("status", input.status);
  }

  if (input.q) {
    params.set("q", input.q);
  }

  if (input.oldest) {
    params.set("sort", "oldest");
  }

  if (input.page && input.page > 1) {
    params.set("page", String(input.page));
  }

  const query = params.toString();
  return query ? `/resumes?${query}` : "/resumes";
}
