import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { buildResumeDocx, resumeFileName, type ResumeDocxInput } from "@/lib/resume-docx";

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

describe("Word resume", () => {
  it("uses alignment, a right tab, and paragraph borders, and no tables", async () => {
    const bytes = await buildResumeDocx(sample);
    const files = unzipSync(bytes);
    const document = new TextDecoder().decode(files["word/document.xml"]);
    const numbering = new TextDecoder().decode(files["word/numbering.xml"]);
    const rels = new TextDecoder().decode(files["word/_rels/document.xml.rels"]);
    const text = [...document.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((match) => match[1]).join("\n");

    expect(document).not.toContain("<w:tbl");
    expect(document).toContain('w:val="right"');
    expect(document).toContain('w:pos="10800"');
    expect(document).toContain('w:val="center"');
    expect(document).toContain('w:val="single"');
    expect(document).toContain('w:sz="8"');
    expect(document).toContain('w:space="4"');
    expect(document).toContain('w:w="12240"');
    expect(document).toContain('w:h="15840"');
    expect(document).toContain('w:top="576"');
    expect(document).toContain('w:bottom="864"');
    expect(document).toContain('w:left="684"');
    expect(document).toContain('w:right="471"');
    expect(numbering).toContain("●");
    expect(rels).toContain("mailto:jordan.alvarez@example.com");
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
    const paragraphs = document.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) ?? [];
    for (const heading of ["EXPERIENCE", "ADDITIONAL EXPERIENCE", "SKILLS", "EDUCATION"]) {
      const paragraph = paragraphs.find((item) => item.includes(`>${heading}<`));
      expect(paragraph, heading).toContain('w:val="single"');
      expect(paragraph, heading).toMatch(/<w:sz[^>]*w:val="26"/);
    }
    expect(text).toContain("Master of Science (MS) Human-Computer Interaction");
  });

  it("leaves out empty sections", async () => {
    const bytes = await buildResumeDocx({
      ...sample,
      additional: [],
      skills: [],
      education: [],
      summary: "",
    });
    const document = new TextDecoder().decode(unzipSync(bytes)["word/document.xml"]);

    expect(document).not.toContain("ADDITIONAL EXPERIENCE");
    expect(document).not.toContain("SKILLS");
    expect(document).not.toContain("EDUCATION");
    expect(document).toContain("EXPERIENCE");
    expect(document).not.toContain("<w:tbl");
  });

  it("names the file from the person and the role", () => {
    expect(resumeFileName("Jordan Alvarez", "Lead Product Designer")).toBe("Jordan Alvarez - Lead Product Designer.docx");
    expect(resumeFileName("A/B Tester", 'Role: "Lead"')).toBe("AB Tester - Role Lead.docx");
  });
});
