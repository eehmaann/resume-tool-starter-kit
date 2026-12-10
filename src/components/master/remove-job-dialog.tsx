"use client";

import { deleteJob } from "@/app/(app)/master/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { countLabel } from "@/lib/master-rules";

export function RemoveJobDialog({
  open,
  onClose,
  masterId,
  jobId,
  label,
  resumeName,
  bulletCount,
}: {
  open: boolean;
  onClose: () => void;
  masterId: string;
  jobId: string;
  label: string;
  resumeName: string;
  bulletCount: number;
}) {
  const bullets = countLabel(bulletCount, "bullet", "bullets");
  const tailored = countLabel(0, "tailored resume uses", "tailored resumes use");

  return (
    <Dialog open={open} title={`Remove ${label}?`} onClose={onClose}>
      <form action={deleteJob} className="flex flex-col gap-4">
        <input type="hidden" name="masterId" value={masterId} />
        <input type="hidden" name="jobId" value={jobId} />
        <div className="text-sm">
          <p>
            This removes the job, its company context and its {bullets} from your {resumeName}{" "}
            master resume.
          </p>
          <p className="mt-2">
            {tailored} bullets from this job. They keep their own copy and aren&apos;t changed.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" data-safe-choice onClick={onClose}>
            Keep the job
          </Button>
          <Button type="submit" variant="danger">
            Remove job
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
