import assert from "node:assert/strict";
import test from "node:test";

import { startScheduleEmailEntry } from "../../../../domain/email/schedule/entry-actions";
import { Email, type EditorState } from "../../../../domain/schema";
import { Values } from "../../../../domain/values/valueCollection";

test("startScheduleEmailEntry hydrates full values when promoting a preliminary email", async () => {
    const abbreviatedValues = new Values();
    abbreviatedValues.setValue("Email ID", { value: "before-week-2", source: "email" });
    abbreviatedValues.setValue("Topic", { value: "Topic 2", source: "schedule" });

    const fullValues = new Values();
    fullValues.setValue("Email ID", { value: "before-week-2", source: "email" });
    fullValues.setValue("Week 2 Session #1 Topic", { value: "Topic 3", source: "schedule" });
    fullValues.setValue("Week 2 Session #2 Topic", { value: "Topic 4", source: "schedule" });

    const preliminaryValues = new Values();
    preliminaryValues.setValue("Collab Notes Link", {
        value: "https://docs.example/notes",
        source: "user",
    });
    preliminaryValues.setValue("Collab PDF Link", {
        value: "https://files.example/notes.pdf",
        source: "user",
    });

    const preliminaryState: EditorState = {
        step: 1,
        email: {
            isPreliminary: true,
            notionURL: "https://notion.example/card",
            values: preliminaryValues,
        },
    };
    const abbreviatedEmail = new Email(abbreviatedValues);
    const expectedEmailId = abbreviatedEmail.values?.resolveValue("Email ID", true);

    const result = await startScheduleEmailEntry(
        abbreviatedEmail,
        preliminaryState,
        async (emailId) => {
            assert.equal(emailId, expectedEmailId);
            return JSON.stringify({ values: fullValues });
        },
    );

    assert.equal(result.email?.isPreliminary, false);
    assert.equal(result.email?.notionURL, "https://notion.example/card");
    assert.equal(result.email?.values?.getCurrentValue("Week 2 Session #1 Topic"), "Topic 3");
    assert.equal(result.email?.values?.getCurrentValue("Week 2 Session #2 Topic"), "Topic 4");
    assert.equal(result.email?.values?.getCurrentValue("Collab Notes Link"), "https://docs.example/notes");
    assert.equal(result.email?.values?.getCurrentValue("Collab PDF Link"), "https://files.example/notes.pdf");
});
