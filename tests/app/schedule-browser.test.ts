import assert from "node:assert/strict";
import test from "node:test";

import {
    clearStoredSchedulePages,
    loadHideFinishedPreference,
    loadStoredScheduleSearch,
    saveHideFinishedPreference,
    saveStoredScheduleSearch,
    type ScheduleBrowserStorage,
} from "../../app/screens/emails/select/use-schedule-browser";

function createStorage(initial: Record<string, string> = {}): ScheduleBrowserStorage {
    const store = new Map(Object.entries(initial));

    return {
        hasString(key: string) {
            return store.has(key);
        },
        loadString(key: string) {
            return store.get(key) ?? "";
        },
        saveString(key: string, value: string) {
            store.set(key, value);
        },
        listKeys() {
            return [...store.keys()];
        },
        removeItem(key: string) {
            store.delete(key);
        },
    };
}

test("schedule browser storage helpers load and save persisted filter state", () => {
    const storage = createStorage({
        scheduleSearch: '["review","campaign"]',
    });

    assert.deepEqual(loadStoredScheduleSearch(storage), ["review", "campaign"]);

    saveStoredScheduleSearch(storage, ["qa", "manual"]);
    assert.equal(storage.loadString("scheduleSearch"), '["qa","manual"]');
});

test("schedule browser storage helpers persist hide-finished preference", () => {
    const storage = createStorage();

    assert.equal(loadHideFinishedPreference(storage), false);
    saveHideFinishedPreference(storage, true);
    assert.equal(loadHideFinishedPreference(storage), true);
});

test("clearStoredSchedulePages removes only cached schedule pages", () => {
    const storage = createStorage({
        "schedule?0+": "cached-page",
        "schedule?20+review": "cached-page-2",
        hideFinished: "true",
    });

    clearStoredSchedulePages(storage);

    assert.deepEqual(storage.listKeys(), ["hideFinished"]);
});
