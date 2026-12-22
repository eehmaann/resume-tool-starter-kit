import { describe, expect, it } from "vitest";
import { readPdfText } from "@/lib/read-pdf";
import { resumeFileName, type ResumeDocxInput } from "@/lib/resume-docx";
import { buildResumePdf } from "@/lib/resume-pdf";

const sample: ResumeDocxInput = {
  name: "Jordan Alvarez",
  role: "Lead Product Designer",
  summary: "Product designer who shapes complex tools. Research showed where intake stalled. A shared system cut setup time.",
  email: "jordan.alvarez@example.com",
  linkedinUrl: "https://www.linkedin.com/in/example",
  portfolioUrl: "https://example.com/portfolio",
  location: "Somerville, MA",
  experience: [
    {
      title: "Lead Product Designer",
      company: "Fernway Health",
      context: "Clinical scheduling for hospital staff.",
      dates: "March 2022 – January 2025",
      bullets: ["Redesigned clinic onboarding and cut setup time by 75%."],
    },
  ],
  additional: [
    {
      title: "UX Designer and Researcher",
      company: "Independent Projects",
      context: "",
      dates: "February 2025 – Present",
      bullets: ["Designed and shipped an AI-assisted meal-planning app in two weeks."],
    },
  ],
  skills: [{ category: "Research", names: ["Usability testing", "Accessibility (WCAG 2.2)"] }],
  education: [
    {
      school: "Lakeshore University School of Professional Studies",
      degree: "Master of Science (MS)",
      field: "Human-Computer Interaction",
      certifications: "",
      bullets: [],
    },
  ],
};

describe("PDF resume", () => {
  it("keeps the Word order, puts job context before the bullets, and stays text", async () => {
    const bytes = await buildResumePdf(sample);
    const text = await readPdfText(bytes);

    expect(bytes[0]).toBe(0x25);
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("%PDF");
    expect(text.indexOf("Jordan Alvarez")).toBeLessThan(text.indexOf("Lead Product Designer"));
    expect(text.indexOf("Product designer who")).toBeLessThan(text.indexOf("LinkedIn Profile"));
    expect(text.indexOf("LinkedIn Profile")).toBeLessThan(text.indexOf("EXPERIENCE"));
    expect(text.indexOf("EXPERIENCE")).toBeLessThan(text.indexOf("Fernway Health"));
    expect(text.indexOf("Fernway Health")).toBeLessThan(text.indexOf("Clinical scheduling for hospital staff."));
    expect(text.indexOf("Clinical scheduling for hospital staff.")).toBeLessThan(text.indexOf("cut setup time by 75%"));
    expect(text.indexOf("75%")).toBeLessThan(text.indexOf("ADDITIONAL EXPERIENCE"));
    expect(text.indexOf("ADDITIONAL EXPERIENCE")).toBeLessThan(text.indexOf("SKILLS"));
    expect(text.indexOf("SKILLS")).toBeLessThan(text.indexOf("Usability testing"));
    expect(text.indexOf("Usability testing")).toBeLessThan(text.indexOf("EDUCATION"));
    expect(text.indexOf("EDUCATION")).toBeLessThan(text.indexOf("Lakeshore University"));
    expect(text).toContain("Master of Science (MS) Human-Computer Interaction");
    expect(text).toContain("March 2022 - January 2025");
  });

  it("leaves out empty sections", async () => {
    const bytes = await buildResumePdf({
      ...sample,
      additional: [],
      skills: [],
      education: [],
      summary: "",
    });
    const text = await readPdfText(bytes);

    expect(text).not.toContain("ADDITIONAL EXPERIENCE");
    expect(text).not.toContain("SKILLS");
    expect(text).not.toContain("EDUCATION");
    expect(text).toContain("EXPERIENCE");
  });

  it("names the file from the person and the role", () => {
    expect(resumeFileName("Jordan Alvarez", "Lead Product Designer", "pdf")).toBe("Jordan Alvarez - Lead Product Designer.pdf");
  });
});
