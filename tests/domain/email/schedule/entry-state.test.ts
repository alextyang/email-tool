import test from "node:test";
import assert from "node:assert/strict";

import {
    getScheduleEntrySendDateMessage,
    shouldHideFinishedScheduleEntry,
    shouldShowCollabNotes,
    shouldShowNotionCard,
} from "../../../../domain/email/schedule/entry-state";

test("getScheduleEntrySendDateMessage returns friendly labels for valid dates", () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    assert.equal(getScheduleEntrySendDateMessage(tomorrow), "Tomorrow");
    assert.equal(getScheduleEntrySendDateMessage("not-a-date"), null);
});

test("shouldShowNotionCard only hides the action for already-linked sent or scheduled emails", () => {
    assert.equal(shouldShowNotionCard(undefined, "Ready"), true);
    assert.equal(shouldShowNotionCard({ notionURL: "" }, "Review"), true);
    assert.equal(shouldShowNotionCard({ notionURL: "https://notion.so/card" }, "Scheduled"), false);
});

test("shouldShowCollabNotes requires the opt-in flag and missing note link", () => {
    const values = {
        getCurrentValue: (key: string) => {
            if (key === "Uses Collab Notes") return "Uses Collab Notes";
            if (key === "Collab Notes Link") return "";
            return undefined;
        },
    };

    assert.equal(shouldShowCollabNotes({ values }, false), true);
    assert.equal(shouldShowCollabNotes({ values }, true), false);
    assert.equal(shouldShowCollabNotes(undefined, false), false);
});

test("shouldHideFinishedScheduleEntry only hides sent and scheduled entries when enabled", () => {
    assert.equal(shouldHideFinishedScheduleEntry(true, "Sent"), true);
    assert.equal(shouldHideFinishedScheduleEntry(true, "Scheduled"), true);
    assert.equal(shouldHideFinishedScheduleEntry(true, "Review"), false);
    assert.equal(shouldHideFinishedScheduleEntry(false, "Sent"), false);
});
