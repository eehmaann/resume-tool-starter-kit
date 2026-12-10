import { Suspense } from "react";
import { TestBench } from "@/components/test-bench";

export const metadata = {
  title: "Test bench · [App name]",
};

export default function TestBenchPage() {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading the test bench…</p>}>
      <TestBench />
    </Suspense>
  );
}
