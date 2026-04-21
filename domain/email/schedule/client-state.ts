import { EMAILS_IN_PAGE, Session } from "@/domain/email/schedule/sessions";
import type { EditorState, Email } from "@/domain/schema";
import { normalizeName } from "@/domain/variables/normalize";

export type ScheduledEmailEntry = {
    email?: Email | undefined;
    session?: Session | undefined;
    emailType?: string | undefined;
};

export function buildScheduleCacheKey(sessionOffset: number, searchQuery: string[] | null) {
    return sessionOffset + "+" + (searchQuery?.join(",") ?? "");
}

export function hydrateScheduleEmails(
    data: { emails: string },
    hydrateEmail: (email: Email) => Email,
) {
    const newEmails = JSON.parse(data.emails) ?? [];

    return newEmails.map((entry: ScheduledEmailEntry) => ({
        ...entry,
        email: entry.email ? hydrateEmail(entry.email) : undefined,
        session: entry.session,
    }));
}

export function mergeScheduleEmails(
    previousEmails: ScheduledEmailEntry[] | null,
    newEmails: ScheduledEmailEntry[],
    offset: number,
) {
    let emailsBefore = previousEmails?.slice(0, offset) ?? [];
    if (offset === 0) {
        emailsBefore = [];
    }

    const emailsAfter = previousEmails?.slice(offset + EMAILS_IN_PAGE) ?? [];
    return emailsBefore.concat(newEmails, emailsAfter);
}

export function findSavedStateForEmail(savedStates: EditorState[], email?: Email | null) {
    if (!email?.values || !savedStates) {
        return null;
    }

    const saveName = email.values.resolveValue("Email ID", true);
    return savedStates.find((state) => state && normalizeName(state.email?.name) === normalizeName(saveName)) ?? null;
}
