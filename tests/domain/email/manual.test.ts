import test from "node:test";
import assert from "node:assert/strict";

import { createManualEmailValues, getRetainedManualValues } from "../../../domain/email/manual";

test("getRetainedManualValues keeps form-backed fields plus shared manual metadata", () => {
    const retainedValues = getRetainedManualValues(
        {
            Program: "Leadership",
            Audience: "Members",
            "Send Date": new Date("2026-04-17T10:00:00.000Z"),
            "Ignore Me": "drop",
        },
        {
            Program: { options: ["Leadership"] },
        },
    );

    assert.deepEqual(Object.keys(retainedValues).sort(), ["Audience", "Program", "Send Date"]);
});

test("createManualEmailValues marks the payload as manual", () => {
    const emailValues = createManualEmailValues({
        "Email Name": "Manual Email",
        "Send Date": new Date("2026-04-17T10:00:00.000Z"),
    });

    assert.equal(emailValues.getCurrentValue("Creation Type"), "manual");
    assert.equal(emailValues.getCurrentValue("Email Name"), "Manual Email");
});
