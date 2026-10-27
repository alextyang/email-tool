import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { startScheduleEmailEntry } from "../../../../domain/email/schedule/entry-actions";
import { Email } from "../../../../domain/schema";
import { Values } from "../../../../domain/values/valueCollection";

async function withScheduleCache(emails: unknown[], action: () => Promise<void>) {
    const cwd = process.cwd();
    const directory = await mkdtemp(join(tmpdir(), "email-start-"));
    try {
        await writeFile(join(directory, ".emails.json"), JSON.stringify(emails));
        process.chdir(directory);
        await action();
    } finally {
        process.chdir(cwd);
        await rm(directory, { recursive: true, force: true });
    }
}

function email(full: boolean) {
    const values = new Values();
    values.setValue("Email ID", { value: "before-week", source: "user" });
    values.setValue("Email Type", { value: "Before Week", source: "schedule" });
    if (full) values.setValue("Week 3 Session #1 Topic", { value: "Topic 5", source: "schedule" });
    return new Email(undefined, { name: "before-week", uuid: "schedule-uuid", values });
}

test("preliminary Start hydrates full cached values and preserves saved evidence", async () => {
    const saved = email(false);
    saved.uuid = "saved-uuid";
    saved.isPreliminary = true;
    saved.notionId = "existing-card";
    saved.referenceDocURL = "https://docs.google.com/document/d/reference/edit";
    saved.values!.setValue("Collab Notes Link", { value: "https://docs.google.com/document/d/notes/edit", source: "user" });
    saved.values!.setValue("Collab PDF Link", { value: "https://example.com/notes.pdf", source: "user" });
    await withScheduleCache([{ email: email(true) }], async () => {
        const result = await startScheduleEmailEntry(email(false), { step: 1, email: saved });
        assert.equal(result.email?.values?.resolveValue("Week 3 Session #1 Topic", true), "Topic 5");
        assert.equal(result.email?.uuid, "saved-uuid");
        assert.equal(result.email?.notionId, "existing-card");
        assert.equal(result.email?.referenceDocURL, saved.referenceDocURL);
        assert.equal(result.email?.values?.resolveValue("Collab Notes Link", true), saved.values?.resolveValue("Collab Notes Link", true));
        assert.equal(result.email?.values?.resolveValue("Collab PDF Link", true), "https://example.com/notes.pdf");
        assert.equal(result.email?.isPreliminary, false);
    });
});

test("ordinary Start uses full cache and a missing full email cannot erase a draft", async () => {
    await withScheduleCache([{ email: email(true) }], async () => {
        const result = await startScheduleEmailEntry(email(false));
        assert.equal(result.email?.values?.resolveValue("Week 3 Session #1 Topic", true), "Topic 5");
    });
    const saved = email(false);
    saved.isPreliminary = true;
    await withScheduleCache([], async () => {
        await assert.rejects(startScheduleEmailEntry(email(false), { step: 1, email: saved }), /schedule email/i);
        assert.equal(saved.isPreliminary, true);
    });
});
