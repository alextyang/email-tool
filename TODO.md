# TODO

## [IN-PROGRESS]

None.

## [PENDING]

None in the urgent-fix scope. Historical refactor suggestions below remain out
of scope.

## [COMPLETED]

### FIXES-2026-10-27 — Minimal verified urgent fixes from main

Base: origin/main `0dbbe107eaf2f35c8ff71f027788246c53d7bcfa`.
Branch: `fix/email-production-reliability`. Preserve all older review branches.
Acceptance Gate: fail-before/pass-after behavioral tests for each fix; full suite,
lint and typecheck at commit boundaries; final production build and rendered
workflow checks; each functional commit independently valid; no origin writes.

1. [x] Discover all nested tests and control expired fixture clocks.
2. [x] Hydrate preliminary schedule emails, preserving saved metadata and links.
3. [x] Fix program template/segment settings and one-session weekly subjects.
4. [x] Preserve date instants and complete calendar comparisons.
5. [x] Make save failures truthful; preserve local drafts and serialize saves.
6. [x] Flush on navigation and reject stale load/refresh completions.
7. [x] Preserve selected manual/variation targets; validate content approval.
8. [x] Confirm provider deletion before clearing IDs in every caller.
9. [x] Bound provider requests; guard/reconcile uncertain Google copies.
10. [x] Restore schedule position/data and keyboard-capable controls.
11. [x] Run integrated production/interaction gates, review footprint and commit
    the final evidence.

Final Acceptance Gate passed on source `ba931d79002c7b45d935f1fe2598c947844af1ac`:
142/142 tests in each of Los Angeles, UTC and New York; clean lint/typecheck;
six rendered Chromium/Next workflows (draft/approval, deletion, copy recovery,
schedule refresh/scroll, keyboard activation, pending provider action); production
build; and the draft/approval workflow against the production server. No browser
runtime errors were reported. Logs and the source-bound receipt are in ignored
`output/urgent-fixes/final-*`. The closing commit changes documentation only.

No dependencies, broad restyling, storage migrations, old review-stack import,
origin writes or live-provider mutations. Temporary verification servers are
stopped. Older branches and the canonical worktree remain intact.

Routing: unified-delegation assessed. The accepted scopes and source evidence are
already settled; implementation stays local because it needs successive real
host/browser/HTTP checks and independently verified Git boundaries. No duplicate
remote design or speculative implementation is dispatched.

Step 1: baseline recursive run failed 2/108 on expired April fixtures; after
clock control it passes 108/108 in Los Angeles. Lint/typecheck pass. UTC exposes
one pre-existing date-conversion assertion, reserved for step 4 rather than hidden.
Logs: ignored `output/urgent-fixes/01-*`.

Step 2: real temporary-cache acceptance tests failed on missing cross-week values
and accepted empty payloads, then passed after the narrow Start correction. Full
Los Angeles suite: 110/110; lint/typecheck pass (`02-*` logs). No provider writes.

Step 3: parser/public-file/output fixtures failed on wrong templates, Maven ID 0,
and the one-session dangling subject separator; now 113/113 full tests pass with
lint/typecheck (`03-*`). Special first-week and LoA controls remain covered.

Step 4: instant/DST/year-boundary tests failed before correction. All 115 tests
now pass in Los Angeles, UTC and New York; lint/typecheck pass (`04-*`). Corrected
two older expectations that encoded Pacific-local wall time as the output instant.

Step 5a: actual HTTP failure/malformed/confirmed save tests failed against main,
then passed with explicit server results and caller error/retry handling. Full
suite 117/117; lint/typecheck pass (`05-*`). Draft recovery and queueing were
verified in the next independent commit below.

Step 5b: real HTTP acceptance tests first reproduced a lost pending draft and
reverse-order writes. Immediate local backups and per-draft serialization now
pass; complete suite 119/119 in LA and UTC, lint/typecheck pass (`06-*`). New-save
intent is retained locally on unknown outcomes and reconciles before another
create; navigation/async fences were verified separately in step 6.

### Acceptance evidence (continued)

Step 6: rendered Chromium/Next acceptance first reproduced abandoned navigation;
it now proves pending-edit reload, failed-save navigation blocking, Retry and
confirmed schedule return against a local HTTP provider. Unknown-create reload
also has a real HTTP regression (no second POST). Full suite 120/120; typecheck
and lint pass (`07-*`). Selection requests reserve their identity before loading;
late template/refresh results cannot replace a subsequently edited email.

Step 7: real parser/settings tests reproduced stale hidden audiences, overwritten
variation selection and accepted invalid required content. All 125 tests now
pass, plus lint/typecheck. Chromium also proves that clicking Approve twice
cannot bypass a missing subject; optional blanks remain supported (`08-*`).

Step 8: HTTP fixtures reproduced false-positive provider deletion and failed
draft deletion presented as success. Confirmed deletion now follows queued saves,
removes local recovery data and cancels subsequent saves. All callers preserve
unconfirmed IDs; partial modal deletion checkpoints confirmed results. Chromium
reproduced the review Delete/Load miswiring and now passes failure/retry/removal.
Full suite 127/127, lint/typecheck pass (`09-*`).

Step 9a: stalled real HTTP fixtures exceeded the requested budget before the
deadline fix; now provider calls abort inside their configured budget without
transport retries. Full suite 128/128, lint/typecheck pass (`10-*`).

