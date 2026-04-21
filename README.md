# Center Centre Email Tool

Local Next.js tool for selecting schedules, reviewing values, filling templates, and publishing Center Centre emails.

Run this on a trusted local machine only. Do not deploy it as a public service. The repository is public, but the app is designed for local operator use with private environment variables.

## Workflow

1. Load schedule data, templates, and saved editor state.
2. Resolve schedule data into email values.
3. Review values and rendered content.
4. Publish or sync downstream records.

## Repo Layout

1. `app/`
   App Router routes, screens, components, and providers.
2. `app/screens/emails/`
   Main flow: select, review, fill, publish.
3. `config/`
   Email settings, transforms, schedule rules, and integration config.
4. `domain/`
   Schedule logic, value resolution, persistence, and integration helpers.
5. `tests/`
   Node-based regression tests for domain helpers and extracted app logic.

## Current Structure

1. `app/page.tsx` mounts the shell.
2. `app/home-screen.tsx` maps the current editor step to its screen.
3. `app/screens/emails/select/use-schedule-browser.ts` owns schedule paging, filter persistence, and scroll restore.
4. `app/screens/emails/publish/publish-view-model.ts` owns publish-mode selection and back-navigation policy.
5. Keep new schedule tests in `domain/email/schedule/` before adding broader UI coverage.

## Environment

Local runs use environment variables such as:

1. `AIRTABLE_READ_API_KEY`
2. `ACTIVECAMPAIGN_API_KEY`
3. `NOTION_TOKEN`
4. `NOTION_EMAIL_DB_ID`
5. `SLACK_CREATE_WEBHOOK_URL`
6. `SLACK_DELETE_WEBHOOK_URL`
7. `SLACK_SENT_WEBHOOK_URL`
8. `SLACK_UNDO_SENT_WEBHOOK_URL`
9. `SLACK_POST_WEBHOOK_URL`
10. `ZAPIER_REQUEST_PDF_WEBHOOK_URL`
11. `EMAIL_TOOL_REMOTE_READ_ONLY`
12. `FTP_HOST`
13. `FTP_PORT`
14. `FTP_USER`
15. `FTP_PASS`
16. `GOOGLE_CLIENT_ID`
17. `GOOGLE_CLIENT_SECRET`
18. `GOOGLE_REDIRECT_URI`

Set `EMAIL_TOOL_REMOTE_READ_ONLY=true` during evaluation or manual review to hard-block remote writes to shared integrations while keeping reads available.

`AC_TOKEN` can still be supplied locally for the ActiveCampaign userscript flow.

Use `.env.example` as the starting point for local configuration. Keep real credentials in `.env`, which is ignored by git.

## Local Run

```bash
npm install
npm run dev
```

## Validation

Run these before merging:

```bash
npm test
npm run lint
npm run build
npx tsc --noEmit --pretty false
```

## Notes

1. This app is local-only.
2. Production builds strip `console.*` through `next.config.ts`.
3. Workspace-root tracing is also configured in `next.config.ts`.
