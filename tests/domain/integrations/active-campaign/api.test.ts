import assert from "node:assert/strict";
import test from "node:test";

import { ac_fetch } from "../../../../domain/integrations/active-campaign/api";
import { readActiveCampaignResponse } from "../../../../domain/integrations/active-campaign/api-helpers";

test("readActiveCampaignResponse returns parsed JSON for successful responses", async () => {
    const response = new Response(
        JSON.stringify({ campaign: { id: "123", name: "Launch" } }),
        {
            status: 200,
            headers: { "content-type": "application/json" },
        },
    );

    const result = await readActiveCampaignResponse<{ campaign: { id: string; name: string } }>(response);

    assert.deepEqual(result, { campaign: { id: "123", name: "Launch" } });
});

test("readActiveCampaignResponse returns response text for failed requests", async (t) => {
    t.mock.method(console, "error", () => {});

    const response = new Response("Bad request", { status: 400 });
    const result = await readActiveCampaignResponse<string>(response);

    assert.equal(result, "Bad request");
});

test("readActiveCampaignResponse falls back to a serialized response when JSON parsing fails", async (t) => {
    t.mock.method(console, "error", () => {});

    const response = new Response("not json", {
        status: 200,
        headers: { "content-type": "application/json" },
    });
    const result = await readActiveCampaignResponse<{ ok: boolean; status: number }>(response);

    assert.equal(result.ok, true);
    assert.equal(result.status, 200);
});

test("ac_fetch blocks mutating requests in remote read-only mode", async (t) => {
    process.env.EMAIL_TOOL_REMOTE_READ_ONLY = "true";
    t.after(() => {
        delete process.env.EMAIL_TOOL_REMOTE_READ_ONLY;
    });

    const fetchMock = t.mock.method(global, "fetch", async () => {
        throw new Error("fetch should not run");
    });
    t.mock.method(console, "warn", () => {});

    const result = await ac_fetch<{ success?: boolean; error?: string }>("https://centercentre.api-us1.com/api/3/templates", {
        method: "POST",
        payload: { template: { name: "Test" } },
    });

    assert.equal(result.success, false);
    assert.equal(result.error, "remote-read-only");
    assert.equal(fetchMock.mock.callCount(), 0);
});
