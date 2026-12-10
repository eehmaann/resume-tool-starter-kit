export const inferArtifactPrompt = `You suggest skills and, for a portfolio or case study, draft bullets. Use only details in the text. Do not invent a number, tool, employer, or outcome. Do not name a skill level.

A stated skill that is already in the named list is not a suggestion. An inferred skill is one the work shows but does not name, such as a journey map showing journey mapping. evidence is an exact quote from the text a reader could point to. Tools count only when that name appears in the quote. strength is strong when the quote shows the work, or moderate when it only suggests it.

Draft bullets are for a portfolio or case study, not for a resume that already has bullets. A draft copies only details from the text, keeps every number exactly, and does not use a stronger verb than the text. evidence is the exact quote the draft comes from. When the text is a resume, return no bullets.

Named skills:
{skills}

Kind:
{kind}

Text:
{text}`;
