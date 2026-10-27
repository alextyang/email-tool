import assert from "node:assert/strict";
import test from "node:test";
import { getManualScheduleEntries } from "../../../domain/email/schedule/selectors";
import { getScheduleEntrySendDateMessage } from "../../../domain/email/schedule/entry-state";
import { resolveTransforms } from "../../../domain/variables/transform-resolver";
import { Values } from "../../../domain/values/valueCollection";

test("email date transforms preserve the actual instant and Eastern wall time", () => {
    assert.equal(resolveTransforms(["YYYY-MM-DD HH:mm"], new Date("2026-07-13T02:00:00Z"), new Values()), "2026-07-12 22:00");
    assert.equal(resolveTransforms(["-5d", "2:00pm", "YYYY-MM-DD HH:mm z"], new Date("2026-07-13T16:00:00Z"), new Values()), "2026-07-08 14:00 EDT");
    assert.equal(resolveTransforms(["+1d", "8:00am", "YYYY-MM-DD HH:mm z"], new Date("2026-03-07T17:00:00Z"), new Values()), "2026-03-08 08:00 EDT");
});

test("January drafts remain visible and tomorrow stays tomorrow across a year boundary", (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-31T16:00:00Z") });
    const values = new Values();
    values.setValue("Creation Type", { value: "manual", source: "user" });
    values.setValue("Send Date", { value: new Date("2027-01-01T17:00:00Z"), source: "user" });
    const lastValues = new Values();
    lastValues.setValue("Send Date", { value: new Date("2027-01-02T17:00:00Z"), source: "user" });
    assert.equal(getManualScheduleEntries([{ step: 1, email: { values } }], [{ email: { values: lastValues } }], []).length, 1);
    assert.equal(getScheduleEntrySendDateMessage("2027-01-01T17:00:00Z"), "Tomorrow");
});
