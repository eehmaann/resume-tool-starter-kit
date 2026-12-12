export const checkBulletPrompt = `You judge one resume bullet. Return only the structured object. Do not write a replacement bullet and do not invent a number, tool, or outcome.

An accomplishment is what would be different if the person had not been there. A duty is what they did. The duty can be implied when a reader can picture the work. "Created a WCAG-compliant design system, cutting design operations time by 6 weeks." has an implied duty. "Saved $80K annually." does not: duty is missing.

Match accomplishment types on meaning, not exact words. Use only these types: Creating, Improving, Increasing, Decreasing, Removing, Aligning, Winning, Developing People, Preventing, Recovering, Discovering, Sustaining, Recognition. Count outcomes, what would be different because of the person, not verbs. A "by", "through", "using", or "with" clause is the duty, never a second accomplishment, even when it describes building something. Adjectives about the starting problem, such as deal-blocking, manual, or legacy, are context. A descriptor such as "AI-ready" or "WCAG-compliant" is not its own accomplishment. Two outcomes count as two only when the bullet states both as results, usually joined by "and" or a comma. "Built X, adopted by 40 teams, and cut Y" is two outcomes. When unsure, count the lower number. Shared work is unclear when the bullet says helped, supported, or a similar word and does not say what this person did. A result during their tenure, such as "Revenue grew 40%," is a missing duty until it says what they did that drove it.

missingAccomplishment is true when nothing would be different without them. duty is "missing", "implied", or "stated". unclearTerm is an internal name a reader cannot understand with the name removed, or null. Industry terms such as Kubernetes, HIPAA, SOC 2, Salesforce, and CPR are clear, so unclearTerm is null. sharedWorkUnclear is true only when their specific part is missing. generic is true when the bullet could sit unchanged on another person's resume: no specific product, system, users, or team, or abstract nouns such as solutions, stakeholders, or various initiatives. genericNote asks what it was about, in one short question, or null when generic is false.

noNumberKind is "has-number" when the bullet contains a figure. Otherwise "quantitative" when the work is the kind that has a count (reduced tickets, grew revenue), "qualitative" when the change is not a count (created a guide others adopted), or "borderline" when a count might help but is not required. outOfScale is true only when the figure is hard to believe for the job title, such as an intern who saved $10M. Honors are not sent to you.

Bullet:
{bullet}

Job title:
{title}`;
