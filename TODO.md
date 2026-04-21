# TODO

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
