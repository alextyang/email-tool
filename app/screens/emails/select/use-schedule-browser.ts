"use client";

import {
    hasStringInLocalStorage,
    listKeysInLocalStorage,
    loadStringFromLocalStorage,
    saveStringToLocalStorage,
} from "@/domain/browser/localStorage";
import { Email } from "@/domain/schema";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    parseStoredScheduleSearch,
    serializeScheduleSearch,
    shouldRequestNextSchedulePage,
} from "@/domain/email/schedule/browser-state";
import { Session } from "@/domain/email/schedule/sessions";
import {
    appendLoadedSchedulePage,
    getNextScheduleOffset,
    getScheduleCacheKeys,
    loadScheduledEmailPage,
    restoreScheduleScrollTop,
    shouldSkipSchedulePageLoad,
    SCHEDULE_SCROLL_KEY,
    SCHEDULE_SEARCH_KEY,
} from "@/domain/email/schedule/orchestration";
import { getManualScheduleEntries, sortScheduleEntries } from "@/domain/email/schedule/selectors";
import moment from "moment-timezone";

export type ScheduleBrowserStorage = {
    hasString(key: string): boolean;
    loadString(key: string): string;
    saveString(key: string, value: string): void;
    listKeys(): string[];
    removeItem(key: string): void;
};

const browserScheduleStorage: ScheduleBrowserStorage = {
    hasString: hasStringInLocalStorage,
    loadString: loadStringFromLocalStorage,
    saveString: saveStringToLocalStorage,
    listKeys: listKeysInLocalStorage,
    removeItem: (key: string) => {
        if (typeof window === "undefined") return;
        window.localStorage.removeItem(key);
    },
};

type ScheduledEmailRow = {
    email?: Email;
    session?: Session;
    emailType?: string;
};

// Persist filters separately from cached pages.
export function loadStoredScheduleSearch(storage: ScheduleBrowserStorage) {
    return parseStoredScheduleSearch(
        storage.hasString(SCHEDULE_SEARCH_KEY)
            ? storage.loadString(SCHEDULE_SEARCH_KEY)
            : "[]",
    );
}

export function saveStoredScheduleSearch(storage: ScheduleBrowserStorage, searchQuery: string[] | null) {
    storage.saveString(SCHEDULE_SEARCH_KEY, serializeScheduleSearch(searchQuery));
}

export function loadHideFinishedPreference(storage: Pick<ScheduleBrowserStorage, "loadString">) {
    return storage.loadString("hideFinished") === "true";
}

export function saveHideFinishedPreference(
    storage: Pick<ScheduleBrowserStorage, "saveString">,
    hideFinished: boolean,
) {
    storage.saveString("hideFinished", hideFinished ? "true" : "false");
}

export function clearStoredSchedulePages(storage: Pick<ScheduleBrowserStorage, "listKeys" | "removeItem">) {
    getScheduleCacheKeys(storage.listKeys()).forEach((key) => storage.removeItem(key));
}

