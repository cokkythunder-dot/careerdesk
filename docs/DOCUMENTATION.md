# CareerDesk documentation

## What each role can do

**User** (student, graduate or job seeker): create an account; keep a profile and up to 5 CVs; save jobs; apply through the Career Center or track a personal application; replace flagged documents; set goals and tasks; see a summary on My Dashboard.

**Career Center Staff**: see submitted Career Center applications; search and filter; open documents; flag documents; change the stage with a note. Staff never see personal applications, drafts, profiles, stored CVs, saved jobs or career plans.

## Stages of a Career Center application

| From | To | Who | Condition |
| --- | --- | --- | --- |
| Draft | Submitted | User | All fields and three PDFs present |
| Submitted | Under Review | Staff | None. The first staff member to act becomes the assignee |
| Under Review | Document Revision | Staff | At least one flagged document and a note |
| Document Revision | Under Review | User | Every flagged document replaced |
| Under Review | Accepted | Staff | Note optional |
| Under Review | Rejected | Staff | Note required |

Nothing else is possible. Personal applications use Submitted, Under Review, Accepted and Rejected in any order.

## How it works

1. The browser talks only to the Next.js app, except when it sends a PDF straight to private storage.
2. The app checks input and calls Supabase as the signed-in person.
3. The database decides. Row-level security limits what can be read, and every change to applications, documents and CVs goes through a database function that checks role, ownership and stage.
4. The file service runs inside Supabase. It asks the database for permission, creates one-file upload links, checks size and the PDF signature, and creates opening links that last 60 seconds.

**Change from the Stage 1 plan:** file checks moved from the Next.js server into a Supabase Edge Function. The secret key therefore stays inside Supabase and is not stored in Vercel.

## Security measures

- Row-level security on all ten tables; no direct writes to users, applications, documents, history or CVs.
- Roles cannot be chosen at sign-up or changed in the app.
- Session cookies cannot be read by scripts. Changes are accepted only from the app's own pages.
- Private bucket with no browser access rules; file names are random; failed and unused uploads are removed.
- Security headers limit scripts, framing and connections.

Supabase's security check lists its functions as "Signed-In Users Can Execute SECURITY DEFINER Function". This is intended: those functions are the rule checks. One, `student_number_taken`, is open before sign-in because Sign Up needs it. It answers only yes or no, so it does reveal whether a student ID is registered.

## Known limits

- No email: no verification, notifications or self-service password reset.
- No virus scanning of PDFs.
- No account deletion in the app.
- The staff list is not split into pages; it suits hundreds of applications, not many thousands.
- Dates use the Asia/Jakarta time zone.
- The free Supabase plan pauses after about a week of low activity.

Decide on the first three before real people use the app.
