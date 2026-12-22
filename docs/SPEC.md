# CBI build spec for Cursor

Dec 4, 2026 · @Phoenix Ehmann

## How to use this spec with Cursor

Build the app one phase at a time (Build phases, below), with this spec and a set of Cursor rules files in your project. The spec is for you: what to build and in what order. The rules files are for Cursor: they keep the product rules in front of it on every request.

**Set up the project once**

1.  Create the project (Phase 0 does this) and open the folder in Cursor.

2.  Export this doc as Markdown and save it in the project as `docs/SPEC.md`.

3.  Add the rules files to `.cursor/rules/` (they come with this spec as separate files).

4.  Save screenshots of the mockups to `docs/mockups/`, one per screen, named like the screens (for example `FitCheck.png`). Take them from the [Resume tool screens](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8) canvas.

**The rules files**

| File               | When Cursor reads it              | What it holds                                                                               |
|--------------------|-----------------------------------|---------------------------------------------------------------------------------------------|
| `product.mdc`      | Every request                     | What the app is, its words (master resume, tailored resume, default), the status list, tone |
| `truthfulness.mdc` | Every request                     | Never invent numbers, never upgrade a contribution, ask instead of guessing                 |
| `stack.mdc`        | Every request                     | The stack, folder layout and coding conventions                                             |
| `ui.mdc`           | When editing pages and components | Layout rules from the mockups: buttons left-aligned, 44 px targets, accessibility           |
| `resume-rules.mdc` | When editing the agent code       | Bullet, metric, summary, fit check, ATS and scoring rules                                   |

**Each phase, the same loop**

1.  Start a new Cursor chat (Agent mode) so old context doesn't leak in.

2.  Paste the phase's prompt. Attach `@docs/SPEC.md` and the mockup screenshots it names.

3.  Read the plan Cursor proposes before it writes code. Push back if it adds things the phase doesn't ask for.

4.  Review the changes, run the app, and check each "Done when" item yourself.

5.  Commit to git before the next phase, so you can roll back a bad change.

## Recommended stack

Use Next.js with TypeScript on the front and back end, Supabase for the database, sign-in and file storage, and an AI layer that works with any LLM provider. Each person connects their own provider, model and API key in AI settings, so they choose the model and pay for their own use. Cursor writes this stack well because it is common and well documented.

| Part                          | Choice                                                                                                                                                              | Why                                                                                                                                                                                                          |
|-------------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| App framework                 | Next.js (App Router), TypeScript                                                                                                                                    | Pages and server code in one project; server code keeps API keys off the browser                                                                                                                             |
| Styling                       | Tailwind CSS with a small set of shared components                                                                                                                  | Neutral now; your design system replaces the tokens later without rewriting pages                                                                                                                            |
| Database                      | Supabase Postgres                                                                                                                                                   | Relational data (resumes, jobs, bullets) with row-level security, so each person only sees their own data                                                                                                    |
| Sign-in                       | Supabase Auth                                                                                                                                                       | Email and password now; Google or LinkedIn sign-in can be added later without a rebuild                                                                                                                      |
| File storage                  | Supabase Storage                                                                                                                                                    | Uploaded resumes, portfolios and exported files                                                                                                                                                              |
| AI                            | Vercel AI SDK (the `ai` package) and its provider packages, called only from the server                                                                             | One interface for Anthropic, OpenAI, Google, Mistral and others, plus local or self-hosted models through an OpenAI-compatible address. Structured answers checked with Zod work the same way on all of them |
| Stored API keys               | Encrypted at rest with Supabase Vault, decrypted only on the server                                                                                                 | A saved key never goes back to the browser                                                                                                                                                                   |
| Web search (company research) | The provider's own search tool when it has one; otherwise a search API key the person adds (for example Tavily or Brave); otherwise research is skipped with a note | Not every model can search the web                                                                                                                                                                           |
| Reading job links             | Server-side fetch plus Mozilla Readability                                                                                                                          | Pulls the posting text from a page and reports what it could and couldn't read                                                                                                                               |
| Reading uploads               | A PDF text library and Mammoth for Word files                                                                                                                       | Text out of PDF and Word; wording kept exactly                                                                                                                                                               |
| Word export                   | The `docx` npm package                                                                                                                                              | Builds the resume layout with alignment and tab stops, no tables                                                                                                                                             |
| PDF export                    | The `pdf-lib` npm package                                                                                                                                           | Builds a text PDF in the same order as Word, no tables                                                                                                                                                       |
| Data checks                   | Zod                                                                                                                                                                 | Checks every AI answer against a schema before it's saved                                                                                                                                                    |
| Tests                         | Vitest                                                                                                                                                              | The rule checks are plain functions with clear right answers, so they're easy to test                                                                                                                        |
| Hosting                       | Vercel                                                                                                                                                              | Made for Next.js; preview links for every change                                                                                                                                                             |

