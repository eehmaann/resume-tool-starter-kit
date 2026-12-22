"use client";

import { useState } from "react";
import { useActionState } from "react";
import { createSkill, deleteSkill, moveSkill, setSkillState, updateSkill } from "@/app/(app)/master/actions";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import type { ResumeSummary, Skill } from "@/lib/master-types";

export function SkillsSection({
  resume,
  skills,
  failed,
  embedded = false,
}: {
  resume: ResumeSummary | null;
  skills: Skill[];
  failed: boolean;
  embedded?: boolean;
}) {
  const [state, action, pending] = useActionState(createSkill, null);
  const shown = skills.filter((skill) => skill.state === "shown");
  const hidden = skills.filter((skill) => skill.state !== "shown");
  const body = (
    <>
      {embedded ? null : <h2 className="text-lg font-semibold">Skills</h2>}
      {failed ? (
        <p className="mt-2 text-sm text-muted">Couldn&apos;t be loaded. Try again above.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">
            One list for the whole master resume, built as you add jobs and work samples.
          </p>
          {resume ? (
            <form action={action} className="mt-4 flex flex-col gap-3">
              <input type="hidden" name="masterId" value={resume.id} />
              <TextField label="Skill" name="name" error={state?.fieldErrors?.name} />
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" name="state" value="listed not yet shown" className="size-4" />
                Not shown on resumes yet
              </label>
              {state?.error ? (
                <p role="alert" className="text-sm text-danger">
                  {state.error}
                </p>
              ) : null}
              <Button type="submit" disabled={pending} className="self-start">
                {pending ? "Adding…" : "Add skill"}
              </Button>
            </form>
          ) : null}
          <SkillGroup label="Shown" skills={shown} all={skills} resumeId={resume?.id ?? ""} />
          <SkillGroup label="Not shown yet" skills={hidden} all={skills} resumeId={resume?.id ?? ""} />
        </>
      )}
    </>
  );

  if (embedded) {
    return <div>{body}</div>;
  }

  return <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">{body}</section>;
}

function SkillGroup({
  label,
  skills,
  all,
  resumeId,
}: {
  label: string;
  skills: Skill[];
  all: Skill[];
  resumeId: string;
}) {
  if (skills.length === 0) {
    return null;
  }

  return (
    <div className="mt-4">
      <p className="text-sm font-medium text-muted">{label}</p>
      <ul className="mt-2 flex flex-col gap-2">
        {skills.map((skill) => (
          <SkillRow
            key={skill.id}
            skill={skill}
            resumeId={resumeId}
            index={all.findIndex((item) => item.id === skill.id)}
            count={all.length}
          />
        ))}
      </ul>
    </div>
  );
}

function SkillRow({
  skill,
  resumeId,
  index,
  count,
}: {
  skill: Skill;
  resumeId: string;
  index: number;
  count: number;
}) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(updateSkill, null);
  const nextState = skill.state === "shown" ? "listed not yet shown" : "shown";

  return (
    <li className="border-b border-line py-2">
      {editing ? (
        <form action={action} className="flex flex-col gap-2">
          <input type="hidden" name="masterId" value={resumeId} />
          <input type="hidden" name="skillId" value={skill.id} />
          <TextField label="Skill" name="name" defaultValue={skill.name} error={state?.fieldErrors?.name} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              Save
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <p className="text-sm font-medium">{skill.name}</p>
          <div className="mt-0.5 flex flex-wrap items-center">
            <form action={moveSkill}>
              <input type="hidden" name="masterId" value={resumeId} />
              <input type="hidden" name="skillId" value={skill.id} />
              <input type="hidden" name="direction" value="up" />
              <Button type="submit" variant="ghost" size="sm" disabled={index === 0}>
                Move up
              </Button>
            </form>
            <form action={moveSkill}>
              <input type="hidden" name="masterId" value={resumeId} />
              <input type="hidden" name="skillId" value={skill.id} />
              <input type="hidden" name="direction" value="down" />
              <Button type="submit" variant="ghost" size="sm" disabled={index === count - 1}>
                Move down
              </Button>
            </form>
            <form action={setSkillState}>
              <input type="hidden" name="masterId" value={resumeId} />
              <input type="hidden" name="skillId" value={skill.id} />
              <input type="hidden" name="state" value={nextState} />
              <Button type="submit" variant="ghost" size="sm">
                {skill.state === "shown" ? "Hide from resumes" : "Show on resumes"}
              </Button>
            </form>
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
              Rename
            </Button>
            <form action={deleteSkill}>
              <input type="hidden" name="masterId" value={resumeId} />
              <input type="hidden" name="skillId" value={skill.id} />
              <Button type="submit" variant="ghost" size="sm" className="text-danger hover:text-danger" aria-label={`Remove ${skill.name}`}>
                Remove
              </Button>
            </form>
          </div>
        </div>
      )}
    </li>
  );
}
