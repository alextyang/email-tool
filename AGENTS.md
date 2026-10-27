# Email tool

## Summary and quickstart

Private local Next.js 15 / React 19 / Mantine application for selecting, filling,
reviewing and publishing Center Centre emails. Run `npm ci`, then `npm run dev`.
Use `EMAIL_TOOL_REMOTE_READ_ONLY=true` for browser evaluation.

Checks: `npm test`, `npm run lint`, `npx tsc --noEmit --pretty false`, and
`npm run build`. Execute regression tests in Los Angeles and UTC.

Rendered acceptance uses installed Chrome (or `CHROME_PATH`), an isolated Next
server and HTTP fixtures: `npm run test:workflow` checks draft recovery, save
retry and approval. Also run with `CHECK_DELETE=true`, `CHECK_COPY=true`,
`CHECK_PENDING=true`, `CHECK_SCHEDULE=full` and `CHECK_SCHEDULE=keyboard` separately.
These checks override provider credentials and never send live emails.
After building, `CHECK_PRODUCTION=true npm run test:workflow` exercises the
production server with the same isolated providers.

## Goals and non-goals

Preserve email output, operator edits, selected identity and truthful provider
outcomes. Implement the current urgent fixes as small tested commits from main.
No visual redesign, bulk import of the old review branch, storage migration,
dependency cleanup, provider engine, publication or remote Git changes.

## Rules

- Keep one active task in TODO.md; every task has an automated Acceptance Gate.
- Reproduce bugs with failing integration/acceptance tests before fixing them.
  Exercise real filesystem/storage/HTTP or rendered state; do not assert only
  that an internally mocked function was called.
- Keep existing public interfaces unless the fix requires a coordinated change.
- Preserve UUIDs, confirmed provider IDs, editable names and dates. Never replay
  an uncertain create or clear an ID without confirmed deletion.
- Save local drafts before asynchronous work and fence completion by identity.
- Flush drafts before editor transitions; active provider mutations keep their
  email open until they settle. Review polling alone does not lock navigation.
- Never pass a browser AbortSignal through a Next server-action boundary.
- Provider HTTP calls use the shared 20-second deadline (configurable up to 60
  seconds); the transport never retries writes.
- Google document copies require a saved per-email intent; retries reconcile the
  exact intent through Drive appProperties. Save the copy ID before document
  edits or PDF publication. An absent/ambiguous match never authorizes a copy.
- Keep credentials out of source/logs. All verification uses local fixtures or
  read-only access; no live provider writes.
- Prefer concrete edits. Extract shared behavior only after three actual uses;
  do not create speculative wrappers or compatibility layers.
- Commit coherent tested outcomes; record commands/results at phase boundaries.
- TextEdit execution hooks are disabled; communicate and finish in this chat.

## Intended architecture

`app/` owns React presentation and workflow state; `config/` owns program and
template settings; `domain/` owns construction, values, schedule, persistence and
provider transport; `tests/` verifies observable contracts. Provider-specific
recovery stays explicit. Existing shared step components remain presentation.
