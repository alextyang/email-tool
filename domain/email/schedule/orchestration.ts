import { Email } from "@/domain/schema";
import { createScheduleRequestParams } from "./browser-state";
import { buildScheduleCacheKey, hydrateScheduleEmails, ScheduledEmailEntry } from "./client-state";
import { ScheduleSuccessResponse } from "./contracts";
import { EMAILS_IN_PAGE } from "./sessions";

export const SCHEDULE_CACHE_PREFIX = "schedule?";
export const SCHEDULE_SCROLL_KEY = "scheduleScroll";
export const SCHEDULE_SEARCH_KEY = "scheduleSearch";

type ScheduleLoaderStorage = {
    hasString(key: string): boolean;
    loadString(key: string): string;
    saveString(key: string, value: string): void;
};

type ScheduleFetcher = (input: string) => Promise<{
    ok: boolean;
    json(): Promise<ScheduleSuccessResponse>;
}>;

export function getScheduleCacheStorageKey(cacheKey: string) {
    return SCHEDULE_CACHE_PREFIX + cacheKey;
}

export function isScheduleCacheStorageKey(key: string) {
    return key.startsWith(SCHEDULE_CACHE_PREFIX);
}

export function getScheduleCacheKeys(keys: string[]) {
    return keys.filter(isScheduleCacheStorageKey);
}

export function appendLoadedSchedulePage(loadedPages: string[], cacheKey: string) {
    return loadedPages.includes(cacheKey) ? loadedPages : [...loadedPages, cacheKey];
}

export function shouldSkipSchedulePageLoad({
    refresh,
    isLoading,
    loadedPages,
    cacheKey,
}: {
    refresh: boolean;
    isLoading: boolean;
    loadedPages: string[];
    cacheKey: string;
}) {
    return !refresh && (isLoading || loadedPages.includes(cacheKey));
}

export function getNextScheduleOffset(currentOffset: number, totalEmails: number) {
    return Math.min(currentOffset + EMAILS_IN_PAGE, totalEmails);
}

export function restoreScheduleScrollTop(savedScroll: string | null | undefined) {
    if (!savedScroll) return null;

    const parsedScroll = Number.parseInt(savedScroll, 10);
    return Number.isFinite(parsedScroll) ? parsedScroll : null;
}

export async function loadScheduledEmailPage({
    sessionOffset,
    refresh,
    searchQuery,
    storage,
    fetchSchedule,
    hydrateEmail,
}: {
    sessionOffset: number;
    refresh: boolean;
    searchQuery: string[] | null;
    storage: ScheduleLoaderStorage;
    fetchSchedule: ScheduleFetcher;
    hydrateEmail: (email: Email) => Email;
}) {
    const params = createScheduleRequestParams(sessionOffset, refresh, searchQuery);
    const cacheKey = buildScheduleCacheKey(sessionOffset, searchQuery);
    const storageKey = getScheduleCacheStorageKey(cacheKey);

    let data: ScheduleSuccessResponse["data"] | undefined;

    if (!refresh && storage.hasString(storageKey)) {
        try {
            const cached = JSON.parse(storage.loadString(storageKey));
            if (cached.offset === sessionOffset && Number.isFinite(cached.totalEmails) && typeof cached.emails === "string" && Array.isArray(JSON.parse(cached.emails))) data = cached;
        } catch { /* Replace damaged cache with the actual schedule response. */ }
    }
    if (!data) {
        const response = await fetchSchedule("/api/schedule?" + params.toString());
        const payload = await response.json();

        if (!response.ok || !payload.ok) {
            throw new Error("Failed to load schedule.");
        }

        data = payload.data;
        try { storage.saveString(storageKey, JSON.stringify(data)); } catch { /* Rendering does not depend on cache writes. */ }
    }

    return {
        cacheKey,
        data,
        totalEmails: data.totalEmails ?? 0,
        emails: hydrateScheduleEmails(data, hydrateEmail) as ScheduledEmailEntry[],
    };
}
