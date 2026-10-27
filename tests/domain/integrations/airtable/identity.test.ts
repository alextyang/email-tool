import { withProviderLoopback } from "../../../helpers/provider-loopback";
import assert from "node:assert/strict";
import test from "node:test";
import { compressText } from "../../../../domain/values/compression";

test("a same-name draft cannot adopt or overwrite another UUID", async () => {
    const { saveStateToAirtable } = await import("../../../../domain/integrations/airtable/saveActions");
    const methods: string[] = [];
    await withProviderLoopback((request, response) => {
        methods.push(request.method ?? "");
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify({ records: [{ id: "rec_other", fields: { "Email ID": "Shared name", Data: compressText(JSON.stringify({ step: 1, email: { name: "Shared name", uuid: "someone-else" } })) } }] }));
    }, async () => {
        const result = await saveStateToAirtable(JSON.stringify({ step: 1, email: { name: "Shared name", uuid: "new-draft" } }));
        assert.equal(result.status, "failed");
        assert.deepEqual(methods, ["GET"]);
    });
});

test("saved identity is loaded by record ID even after rename or duplicate names", async () => {
    const { loadAirtableSave } = await import("../../../../domain/integrations/airtable/saveActions");
    const correct = { id: "rec_right", fields: { "Email ID": "Renamed draft", Data: compressText(JSON.stringify({ step: 2, email: { name: "Renamed draft", uuid: "right-draft", HTML: "Keep this draft" } })) } };
    await withProviderLoopback((request, response) => {
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify(request.url?.includes("/rec_right") ? correct : { records: [] }));
    }, async () => {
        const loaded = await loadAirtableSave("rec_right", "right-draft");
        assert.equal(loaded?.email?.HTML, "Keep this draft");
        assert.equal(loaded?.email?.airtableId, "rec_right");
    });
});
