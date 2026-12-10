"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Home" },
  { href: "/master", label: "Master resume" },
  { href: "/resumes", label: "Tailored resumes" },
];

function isCurrent(pathname: string, href: string) {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Nav({ initials }: { initials: string }) {
  const pathname = usePathname();

  return (
    <header className="border-b border-line bg-surface">
      <div className="flex h-16 items-center gap-6 px-6">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-ink"
        >
          [App name]
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1">
          {links.map((link) => {
            const current = isCurrent(pathname, link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={current ? "page" : undefined}
                className="inline-flex min-h-11 items-center px-3 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <span
                  className={
                    current ? "border-b-2 border-ink pb-0.5" : "text-muted"
                  }
                >
                  {link.label}
                </span>
              </Link>
            );
          })}
        </nav>
        <Link
          href="/account"
          aria-current={isCurrent(pathname, "/account") ? "page" : undefined}
          className="ml-auto inline-flex min-h-11 items-center gap-2 px-3 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <span
            aria-hidden="true"
            className={
              initials
                ? "inline-flex size-8 items-center justify-center rounded-full bg-ink text-xs font-medium text-white"
                : "size-8 rounded-full border border-line bg-page"
            }
          >
            {initials}
          </span>
          <span
            className={
              isCurrent(pathname, "/account")
                ? "border-b-2 border-ink pb-0.5"
                : undefined
            }
          >
            Account
          </span>
        </Link>
      </div>
    </header>
  );
}
