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
        const started = performance.now();
        const outcomes = await Promise.allSettled([
            ac_fetch("https://centercentre.api-us1.com/api/3/templates", { method: "GET" }),
            getGoogleDocContentByUrl("https://docs.google.com/document/d/source/edit", "fixture-only"),
        ]);
        assert.ok(performance.now() - started < 180, "Provider requests must not outlive their configured deadline");
        assert.equal(outcomes[0].status, "rejected");
        assert.ok(outcomes[1].status === "fulfilled" && !outcomes[1].value.success);
    });
});
