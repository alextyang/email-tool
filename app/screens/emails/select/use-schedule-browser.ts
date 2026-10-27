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
    try { storage.saveString(SCHEDULE_SEARCH_KEY, serializeScheduleSearch(searchQuery)); } catch { /* Nonessential preference storage. */ }
}

export function loadHideFinishedPreference(storage: Pick<ScheduleBrowserStorage, "loadString">) {
    return storage.loadString("hideFinished") === "true";
}

export function saveHideFinishedPreference(
    storage: Pick<ScheduleBrowserStorage, "saveString">,
    hideFinished: boolean,
) {
    try { storage.saveString("hideFinished", hideFinished ? "true" : "false"); } catch { /* Nonessential preference storage. */ }
}

export function clearStoredSchedulePages(storage: Pick<ScheduleBrowserStorage, "listKeys" | "removeItem">) {
    getScheduleCacheKeys(storage.listKeys()).forEach((key) => storage.removeItem(key));
}

// Keep the last usable schedule while a refresh or a newer query is in flight.
export function useScheduleBrowser(savedStates: Array<{ step: number; email?: Email }>) {
    const [loadedEmails, setLoadedEmails] = useState<ScheduledEmailRow[] | null>(null);
    const totalEmails = useRef(0);
    const isLoading = useRef(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [sessionOffset, setSessionOffset] = useState(0);
    const [revision, setRevision] = useState(0);
    const refreshRequested = useRef(false);
    const loadedSessions = useRef<string[]>([]);
    const ref = useRef<HTMLDivElement | null>(null);
    const [initialScroll] = useState(() => restoreScheduleScrollTop(browserScheduleStorage.loadString(SCHEDULE_SCROLL_KEY)));
    const restoreTarget = useRef(initialScroll);
    const [hideFinished, setHideFinished] = useState(() => loadHideFinishedPreference(browserScheduleStorage));
    const [searchQuery, setSearchQuery] = useState<string[]>(() => loadStoredScheduleSearch(browserScheduleStorage));
    const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
    const [createManual, setCreateManual] = useState(false);

    useEffect(() => { saveHideFinishedPreference(browserScheduleStorage, hideFinished); }, [hideFinished]);

    useEffect(() => {
        let cancelled = false;
        const controller = new AbortController();
        const refresh = refreshRequested.current;
        const timeout = setTimeout(async () => {
            const cacheKey = sessionOffset + "+" + searchQuery.join(",");
            if (!refresh && loadedSessions.current.includes(cacheKey)) { isLoading.current = false; setLoading(false); return; }
            isLoading.current = true;
            setLoading(true);
            try {
                const page = await loadScheduledEmailPage({
                    sessionOffset, refresh, searchQuery, storage: browserScheduleStorage,
                    fetchSchedule: input => fetch(input, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]) }),
                    hydrateEmail: email => new Email(email.values, email),
                });
                if (cancelled) return;
                loadedSessions.current = appendLoadedSchedulePage(loadedSessions.current, page.cacheKey);
                totalEmails.current = page.totalEmails;
                setLoadedEmails(previous => (page.data.offset === 0 ? [] : previous?.slice(0, page.data.offset) ?? []).concat(page.emails));
                setError("");
                if (refresh) setLastRefreshed(moment().toDate());
                refreshRequested.current = false;
            } catch {
                if (!cancelled) setError("The schedule could not be updated. Previously loaded emails are still available.");
            } finally {
                if (!cancelled) { isLoading.current = false; setLoading(false); }
            }
        }, 400);
        return () => { cancelled = true; clearTimeout(timeout); controller.abort(); };
    }, [revision, searchQuery, sessionOffset]);

    const handleScroll = useCallback(() => {
        const viewport = ref.current;
        if (!loadedEmails || !viewport || restoreTarget.current !== null) return;
        try { browserScheduleStorage.saveString(SCHEDULE_SCROLL_KEY, String(viewport.scrollTop)); } catch { /* A cache failure must not block the list. */ }
        if (!isLoading.current && loadedEmails.length < totalEmails.current && shouldRequestNextSchedulePage({
            scrollTop: viewport.scrollTop, clientHeight: viewport.clientHeight, scrollHeight: viewport.scrollHeight,
        })) {
            isLoading.current = true;
            setSessionOffset(previous => getNextScheduleOffset(previous, totalEmails.current));
        }
    }, [loadedEmails]);

    useEffect(() => {
        const frame = requestAnimationFrame(() => {
            const viewport = ref.current;
            if (!viewport || !loadedEmails) return;
            const target = restoreTarget.current;
            if (target !== null) {
                viewport.scrollTo(0, target);
                if (viewport.scrollHeight - viewport.clientHeight < target && loadedEmails.length < totalEmails.current) {
                    if (!isLoading.current) {
                        isLoading.current = true;
                        setSessionOffset(previous => getNextScheduleOffset(previous, totalEmails.current));
                    }
                    return;
                }
                restoreTarget.current = null;
            }
            handleScroll();
        });
        return () => cancelAnimationFrame(frame);
    }, [loadedEmails, loading, handleScroll, searchQuery]);

    const handleRefresh = useCallback(() => {
        refreshRequested.current = true;
        loadedSessions.current = [];
        try { clearStoredSchedulePages(browserScheduleStorage); } catch { /* Refresh can bypass inaccessible cache storage. */ }
        setSessionOffset(0);
        setRevision(previous => previous + 1);
    }, []);

    const handleSearch = useCallback((query: string[]) => {
        saveStoredScheduleSearch(browserScheduleStorage, query);
        restoreTarget.current = 0;
        loadedSessions.current = [];
        isLoading.current = true;
        setLoading(true);
        setSessionOffset(0);
        setSearchQuery(query);
    }, []);

    const manualEmails = useMemo(() => getManualScheduleEntries(savedStates, loadedEmails, searchQuery), [loadedEmails, savedStates, searchQuery]);
    const sessionsByEmail = useMemo(() => loadedEmails ? sortScheduleEntries(loadedEmails.concat(manualEmails)) : null, [loadedEmails, manualEmails]);
    return {
        createManual, closeManualCreator: () => setCreateManual(false), openManualCreator: () => setCreateManual(true),
        handleRefresh, handleScroll, handleSearch, hideFinished, lastRefreshed, loadedEmails, loading, error,
        ref, searchQuery, sessionsByEmail, setHideFinished, totalEmails: totalEmails.current,
    };
}
