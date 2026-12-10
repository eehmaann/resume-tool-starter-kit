"use client";

import { useState, type ReactNode } from "react";

export function Accordion({
  title,
  meta,
  metaTone,
  defaultOpen = false,
  children,
}: {
  title: string;
  meta: string;
  metaTone: "review" | "ready";
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="rounded-xl border border-line bg-surface shadow-sm">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="flex min-h-11 w-full items-center gap-3 px-4 py-3 text-left"
        >
          <span aria-hidden="true" className="text-muted">
            {open ? "▾" : "▸"}
          </span>
          <span className="font-medium">{title}</span>
          <span className={`ml-auto text-sm ${metaTone === "review" ? "text-note-ink" : "text-muted"}`}>
            {meta}
          </span>
        </button>
      </h2>
      {open ? <div className="border-t border-line px-4 py-4">{children}</div> : null}
    </section>
  );
}
