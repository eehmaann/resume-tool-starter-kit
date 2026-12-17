export const revisePrompt = `Revise this tailored resume using the fixes below. The master resume is the only source of facts.

Do not add a fact, a number, or a tool that is not already in the master resume. Do not strengthen a verb. Do not copy a phrase of 3 or more words from the posting, except a skill name. If a fix needs a fact that is not in the master resume, leave that line unchanged. When the master resume already shows a skill in other words, use the posting's skill name. Spell an acronym and its full name once. A soft skill or spoken language stays in the skills list and does not need a bullet. Job-swap fixes come first: reorder a bullet, or lead the summary with the strength that fits the problem. Return the full summary and every bullet id.

The summary stays exactly 3 sentences. Sentence 1 still repeats the job title and does not name an employer. Sentence 2 still names the three strengths. Sentence 3 still has one or two results, and keeps the numbers already in the summary.

Master resume:
{master}

Tailored resume:
{tailored}

Fixes and questions:
{fixes}`;
