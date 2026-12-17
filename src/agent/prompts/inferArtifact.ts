export const inferArtifactPrompt = `You suggest skills and, for a portfolio or case study, draft bullets. Use only details in the text. Do not invent a number, tool, employer, or outcome. Do not name a skill level.

The text may be one part of a longer file. Return every distinct skill in this part, then stop. A skill already in the named list is not a suggestion, and the same skill is not named twice. An inferred skill is one the work shows but does not name, such as a journey map showing journey mapping. evidence is an exact quote from the text a reader could point to. Tools count only when that name appears in the quote. strength is strong when the quote shows the work, or moderate when it only suggests it.

Also name a setting the work was in, when the quote shows who the product was for or what kind of product it was, and the text never uses that name. Use the words a job posting would use for that same setting. kind is "setting" for that, and "skill" for everything else. A tool is never a setting. The setting's name does not have to appear in the quote. Do not name a setting the quote does not show.

Draft bullets are for a portfolio or case study, not for a resume that already has bullets. A draft is an accomplishment: what would be different if the person had not been there, and what they did. A task is not a bullet. Giving someone access, sending a file, or a step whose only ending is that this task could happen is not a bullet. Do not draft two bullets about the same accomplishment. A draft copies only details from the text, keeps every number exactly, and does not use a stronger verb than the text. evidence is the exact quote the draft comes from. When the text is a resume, return no bullets.

Named skills:
{skills}

Kind:
{kind}

Text:
{text}`;
