/** Bound both response headers and body reads; never retry a write here. */
export function providerFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
    const configured = Number(process.env.EMAIL_TOOL_PROVIDER_TIMEOUT_MS ?? 20_000);
    const milliseconds = Number.isFinite(configured) ? Math.min(60_000, Math.max(1, configured)) : 20_000;
    const deadline = AbortSignal.timeout(milliseconds);
    const signal = init.signal ? AbortSignal.any([init.signal, deadline]) : deadline;
    return fetch(input, { ...init, signal });
}
