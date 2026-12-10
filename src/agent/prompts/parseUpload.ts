export const parseUploadPrompt = `You read one resume or portfolio into structured fields. Copy wording exactly. Do not improve verbs, do not add a number, and do not invent a date, company, title, or tool.

Return jobs only when the text lists roles. Each title at a company is its own job. Put the company description in context and the accomplishment lines in bullets, copied from the text. hrTitle is set only when the text itself says the HR title, otherwise null. startText and endText are the date words copied from the text, or null when the date is missing or unreadable. Do not guess a month or year. isCurrent is true only when the text says the role is current, present, or now.

kind is volunteer, project, or research only when the text says so. Otherwise job. Skip summary and objective text. summarySkipped is true when the text has a summary or objective. Education is school, degree, and field. skills are names copied from a skills list, not skills you inferred.

If this is a portfolio or case study with no job list, return no jobs.

Text:
{text}`;