PDF export is a text PDF in the same order as Word. Job context sits under the company name, before the bullets, in smaller muted type.

**Rules in code, judgment in the model.** Anything with a clear right answer is plain TypeScript, not a prompt: impossible percentages, round-number detection, accomplishment counts, the 10-year window, bullet limits per job, number style, fit tiers and score totals. The person's chosen model handles what needs judgment: matching accomplishment types, spotting unclear terms, sorting a posting into skills and themes, and writing. This keeps the strict rules strict and makes them testable.

## Data model

One person owns everything they make, and every table carries `user_id` with a row-level security rule limiting it to its owner. A tailored resume stores its own copy of the bullets it uses, so later edits to the master resume never change a resume already made.

**Master resume**

| Table            | Key fields                                                                                                               | Notes                                                                                                                                   |
|------------------|--------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------|
| `profiles`       | full_name, email, linkedin_url, location, portfolio_url                                                                  | Contact details for the top of every resume; city and state only                                                                        |
| `master_resumes` | name, is_default                                                                                                         | Exactly one default per person. Optional target: target_name, target_level, target_profile, target_posting_ids. Never shown on a resume |
| `jobs`           | master_id, company, title, start_date, end_date, is_current, kind, company_context, is_confidential, has_external_client | `kind`: job, volunteer, project, research. Each title at a company is its own row, grouped by company in the UI                         |
| `education`      | master_id, school, degree, field, certifications                                                                         | No dates shown on resumes                                                                                                               |
| `bullets`        | job_id or education_id, text, is_honor, status, accomplishment_types, check_result, decisions, version, source           | `status`: ready, review, kept as is. `decisions` holds answers like "estimate" so they aren't asked again; a new version clears them    |
| `skills`         | master_id, name, state                                                                                                   | `state`: shown, listed not yet shown                                                                                                    |
| `skill_evidence` | skill_id, bullet_id or upload_id, note                                                                                   | "Usability testing: Brightline Health (case study 2)"                                                                                   |
| `inferred_items` | master_id, kind, content, evidence, upload_id                                                                            | Inferred skills and draft bullets waiting to be added                                                                                   |
| `uploads`        | master_id, file_path, kind, parse_status, parsed                                                                         | `kind`: resume, artifact. `parsed` holds the review data until the person saves                                                         |

**Jobs applied to and tailored resumes**

| Table              | Key fields                                                                                                                     | Notes                                                                                             |
|--------------------|--------------------------------------------------------------------------------------------------------------------------------|---------------------------------------------------------------------------------------------------|
| `job_profiles`     | source_url, source_text, read_status, company, title, req_number, skills, themes, seniority, likely_problems, company_research | `read_status`: full, partial, unreadable, wrong page. Research facts each carry a source, and a date when one is known |
| `fit_checks`       | job_profile_id, master_id, tier, must_haves_missing, must_haves_covered_pct, level_note, field_note, reason                    | `reason`: the answer to "what's drawing you to this role" on a weaker fit                         |
| `tailored_resumes` | master_id, job_profile_id, name, status, summary, strengths, content, score, ats_pct, remaining, provider, model, created_at   | `content` is the resume's own copy of jobs, company context, adapted bullets, skills and education. Later master edits do not rewrite a tailored resume that already has its own context |
| `tailoring_runs`   | tailored_resume_id, stage, round, area_scores, state, provider, model                                                          | Feeds the Tailoring in progress screen                                                            |

**Conversations and settings**

