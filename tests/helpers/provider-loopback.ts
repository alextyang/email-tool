import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { createServer, type RequestListener } from "node:http";
import { createRequire } from "node:module";

// Next normally provides this global before loading its server-action runtime.
Object.assign(globalThis, { AsyncLocalStorage });

export async function withProviderLoopback(handler: RequestListener, action: () => Promise<void>) {
    const server = createServer(handler);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    assert(address && typeof address !== "string");
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (input, init) => {
        const url = new URL(String(input));
        assert(["api.airtable.com", "www.googleapis.com", "docs.googleapis.com", "api.notion.com", "pdf.centercentre.com", "centercentre.api-us1.com", "campaigns-backend.cluster.app-us1.com"].includes(url.hostname), `Unexpected provider: ${url.hostname}`);
        return originalFetch(`http://127.0.0.1:${address.port}${url.pathname}${url.search}`, { ...init, headers: { "content-type": "application/json" } });
    };
    try {
        const require = createRequire(import.meta.url);
        const { workAsyncStorage } = require("next/dist/server/app-render/work-async-storage.external.js");
        await workAsyncStorage.run({ route: "/acceptance", incrementalCache: {}, pendingRevalidatedTags: [] }, action);
    } finally {
        globalThis.fetch = originalFetch;
        server.closeAllConnections();
        await new Promise<void>(resolve => server.close(() => resolve()));
    }
}
