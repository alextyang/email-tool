import assert from "node:assert/strict";
import test from "node:test";

import { GET } from "../../../../app/api/google/auth-url/route";
import {
    GOOGLE_OAUTH_STATE_COOKIE,
    createGoogleOAuthState,
} from "../../../../domain/integrations/google-drive/oauth-state";

test("createGoogleOAuthState returns high-entropy URL-safe state", () => {
    const state = createGoogleOAuthState();

    assert.match(state, /^[A-Za-z0-9_-]{43}$/);
});

test("Google auth URL redirects with OAuth state and stores it in an HTTP-only cookie", async (t) => {
    process.env.GOOGLE_CLIENT_ID = "client-id";
    process.env.GOOGLE_REDIRECT_URI = "http://localhost:3000/oauth/callback";
    t.after(() => {
        delete process.env.GOOGLE_CLIENT_ID;
        delete process.env.GOOGLE_REDIRECT_URI;
    });

    const response = await GET();
    const redirectUrl = new URL(response.headers.get("location") ?? "");
    const state = redirectUrl.searchParams.get("state");
    const setCookie = response.headers.get("set-cookie") ?? "";

    assert.equal(response.status, 307);
    assert.equal(redirectUrl.origin, "https://accounts.google.com");
    assert.equal(redirectUrl.pathname, "/o/oauth2/v2/auth");
    assert.equal(redirectUrl.searchParams.get("client_id"), "client-id");
    assert.equal(redirectUrl.searchParams.get("redirect_uri"), "http://localhost:3000/oauth/callback");
    assert.match(state ?? "", /^[A-Za-z0-9_-]{43}$/);
    assert.match(setCookie, new RegExp(`${GOOGLE_OAUTH_STATE_COOKIE}=${state}`));
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=lax/i);
});

test("Google auth URL reports missing OAuth configuration", async (t) => {
    const previousClientId = process.env.GOOGLE_CLIENT_ID;
    const previousRedirectUri = process.env.GOOGLE_REDIRECT_URI;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_REDIRECT_URI;
    t.after(() => {
        if (previousClientId === undefined) {
            delete process.env.GOOGLE_CLIENT_ID;
        } else {
            process.env.GOOGLE_CLIENT_ID = previousClientId;
        }

        if (previousRedirectUri === undefined) {
            delete process.env.GOOGLE_REDIRECT_URI;
        } else {
            process.env.GOOGLE_REDIRECT_URI = previousRedirectUri;
        }
    });

    const response = await GET();
    const payload = await response.json();

    assert.equal(response.status, 500);
    assert.deepEqual(payload, { error: "Missing Google OAuth configuration." });
});
