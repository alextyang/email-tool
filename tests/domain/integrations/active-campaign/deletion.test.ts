import { withProviderLoopback } from "../../../helpers/provider-loopback";
import assert from "node:assert/strict";
import test from "node:test";

test("provider deletion only confirms a completed, valid response", async () => {
    const { deleteTemplate, deleteCampaign } = await import("../../../../domain/integrations/active-campaign/api");
    let status = 503;
    let body = '{"error":"unavailable"}';
    await withProviderLoopback((_request, response) => { response.writeHead(status, { "content-type": "application/json" }); response.end(body); }, async () => {
        for (const remove of [() => deleteTemplate("12345"), () => deleteCampaign("12345", "fixture-only")]) {
            for (const fixture of [[503, '{"error":"unavailable"}'], [403, '{"errors":["denied"]}'], [200, "broken JSON"], [200, '{"success":false}'], [200, '{"unrelated":"payload"}'], [200, '{"success":"false"}'], [202, '{}']] as const) {
                [status, body] = fixture;
                assert.equal(await remove(), false, `HTTP ${status}: ${body} is not confirmed deletion`);
            }
            status = 204; body = "";
            assert.equal(await remove(), true);
            status = 200; body = "{}";
            assert.equal(await remove(), true);
        }
    });
});
