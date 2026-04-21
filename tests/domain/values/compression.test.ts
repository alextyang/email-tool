import test from "node:test";
import assert from "node:assert/strict";

import { compressText, decompressText } from "../../../domain/values/compression";

test("compression round-trips structured email state text", () => {
    const original = JSON.stringify({
        emailId: "email-123",
        subject: "Hello {First Name}",
        body: "Line one\nLine two\nLine three",
        metadata: {
            cohort: "AI",
            sendDate: "2026-04-18T10:00:00.000Z",
        },
    });

    const compressed = compressText(original);

    assert.notEqual(compressed, original);
    assert.equal(decompressText(compressed), original);
});

test("compression round-trips empty strings", () => {
    assert.equal(decompressText(compressText("")), "");
});
