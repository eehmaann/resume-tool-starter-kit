import "server-only";

import { readDocumentFile } from "@/lib/read-document";
import { readJobLink } from "@/lib/read-job-link";
import { classifyPosting, type PostingRead, type ReadStatus } from "@/rules/read-posting";

const MAX_BYTES = 8 * 1024 * 1024;

export type PostingFormResult =
  | { ok: false; error: string }
  | { ok: false; read: PostingRead; text: string; url: string | null }
  | { ok: true; text: string; url: string | null; status: ReadStatus };

export async function postingFromForm(formData: FormData): Promise<PostingFormResult> {
  const mode = String(formData.get("mode") ?? "link");
  const confirm = formData.get("confirm") === "yes";
  const previous = String(formData.get("readText") ?? "");
  const missing = String(formData.get("missing") ?? "");
  const pasted = String(formData.get("text") ?? "");
  const url = String(formData.get("url") ?? "").trim();

  if (confirm && previous.trim()) {
    if (!missing.trim()) {
      return { ok: false, error: "Paste the missing part, then check fit." };
    }

    const text = [previous.trim(), missing.trim()].join("\n\n");
    return { ok: true, text, url: url || null, status: "partial" };
  }

  if (mode === "paste" || (mode === "link" && !url && pasted.trim())) {
    return textResult(pasted, null);
  }

  if (mode === "upload") {
    const file = formData.get("file");

    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, error: "Choose a PDF, a Word file, or a text file." };
    }

    if (file.size > MAX_BYTES) {
      return { ok: false, error: "This file is larger than 8 MB. Paste the text instead." };
    }

    const lower = file.name.toLowerCase();

    if (!lower.endsWith(".pdf") && !lower.endsWith(".docx") && !lower.endsWith(".txt") && !lower.endsWith(".md")) {
      return { ok: false, error: "Upload a PDF, a Word file, or a text file." };
    }

    try {
      const read = await readDocumentFile(file.name, new Uint8Array(await file.arrayBuffer()));
      return textResult(read.text, null);
    } catch {
      return { ok: false, error: "This file could not be read. Paste the text instead." };
    }
  }

  if (!url) {
    return { ok: false, error: "Paste a link to the posting." };
  }

  const fetched = await readJobLink(url);

  if (!fetched.ok) {
    const read = classifyPosting("");
    return { ok: false, read: { ...read, message: fetched.message }, text: "", url };
  }

  const read = classifyPosting(fetched.text);

  if (read.status !== "full") {
    return { ok: false, read, text: fetched.text, url: fetched.url };
  }

  return { ok: true, text: fetched.text, url: fetched.url, status: "full" };
}

function textResult(text: string, url: string | null): PostingFormResult {
  const read = classifyPosting(text);

  if (!text.trim() || read.status === "unreadable") {
    return { ok: false, error: "Paste the job description, or upload the file." };
  }

  if (read.status !== "full") {
    return { ok: false, read, text, url };
  }

  return { ok: true, text, url, status: "full" };
}
