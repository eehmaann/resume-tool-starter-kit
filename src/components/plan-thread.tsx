"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { addPlanItem, addPlanToMaster, savePlanDetails, sendPlanMessage } from "@/app/(app)/plans/actions";
import type { PlanItem, PlanMessage } from "@/lib/plan-record";
import { Button, buttonClassName } from "@/components/ui/button";

export function PlanThread({
  gap,
  count,
  total,
  company,
  messages,
  items,
  masterId,
  hasModel,
  opening,
}: {
  gap: string;
  count: number;
  total: number;
  company: string;
  messages: PlanMessage[];
  items: PlanItem[];
  masterId: string;
  hasModel: boolean;
  opening: string;
}) {
  const thread = messages.length > 0 ? messages : [{ role: "agent" as const, text: opening }];
  const [state, action, pending] = useActionState(sendPlanMessage, null);
  const [detailsFor, setDetailsFor] = useState<string | null>(null);

  return (
    <div className="mx-auto grid w-full max-w-6xl items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div>
        <p className="text-sm">
          <Link href="/" className="text-link">← Home</Link>
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Form a plan: {gap}</h1>
        <p className="mt-1 text-sm text-muted">
          Must-have skill · Asked for in {count} of {total} job descriptions{company ? ` · Most recently ${company}` : ""}
        </p>
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 shadow-sm">
          {thread.map((message, index) => (
            <div key={`${message.role}-${index}`} className={message.role === "person" ? "flex justify-end" : ""}>
              <div className={message.role === "person" ? "max-w-lg rounded-2xl bg-ink px-4 py-3 text-sm text-white" : "max-w-lg rounded-2xl border border-line px-4 py-3 text-sm"}>
                <p>{message.text}</p>
                {message.ideas?.map((idea) => (
                  <form key={idea.title} action={addPlanItem} className="mt-3 rounded-lg border border-dashed border-line p-3">
                    <input type="hidden" name="gap" value={gap} />
                    <input type="hidden" name="title" value={idea.title} />
                    <input type="hidden" name="where" value={idea.where} />
                    <input type="hidden" name="make" value={idea.make} />
                    <input type="hidden" name="byWhen" value={idea.byWhen} />
                    <input type="hidden" name="doneWhen" value={idea.doneWhen} />
                    <p className="font-medium">{idea.title}</p>
                    <PlanFields where={idea.where} make={idea.make} byWhen={idea.byWhen} doneWhen={idea.doneWhen} />
                    <Button type="submit" variant="ghost" size="sm" className="mt-2">Add to plan</Button>
                  </form>
                ))}
                {message.alreadyHave ? (
                  <form action={addPlanToMaster} className="mt-3">
                    <input type="hidden" name="gap" value={gap} />
                    <input type="hidden" name="masterId" value={masterId} />
                    <input type="hidden" name="content" value={previousPersonText(thread, index)} />
                    <p className="text-sm">That sounds like experience you already have. It will wait in Inferred until you add it to a job.</p>
                    <Button type="submit" size="sm" className="mt-2">Add to master resume</Button>
                  </form>
                ) : null}
              </div>
            </div>
          ))}
          {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}
          {hasModel ? (
            <form action={action} className="mt-2 flex gap-2">
              <input type="hidden" name="gap" value={gap} />
              <input type="hidden" name="count" value={count} />
              <input type="hidden" name="total" value={total} />
              <label className="sr-only" htmlFor="plan-message">Message</label>
              <input id="plan-message" name="message" placeholder="Ideas, time you have, what you enjoy..." className="min-h-11 flex-1 rounded-lg border border-line px-3 text-sm" />
              <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send"}</Button>
            </form>
          ) : (
            <p className="text-sm text-muted">
              Add your own model in <Link href="/account/ai" className="text-link">AI settings</Link> to talk this through. You can still add a plan item on the right.
            </p>
          )}
        </div>
      </div>
      <aside className="rounded-xl border border-line bg-surface p-4 shadow-sm">
        <h2 className="text-base font-semibold">Your plan</h2>
        <p className="mt-1 text-sm text-muted">Each idea needs where, what you will make, by when, and done when. When one is done, add it to your master resume.</p>
        {items.length === 0 ? <p className="mt-3 text-sm text-muted">No ideas saved yet.</p> : null}
        <ul className="mt-3 flex flex-col gap-4">
          {items.map((item) => {
            const ready = item.where && item.make && item.byWhen && item.doneWhen;
            return (
              <li key={item.id} className="border-t border-line pt-3 text-sm">
                <p className="font-medium">{item.title}</p>
                <PlanFields where={item.where} make={item.make} byWhen={item.byWhen} doneWhen={item.doneWhen} />
                {ready ? (
                  <form action={addPlanToMaster} className="mt-2">
                    <input type="hidden" name="gap" value={gap} />
                    <input type="hidden" name="masterId" value={masterId} />
                    <input type="hidden" name="content" value={`${item.title}. ${item.make} ${item.where}. Done when ${item.doneWhen}.`} />
                    <button type="submit" className="text-link">Done? Add to master resume</button>
                  </form>
                ) : (
                  <div className="mt-2">
                    <p className="text-note-ink">Needs details: where, what you will make, and by when.</p>
                    <button type="button" className={`${buttonClassName("ghost", false, "sm")} mt-2`} onClick={() => setDetailsFor(detailsFor === item.id ? null : item.id)}>
                      Work out details
                    </button>
                    {detailsFor === item.id ? (
                      <form action={savePlanDetails} className="mt-2 flex flex-col gap-2">
                        <input type="hidden" name="gap" value={gap} />
                        <input type="hidden" name="itemId" value={item.id} />
                        <Field name="where" label="Where" defaultValue={item.where} />
                        <Field name="make" label="What you will make" defaultValue={item.make} />
                        <Field name="byWhen" label="By when" defaultValue={item.byWhen} />
                        <Field name="doneWhen" label="Done when" defaultValue={item.doneWhen} />
                        <Button type="submit" size="sm">Save details</Button>
                      </form>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <form action={addPlanItem} className="mt-4 flex flex-col gap-2 border-t border-line pt-3">
          <input type="hidden" name="gap" value={gap} />
          <Field name="title" label="Idea" defaultValue="" />
          <Field name="where" label="Where" defaultValue="" />
          <Field name="make" label="What you will make" defaultValue="" />
          <Field name="byWhen" label="By when" defaultValue="" />
          <Field name="doneWhen" label="Done when" defaultValue="" />
          <Button type="submit" variant="secondary">Add to plan</Button>
        </form>
      </aside>
    </div>
  );
}

function PlanFields({ where, make, byWhen, doneWhen }: { where: string; make: string; byWhen: string; doneWhen: string }) {
  return (
    <dl className="mt-2 grid grid-cols-[7rem_minmax(0,1fr)] gap-x-2 gap-y-1">
      <dt className="text-muted">Where</dt>
      <dd>{where || "Not set"}</dd>
      <dt className="text-muted">What you will make</dt>
      <dd>{make || "Not set"}</dd>
      <dt className="text-muted">By when</dt>
      <dd>{byWhen || "Not set"}</dd>
      <dt className="text-muted">Done when</dt>
      <dd>{doneWhen || "Not set"}</dd>
    </dl>
  );
}

function Field({ name, label, defaultValue }: { name: string; label: string; defaultValue: string }) {
  return (
    <label className="text-sm">
      <span className="text-muted">{label}</span>
      <input name={name} defaultValue={defaultValue} className="mt-1 min-h-11 w-full rounded-lg border border-line px-3" />
    </label>
  );
}

function previousPersonText(messages: PlanMessage[], index: number) {
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    if (messages[cursor]?.role === "person" && messages[cursor]?.text.trim()) {
      return messages[cursor].text.trim();
    }
  }

  return "";
}
