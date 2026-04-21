import assert from "node:assert/strict";
import test from "node:test";

import {
    addAirtableIdToEmailState,
    getCurrentEmailName,
    getReviewedEmailNames,
    isPreApprovedTemplate,
    reconstructEmail,
    reconstructEmails,
    saveCurrentEmailName,
    saveScheduleOpen,
    upsertEditorState,
} from "../../../../domain/email/save/saveData";

function mockSessionStorage(): Storage {
    const store = new Map<string, string>();

    return {
        getItem(key: string) {
            return store.has(key) ? store.get(key) ?? null : null;
        },
        setItem(key: string, value: string) {
            store.set(key, value);
        },
        removeItem(key: string) {
            store.delete(key);
        },
        clear() {
            store.clear();
        },
        key(index: number) {
            return [...store.keys()][index] ?? null;
        },
        get length() {
            return store.size;
        },
    };
}

function installWindowWithSessionStorage() {
    const windowStub = { sessionStorage: mockSessionStorage() };
    Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: windowStub,
    });
}

function clearWindowStub() {
    Reflect.deleteProperty(globalThis as object, "window");
}

function createEditorState(name: string, overrides: Record<string, unknown> = {}) {
    return {
        step: 1,
        email: {
            name,
            uuid: name + "-uuid",
            ...overrides,
        },
    };
}

test("saveCurrentEmailName, getCurrentEmailName, and saveScheduleOpen round-trip through session storage", async (t) => {
    installWindowWithSessionStorage();
    t.after(() => {
        clearWindowStub();
    });

    saveCurrentEmailName("Weekly Update");
    assert.equal(getCurrentEmailName(), "Weekly Update");

    await saveScheduleOpen();
    assert.equal(getCurrentEmailName(), "");
});

test("getReviewedEmailNames returns only matching unreviewed save names", () => {
    const reviewedEmails = getReviewedEmailNames([
        createEditorState("Email A"),
        createEditorState("Email B", { isReviewed: true }),
        createEditorState("Email C"),
        { step: 0 },
    ] as never, ["Email A-uuid", "Email C-uuid"]);

    assert.deepEqual(reviewedEmails, ["Email A", "Email C"]);
});

test("upsertEditorState appends new saves and replaces existing ones", () => {
    const originalSaves = [
        createEditorState("Email A"),
        createEditorState("Email B"),
    ] as never;

    const appended = upsertEditorState(originalSaves, createEditorState("Email C") as never, -1);
    const replaced = upsertEditorState(originalSaves, createEditorState("Email B", { airtableId: "rec123" }) as never, 1);

    assert.equal(appended.length, 3);
    assert.equal(appended[2].email?.name, "Email C");
    assert.equal(replaced.length, 2);
    assert.equal(replaced[1].email?.airtableId, "rec123");
});

test("addAirtableIdToEmailState updates only the matching saved email", () => {
    const saves = [
        createEditorState("Email A"),
        createEditorState("Email B"),
    ] as never;

    const updatedSaves = addAirtableIdToEmailState(saves, "rec123", "Email B");

    assert.equal(updatedSaves[0].email?.airtableId, undefined);
    assert.equal(updatedSaves[1].email?.airtableId, "rec123");
    assert.deepEqual(addAirtableIdToEmailState(saves, "Email A", "Email A"), saves);
});

test("reconstructEmail and reconstructEmails keep identity fields while rebuilding email objects", () => {
    const state = createEditorState("Saved Email", { airtableId: "rec123", template: "template-a" }) as never;

    const reconstructedState = reconstructEmail(state);
    const reconstructedStates = reconstructEmails([state] as never);

    assert.equal(reconstructedState.email?.name, "Saved Email");
    assert.equal(reconstructedState.email?.airtableId, "rec123");
    assert.equal(reconstructedStates[0].email?.template, "template-a");
});

test("isPreApprovedTemplate requires more than three matching saved emails", () => {
    const saves = [
        createEditorState("One", { template: "template-a" }),
        createEditorState("Two", { template: "template-a" }),
        createEditorState("Three", { template: "template-a" }),
        createEditorState("Four", { template: "template-a" }),
        createEditorState("Five", { template: "template-b" }),
    ] as never;

    assert.equal(isPreApprovedTemplate("template-a", saves), true);
    assert.equal(isPreApprovedTemplate("template-b", saves), false);
    assert.equal(isPreApprovedTemplate(undefined, saves), false);
});
