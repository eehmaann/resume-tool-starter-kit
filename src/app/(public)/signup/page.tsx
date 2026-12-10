import { SignUpForm } from "@/components/sign-up-form";

export const metadata = {
  title: "Create account · [App name]",
};

export default function SignUpPage() {
  return (
    <div className="mx-auto w-full max-w-md">
      <h1 className="text-3xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-2 text-sm text-muted">
        These details go at the top of every resume you make. You can change them anytime.
      </p>
      <div className="mt-6 rounded-xl border border-line bg-surface p-6 shadow-sm">
        <SignUpForm />
      </div>
    </div>
  );
}
