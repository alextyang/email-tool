import assert from "node:assert/strict";
import test from "node:test";

import { deleteEmailStateRecord, saveStateToAirtable } from "../../../../domain/integrations/airtable/saveActions";
import { createShortenedSaveState, parseSavedEmailRecord } from "../../../../domain/integrations/airtable/saveAction-helpers";
import { buildSavedEmailRecord, buildValues } from "../../fixtures/builders";
import { Values } from "../../../../domain/values/valueCollection";

test("parseSavedEmailRecord restores saved state metadata from an Airtable record", () => {
    const record = buildSavedEmailRecord({
        step: 2,
        email: {
            values: {
                initialValues: [
                    { name: "Program", key: "program", initialValues: [{ value: "Focus", source: "email" }] },
                ],
            },
        },
    });

    const parsed = parseSavedEmailRecord(record);

    assert.equal(parsed?.step, 2);
    assert.equal(parsed?.email?.airtableId, "rec_123");
    assert.equal(parsed?.email?.name, "2026-01-08 kickoff");
});

test("parseSavedEmailRecord returns undefined for invalid Airtable save records", () => {
    const parsed = parseSavedEmailRecord({
        id: "rec_456",
        fields: { "Email ID": "missing-data" },
    });

    assert.equal(parsed, undefined);
});

test("createShortenedSaveState retains summary fields and strips heavy HTML payloads", () => {
    const values = buildValues({
        "Email ID": "2026-01-08 kickoff",
        Program: "Focus",
        "Send Type": "AUTOMATION",
    });

    const shortened = createShortenedSaveState({
        step: 1,
        email: {
            airtableId: "rec_789",
            name: "2026-01-08 kickoff",
            HTML: "<p>full html</p>",
            templateHTML: "<p>template</p>",
            values,
        },
    });

    assert.equal(shortened.email?.HTML, "");
    assert.equal(shortened.email?.templateHTML, "");
    assert.equal(shortened.email?.isShortened, true);

    const shortenedValues = new Values(shortened.email?.values?.initialValues);
    assert.equal(shortenedValues.resolveValue("Program", true), "Focus");
    assert.equal(shortenedValues.resolveValue("Send Type", true), "AUTOMATION");
    assert.equal(Object.getPrototypeOf(shortened.email?.values), Object.prototype);
});

test("saveStateToAirtable blocks remote writes in read-only mode", async (t) => {
    process.env.EMAIL_TOOL_REMOTE_READ_ONLY = "true";
    t.after(() => {
        delete process.env.EMAIL_TOOL_REMOTE_READ_ONLY;
    });

    t.mock.method(console, "warn", () => {});

    const result = await saveStateToAirtable(JSON.stringify({
        step: 1,
        email: {
            airtableId: "rec_123",
            name: "2026-01-08 kickoff",
            isShortened: false,
        },
    }));

    assert.deepEqual(result, { status: "failed", error: "Remote saving is disabled in read-only mode.", readOnly: true });
});

test("deleteEmailStateRecord blocks remote deletes in read-only mode", async (t) => {
    process.env.EMAIL_TOOL_REMOTE_READ_ONLY = "true";
    t.after(() => {
        delete process.env.EMAIL_TOOL_REMOTE_READ_ONLY;
    });

    t.mock.method(console, "warn", () => {});

    const result = await deleteEmailStateRecord("rec_123");

    assert.equal(result, false);
});
