"use client";

import { useState } from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { uploadDocument } from "@/app/(app)/master/upload-actions";
import { CheckResumeButton } from "@/components/master/bullet-check";
import { buttonClassName } from "@/components/ui/button";

export function UploadDocument({ resumeId }: { resumeId: string }) {
  const [checkAfter, setCheckAfter] = useState(false);
  const [documentKind, setDocumentKind] = useState<"" | "resume" | "artifact">("");
  const [fileState, fileAction] = useActionState(uploadDocument, null);
  const [pasteState, pasteAction] = useActionState(uploadDocument, null);
  const [pasting, setPasting] = useState(false);
  const error = fileState?.error ?? pasteState?.error;

  return (
    <div>
      <fieldset className="mb-3">
        <legend className="text-sm font-medium">What is this?</legend>
        <div className="mt-2 flex flex-col gap-2">
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="radio"
              name="document-kind"
              value="resume"
              checked={documentKind === "resume"}
              onChange={() => setDocumentKind("resume")}
            />
            Resume
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="radio"
              name="document-kind"
              value="artifact"
              checked={documentKind === "artifact"}
              onChange={() => setDocumentKind("artifact")}
            />
            Portfolio, case study, or project write-up. Kept on file. Not added to the master resume.
          </label>
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <form action={fileAction}>
          <input type="hidden" name="masterId" value={resumeId} />
          <input type="hidden" name="checkAfter" value={checkAfter ? "yes" : ""} />
          <input type="hidden" name="documentKind" value={documentKind} />
          <FileButton ready={documentKind !== ""} portfolio={documentKind === "artifact"} />
        </form>
        <CheckResumeButton resumeId={resumeId} />
      </div>
      {documentKind === "resume" ? (
        <label className="mt-1 flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4"
            checked={checkAfter}
            onChange={(event) => setCheckAfter(event.target.checked)}
          />
          Check what I upload right after uploading
        </label>
      ) : null}
      {pasting ? (
        <form action={pasteAction} className="mt-3 flex max-w-xl flex-col gap-2">
          <input type="hidden" name="masterId" value={resumeId} />
          <input type="hidden" name="checkAfter" value={checkAfter ? "yes" : ""} />
          <input type="hidden" name="documentKind" value={documentKind} />
          <label htmlFor="paste-text" className="text-sm font-medium">
            Paste text
          </label>
          <textarea
            id="paste-text"
            name="text"
            rows={8}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <PasteButton portfolio={documentKind === "artifact"} />
            <button type="button" className={buttonClassName("secondary")} onClick={() => setPasting(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className={`${buttonClassName("secondary")} mt-2`}
          disabled={documentKind === ""}
          onClick={() => setPasting(true)}
        >
          Paste text
        </button>
      )}
      {error ? (
        <p role="alert" className="mt-2 max-w-xl text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function FileButton({ ready, portfolio }: { ready: boolean; portfolio: boolean }) {
  const { pending } = useFormStatus();
  const disabled = pending || !ready;

  return (
    <label className={`${buttonClassName()} ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>
      {pending ? (portfolio ? "Saving…" : "Reading…") : "Upload document"}
      <input
        type="file"
        name="file"
        accept=".pdf,.docx,.txt,.md,text/plain,application/pdf"
        className="sr-only"
        disabled={disabled}
        onChange={(event) => {
          if (event.target.files?.length) {
            event.target.form?.requestSubmit();
          }
        }}
      />
    </label>
  );
}

function PasteButton({ portfolio }: { portfolio: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button type="submit" className={buttonClassName()} disabled={pending}>
      {pending ? "Saving…" : portfolio ? "Keep portfolio" : "Review pasted text"}
    </button>
  );
}
