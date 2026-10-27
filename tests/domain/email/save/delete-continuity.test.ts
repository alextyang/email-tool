import { withProviderLoopback } from "../../../helpers/provider-loopback";
import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

test("failed deletion retains the draft; confirmed deletion follows pending saves without resurrection", async () => {
    const { deleteState, saveState } = await import("../../../../domain/email/save/saveData");
    const draft = { step: 1, email: { name: "Deletion draft", uuid: "delete-order", airtableId: "rec_delete" } };
    const methods: string[] = [];
    let failing = true;
    await withProviderLoopback(async (request, response) => {
        methods.push(request.method ?? "");
        if (request.method === "PATCH") await delay(30);
        response.writeHead(failing && request.method === "DELETE" ? 503 : 200, { "content-type": "application/json" });
        response.end(JSON.stringify({ records: [{ id: "rec_delete", deleted: true }] }));
    }, async () => {
        assert.equal(await deleteState([draft], "rec_delete"), undefined);
        failing = false;
        methods.length = 0;
        const saving = saveState(draft, [], false);
        const deleting = deleteState([draft], "rec_delete");
        await saving;
        assert.deepEqual(await deleting, []);
        assert.deepEqual(methods, ["PATCH", "DELETE"]);
        await assert.rejects(saveState(draft, [], false), /deleted/i);
    });
});
