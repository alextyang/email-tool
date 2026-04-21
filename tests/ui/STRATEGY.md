# UI Smoke Strategy

Add smoke coverage for high-risk client files without bringing in a heavier browser stack too early.

## Default Approach

1. Keep `tsx --test` as the default runner.
2. Pull selectors, reducers, and async helpers out of large client files before testing the UI.
3. Test those helpers in `tests/domain/**` or `tests/app/**`.
4. Add one smoke test per screen after there is a small helper or wrapper that can be tested cleanly.

## Current Targets

1. `app/screens/emails/select/selector-schedule.tsx`
   Focus on pagination, cache invalidation, scroll restore, hide-finished filtering, and next-page triggers.
2. `app/screens/emails/publish/publish.tsx`
   Focus on auth state, publish mode, back-confirm behavior, and status badges.
3. `app/components/remote/slack/send-review.tsx`
   Focus on polling start, polling stop, and failure paths.
4. `app/components/variables/variable-form.tsx`
   Focus on field renderer choice and hidden or required handling.
5. `app/components/template/html-preview.tsx`
   Focus on preview mode switches, parse fallback, and refresh behavior.

## When To Add UI Smoke Tests

Do not add broad rendered-component tests to files that still mix network calls, storage logic, and view state in one place. Extract the helper first, then test around that helper.
