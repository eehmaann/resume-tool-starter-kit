"use client";

import { useState } from "react";
import Link from "next/link";
import { StatusSelect } from "@/components/ui/status-select";
import { applicationStatuses, type ApplicationStatus } from "@/rules/tracking";

export type StandingRow = {
  id: string;
  title: string;
  company: string;
  createdLabel: string;
  status: ApplicationStatus;
};

export function WhereTheyStand({ groups }: { groups: { status: ApplicationStatus; rows: StandingRow[] }[] }) {
  const first = groups.find((group) => group.rows.length > 0)?.status ?? applicationStatuses[0];
  const [open, setOpen] = useState<ApplicationStatus | null>(first);

  return (
    <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
      <h2 className="text-base font-semibold">Where they stand</h2>
      <p className="mt-1 text-sm text-muted">Open a status to see its most recent jobs and update them.</p>
      <ul className="mt-3 flex flex-col">
        {groups.map((group) => {
          const expanded = open === group.status;
          return (
            <li key={group.status} className="border-t border-line">
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between text-left text-sm"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : group.status)}
              >
                <span>
                  {expanded ? "▾" : "▸"} {group.status}
                </span>
                <span className="font-medium">{group.rows.length}</span>
              </button>
              {expanded ? (
                <div className="mb-3 flex flex-col gap-3">
                  {group.rows.length === 0 ? <p className="text-sm text-muted">None yet.</p> : null}
                  {group.rows.slice(0, 5).map((row) => (
                    <div key={row.id} className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm">
                        <Link href={`/resumes/${row.id}`} className="font-medium text-link">
                          {row.title || "Tailored resume"}
                        </Link>
                        <p className="text-muted">
                          {[row.company, row.createdLabel].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <StatusSelect resumeId={row.id} status={row.status} label="Status" />
                    </div>
                  ))}
                  {group.rows.length > 0 ? (
                    <Link href={`/resumes?status=${encodeURIComponent(group.status)}`} className="text-sm text-link">
                      See all
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
