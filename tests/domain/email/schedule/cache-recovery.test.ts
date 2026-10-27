import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { loadScheduledEmailPage } from "../../../../domain/email/schedule/orchestration";
import { parseStoredScheduleSearch } from "../../../../domain/email/schedule/browser-state";

test("a damaged schedule cache is replaced by a fresh HTTP response", async () => {
    let cached = "damaged cache";
    const server = createServer((_request, response) => {
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify({ ok: true, data: { emails: JSON.stringify([{ email: { name: "Fresh schedule" } }]), offset: 0, totalEmails: 1 } }));
    });
    await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
    const address = server.address();
    assert(address && typeof address !== "string");
    try {
        const result = await loadScheduledEmailPage({ sessionOffset: 0, refresh: false, searchQuery: [], storage: { hasString: () => true, loadString: () => cached, saveString: (_key, value) => { cached = value; } }, fetchSchedule: input => fetch(`http://127.0.0.1:${address.port}${input}`), hydrateEmail: email => email });
        assert.equal(result.emails[0].email?.name, "Fresh schedule");
        assert.equal(JSON.parse(cached).totalEmails, 1);
    } finally { server.closeAllConnections(); await new Promise<void>(done => server.close(() => done())); }
});

test("damaged filter values cannot crash query construction", () => {
    assert.deepEqual(parseStoredScheduleSearch('[null,4,"  Research ",{}]'), ["Research"]);
});