Step 9b: reference copy bypassed read-only mode and neither copy flow retained
intent/IDs across lost responses. Real HTTP tests now cover both unknown-copy
paths, blocked intent saves, and notes edit failure/reuse. Chromium confirms
copy/reload/query-miss/retry creates one document and saves its reconciled URL.
Confirmed IDs are checkpointed before subsequent work; manual notes inputs now
update the notes link, not the reference link. Full gates recorded in `11-*`.

Step 10: Chromium first reproduced lost scroll position and nonfunctional Enter
activation. It now proves restoration, retained rows after refresh failure,
working Retry, latest-filter wins and keyboard activation (`12-*`). The keyboard
fixture now matches the saved email identity; a separate negative control with
the original mouse-only handler fails, while the fixed handler passes. Corrupt cache
and filter fixtures fail before/pass after; full suite 135/135, lint/typecheck
pass. Existing layout stays intact; saved-email rows are keyboard buttons and a
closed sidebar is no longer focusable.

Final identity review: real HTTP tests reproduced same-name cross-UUID overwrite
and record IDs being treated as names. Saves now adopt only their matching UUID;
loads/recovery prefer the confirmed record ID and validate UUID where available.
Full suite 137/137, lint/typecheck pass (`13-*`).

Final provider/publish review: Notion now uses the same bounded HTTP transport;
the real SDK payload is verified through loopback (`14-*`). Opening Publish also
exposed an upstream infinite reviewer-rotation loop with one configured final
reviewer. Bounded child-process regressions fail before/pass after; full suite
140/140, lint/typecheck pass (`15-*`). No eligible reviewer is an explicit empty
selection, not a hang or implicit self-review.

Final action/navigation review: rendered Publish now reproduces a navigation
attempt during a pending export. Navigation/deletion wait for active provider
mutations, then preserve the confirmed ID; read-only review polling stays
navigable. All three publisher footers delegate recovery-pointer clearing to the
confirmed navigation barrier. Chromium and all 140 tests pass, with lint/typecheck
(`16-*`).

Final confirmation review adds malformed-200 controls: unrelated deletion JSON,
string-valued success and invalid reconciled Google IDs cannot confirm an action
(`18-*`, fail-before/pass-after). These remain narrow provider checks, not a new
workflow engine. Latest origin/main was fetched again and is unchanged at the
recorded base.

Final target retry review: changing programs now intersects recipient choices
with the new form; retrying a locally pending variation resumes its UUID/content
before any new creation. Both parser/state regressions fail before/pass after
(`19-*`). This closes the remaining manual-target/unknown-save integration edge.

## Historical baseline

Historical baseline work follows; its checks are historical, not current proof.

## Goal

Make the app presentable and release-ready:

1. No exposed internal tooling or unsafe public routes.
2. Core workflow logic has regression coverage.
3. Large UI and controller files are split into smaller parts.
4. Test, lint, build, and typecheck stay reliable.

## Current Check Status

1. `npm test`: passing
2. `npm run lint`: passing
3. `npm run build`: passing
4. `npx tsc --noEmit --pretty false`: passing

## Done

1. Removed shipped test routes.
2. Removed the image upload route, helper, and UI.
3. Added local-only metadata and updated the README.
4. Split top-level app flow into `app/home-screen.tsx`.
5. Pulled publish view logic into `app/screens/emails/publish/publish-view-model.ts`.
6. Pulled schedule browser state into `app/screens/emails/select/use-schedule-browser.ts`.
7. Added tests for flow mapping, publish view-model logic, and schedule browser storage helpers.
8. Cut back common success-path console noise in the main operator flows.
9. Removed the temporary variable preview route.
10. Added OAuth `state` handling to `app/api/google/auth-url/route.ts`.
11. Added `.env.example` with placeholders for local configuration.

## Next Work

### Public Repository Checklist

1. Keep real credentials in ignored `.env` files only.
2. Keep `EMAIL_TOOL_REMOTE_READ_ONLY=true` for evaluation and manual review.
3. Do not deploy this app as a public service without adding deployment-specific access control.

### App Refactors

1. Keep breaking up `app/context/save-context.tsx`:
   1. recovery and initial load
   2. autosave timing
   3. review refresh
   4. unload warning
   5. active-email mutation helpers
2. Refactor `app/context/modal-context.tsx` away from large JSX-heavy message factories.
3. Keep trimming `app/components/email/save-list.tsx`:
   1. sidebar shell
   2. row rendering
   3. variation controls
   4. selection and click-outside logic
4. Revisit `app/components/email/metadata-card.tsx` to reduce render-time value rebuilding.
5. Keep splitting `app/components/remote/step-template.tsx` and the related remote action components.

### Domain And Tests

1. Keep adding direct tests for `domain/variables/variableCollection.ts`.
2. Keep adding direct tests for `domain/values/valueCollection.ts`.
3. Keep new schedule tests in `domain/email/schedule/` when possible.
4. Only add broader UI smoke tests after the relevant helper or wrapper is small enough to test cleanly.

### Validation

1. Run these before merging:
   1. `npm test`
   2. `npm run lint`
   3. `npm run build`
   4. `npx tsc --noEmit --pretty false`
