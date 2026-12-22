"use client";

import { useState } from "react";
import { useActionState } from "react";
import {
  createEducation,
  deleteEducation,
  moveEducation,
  updateEducation,
} from "@/app/(app)/master/actions";
import { AddBullet, BulletRow } from "@/components/master/job-editor";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import type { EducationItem, ResumeSummary } from "@/lib/master-types";
import type { RepeatPrompt as RepeatPromptModel } from "@/rules/repeats";

export function EducationSection({
  resume,
  education,
  hasModel,
  repeats,
}: {
  resume: ResumeSummary;
  education: EducationItem[];
  hasModel: boolean;
  repeats: Record<string, RepeatPromptModel>;
}) {
  const [adding, setAdding] = useState(false);
  const [state, action, pending] = useActionState(createEducation, null);

  return (
    <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Education</h2>
      <p className="mt-1 text-sm text-muted">School, degree, and field. Dates are not shown on a resume.</p>
      {education.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No education yet.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-4">
          {education.map((item, index) => (
            <EducationRow
              key={item.id}
              resume={resume}
              item={item}
              index={index}
              count={education.length}
              hasModel={hasModel}
              repeats={repeats}
            />
          ))}
        </ul>
      )}
      {adding ? (
        <form action={action} className="mt-4 flex flex-col gap-3">
          <input type="hidden" name="masterId" value={resume.id} />
          <TextField label="School" name="school" error={state?.fieldErrors?.school} />
          <TextField label="Degree" name="degree" />
          <TextField label="Field" name="field" />
          <TextField label="Certifications" name="certifications" />
          {state?.error ? (
            <p role="alert" className="text-sm text-danger">
              {state.error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Adding…" : "Add education"}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" className="mt-4" onClick={() => setAdding(true)}>
          Add education
        </Button>
      )}
    </section>
  );
}

function EducationRow({
  resume,
  item,
  index,
  count,
  hasModel,
  repeats,
}: {
  resume: ResumeSummary;
  item: EducationItem;
  index: number;
  count: number;
  hasModel: boolean;
  repeats: Record<string, RepeatPromptModel>;
}) {
  const [editing, setEditing] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [state, action, pending] = useActionState(updateEducation, null);

  return (
    <li className="rounded-lg border border-line p-4">
      <div className="flex flex-wrap gap-2">
        <form action={moveEducation}>
          <input type="hidden" name="masterId" value={resume.id} />
          <input type="hidden" name="educationId" value={item.id} />
          <input type="hidden" name="direction" value="up" />
          <Button type="submit" variant="ghost" size="sm" disabled={index === 0}>
            Move up
          </Button>
        </form>
        <form action={moveEducation}>
          <input type="hidden" name="masterId" value={resume.id} />
          <input type="hidden" name="educationId" value={item.id} />
          <input type="hidden" name="direction" value="down" />
          <Button type="submit" variant="ghost" size="sm" disabled={index === count - 1}>
            Move down
          </Button>
        </form>
      </div>
      {editing ? (
        <form action={action} className="mt-3 flex flex-col gap-3">
          <input type="hidden" name="masterId" value={resume.id} />
          <input type="hidden" name="educationId" value={item.id} />
          <TextField label="School" name="school" defaultValue={item.school} error={state?.fieldErrors?.school} />
          <TextField label="Degree" name="degree" defaultValue={item.degree} />
          <TextField label="Field" name="field" defaultValue={item.field} />
          <TextField label="Certifications" name="certifications" defaultValue={item.certifications} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-3">
          <p className="font-medium">{item.school}</p>
          <p className="text-sm text-muted">
            {[item.degree, item.field, item.certifications].filter(Boolean).join(" · ") || "No details yet"}
          </p>
          <Button variant="ghost" size="sm" className="mt-1" onClick={() => setEditing(true)}>
            Edit
          </Button>
        </div>
      )}
      <div className="mt-4 flex flex-col gap-3">
        {item.bullets.map((bullet, bulletIndex) => (
          <BulletRow
            key={bullet.id}
            masterId={resume.id}
            bullet={bullet}
            index={bulletIndex}
            count={item.bullets.length}
            showHonor
            hasModel={hasModel}
            repeat={repeats[bullet.id] ?? null}
          />
        ))}
        <AddBullet masterId={resume.id} parentName="educationId" parentId={item.id} showHonor />
      </div>
      {removeOpen ? (
        <form action={deleteEducation} className="mt-4 flex flex-wrap items-center gap-2">
          <input type="hidden" name="masterId" value={resume.id} />
          <input type="hidden" name="educationId" value={item.id} />
          <p className="text-sm">Remove this education and its bullets?</p>
          <Button type="button" onClick={() => setRemoveOpen(false)}>
            Keep it
          </Button>
          <Button type="submit" variant="danger">
            Remove
          </Button>
        </form>
      ) : (
        <Button variant="ghost" size="sm" className="mt-2 text-danger hover:text-danger" onClick={() => setRemoveOpen(true)}>
          Remove education
        </Button>
      )}
    </li>
  );
}
