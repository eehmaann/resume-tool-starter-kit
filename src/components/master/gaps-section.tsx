import Link from "next/link";
import { buttonClassName } from "@/components/ui/button";

export type GapItem = {
  label: string;
  kind: "likely" | "recurring";
  detail: string;
};

export function GapsSection({
  gaps,
  setupMessage,
}: {
  gaps: GapItem[];
  setupMessage: string | null;
}) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
      <h2 className="text-base font-semibold">Gaps</h2>
      {setupMessage ? <p className="mt-2 text-sm text-danger">{setupMessage}</p> : null}
      {gaps.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No gaps yet. These come from a target and from fit checks.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {gaps.map((gap) => (
            <li key={`${gap.kind}-${gap.label}`} className="text-sm">
              <p className="font-medium">{gap.label}</p>
              <p className="mt-1 text-muted">
                {gap.kind === "likely" ? "Likely gap" : "Recurring gap"}. {gap.detail}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <a href="#add-a-job" className={buttonClassName("ghost", false, "sm")}>
                  Add experience
                </a>
                <Link href={`/plans/${encodeURIComponent(gap.label)}`} className={buttonClassName("ghost", false, "sm")}>
                  Form plan
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
