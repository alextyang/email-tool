import { normalizeScheduleSearchQuery } from "@/domain/email/schedule/browser-state";
import { DAYS_IN_PAST, Session } from "@/domain/email/schedule/sessions";
import type { EditorState, Email } from "@/domain/schema";
import moment from "moment-timezone";

export type ScheduledEmailEntry = {
    email?: Email | undefined;
    session?: Session | undefined;
    emailType?: string | undefined;
};

function matchesSearchQueries(value: unknown, searchQuery: string[]) {
    const normalizedSearchQuery = normalizeScheduleSearchQuery(searchQuery);
    if (normalizedSearchQuery.length === 0) {
        return true;
    }

    const serializedValue = JSON.stringify(value).toLowerCase();
    return normalizedSearchQuery.every((query) => serializedValue.includes(query.toLowerCase()));
}

export function getManualScheduleEntries(
    savedStates: EditorState[],
    loadedEmails: ScheduledEmailEntry[] | null,
    searchQuery: string[],
) {
    return savedStates
        .filter((state) => {
            if (!(state && state.email && state.email.values?.hasValueFor("Creation Type"))) {
                return false;
            }

            const sendDate = state.email.values?.resolveValue("Send Date", true);
            const daysAway = sendDate ? moment.tz(sendDate, "America/New_York").startOf("day")
                .diff(moment.tz("America/New_York").startOf("day"), "days") : null;
            if (daysAway !== null && daysAway < -1 * DAYS_IN_PAST) {
                return false;
            }

            const lastDate = loadedEmails?.[loadedEmails.length - 1]?.email?.values?.resolveValue("Send Date", true);
            if (lastDate && sendDate && moment(sendDate).isAfter(moment(lastDate))) {
                return false;
            }

            return matchesSearchQueries(state.email, searchQuery);
        })
        .map((state) => ({ email: state.email, session: undefined }));
}

export function sortScheduleEntries(entries: ScheduledEmailEntry[]) {
    return [...entries].sort((a, b) => {
        const dateA = moment(a.email?.values?.resolveValue("Send Date", true));
        const dateB = moment(b.email?.values?.resolveValue("Send Date", true));
        return dateA.diff(dateB);
    });
}
