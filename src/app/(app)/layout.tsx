import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Nav } from "@/components/nav";
import { getSignedInUser } from "@/lib/auth";
import { initials } from "@/lib/initials";
import { getProfile } from "@/lib/profile";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <SignedInFrame>{children}</SignedInFrame>
    </Suspense>
  );
}

async function SignedInFrame({ children }: { children: React.ReactNode }) {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin");
  }

  const { profile } = await getProfile(user.id);

  return (
    <>
      <Nav initials={initials(profile?.fullName ?? "")} />
      <main className="px-6 py-8">{children}</main>
    </>
  );
}

function ShellFallback() {
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="flex h-16 items-center px-6 text-sm font-semibold text-ink">[App name]</div>
      </header>
      <main className="px-6 py-8">
        <p role="status" className="text-sm text-muted">
          Loading…
        </p>
      </main>
    </>
  );
}
