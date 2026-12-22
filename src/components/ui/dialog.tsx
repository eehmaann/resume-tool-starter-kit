"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

export function Dialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;

    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>("[data-safe-choice]")?.focus();
    }

    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="w-[min(32rem,calc(100%-2rem))] rounded-xl border border-line bg-surface p-6 text-ink shadow-ember"
      onClose={onClose}
    >
      <h2 id={titleId} className="font-serif text-xl tracking-tight">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </dialog>
  );
}
