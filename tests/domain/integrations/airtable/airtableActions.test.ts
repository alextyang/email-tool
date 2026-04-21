import assert from "node:assert/strict";
import test from "node:test";

import { airtableFetch, readAirtableResponse, type AirtableDataResponse } from "../../../../domain/integrations/airtable/airtableActions";

test("readAirtableResponse returns parsed Airtable records", async () => {
    const response = new Response(
        JSON.stringify({
            records: [
                { fields: { Name: "Ada" } },
            ],
            offset: "next-page",
        }),
        {
            status: 200,
            headers: { "content-type": "application/json" },
        },
    );

    const result = await readAirtableResponse(response) as AirtableDataResponse<{ fields: { Name: string } }>;

    assert.deepEqual(result, {
        records: [
            { fields: { Name: "Ada" } },
        ],
        offset: "next-page",
    });
});

test("readAirtableResponse throws for failed responses", async () => {
    const response = new Response("Unauthorized", { status: 401, statusText: "Unauthorized" });

    await assert.rejects(
        readAirtableResponse(response),
        /Network response was not ok: Unauthorized/,
    );
});

test("airtableFetch blocks mutating requests in remote read-only mode", async (t) => {
    process.env.EMAIL_TOOL_REMOTE_READ_ONLY = "true";
    t.after(() => {
        delete process.env.EMAIL_TOOL_REMOTE_READ_ONLY;
    });

    const fetchMock = t.mock.method(global, "fetch", async () => {
        throw new Error("fetch should not run");
    });
    t.mock.method(console, "warn", () => {});

    const response = await airtableFetch("base", "table", "PATCH", "", JSON.stringify({ ok: true }), false);

    assert.equal(response.status, 423);
    assert.equal(fetchMock.mock.callCount(), 0);
});
