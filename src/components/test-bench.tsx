"use client";

import { useActionState } from "react";
import { inspectPdf, type BenchState } from "@/app/(app)/test-bench/actions";
import { Button } from "@/components/ui/button";

const empty: BenchState = { lines: [], blocks: [] };

export function TestBench() {
  const [state, action, pending] = useActionState(inspectPdf, empty);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <h1 className="text-3xl font-semibold tracking-tight">Test bench</h1>
      <p className="text-sm text-ink">
        Upload a PDF to see each sentence after wrapped lines are joined, then the x position, font, and bullet marker for every line on the page. Nothing is saved.
      </p>
      <form action={action} className="flex flex-wrap items-center gap-3">
        <input
          name="file"
          type="file"
          accept="application/pdf,.pdf"
          aria-label="PDF"
          className="text-sm"
        />
        <Button type="submit" disabled={pending}>
          {pending ? "Reading…" : "Read PDF"}
        </Button>
      </form>
      {state.error ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      {state.lines.length > 0 ? (
        <>
          <p className="text-sm text-muted">{state.fileName}</p>
          <h2 className="text-lg font-semibold">Sentences</h2>
          <ul className="flex flex-col gap-3 text-sm">
            {state.blocks.map((block, index) => (
              <li key={`${block.role}-${index}`} className="rounded-xl border border-line bg-surface px-3 py-2">
                <span className="font-medium">{block.role}.</span> {block.text}
              </li>
            ))}
          </ul>
          <h2 className="text-lg font-semibold">Lines on the page</h2>
          <p className="text-sm text-muted">
            Each row is one line in the PDF. A sentence that wraps is several rows. Wrap means that row stays with the sentence above.
          </p>
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">PDF lines</caption>
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="px-3 py-2 font-medium">Page</th>
                  <th className="px-3 py-2 font-medium">Start x</th>
                  <th className="px-3 py-2 font-medium">Text x</th>
                  <th className="px-3 py-2 font-medium">End x</th>
                  <th className="px-3 py-2 font-medium">Font</th>
                  <th className="px-3 py-2 font-medium">Marker</th>
                  <th className="px-3 py-2 font-medium">Wrap</th>
                  <th className="px-3 py-2 font-medium">Text</th>
                </tr>
              </thead>
              <tbody>
                {state.lines.map((line, index) => (
                  <tr key={`${line.page}-${line.y}-${index}`} className="border-b border-line last:border-b-0">
                    <td className="px-3 py-2">{line.page}</td>
                    <td className="px-3 py-2 tabular-nums">{round(line.startX)}</td>
                    <td className="px-3 py-2 tabular-nums">{round(line.textX)}</td>
                    <td className="px-3 py-2 tabular-nums">{round(line.endX)}</td>
                    <td className="px-3 py-2">{line.font || "Unknown"}</td>
                    <td className="px-3 py-2">{line.marker ?? "none"}</td>
                    <td className="px-3 py-2">{continues(state.lines, state.blocks, index) ? "yes" : ""}</td>
                    <td className="px-3 py-2">{line.text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
}

function continues(lines: BenchState["lines"], blocks: BenchState["blocks"], index: number) {
  const previous = lines[index - 1];
  const line = lines[index];

  if (!previous || !line) {
    return false;
  }

  return blocks.some((block) => block.text.includes(previous.text) && block.text.includes(line.text));
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}
