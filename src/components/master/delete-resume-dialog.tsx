"use client";

import { clearMasterResume, deleteMasterResume } from "@/app/(app)/master/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { countLabel, deleteMasterChoice } from "@/lib/master-rules";

export function DeleteResumeDialog({
  open,
  onClose,
  resumeId,
  resumeName,
  isDefault,
  otherCount,
  jobCount,
  bulletCount,
}: {
  open: boolean;
  onClose: () => void;
  resumeId: string;
  resumeName: string;
  isDefault: boolean;
  otherCount: number;
  jobCount: number;
  bulletCount: number;
}) {
  const choice = deleteMasterChoice(isDefault, otherCount);
  const jobs = countLabel(jobCount, "job", "jobs");
  const bullets = countLabel(bulletCount, "bullet", "bullets");
  const tailored = countLabel(0, "tailored resume", "tailored resumes");

  return (
    <Dialog
      open={open}
      title={choice === "delete" ? `Delete ${resumeName}?` : `${resumeName} is your default`}
      onClose={onClose}
    >
      {choice === "choose-another" ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm">
            Set another master resume as your default first, then you can delete this one.
          </p>
          <Button type="button" data-safe-choice onClick={onClose}>
            OK
          </Button>
        </div>
      ) : null}
      {choice === "clear-only" ? (
        <form action={clearMasterResume} className="flex flex-col gap-4">
          <input type="hidden" name="resumeId" value={resumeId} />
          <p className="text-sm">
            This is your only master resume, so it can&apos;t be deleted. You can clear it and
            start over. That removes its jobs, bullets, education, and skills. The resume stays.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" data-safe-choice onClick={onClose}>
              Keep it
            </Button>
            <Button type="submit" variant="danger">
              Clear and start over
            </Button>
          </div>
        </form>
      ) : null}
      {choice === "delete" ? (
        <form action={deleteMasterResume} className="flex flex-col gap-4">
          <input type="hidden" name="resumeId" value={resumeId} />
          <p className="text-sm">
            This deletes the master resume and its {jobs} and {bullets}. The {tailored} made from
            it stay. This can&apos;t be undone.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" data-safe-choice onClick={onClose}>
              Keep it
            </Button>
            <Button type="submit" variant="danger">
              Delete master resume
            </Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}
