import { withProviderLoopback } from "../../../helpers/provider-loopback";
import assert from "node:assert/strict";
import test from "node:test";
import { Email, type EditorState } from "../../../../domain/schema";
import { Values } from "../../../../domain/values/valueCollection";

test("reference copying is blocked in read-only mode before any provider request", async (t) => {
    process.env.EMAIL_TOOL_REMOTE_READ_ONLY = "true";
    t.after(() => { delete process.env.EMAIL_TOOL_REMOTE_READ_ONLY; });
    const { copyGoogleDocByUrl } = await import("../../../../domain/integrations/google-drive/googleActions");
    let requests = 0;
    await withProviderLoopback((_request, response) => { requests++; response.end('{"id":"copied","parents":[]}'); }, async () => {
        const result = await copyGoogleDocByUrl("https://docs.google.com/document/d/source/edit", "Reference", "fixture-only");
        assert.equal(result.success, false);
        assert.equal(requests, 0);
    });
});

test("a copied reference with a lost response reconciles after reload without another copy", async () => {
    const { createReferenceDoc } = await import("../../../../domain/integrations/google-drive/reference-doc");
    const values = new Values();
    values.addDict({ "Source Reference Doc": "https://docs.google.com/document/d/source/edit", "Template Name": "Reference" }, "user");
    let persisted = new Email(undefined, { name: "Reference draft", uuid: "reference-copy", values });
    let copies = 0;
    let visible = false;
    let invalidId = false;
    let properties: unknown;
    await withProviderLoopback(async (request, response) => {
        let body = ""; for await (const chunk of request) body += chunk;
        response.setHeader("content-type", "application/json");
        if (request.method === "POST") {
            copies++;
            properties = JSON.parse(body).appProperties;
            response.writeHead(503); response.end('{"error":{"message":"copy applied, reply lost"}}');
        } else if (request.url?.includes("?q=")) {
            response.end(JSON.stringify({ files: visible ? [{ id: invalidId ? 123 : "copied", mimeType: "application/vnd.google-apps.document", appProperties: properties }] : [] }));
        } else response.end('{"name":"Source","parents":[]}');
    }, async () => {
        const checkpoint = async (email: Email) => { persisted = new Email(undefined, JSON.parse(JSON.stringify(email))); return true; };
        await assert.rejects(createReferenceDoc(persisted, "fixture-only", checkpoint));
        assert.equal(copies, 1);
        await assert.rejects(createReferenceDoc(persisted, "fixture-only", checkpoint), /unknown|inspect|unconfirmed/i);
        assert.equal(copies, 1);
        visible = true;
        invalidId = true;
        await assert.rejects(createReferenceDoc(persisted, "fixture-only", checkpoint), /unknown|inspect/i);
        invalidId = false;
        const recovered = await createReferenceDoc(persisted, "fixture-only", checkpoint);
        assert.ok(recovered?.referenceDocURL?.includes("/copied"));
        assert.equal(persisted.referenceDocURL, recovered?.referenceDocURL);
        assert.equal(copies, 1);
    });
});

test("an unconfirmed intent save cannot dispatch a Google copy", async () => {
    const { createReferenceDoc } = await import("../../../../domain/integrations/google-drive/reference-doc");
    const values = new Values();
    values.addDict({ "Source Reference Doc": "https://docs.google.com/document/d/source/edit", "Template Name": "Reference" }, "user");
    let requests = 0;
    await withProviderLoopback((_request, response) => { requests++; response.end('{"id":"unexpected","parents":[]}'); }, async () => {
        await assert.rejects(createReferenceDoc(new Email(undefined, { name: "Unsaved", uuid: "unsaved-intent", values }), "fixture-only", async () => false), /sav|persist/i);
        assert.equal(requests, 0);
    });
});

test("notes checkpoint a confirmed copy before edits and reuse it after an update failure", async () => {
    const { createScheduleEntryCollabNotes } = await import("../../../../domain/email/schedule/entry-actions");
    const values = new Values();
    values.addDict({ "Email ID": "Notes draft", "Source Collab Notes Doc": "https://docs.google.com/document/d/source/edit", "Collab Notes ID": "Notes", id: "rec_session", "Original ID": "rec_original", "Calendar Table ID": "Program" }, "user");
    let state: EditorState = { step: 1, email: new Email(undefined, { name: "Notes draft", uuid: "notes-copy", values }) };
    let copies = 0;
    let failUpdate = true;
    await withProviderLoopback(async (request, response) => {
        response.setHeader("content-type", "application/json");
        if (request.url?.includes("/copy")) { copies++; response.end('{"id":"notes-copy-id"}'); }
        else if (request.url?.includes(":batchUpdate")) {
            assert.ok(state.email?.values?.resolveValue("Collab Notes Link", true)?.includes("notes-copy-id"), "Copy ID must be durable before editing it");
            response.writeHead(failUpdate ? 503 : 200); response.end("{}");
        } else if (request.url?.includes("/v1/documents/source")) response.end('{"title":"Notes","body":{"content":[]}}');
        else if (request.url?.includes("/view")) response.end('{"url":"https://example.test/notes.pdf"}');
        else response.end('{"parents":[],"records":[]}');
    }, async () => {
        const run = () => createScheduleEntryCollabNotes({ email: state.email!, loadEmail: async () => state, editEmail: async next => { state = { ...next!, email: new Email(undefined, JSON.parse(JSON.stringify(next?.email))) }; return true; }, googleAccessToken: "fixture-only" });
        await assert.rejects(run());
        assert.equal(copies, 1);
        failUpdate = false;
        await run();
        assert.equal(copies, 1);
        assert.equal(state.email?.areNotesSaved, true);
        assert.equal(state.email?.values?.resolveValue("Collab PDF Link", true), "https://example.test/notes.pdf");
    });
});

test("notes with an unknown copy outcome survive reload and cannot copy again on a query miss", async () => {
    const { createScheduleEntryCollabNotes } = await import("../../../../domain/email/schedule/entry-actions");
    const values = new Values();
    values.addDict({ "Email ID": "Unknown notes", "Source Collab Notes Doc": "https://docs.google.com/document/d/source/edit" }, "user");
    let state: EditorState = { step: 1, email: new Email(undefined, { name: "Unknown notes", uuid: "unknown-notes", values }) };
    let copies = 0;
    await withProviderLoopback(async (request, response) => {
        response.setHeader("content-type", "application/json");
        if (request.url?.includes("/copy")) { copies++; response.writeHead(503); response.end('{"error":{"message":"reply lost"}}'); }
        else if (request.url?.includes("?q=")) response.end('{"files":[]}');
        else if (request.url?.includes("/v1/documents/source")) response.end('{"title":"Notes","body":{"content":[]}}');
        else response.end('{"parents":[]}');
    }, async () => {
        const run = () => createScheduleEntryCollabNotes({ email: state.email!, loadEmail: async () => state, editEmail: async next => { state = { ...next!, email: new Email(undefined, JSON.parse(JSON.stringify(next?.email))) }; return true; }, googleAccessToken: "fixture-only" });
        await assert.rejects(run());
        assert.ok(state.email?.notesCopyIntent);
        await assert.rejects(run(), /unknown|inspect/i);
        assert.equal(copies, 1);
    });
});
