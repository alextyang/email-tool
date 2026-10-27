import { withProviderLoopback } from "../../../helpers/provider-loopback";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { decompressText } from "../../../../domain/values/compression";

function storage(): Storage {
    const entries = new Map<string, string>();
    return {
        get length() { return entries.size; },
        key: index => [...entries.keys()][index] ?? null,
        getItem: key => entries.get(key) ?? null,
        setItem: (key, value) => { entries.set(key, value); },
        removeItem: key => { entries.delete(key); },
        clear: () => entries.clear(),
    };
}

test("reload during a pending remote save restores the latest complete local draft", async (t) => {
    const { saveState, recoverCurrentEditorState } = await import("../../../../domain/email/save/saveData");
    Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: storage(), sessionStorage: storage() } });
    t.after(() => Reflect.deleteProperty(globalThis, "window"));
    let enter!: () => void;
    let release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const released = new Promise<void>(resolve => { release = resolve; });
    const state = { step: 2, email: { name: "Draft", uuid: "pending-draft", airtableId: "rec_draft", HTML: "<p>Latest edit</p>" } };
    await withProviderLoopback(async (_request, response) => {
        enter();
        await released;
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({ records: [{ id: "rec_draft", fields: {} }] }));
    }, async () => {
        const saving = saveState(state, []);
        await entered;
        try {
            const recovered = await recoverCurrentEditorState();
            assert.equal(recovered.email?.HTML, "<p>Latest edit</p>");
            assert.equal(recovered.email?.uuid, state.email.uuid);
            assert.equal(recovered.step, 2);
        } finally {
            release();
            await saving;
        }
    });
});

test("two edits cannot be persisted in reverse order", async (t) => {
    const { saveState } = await import("../../../../domain/email/save/saveData");
    Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: storage(), sessionStorage: storage() } });
    t.after(() => Reflect.deleteProperty(globalThis, "window"));
    let remoteHTML = "";
    await withProviderLoopback(async (request, response) => {
        let body = "";
        for await (const chunk of request) body += chunk;
        const state = JSON.parse(decompressText(JSON.parse(body).records[0].fields.Data));
        if (state.email.HTML === "old") await delay(30);
        remoteHTML = state.email.HTML;
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({ records: [{ id: "rec_order", fields: {} }] }));
    }, async () => {
        const state = { step: 2, email: { name: "Ordered", uuid: "ordered-draft", airtableId: "rec_order", HTML: "old" } };
        await Promise.all([saveState(state, []), saveState({ ...state, email: { ...state.email, HTML: "latest" } }, [])]);
        assert.equal(remoteHTML, "latest");
    });
});

test("an unknown first create survives reload and cannot create a second record on a query miss", async (t) => {
    const { saveState, recoverCurrentEditorState } = await import("../../../../domain/email/save/saveData");
    Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: storage(), sessionStorage: storage() } });
    t.after(() => Reflect.deleteProperty(globalThis, "window"));
    let createdData = "";
    let creations = 0;
    let visible = false;
    await withProviderLoopback(async (request, response) => {
        let body = "";
        for await (const chunk of request) body += chunk;
        response.setHeader("content-type", "application/json");
        if (request.method === "POST") {
            creations++;
            createdData = JSON.parse(body).records[0].fields.Data;
            response.writeHead(503);
            response.end('{"error":{"message":"lost response after create"}}');
            return;
        }
        response.end(JSON.stringify({ records: visible && createdData ? [{ id: "rec_created", fields: { "Email ID": "New draft", Data: createdData } }] : [] }));
    }, async () => {
        const state = { step: 1, email: { name: "New draft", uuid: "unknown-new-draft", HTML: "Keep this" } };
        await assert.rejects(saveState(state, []));
        const reloaded = await recoverCurrentEditorState();
        assert.equal(reloaded.email?.HTML, "Keep this");
        await assert.rejects(saveState(reloaded, []), /unknown|inspect/i);
        assert.equal(creations, 1);
        visible = true;
        const confirmed = await saveState(reloaded, []);
        assert.equal(confirmed?.[0].email?.airtableId, "rec_created");
        assert.equal(creations, 1);
    });
});
