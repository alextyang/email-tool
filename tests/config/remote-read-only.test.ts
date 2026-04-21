import assert from "node:assert/strict";
import test from "node:test";

import {
    REMOTE_READ_ONLY_ENV_NAME,
    getRemoteReadOnlyMessage,
    isRemoteReadOnlyMode,
    isRemoteWriteMethod,
} from "../../config/remote-read-only";

test("isRemoteReadOnlyMode recognizes enabled env values", () => {
    assert.equal(isRemoteReadOnlyMode({ [REMOTE_READ_ONLY_ENV_NAME]: "true" }), true);
    assert.equal(isRemoteReadOnlyMode({ [REMOTE_READ_ONLY_ENV_NAME]: "1" }), true);
    assert.equal(isRemoteReadOnlyMode({ [REMOTE_READ_ONLY_ENV_NAME]: "YES" }), true);
    assert.equal(isRemoteReadOnlyMode({ [REMOTE_READ_ONLY_ENV_NAME]: "false" }), false);
    assert.equal(isRemoteReadOnlyMode({}), false);
});

test("isRemoteWriteMethod only flags mutating HTTP verbs", () => {
    assert.equal(isRemoteWriteMethod("GET"), false);
    assert.equal(isRemoteWriteMethod("HEAD"), false);
    assert.equal(isRemoteWriteMethod("POST"), true);
    assert.equal(isRemoteWriteMethod("PATCH"), true);
});

test("getRemoteReadOnlyMessage describes the blocked action", () => {
    assert.equal(
        getRemoteReadOnlyMessage("save email"),
        "[REMOTE-READ-ONLY] Blocked remote mutation: save email",
    );
});
