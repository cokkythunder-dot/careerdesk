# Project context

Read this first when continuing the project. Last updated: 17 December 2026.

**Product:** career management system for students, graduates and job seekers. Not a recruitment system or job portal; companies have no accounts.
**Approved plan:** the "CareerDesk: Final Stage 1 Analysis and Plan" document.

## Status

| Stage | Status |
| --- | --- |
| 1 Planning | Done |
| 2 Database and backend | Done and live in Supabase project `careerdesk` (`baqddvpcxilskcrrjvgk`, Singapore, free plan) |
| 3 Frontend | Done |
| 4 Integration | Done against the local test services; not yet run against the live project |
| 5 Quality assurance | Done locally, see `QA_CHECKLIST.md`; live checks open |
| 6 Deployment | Deployed at https://careerdesk-six.vercel.app (Vercel project `careerdesk`, team `cokkythunder-dots-projects`). Live sign-up, files and staff workflows are not tested yet |

## Live checks on 17 December 2026

- Migrations 0001 to 0003 are applied. All 33 of their database functions match the files in `supabase/migrations` by checksum. Row-level security is on for all ten tables, and the `career-files` bucket is private.
- Migration `0004_staff_accounts.sql` is applied. `private.provision_staff` creates staff safely; see README, Staff accounts.
- After sign-in, Users go to `/dashboard` and staff to `/staff/dashboard`.
- The `files` Edge Function is active.
- "Confirm email" is still on, so a new account cannot sign in until its email is confirmed.
- `vercel.json` sets the Singapore region for functions; the live site answers from `sin1`.
- The Claude-Vercel connector got 403 when creating the project, although the account owns the team. The Vercel CLI, signed in as the owner, worked. Deploy again with `npx vercel deploy --prod`. There is no Git connection, so nothing deploys by itself.

## Next steps

1. Supabase: turn off "Confirm email", set the minimum password length to 8.
2. Supabase: set Site URL to https://careerdesk-six.vercel.app.
3. Create the first staff account (README, Staff accounts) and sign in on the public address.
4. Create demo data, then run the NOT TESTED rows of the QA checklist on the public address.

## Decisions to keep

- Say "User", never "Student", for the main role. The staff button says "Save Update".
- Module order: My Profile, My CVs, Personal Tracking, Saved Jobs, Career Plan, then My Dashboard.
- Business rules live in the database (`0002_rules.sql`). Change a rule there in a new migration, not only in the app.
- File checks run in the `files` Edge Function so the secret key stays in Supabase.
- Colours and sizes in `src/app/globals.css` were measured from Figma.
