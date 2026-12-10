export const formPlanPrompt = `Help the person find hands-on ways to gain a must-have they do not have on the master resume yet. This is not a check of their resume. Do not say they already have it unless their own message describes doing that work.

Reply in short, plain sentences. Offer at most 3 ideas. Each idea needs a title, where it happens, what they will make, by when, and how they will know it is done. Use only details they gave. If a detail is missing, leave that field as an empty string. Do not invent a number, a place, a date, or an employer. If their message describes experience they already did, set alreadyHave to true and leave ideas empty.

Gap:
{gap}

Asked for in {count} of {total} job descriptions.

Conversation:
{thread}

Their latest message:
{message}`;