// Own local storage, paging, and scroll state for the schedule screen.
export function useScheduleBrowser(savedStates: Array<{ step: number; email?: Email }>) {
    const [loadedEmails, setLoadedEmails] = useState<ScheduledEmailRow[] | null>(null);
    const totalEmails = useRef<number>(0);
    const isLoading = useRef(false);
    const [sessionOffset, setSessionOffset] = useState<number>(0);
    const [refresh, setRefresh] = useState(false);
    const loadedSessions = useRef<string[]>([]);
    const inBoundary = useRef<boolean>(false);
    const ref = useRef<HTMLDivElement | null>(null);

    const [hideFinished, setHideFinished] = useState(() => loadHideFinishedPreference(browserScheduleStorage));
    const [searchQuery, setSearchQuery] = useState<string[]>(() => loadStoredScheduleSearch(browserScheduleStorage));
    const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
    const [createManual, setCreateManual] = useState(false);

    useEffect(() => {
        saveHideFinishedPreference(browserScheduleStorage, hideFinished);
    }, [hideFinished]);

    useEffect(() => {
        async function fetchSchedule() {
            if (refresh) {
                setSessionOffset(0);
                loadedSessions.current = [];
                clearStoredSchedulePages(browserScheduleStorage);
            }

            saveStoredScheduleSearch(browserScheduleStorage, searchQuery);
            const cacheKey = sessionOffset + "+" + (searchQuery?.join(",") ?? "");
            if (shouldSkipSchedulePageLoad({
                refresh,
                isLoading: isLoading.current,
                loadedPages: loadedSessions.current,
                cacheKey,
            })) {
                return;
            }

            isLoading.current = true;

            try {
                const page = await loadScheduledEmailPage({
                    sessionOffset,
                    refresh,
                    searchQuery,
                    storage: {
                        hasString: browserScheduleStorage.hasString,
                        loadString: browserScheduleStorage.loadString,
                        saveString: browserScheduleStorage.saveString,
                    },
                    fetchSchedule: (input) => fetch(input),
                    hydrateEmail: (email) => new Email(email.values, email),
                });

                loadedSessions.current = appendLoadedSchedulePage(loadedSessions.current, page.cacheKey);
                totalEmails.current = page.totalEmails;
                setLoadedEmails((prev) => {
                    // Replace the current page slice to avoid duplicate rows.
                    let emailsBefore = prev?.slice(0, page.data.offset) ?? [];
                    if (page.data.offset === 0) {
                        emailsBefore = [];
                    }

                    const emailsAfter = prev?.slice(page.data.offset + page.emails.length) ?? [];
                    return emailsBefore.concat(page.emails, emailsAfter);
                });

                if (refresh) {
                    setLastRefreshed(moment().toDate());
                }
            } finally {
                isLoading.current = false;
                setRefresh(false);
            }
        }

        const timeout = setTimeout(() => {
            void fetchSchedule();
        }, 400);

        return () => clearTimeout(timeout);
    }, [refresh, searchQuery, sessionOffset]);

    const handleScroll = useCallback(() => {
        if (!loadedEmails || !ref.current) return;

        const clientHeight = ref.current.getBoundingClientRect().height;
        const scrollTop = ref.current.scrollTop;
        const scrollHeight = ref.current.scrollHeight;
        browserScheduleStorage.saveString(SCHEDULE_SCROLL_KEY, String(scrollTop));

        if (shouldRequestNextSchedulePage({ scrollTop, clientHeight, scrollHeight })) {
            if (inBoundary.current || isLoading.current) return;

            inBoundary.current = true;
            setSessionOffset((prevCount) => getNextScheduleOffset(prevCount, totalEmails.current ?? 0));
            return;
        }

        inBoundary.current = false;
    }, [loadedEmails]);

    useEffect(() => {
        handleScroll();
    }, [handleScroll]);

    useEffect(() => {
        const timeout = setTimeout(() => {
            // Restore scroll after the list has rendered.
            const scrollTop = restoreScheduleScrollTop(
                browserScheduleStorage.loadString(SCHEDULE_SCROLL_KEY),
            );
            if (ref.current && scrollTop !== null) {
                ref.current.scrollTo(0, scrollTop);
            }
        }, 1000);

        return () => clearTimeout(timeout);
    }, [loadedEmails]);

    const handleRefresh = useCallback(() => {
        setLoadedEmails(null);
        setSessionOffset(0);
        setRefresh(true);
    }, []);

    const handleSearch = useCallback((nextSearchQuery: string[]) => {
        setSearchQuery(nextSearchQuery);
        setSessionOffset(0);
        setLoadedEmails(null);
    }, []);

    const openManualCreator = useCallback(() => {
        setCreateManual(true);
    }, []);

    const closeManualCreator = useCallback(() => {
        setCreateManual(false);
    }, []);

    const manualEmails = useMemo(() => {
        return getManualScheduleEntries(savedStates, loadedEmails, searchQuery ?? []);
    }, [loadedEmails, savedStates, searchQuery]);

    const sessionsByEmail = useMemo(() => {
        if (!loadedEmails) return null;
        return sortScheduleEntries(loadedEmails.concat(manualEmails));
    }, [loadedEmails, manualEmails]);

    return {
        createManual,
        closeManualCreator,
        handleRefresh,
        handleScroll,
        handleSearch,
        hideFinished,
        lastRefreshed,
        loadedEmails,
        openManualCreator,
        ref,
        searchQuery,
        sessionsByEmail,
        setHideFinished,
        totalEmails: totalEmails.current,
    };
}
