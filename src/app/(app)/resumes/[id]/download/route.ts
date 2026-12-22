import { redirect } from "next/navigation";
import { getSignedInUser } from "@/lib/auth";
import { getProfile } from "@/lib/profile";
import { buildResumeDocx, resumeFileName } from "@/lib/resume-docx";
import { loadTailored } from "@/lib/tailor-data";
import { monthSpan } from "@/rules/tracking";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const user = await getSignedInUser();

  if (!user) {
    redirect(`/signin?next=/resumes/${id}/download`);
  }

  const [loaded, profile] = await Promise.all([loadTailored(user.id, id), getProfile(user.id)]);

  if (!loaded.record) {
    return new Response("That tailored resume was not found.", { status: 404 });
  }

  const record = loaded.record;
  const contact = profile.profile;
  const bytes = await buildResumeDocx({
    name: contact?.fullName ?? "",
    role: record.title,
    summary: record.summary,
    email: contact?.email ?? "",
    linkedinUrl: contact?.linkedinUrl ?? "",
    portfolioUrl: contact?.portfolioUrl ?? "",
    location: contact?.location ?? "",
    experience: record.content.jobs.filter((job) => job.section === "experience").map(toJob),
    additional: record.content.jobs.filter((job) => job.section === "additional").map(toJob),
    skills: record.content.skills,
    education: record.content.education.map((item) => ({
      school: item.school,
      degree: item.degree,
      field: item.field,
      certifications: item.certifications,
      bullets: item.bullets.map((bullet) => bullet.text),
    })),
  });
  const filename = resumeFileName(contact?.fullName ?? "", record.title);

  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": contentDisposition(filename),
      "Cache-Control": "no-store",
    },
  });
}

function toJob(job: { title: string; company: string; context?: string; startDate: string | null; endDate: string | null; isCurrent: boolean; bullets: { text: string }[] }) {
  return {
    title: job.title,
    company: job.company,
    context: job.context ?? "",
    dates: monthSpan(job.startDate, job.endDate, job.isCurrent),
    bullets: job.bullets.map((bullet) => bullet.text),
  };
}

function contentDisposition(filename: string) {
  const ascii = filename.replace(/[^\x20-\x7E]/g, "") || "resume.docx";

  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}
