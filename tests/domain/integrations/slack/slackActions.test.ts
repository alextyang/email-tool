import assert from "node:assert/strict";
import test from "node:test";

import {
    createEmailInSlack,
    deleteEmailInSlack,
    markEmailSentInSlack,
    markEmailUnsentInSlack,
    postPostmarkScheduledEmailInSlack,
} from "../../../../domain/integrations/slack/slackActions";

test("slackActions blocks remote writes in read-only mode", async (t) => {
    process.env.EMAIL_TOOL_REMOTE_READ_ONLY = "true";
    t.after(() => {
        delete process.env.EMAIL_TOOL_REMOTE_READ_ONLY;
    });

    const fetchMock = t.mock.method(global, "fetch", async () => {
        throw new Error("fetch should not run");
    });
    t.mock.method(console, "warn", () => {});

    const created = await createEmailInSlack(undefined, "https://docs.google.com/document/d/test/edit", "Subject", "email-1", "reviewer", "final-reviewer", "high", "uuid-1", "No");
    const deleted = await deleteEmailInSlack("uuid-1");
    const posted = await postPostmarkScheduledEmailInSlack("uuid-1");
    const sent = await markEmailSentInSlack("uuid-1");
    const unsent = await markEmailUnsentInSlack("uuid-1");

    assert.equal(created.success, false);
    assert.match(created.error ?? "", /REMOTE-READ-ONLY/);
    assert.equal(deleted.success, false);
    assert.equal(posted.success, false);
    assert.equal(sent.success, false);
    assert.equal(unsent.success, false);
    assert.equal(fetchMock.mock.callCount(), 0);
});
