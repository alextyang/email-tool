import assert from "node:assert/strict";
import test from "node:test";

import {
    appendLoadedSchedulePage,
    getNextScheduleOffset,
    getScheduleCacheKeys,
    getScheduleCacheStorageKey,
    isScheduleCacheStorageKey,
    loadScheduledEmailPage,
    restoreScheduleScrollTop,
    shouldSkipSchedulePageLoad,
} from "../../../../domain/email/schedule/orchestration";

test("schedule orchestration identifies cache keys and restores scroll positions", () => {
    assert.equal(getScheduleCacheStorageKey("20+review"), "schedule?20+review");
    assert.equal(isScheduleCacheStorageKey("schedule?20+review"), true);
    assert.equal(isScheduleCacheStorageKey("other-key"), false);
    assert.deepEqual(
        getScheduleCacheKeys(["schedule?0+", "other-key", "schedule?20+review"]),
        ["schedule?0+", "schedule?20+review"],
    );
    assert.equal(restoreScheduleScrollTop("240"), 240);
    assert.equal(restoreScheduleScrollTop("not-a-number"), null);
    assert.equal(restoreScheduleScrollTop(undefined), null);
});

test("schedule orchestration tracks loaded pages and next offsets", () => {
    assert.deepEqual(appendLoadedSchedulePage([], "0+"), ["0+"]);
    assert.deepEqual(appendLoadedSchedulePage(["0+"], "0+"), ["0+"]);
    assert.equal(getNextScheduleOffset(0, 250), 100);
    assert.equal(getNextScheduleOffset(200, 250), 250);
    assert.equal(
        shouldSkipSchedulePageLoad({
            refresh: false,
            isLoading: false,
            loadedPages: ["0+"],
            cacheKey: "0+",
        }),
        true,
    );
    assert.equal(
        shouldSkipSchedulePageLoad({
            refresh: false,
            isLoading: true,
            loadedPages: [],
            cacheKey: "20+",
        }),
        true,
    );
    assert.equal(
        shouldSkipSchedulePageLoad({
            refresh: true,
            isLoading: false,
            loadedPages: ["0+"],
            cacheKey: "0+",
        }),
        false,
    );
});

test("loadScheduledEmailPage prefers cached payloads when refresh is disabled", async () => {
    const storage = {
        hasString: (key: string) => key === "schedule?0+review",
        loadString: () => JSON.stringify({
            emails: JSON.stringify([{ emailType: "campaign", email: { name: "Cached Email" } }]),
            offset: 0,
            totalEmails: 12,
        }),
        saveString: () => {
            throw new Error("cache should not be rewritten when using stored data");
        },
    };

    let fetchCalled = false;
    const page = await loadScheduledEmailPage({
        sessionOffset: 0,
        refresh: false,
        searchQuery: ["review"],
        storage,
        fetchSchedule: async () => {
            fetchCalled = true;
            throw new Error("fetch should not be called when cache exists");
        },
        hydrateEmail: (email) => ({ ...email, name: email.name + " hydrated" }),
    });

    assert.equal(fetchCalled, false);
    assert.equal(page.cacheKey, "0+review");
    assert.equal(page.totalEmails, 12);
    assert.equal(page.emails[0].email?.name, "Cached Email hydrated");
});

test("loadScheduledEmailPage fetches and persists payloads when cache is bypassed", async () => {
    const saves: Array<{ key: string; value: string }> = [];
    const storage = {
        hasString: () => false,
        loadString: () => "",
        saveString: (key: string, value: string) => {
            saves.push({ key, value });
        },
    };

    const page = await loadScheduledEmailPage({
        sessionOffset: 20,
        refresh: true,
        searchQuery: ["newsletter", "review"],
        storage,
        fetchSchedule: async (input: string) => {
            assert.equal(
                input,
                "/api/schedule?sessionOffset=20&refresh=true&searchQuery=newsletter%2Creview",
            );

            return {
                ok: true,
                async json() {
                    return {
                        ok: true,
                        data: {
                            emails: JSON.stringify([{ emailType: "campaign", email: { name: "Fetched Email" } }]),
                            offset: 20,
                            totalEmails: 45,
                        },
                    };
                },
            };
        },
        hydrateEmail: (email) => ({ ...email, name: email.name + " hydrated" }),
    });

    assert.equal(page.cacheKey, "20+newsletter,review");
    assert.equal(page.totalEmails, 45);
    assert.equal(page.emails[0].email?.name, "Fetched Email hydrated");
    assert.deepEqual(saves, [
        {
            key: "schedule?20+newsletter,review",
            value: JSON.stringify({
                emails: JSON.stringify([{ emailType: "campaign", email: { name: "Fetched Email" } }]),
                offset: 20,
                totalEmails: 45,
            }),
        },
    ]);
});
