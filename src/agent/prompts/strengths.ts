export const strengthsPrompt = `Find up to 6 strengths for this role from the bullets below. The person will pick 3.

A strength is a pattern across bullets, ideally across more than one job. A single strong bullet can fill a gap when there is no pattern. Each strength must prove the person can do this job (a must-have, a top theme, or a likely problem) and set them apart (a result, a rare combination, or the likely problem). The strengths cover different ground. Never pick a generic quality such as hardworking or communicator.

For each strength, quote the bullets that show it. The quote must be copied exactly from that bullet. List only skills that appear in the skills list. Also list role needs the resume does not show, as missing names, and group the person's skills into 3 to 5 categories that fit this role. Use only skill names from the list. Do not add a skill, a number, or a fact.

Bullets:
{bullets}

Skills:
{skills}

Role:
{role}`;
