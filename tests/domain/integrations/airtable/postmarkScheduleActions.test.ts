import assert from "node:assert/strict";
import test from "node:test";

import { addEmailToPostmarkSchedule, removeEmailFromPostmarkSchedule, testPostmarkScheduleEmail } from "../../../../domain/integrations/airtable/postmarkScheduleActions";

test("Postmark schedule actions block remote writes in read-only mode", async (t) => {
    process.env.EMAIL_TOOL_REMOTE_READ_ONLY = "true";
    t.after(() => {
        delete process.env.EMAIL_TOOL_REMOTE_READ_ONLY;
    });

    t.mock.method(console, "warn", () => {});

    const created = await addEmailToPostmarkSchedule("uuid-1", "email-1", "Subject", "automation-1", new Date("2026-01-08T12:00:00.000Z"), "template-1", "default");
    const tested = await testPostmarkScheduleEmail("uuid-1");
    const removed = await removeEmailFromPostmarkSchedule("rec_123");

    assert.equal(created, undefined);
    assert.equal(tested, false);
    assert.equal(removed, false);
});
