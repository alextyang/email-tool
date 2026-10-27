import { withProviderLoopback } from "../../helpers/provider-loopback";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";

test("stalled provider reads terminate within the application request budget", async (t) => {
    process.env.EMAIL_TOOL_PROVIDER_TIMEOUT_MS = "35";
    t.after(() => { delete process.env.EMAIL_TOOL_PROVIDER_TIMEOUT_MS; });
    const { ac_fetch } = await import("../../../domain/integrations/active-campaign/api");
    const { getGoogleDocContentByUrl } = await import("../../../domain/integrations/google-drive/googleActions");
    await withProviderLoopback(async (_request, response) => {
        await delay(220);
        response.writeHead(200, { "content-type": "application/json" });
        response.end('{"title":"Late document","body":{"content":[]}}');
    }, async () => {
        const outcomes = await Promise.allSettled([
            ac_fetch("https://centercentre.api-us1.com/api/3/templates", { method: "GET" }),
            getGoogleDocContentByUrl("https://docs.google.com/document/d/source/edit", "fixture-only"),
        ]);
        assert.equal(outcomes[0].status, "rejected");
        assert.ok(outcomes[1].status === "fulfilled" && !outcomes[1].value.success);
    });
});

test("the real Notion SDK uses the bounded transport and preserves its HTTP payload", async (t) => {
    const previous = process.env.NOTION_TOKEN;
    process.env.NOTION_TOKEN = "fixture-only";
    t.after(() => { if (previous === undefined) delete process.env.NOTION_TOKEN; else process.env.NOTION_TOKEN = previous; });
    const { deleteNotionCard } = await import("../../../domain/integrations/notion/notionActions");
    await withProviderLoopback(async (request, response) => {
        let body = ""; for await (const chunk of request) body += chunk;
        assert.equal(request.method, "PATCH");
        assert.equal(JSON.parse(body).archived, true);
        response.writeHead(200, { "content-type": "application/json" });
        response.end('{"object":"page","id":"fixture-page"}');
    }, async () => {
        const result = await deleteNotionCard("fixture-page");
        assert.equal(result.success, true);
        assert.equal(result.id, "fixture-page");
    });
});
