import assert from "node:assert/strict";
import test from "node:test";

import { createSiblingGoogleDoc, readGoogleApiError, readGoogleJsonResponse } from "../../../../domain/integrations/google-drive/googleActions";

test("readGoogleJsonResponse returns typed Google payloads", async () => {
    const response = new Response(
        JSON.stringify({ access_token: "token-123" }),
        {
            status: 200,
            headers: { "content-type": "application/json" },
        },
    );

    const result = await readGoogleJsonResponse<{ access_token: string }>(response);

    assert.deepEqual(result, { access_token: "token-123" });
});

test("readGoogleApiError prefers the Google error message and falls back cleanly", async () => {
    const errorResponse = new Response(
        JSON.stringify({ error: { message: "Permission denied" } }),
        {
            status: 403,
            headers: { "content-type": "application/json" },
        },
    );
    const fallbackResponse = new Response("not json", {
        status: 500,
        headers: { "content-type": "application/json" },
    });

    assert.equal(await readGoogleApiError(errorResponse, "Unknown error"), "Permission denied");
    assert.equal(await readGoogleApiError(fallbackResponse, "Unknown error"), "Unknown error");
});

test("createSiblingGoogleDoc blocks remote writes in read-only mode", async (t) => {
    process.env.EMAIL_TOOL_REMOTE_READ_ONLY = "true";
    t.after(() => {
        delete process.env.EMAIL_TOOL_REMOTE_READ_ONLY;
    });

    const fetchMock = t.mock.method(global, "fetch", async () => {
        throw new Error("fetch should not run");
    });
    t.mock.method(console, "warn", () => {});

    const result = await createSiblingGoogleDoc("https://docs.google.com/document/d/doc-id/edit", "Copy", [], "token");

    assert.equal(result.success, false);
    assert.match(result.error ?? "", /REMOTE-READ-ONLY/);
    assert.equal(fetchMock.mock.callCount(), 0);
});