| Table           | Key fields                                                                                                        | Notes                                                                            |
|-----------------|-------------------------------------------------------------------------------------------------------------------|----------------------------------------------------------------------------------|
| `ai_settings`   | provider, model, base_url, api_key_secret_id, evaluator_model, search_provider, search_key_secret_id, verified_at | One row per person. Keys live in Supabase Vault; this table holds only their ids |
| `conversations` | topic, target_id, messages                                                                                        | `topic`: talk it through, brainstorm a job, form a plan, choose strengths        |
| `plans`         | gap, items                                                                                                        | Each item: where, what you'll make, by when, done when                           |
| `banned_terms`  | list, term, replacement                                                                                           | `list`: summary or bullets. Built-in terms ship as seed rows with no owner       |

Status is one fixed list, stored as a Postgres enum: Not applied yet, Applied, Interviewing, Offer, Rejected, Withdrawn, No response. Recurring gaps aren't stored: they're counted from the must-haves missing across fit checks.

## Agent design

The agent is a set of separate steps, each a server function with one job, typed input and typed output. No step can write to the master resume without the person saying yes. The full rules live in [Resume Bullet Quality Rules](https://claude.ai/artifact/2FKQfVQvgpEBete6MJMraP); the `resume-rules.mdc` file carries them into Cursor.

![Tailoring flow: 10 steps, 1 loop](media/tailoring-flow.png)

tailoring flow · 10 steps, 1 loop

The evaluator sends fixes back to the writer for up to 3 rounds; the person always reviews before the resume is final.

**The steps**

| Step                                   | Code or model                                                                            | In                                               | Out                                                                     |
|----------------------------------------|------------------------------------------------------------------------------------------|--------------------------------------------------|-------------------------------------------------------------------------|
| Check a bullet                         | Both: code for counts and numbers, model for accomplishment type, duty and unclear terms | Bullet, job title and level, past decisions      | One message listing every issue, each labeled pass, warning or rejected |
| Parse an upload                        | Model, then code to validate                                                             | File text                                        | Jobs, bullets, education, honors, skills, flagged dates, for review     |
| Keep a portfolio                       | Code                                                                                     | Portfolio or case study text                     | Stored text only. A fit check may draft a bullet; the person adds it    |
| Talk it through                        | Model, conversational                                                                    | Bullet, its issues, the conversation             | Questions, then draft versions the person can pick                      |
| Brainstorm a job                       | Model, conversational                                                                    | Job, its bullets, the conversation               | Questions, then draft bullets the person can add                        |
| Read a job link                        | Code                                                                                     | URL                                              | Posting text and a read status                                          |
| Analyze the posting                    | Model, then code for weights                                                             | Posting text                                     | Job profile: skills, themes, level, likely problems                     |
| Research the company                   | Model with web search                                                                    | Company name and posting clues                   | Facts with a source, a date when known, or a question when two companies match |
| Fit check                              | Code for the tier, model for theme matches                                               | Job profile, master resume                       | Tier, missing must-haves, level and field notes                         |
| Pick bullets                           | Code for limits and scores, model for relevance                                          | Job profile, master resume                       | Chosen bullets per job, with the reason for each                        |
| Choose strengths and write the summary | Model                                                                                    | Patterns and strong bullets                      | 3 strengths with their evidence, a 3-sentence summary                   |
| Adapt bullets                          | Model, then the bullet check again                                                       | Chosen bullets, job profile                      | Light edits, never new facts                                            |
| Whole-resume check and ATS match       | Code                                                                                     | Tailored resume, job profile                     | Grouped issues, ATS % for must-haves                                    |
| Evaluate                               | Model, a separate call                                                                   | Master resume, job profile, tailored resume only | Truthfulness findings, 5 area scores with fixes                         |

**Truthfulness guardrails**

- Every model answer is checked with a Zod schema before it's used. A malformed answer is retried once, then shown as an error.

- After any writing step, code compares every number in the output with the master resume. A number that isn't there exactly (tilde included) is removed and logged.

- The evaluator never sees the writer's reasoning, only the three documents, so it can't be talked into a claim.

- Prompts give the model the master resume as the only source of facts and tell it to ask a question instead of filling a gap.

- Verb upgrades ("helped" to "led") are caught by a list of verb strengths in code, as well as by the evaluator.

- Anything new the person mentions in a conversation goes through the bullet check and their yes before it reaches the master resume.

**Prompts**

Keep each prompt in its own file under `src/agent/prompts/`, with the rules it needs pasted from the rules doc, so prompts are easy to review and change without touching code. No prompt relies on one provider's features, so any capable model can run it.

**Bring your own model**

The app has no model of its own. Each person picks a provider and model and adds their own API key in AI settings, and every agent step runs on what they chose.

- **Settings per person:** provider, model, API key, an optional base address (for OpenAI-compatible and local models), an optional evaluator model (defaults to the same model), and an optional search provider and key.

- **One way in:** `src/agent/model.ts` exports `getModel(userId, role)`, where `role` is writer or evaluator. Every agent step calls it; no step imports a provider package directly.

- **Minimum ability:** the model must return structured answers (tool calling or JSON output). Test connection sends a small structured request and checks it against its Zod schema before the settings are saved. A model that fails is refused with a plain message.

- **Before setup:** everything that works by hand still works. AI buttons are disabled with a link to AI settings.

- **Provider errors** (wrong key, no credit, rate limit) show in plain words with what to do. A request is retried at most once.

- **Quality varies by model:** each tailored resume and tailoring run records the provider and model used, shown in small text on the resume page.

- **Company research:** uses the provider's own web search when it has one, otherwise the person's search key, otherwise it's skipped and the fit check says so.

## Screens and routes

Each mockup on the [Resume tool screens](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8) canvas maps to one route or to a state of one. Build for desktop only for now. Mockup names match the screenshot file names in `docs/mockups/`.

| Mockup                                                                                                | Route                                         | Notes                                                                        |
|-------------------------------------------------------------------------------------------------------|-----------------------------------------------|------------------------------------------------------------------------------|
| [Create account](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-CreateAccount)            | `/signup`                                     | Goes to the empty master resume                                              |
| [Sign in](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-SignIn)                          | `/signin`, `/reset-password`                  | Includes the signed-out message                                              |
| [Home](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-Main)                               | `/`                                           | Empty versions in Empty states                                               |
| [Form a plan](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-FormPlan)                    | `/plans/[gap]`                                | Opened from a recurring gap                                                  |
| [Master resume, empty](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-MasterEmpty)        | `/master`                                     | Same page with no jobs                                                       |
| [Master resume](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-MasterEdit)                | `/master`, `/master/[id]`                     | Opens the default; switcher for others; target line, Make it stand out, Gaps |
| [Master resume, load error](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-MasterError)   | state of `/master`                            | Short message and Try again                                                  |
| [Upload review](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-UploadReview)              | `/master/[id]/uploads/[uploadId]`             | Accordions per role with counts                                              |
| [Talk it through](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-TalkItThrough)           | panel on `/master`                            | One bullet at a time                                                         |
| Brainstorm                                                                                            | `/master/brainstorm/[jobId]`                  | One job. Draft bullets wait until the person adds them                       |
| [Bullet check prompts](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-BulletPrompts)      | inline on `/master`                           | Exact or estimate; possible repeat                                           |
| [Tailored resumes](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-TailoredResumes)        | `/resumes`                                    | Table, filters, paging                                                       |
| [Create tailored resume](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-CreateTailored)   | `/resumes/create`                             | Link, paste or upload                                                        |
| [Job description problems](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-JDProblems)     | states of `/resumes/create` and the fit check | Unreadable link, wrong page, which company                                   |
| [Fit check](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-FitCheck)                      | `/resumes/create/[profileId]/fit`             | Good fit shown                                                               |
| [Fit check: other outcomes](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-FitOutcomes)   | states of the fit check                       | Weaker fit, level, different field                                           |
| [Tailoring in progress](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-TailoringProgress) | `/resumes/[id]/progress`                      | Reads `tailoring_runs`                                                       |
| [Tailored resume](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-TailoredResume)          | `/resumes/[id]`                               | View and edit mode, score, Recheck score, downloads                          |
| [Choose strengths](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-ChooseStrengths)        | `/resumes/[id]/strengths`                     | Exactly 3 picked                                                             |
| [Account](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-Account)                         | `/account`                                    | Contact details, password, delete                                            |
| [Confirmations](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-Confirmations)             | dialogs                                       | Discard changes, delete resume, job, master, account                         |
| [Empty states](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-EmptyStates)                | states of `/` and `/resumes`                  | First use and no matches                                                     |

[AI settings](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-AISettings) lives at `/account/ai`, linked from the AI section on Account. It holds provider, model, API key, an optional base address, the model for checking and a search service. Save turns on only after Test connection passes.

[Set a target](https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8#artboard-MasterTarget) lives at `/master/[id]/target`, opened from the master resume's target line or the empty master resume. It takes 2–3 example job descriptions, or a typed role, and shows the combined target before saving.

**Rules every screen follows**

- Important buttons sit on the left, never right-aligned. Buttons say Create, not New.

- Click targets are at least 44 px; icon buttons have a text label for screen readers.

- One shared nav: Home, Master resume, Tailored resumes, and Account on the right.

- Changing a status anywhere updates every count on every page.

- In dialogs the safe choice comes first and has focus; delete buttons are red.

## Build phases

There are 10 phases, each ending with something you can click through. The AI comes in at Phase 3, once the master resume works by hand, so every agent step has real screens and data to land in. Paste each prompt into a new Cursor chat with `@docs/SPEC.md` attached.

### Phase 0: Project setup

    Set up a Next.js App Router project with TypeScript and Tailwind CSS, connected to Supabase. Read @docs/SPEC.md (Recommended stack) and follow .cursor/rules. Create the folder layout from stack.mdc, a .env.example with the Supabase keys (no AI keys: each person adds their own in the app), and a shared page shell with the nav from the mockups (Home, Master resume, Tailored resumes, Account on the right). Add Vitest. Don't build any features yet. Show me the plan before writing code.

- [ ] The app runs locally and shows the shell with the nav on every page

- [ ] `npm test` runs (with no tests yet)

- [ ] No keys are committed; `.env.local` is in `.gitignore`

### Phase 1: Accounts

    Build sign-up, sign-in, reset password and the Account page with Supabase Auth, matching the Create account, Sign in and Account mockups. Create the profiles table with row-level security so people only see their own row. Include the Delete account confirmation from the Confirmations mockup. Write the SQL as a Supabase migration. Then build AI settings at /account/ai, following Bring your own model in @docs/SPEC.md: provider, model, API key, optional base address, evaluator model and search key, and Test connection. Store keys in Supabase Vault and never send them back to the browser. Use the Vercel AI SDK and create src/agent/model.ts with getModel(userId, role).

- [ ] A new person can sign up, sign out, sign in and reset their password

- [ ] Contact details save and show on the Account page

- [ ] A second test account can't read the first one's data

- [ ] Deleting the account removes all of its data

<!-- -->

- [ ] Test connection passes with at least two different providers and refuses a model without structured output

- [ ] A saved key never appears in the browser, the page source or the logs

### Phase 2: Master resume by hand (no AI)

    Build the master resume page from the Master resume, Master resume empty and load error mockups, using the master resume tables in @docs/SPEC.md (Data model). People can add, edit, reorder and remove jobs, bullets, education and skills; create, rename, duplicate and delete master resumes; and set a default. Add the Remove job and Delete master resume dialogs from the Confirmations mockup. No AI in this phase: leave the Check, Talk it through and Brainstorm buttons visible but disabled.

- [ ] A full master resume can be entered by hand and survives a reload

- [ ] Only one master resume is the default at a time; the default can't be deleted

- [ ] Empty and error states match the mockups

### Phase 3: Bullet check

    Build the bullet check from resume-rules.mdc (Stage 1 and Stage 2). Put every rule with a clear right answer in src/rules/ as plain functions with Vitest tests: impossible values, round-number detection, accomplishment counts, contradictions, scope versus result numbers. Use the person's model, through getModel, only for accomplishment types, implied duty and unclear terms, with a Zod schema for its answer. Show results as one message per bullet, like the Bullet check prompts mockup. Then build Talk it through from its mockup. Decisions carry over until the bullet is edited.

- [ ] Tests cover every Stage 2 example in the rules doc and pass

- [ ] "Saved \$80K annually" asks what you did; "Reduced costs by 150%" is rejected

- [ ] An answered exact-or-estimate question isn't asked again until the bullet changes

- [ ] Talk it through never offers a version with a number the person didn't give

### Phase 4: Uploads

    Build Upload document for resumes and portfolios, and the Upload review screen with accordions per role showing counts like "5 bullets · 2 to review". Keep wording exactly, flag unclear dates instead of guessing, and put inferred skills and draft bullets in the Inferred section. Nothing is saved to the master resume until the person clicks Save. Possible repeats ask Same or Different, as in the Bullet check prompts mockup.

- [ ] The Jordan Alvarez sample resume parses into the right jobs and bullets, word for word

- [ ] Cancel throws the upload away; Save adds it, merging jobs with the same company and title

- [ ] Inferred skills each show their evidence

### Phase 5: Job descriptions

    Build Create tailored resume step 1 from its mockup: link, paste text or upload, master resume choice, optional req # and name. Read links on the server and report full, partial, unreadable or wrong page, using the Job description problems mockup. Then analyze the posting into a job profile (skills, themes, weights, level, likely problems) and research the company with sources, following resume-rules.mdc. Save it to job_profiles. Then build Set a target from its mockup: 2–3 example job descriptions combined into one target profile per master resume, plus the Gaps section on the master resume (likely gaps from the target, recurring gaps from its fit checks), following Target roles and Gaps on the master resume in the rules.

- [ ] A partly read posting is never analyzed until the person confirms

- [ ] Every company fact shows a source and a date

- [ ] Two companies with the same name ask the person to choose

### Phase 6: Fit check

    Build the fit check from the Fit check and Fit check other outcomes mockups. The tier is computed in code from the count and percentage of must-haves covered, taking the lower result. Include the level and different-field notes, Add experience, Tailor anyway, and creating a second master resume from transferable bullets.

- [ ] Tier tests pass at every boundary (2 vs 3 missing, 79% vs 80%, 59% vs 60%)

- [ ] A role two levels up keeps its tier and shows the question

### Phase 7: Tailoring

    Build tailoring from resume-rules.mdc: pick and order bullets (60% relevance, 40% strength, limits per job, 10-year window), choose 3 strengths and write the summary, adapt bullets lightly, run the whole-resume check and ATS match, then the separate evaluator for up to 3 rounds. Record each stage in tailoring_runs and show it on the Tailoring in progress screen. Build Choose strengths from its mockup.

- [ ] Every number in a tailored resume exists in the master resume exactly

- [ ] A job that ended more than 10 years ago never appears

- [ ] The loop stops at 3 rounds, or sooner when nothing improves

- [ ] The master resume is unchanged after tailoring

### Phase 8: Resumes and Home

    Build the Tailored resumes table, the single Tailored resume page with edit mode, Save and Cancel (with the Discard changes dialog), status, score and what remains, and Home with totals, recent activity, Where they stand and Recurring gaps. Then build Form a plan, and Make it stand out on the master resume from the Learning from tailoring rules: suggestions ranked by how many tailored resumes they affect, never applied without the person's yes. Include the Empty states mockup.

- [ ] Changing a status on any page updates every count

- [ ] Editing a tailored resume re-runs the truthfulness and whole-resume checks

- [ ] Recurring gaps count must-haves only

### Phase 9: Export

    Build Download as Word with the docx package, matching the Jordan Alvarez sample: alignment, tab stops and paragraph borders, no tables. Build Download PDF as a text PDF with pdf-lib, in the same order as Word, no tables. Tailored jobs include company context under the company name, before the bullets, less emphasized than the bullets.

- [ ] The Word file opens cleanly in Word and Google Docs

- [ ] An ATS text extract of the Word and PDF files reads in the right order

## Open decisions

None of these blocks Phase 0. Each is needed by the phase named, so settle it before you start that phase.

| Decision                                                                    | Needed by                  | Current assumption                                                                       |
|-----------------------------------------------------------------------------|----------------------------|------------------------------------------------------------------------------------------|
| App name                                                                    | Phase 0 (can change later) | CBI                                                                                      |
| Sign-in method: email and password, Google, LinkedIn, or a mix              | Phase 1                    | Email and password                                                                       |
| Tailored resumes keep their own copy when a job or master resume is deleted | Phase 2                    | Yes                                                                                      |
| The default master resume can't be deleted until another is set as default  | Phase 2                    | Yes                                                                                      |
| Deleting a tailored resume lowers the totals on Home                        | Phase 8                    | Yes                                                                                      |
| What job tracking includes beyond status (dates applied, notes)             | Phase 8                    | Status and date created only                                                             |
| ATS-readable PDF format                                                     | Phase 9                    | Text PDF with pdf-lib, same order as Word, no tables                                     |
| Which providers to test and list first in AI settings                       | Phase 1                    | Any provider the Vercel AI SDK supports with structured output; tested with at least two |
| Phone layouts                                                               | After Phase 9              | Desktop only                                                                             |
