"use client";

import { useState } from "react";
import { useActionState } from "react";
import {
  createMasterResume,
  duplicateMasterResume,
  renameMasterResume,
  setDefaultMasterResume,
} from "@/app/(app)/master/actions";
import { DeleteResumeDialog } from "@/components/master/delete-resume-dialog";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/text-field";
import type { ResumeSummary } from "@/lib/master-types";

export function ResumeMenu({
  resume,
  resumes,
  jobCount,
  bulletCount,
}: {
  resume: ResumeSummary;
  resumes: ResumeSummary[];
  jobCount: number;
  bulletCount: number;
}) {
  const [open, setOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [renameState, renameAction, renamePending] = useActionState(renameMasterResume, null);
  const [createState, createAction, createPending] = useActionState(createMasterResume, null);

  return (
    <div className="relative">
      <Button
        variant="secondary"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
      >
        More
      </Button>
      {open ? (
        <>
          <button
            type="button"
            aria-label="Close menu"
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div
            role="menu"
            className="absolute left-0 z-20 mt-2 w-56 rounded-xl border border-line bg-surface p-2 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-page"
              onClick={() => {
                setOpen(false);
                setRenameOpen(true);
              }}
            >
              Rename
            </button>
            <form action={duplicateMasterResume}>
              <input type="hidden" name="resumeId" value={resume.id} />
              <button
                type="submit"
                role="menuitem"
                className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-page"
              >
                Duplicate
              </button>
            </form>
            {resume.isDefault ? null : (
              <form action={setDefaultMasterResume}>
                <input type="hidden" name="resumeId" value={resume.id} />
                <button
                  type="submit"
                  role="menuitem"
                  className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-page"
                >
                  Set as default
                </button>
              </form>
            )}
            <button
              type="button"
              role="menuitem"
              className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm text-danger hover:bg-page"
              onClick={() => {
                setOpen(false);
                setDeleteOpen(true);
              }}
            >
              Delete
            </button>
            <button
              type="button"
              role="menuitem"
              className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-page"
              onClick={() => {
                setOpen(false);
                setCreateOpen(true);
              }}
            >
              Create master resume
            </button>
          </div>
        </>
      ) : null}
      <Dialog open={renameOpen} title="Rename" onClose={() => setRenameOpen(false)}>
        <form action={renameAction} className="flex flex-col gap-4">
          <input type="hidden" name="resumeId" value={resume.id} />
          <TextField
            label="Name"
            name="name"
            defaultValue={resume.name}
            error={renameState?.fieldErrors?.name}
          />
          {renameState?.error ? (
            <p role="alert" className="text-sm text-danger">
              {renameState.error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" data-safe-choice onClick={() => setRenameOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={renamePending}>
              {renamePending ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      </Dialog>
      <Dialog open={createOpen} title="Create master resume" onClose={() => setCreateOpen(false)}>
        <form action={createAction} className="flex flex-col gap-4">
          <TextField label="Name" name="name" error={createState?.fieldErrors?.name} />
          {createState?.error ? (
            <p role="alert" className="text-sm text-danger">
              {createState.error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" data-safe-choice onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createPending}>
              {createPending ? "Creating…" : "Create master resume"}
            </Button>
          </div>
        </form>
      </Dialog>
      <DeleteResumeDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        resumeId={resume.id}
        resumeName={resume.name}
        isDefault={resume.isDefault}
        otherCount={resumes.length - 1}
        jobCount={jobCount}
        bulletCount={bulletCount}
      />
    </div>
  );
}
