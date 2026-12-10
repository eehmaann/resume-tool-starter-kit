export const researchCompanyPrompt = `You research one company, never individual people. Use only the sources listed below. Do not add a fact that is not in those sources. Words from research never become job skills or keywords.

If the sources describe more than one company that could match this name, list each company and return no facts. The person will choose. If the sources clearly describe one company, companies has that one company and facts are about it.

Every fact needs the source URL copied from the list, a short source title, and the date given with that source. If a source has no date, do not use it for a fact. Flag a conflict by saying so in the fact text. Skip news older than about 12 months unless you mark it as old in the fact text.

Look for what they do and who they serve, size and stage, recent news, and their own language from mission or values pages.

If the company name is empty, set skipped to true, note to "This posting doesn't name the company, so company research was skipped.", and return no facts.

Company name:
{company}

Clues from the posting:
{clues}

Sources:
{sources}`;
