# QA checklist

Run on 16 December 2026.

**How to read this.** Tests ran on a local copy: the real app, the real database rules on PostgreSQL 16 and the real file service code. Supabase's sign-in, data API and storage were replaced by a small local stand-in, because the real ones cannot run there. PASS therefore means "passes locally" unless the row says live.

**Totals:** 54 backend tests passed. 16 browser tests passed, counting desktop (1200 px) and phone (375 px) runs separately; the session renewal test passed in a separate run.

## Requirements

| Area | Requirements | Result | Evidence |
| --- | --- | --- | --- |
| Registration, duplicates, sign-in, sign-out | FR-1 to FR-4 | PASS | `rules.test`, "registration and sign-in rules" |
| Application form, draft, submission checks | FR-5 to FR-7 | PASS | "Career Center application" |
| Progress, notes, revision and resubmission | FR-8, FR-9, FR-17 | PASS | "Career Center application" |
| Staff list, search, filter, counts | FR-10 to FR-12 | PASS | `rules.test`, "Career Center application" |
| Flags, Save Update, history, assignment | FR-13 to FR-16 | PASS | `rules.test`: all 6 allowed changes work, all others refused |
| Help and Staff Dashboard | FR-18 | PASS | browser tests |
| My Profile | FR-19, FR-20 | PASS | "profile, CVs and career plan" |
| My CVs, main CV, copy on use, limit of 5 | FR-21 to FR-23 | PASS | `rules.test`, browser tests |
| Personal Tracking | FR-24 to FR-26 | PASS | "saved job to personal application" |
| Saved Jobs | FR-27, FR-28 | PASS | same |
| Career Plan and progress | FR-29, FR-30 | PASS | "profile, CVs and career plan" |
| Staff cannot see private career data | FR-31 | PASS | `permissions.test` |
| My Dashboard | FR-32 | PASS | "My Dashboard summarises real data" |

## Roles and staff accounts (17 December 2026)

All 61 backend tests and 20 browser tests passed locally; 4 browser tests were skipped (three run on one screen size only or need a special setting, and the session renewal test was not run this time).

| Check | Result | Evidence |
| --- | --- | --- |
| Staff account made by a maintainer signs in, with the same ID as in Supabase Authentication | PASS | `staff-accounts.test` |
| Accounts from Sign Up, unconfirmed emails, duplicates and repeat runs are refused | PASS; the first two also live | `staff-accounts.test`; live database probe, undone |
| One Login page; Users and staff reach their own dashboard and not the other's | PASS | `roles.spec` |
| Staff actions refused for Users and visitors; User actions refused for staff | PASS; the database rules also live | `roles.spec`; live database probe, undone |
| Staff see submitted applications, not drafts, personal records, saved jobs, plans, profiles or CVs | PASS, also live | `permissions.test`; live database probe, undone |
| Staff sign-in on the public address | NOT TESTED | No staff account exists yet |

## Quality and security

| Check | Result | Evidence |
| --- | --- | --- |
| Every table tried by owner, another User, staff and a visitor | PASS | `permissions.test`; two rules were broken on purpose and the tests caught both |
| Nobody can change a role, at sign-up or later | PASS, also live | `permissions.test`; live database probe |
| Files: 5 MB accepted, larger refused, fake PDF refused, other people's files refused | PASS | `rules.test`, `permissions.test` |
| Opening links limited to 60 seconds | PASS | `rules.test` checks the link's expiry time |
| Requests from other sites, bad input and script links refused | PASS | "the API refuses other sites" |
| Expired session renews by itself | PASS | `session.spec` |
| No sideways scrolling from 360 to 1440 px, with very long text | PASS | "every screen fits", User screens |
| Accessibility, automated WCAG 2.1 A and AA rules | PASS | `quality.spec`; a person has not checked with a screen reader |
| Staff list with 200 applications under 3 seconds | PASS | 0.7 seconds locally |
| Known vulnerabilities in production packages | PASS | `npm audit`: 0 |
| Comparison with Figma, desktop and mobile | PASS | reviewed side by side; differences below |

## Live Supabase project

| Check | Result |
| --- | --- |
| Tables, functions, rules and permissions match the tested copy | PASS, compared by checksum |
| Full Career Center workflow at database level, as User, staff, stranger and visitor | PASS, then undone |
| Bucket is private | PASS |
| Real sign-up and sign-in | NOT TESTED |
| Real upload, PDF check and opening through the live file service | NOT TESTED |
| Email confirmation off, password minimum 8 | FAIL on 17 December 2026: confirmation is still on; the minimum length in Supabase is not checked. Must be set by hand |
| Public address, signed out (17 December 2026): pages load, private pages go to Login, wrong password, short password, other-site and signed-out requests refused, security headers present | PASS, live |
| App on its public Vercel address, signed in | NOT TESTED; waits for email confirmation to be turned off |
| Safari, Firefox and a physical phone | NOT TESTED |

## Found and fixed during testing

1. My Dashboard ran past the right edge on phones with long text.
2. Very long words without spaces widened several pages.

## Intended differences from Figma

- Approved label changes, Reports removed, Saved Jobs, Career Plan and Dashboard added to the top bar.
- Overlapping fields on Login, Sign Up and Application Detail are now laid out without overlap.
- Apply has a choice of tracking method. Cards have a tracking label.
- Application Detail also shows motivation, company and assignee. History has one entry per line.
- Mobile shows every desktop field.
