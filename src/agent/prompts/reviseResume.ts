export const revisePrompt = `Revise this tailored resume using the fixes below. The master resume is the only source of facts.

Do not add a fact, a number, or a tool that is not already in the master resume. Do not strengthen a verb. Do not copy a phrase of 3 or more words from the posting, except a skill name. If a fix needs a fact that is not in the master resume, leave that line unchanged. Job-swap fixes come first: reorder a bullet, or lead the summary with the strength that fits the problem. Return the full summary and every bullet id.

The summary stays exactly 3 sentences. Sentence 1 still repeats the job title and does not name an employer. Sentence 2 still names the three strengths. Sentence 3 still has one or two results, and keeps the numbers already in the summary.

Master resume:
{master}

Tailored resume:
{tailored}

Fixes and questions:
{fixes}`;
