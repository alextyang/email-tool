import { withProviderLoopback } from "../../../helpers/provider-loopback";
import assert from "node:assert/strict";
import test from "node:test";

test("failed or malformed save responses cannot report the old record ID as success", async () => {
    const { saveStateToAirtable } = await import("../../../../domain/integrations/airtable/saveActions");
    const state = JSON.stringify({ step: 1, email: { name: "Save test", uuid: "save-uuid", airtableId: "rec_123" } });
    for (const status of [503, 200]) {
        await withProviderLoopback((_request, response) => {
            response.writeHead(status, { "content-type": "application/json" });
            response.end(JSON.stringify(status === 503 ? { error: { message: "unavailable" } } : { records: [] }));
        }, async () => {
            const result = await saveStateToAirtable(state);
            assert.equal((result as { status?: string }).status, status === 503 ? "failed" : "unknown");
        });
    }
});

test("a confirmed update returns only the matching provider record", async () => {
    const { saveStateToAirtable } = await import("../../../../domain/integrations/airtable/saveActions");
    await withProviderLoopback((_request, response) => {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({ records: [{ id: "rec_123", fields: {} }] }));
    }, async () => {
        const result = await saveStateToAirtable(JSON.stringify({ step: 1, email: { name: "Save test", airtableId: "rec_123" } }));
        assert.deepEqual(result, { status: "confirmed", id: "rec_123" });
    });
});
