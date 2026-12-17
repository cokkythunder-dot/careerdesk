# CareerDesk

A career management system for university students, fresh graduates and job seekers.
Users keep a profile and CVs, save jobs, track applications and plan their career.
Career Center staff review the applications that Users send to them.

Built with Next.js, TypeScript, Tailwind CSS and Supabase (database, sign-in, private files).

## Put it online

You need a Supabase account and a Vercel account. No secret key is ever copied out of Supabase.

1. **Database.** In Supabase, open the project, then SQL Editor. Run the files in `supabase/migrations` in order. *(Already done in the team's `careerdesk` project, reference `baqddvpcxilskcrrjvgk`.)*
2. **File service.** Run `npx supabase functions deploy files --project-ref YOUR-REF`. *(Already done in the team's project.)*
3. **Sign-in settings.** In Supabase, go to Authentication and open the Email sign-in settings. Turn "Confirm email" **off** and set the minimum password length to **8**.
4. **Code.** Put this folder in a private GitHub repository. *(Not needed if you deploy with the Vercel CLI, below.)*
5. **Vercel.** Choose Add New > Project, import the repository and add the two settings from `.env.example`. Both values are in Supabase under Project Settings > API Keys; use the *publishable* key. Choose the Singapore region for functions. Deploy.
6. **Address.** In Supabase, under Authentication > URL Configuration, set Site URL to the Vercel address.

The team's site is https://careerdesk-six.vercel.app. It was deployed with the Vercel CLI, without GitHub. To publish a new version, run `npx vercel login` once, then `npx vercel deploy --prod` in this folder.

Change the settings in Vercel, then redeploy, whenever the Supabase address or key changes.

## Staff accounts

There is no admin screen. Only people with access to the Supabase project can create staff. Do not use the Sign Up page for staff.

1. In Supabase, open Authentication > Users and choose Add user > Create new user.
2. Enter the staff member's email and a strong temporary password. Keep "Auto Confirm User" on.
3. Before anyone signs in to the account, run this in the SQL Editor with the real email and name:

```sql
select private.provision_staff('person@example.com', 'Full Name');
```

4. Give the password to the person in private. They sign in on the normal Login page and arrive at the Staff Dashboard.

The function refuses accounts that have already signed in, so a User can never become staff by mistake. If Supabase says the email already exists, somebody registered it: use another email. The older `private.make_staff` skips these checks; it is only for tests and demo data.

To remove staff access, set a ban on the account in Authentication > Users. Deleting is refused once the person has reviewed applications, because the history refers to them.

## Reset a forgotten password

There is no email service yet, so the project team sets a new one in the SQL Editor. Tell the person in private and do not save the query.

```sql
update auth.users set encrypted_password = extensions.crypt('NEW-PASSWORD', extensions.gen_salt('bf'))
where email = 'person@example.com';
```

## Demo data

Creates two staff accounts and five Users, all invented. The step between the two commands is printed for you.

```bash
APP_URL=https://your-app.vercel.app DEMO_PASSWORD='choose-one' node scripts/demo-data.mjs accounts
APP_URL=https://your-app.vercel.app DEMO_PASSWORD='choose-one' node scripts/demo-data.mjs data
```

Sign in as `user.b@demo.careerdesk.example` or `staff1@demo.careerdesk.example`. Remove these accounts before real people use the app.

## Run it on your computer

Against the real project: copy `.env.example` to `.env.local`, fill in both values, then `npm install` and `npm run dev`.

Fully offline, for tests (needs Node 20 or newer, PostgreSQL 16, Linux or macOS):

```bash
npm install
npm run local:db          # throwaway database with the real migrations
npm run local:services    # local stand-in for Supabase sign-in, data API and storage; keep it running
printf 'SUPABASE_URL=http://127.0.0.1:54321\nSUPABASE_PUBLISHABLE_KEY=local-anon-key\n' > .env.local
npm run test:backend
npm run build && npx playwright install chromium && npm run test:e2e
```

## Where things are

| Folder | Contents |
| --- | --- |
| `supabase/migrations` | Tables, business rules and permissions |
| `supabase/functions/files` | File service: upload links, PDF checks, 60-second opening links |
| `src/app` | Pages and API routes |
| `src/components` | Screens and shared interface parts |
| `src/lib/actions.ts` | Every change a person can make, with input checks |
| `tests` | Backend and browser tests |
| `local` | Local test services. Never deployed |
| `docs` | Documentation, QA checklist, project context, demo script |
