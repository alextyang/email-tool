import test from "node:test";
import assert from "node:assert/strict";

import { applyValueEdit, getMissingRequiredValues, hasResolvedValue } from "../../../domain/values/validation";
import { Values } from "../../../domain/values/valueCollection";

test("hasResolvedValue treats blank strings as missing and dates as present", () => {
    assert.equal(hasResolvedValue(undefined), false);
    assert.equal(hasResolvedValue(null), false);
    assert.equal(hasResolvedValue(""), false);
    assert.equal(hasResolvedValue("   "), false);
    assert.equal(hasResolvedValue("value"), true);
    assert.equal(hasResolvedValue(new Date("2026-04-17T10:00:00.000Z")), true);
});

test("getMissingRequiredValues returns only unresolved keys", () => {
    const values = new Values();
    values.setValue("Email Name", { value: "April Newsletter", source: "user" });
    values.setValue("Subject", { value: "  ", source: "user" });
    values.setValue("Send Date", { value: new Date("2026-04-17T10:00:00.000Z"), source: "user" });

    assert.deepEqual(
        getMissingRequiredValues(values, ["Email Name", "Subject", "Send Date"]),
        ["Subject"],
    );
});

test("applyValueEdit clones values instead of mutating the source collection", () => {
    const originalValues = new Values();
    originalValues.setValue("Subject", { value: "Original subject", source: "user" });

    const updatedValues = applyValueEdit(originalValues, {
        name: "Subject",
        value: "Updated subject",
    });

    assert.equal(originalValues.getCurrentValue("Subject"), "Original subject");
    assert.equal(updatedValues.getCurrentValue("Subject"), "Updated subject");
});
