export const REMOTE_READ_ONLY_ENV_NAME = "EMAIL_TOOL_REMOTE_READ_ONLY";

const ENABLED_VALUES = new Set(["1", "true", "yes", "on"]);

export function isRemoteReadOnlyMode(env: Record<string, string | undefined> = process.env): boolean {
    const value = env[REMOTE_READ_ONLY_ENV_NAME]?.trim().toLowerCase();
    return value ? ENABLED_VALUES.has(value) : false;
}

export function isRemoteWriteMethod(method: string): boolean {
    return method !== "GET" && method !== "HEAD";
}

export function getRemoteReadOnlyMessage(action: string): string {
    return `[REMOTE-READ-ONLY] Blocked remote mutation: ${action}`;
}

export function warnRemoteMutationBlocked(action: string): void {
    console.warn(getRemoteReadOnlyMessage(action));
}
