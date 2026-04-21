import { randomBytes } from "node:crypto";

export const GOOGLE_OAUTH_STATE_COOKIE = "email_tool_google_oauth_state";

export function createGoogleOAuthState(): string {
    return randomBytes(32).toString("base64url");
}
