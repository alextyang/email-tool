import assert from "node:assert/strict";
import test from "node:test";

import {
    getPublishEmailStatus,
    getPublishMode,
    getPublishStatusColor,
    shouldConfirmPublishBackNavigation,
} from "@/app/screens/emails/publish/publish-state";

test("getPublishMode normalizes supported send types", () => {
    assert.equal(getPublishMode("Campaign"), "campaign");
    assert.equal(getPublishMode(" automation "), "automation");
    assert.equal(getPublishMode("POSTMARK"), "postmark");
    assert.equal(getPublishMode("unknown"), null);
    assert.equal(getPublishMode(undefined), null);
});

test("shouldConfirmPublishBackNavigation only requires confirmation after upload starts", () => {
    assert.equal(shouldConfirmPublishBackNavigation(undefined), false);
    assert.equal(shouldConfirmPublishBackNavigation({}), false);
    assert.equal(shouldConfirmPublishBackNavigation({ templateId: "tmpl_123" }), true);
});

test("publish status helpers derive current status and color", () => {
    const email = {
        values: {
            resolveValue: () => new Date("2026-04-18T12:00:00.000Z"),
        },
        templateId: "tmpl_123",
        sentTest: "sent",
        isReviewed: true,
    } as unknown as Parameters<typeof getPublishEmailStatus>[0];

    assert.equal(getPublishEmailStatus(email), "Ready");
    assert.equal(getPublishStatusColor("Ready"), "green");
    assert.equal(getPublishStatusColor(undefined), undefined);
});
