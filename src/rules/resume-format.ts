export const resumeHeadings = {
  experience: "EXPERIENCE",
  additional: "ADDITIONAL EXPERIENCE",
  skills: "SKILLS",
  education: "EDUCATION",
} as const;

export type ContactEntry = {
  label: string;
  href?: string;
};

export function contactEntries(input: {
  email: string;
  linkedinUrl: string;
  portfolioUrl: string;
  location: string;
}): ContactEntry[] {
  const entries: ContactEntry[] = [];
  const linkedin = input.linkedinUrl.trim();
  const email = input.email.trim();
  const portfolio = input.portfolioUrl.trim();
  const location = input.location.trim();

  if (linkedin) {
    entries.push(isWebUrl(linkedin) ? { label: "LinkedIn Profile", href: linkedin } : { label: linkedin });
  }

  if (email) {
    entries.push(email.includes("@") ? { label: email, href: `mailto:${email}` } : { label: email });
  }

  if (portfolio) {
    entries.push(isWebUrl(portfolio) ? { label: "Portfolio", href: portfolio } : { label: portfolio });
  }

  if (location) {
    entries.push({ label: location });
  }

  return entries;
}

function isWebUrl(value: string) {
  return /^https?:\/\//i.test(value);
}
