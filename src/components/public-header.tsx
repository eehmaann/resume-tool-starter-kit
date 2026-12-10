"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function PublicHeader() {
  const pathname = usePathname();
  const onSignUp = pathname === "/signup";

  return (
    <header className="border-b border-line bg-surface">
      <div className="flex h-16 items-center justify-between px-6">
        <Link
          href="/signin"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          [App name]
        </Link>
        <Link
          href={onSignUp ? "/signin" : "/signup"}
          className="inline-flex min-h-11 items-center text-sm text-link focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {onSignUp ? "Sign in" : "Create account"}
        </Link>
      </div>
    </header>
  );
}
