import test from "node:test";
import assert from "node:assert/strict";

import { getManualScheduleEntries, sortScheduleEntries } from "../../../../domain/email/schedule/selectors";
import { Values } from "../../../../domain/values/valueCollection";

function buildEmail(sendDate: string, extras: Record<string, string> = {}) {
    const values = new Values();
    values.setValue("Creation Type", { value: "manual", source: "user" });
    values.setValue("Send Date", { value: new Date(sendDate), source: "user" });

    Object.entries(extras).forEach(([key, value]) => {
        values.setValue(key, { value, source: "user" });
    });

    return { values };
}

test("getManualScheduleEntries filters to manual emails within range and matching search", (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-04-16T12:00:00Z") });
    const loadedEmailValues = new Values();
    loadedEmailValues.setValue("Send Date", { value: new Date("2026-04-18T12:00:00.000Z"), source: "user" });

    const manualEntries = getManualScheduleEntries(
        [
            { step: 1, email: buildEmail("2026-04-17T12:00:00.000Z", { Subject: "Leadership review" }) },
            { step: 1, email: buildEmail("2026-04-19T12:00:00.000Z", { Subject: "Too late" }) },
        ],
        [{ email: { values: loadedEmailValues } }],
        ["leadership"],
    );

    assert.equal(manualEntries.length, 1);
    assert.equal(manualEntries[0].email?.values?.getCurrentValue("Subject"), "Leadership review");
});

test("getManualScheduleEntries matches trimmed search queries the same way as remote schedule filters", (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-04-16T12:00:00Z") });
    const loadedEmailValues = new Values();
    loadedEmailValues.setValue("Send Date", { value: new Date("2026-04-18T12:00:00.000Z"), source: "user" });

    const manualEntries = getManualScheduleEntries(
        [
            { step: 1, email: buildEmail("2026-04-17T12:00:00.000Z", { Subject: "Leadership review" }) },
        ],
        [{ email: { values: loadedEmailValues } }],
        ["  leadership  "],
    );

    assert.equal(manualEntries.length, 1);
});

test("sortScheduleEntries orders by send date ascending", () => {
    const entries = sortScheduleEntries([
        { email: buildEmail("2026-04-20T12:00:00.000Z", { Subject: "Later" }) },
        { email: buildEmail("2026-04-18T12:00:00.000Z", { Subject: "Sooner" }) },
    ]);

    assert.equal(entries[0].email?.values?.getCurrentValue("Subject"), "Sooner");
    assert.equal(entries[1].email?.values?.getCurrentValue("Subject"), "Later");
});
