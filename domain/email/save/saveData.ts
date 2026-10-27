import { createContext } from "react";
import { listKeysInLocalStorage, loadStringFromLocalStorage, loadStringFromSessionStorage, removeStringFromLocalStorage, saveStringToLocalStorage, saveStringToSessionStorage } from "../../browser/localStorage";
import { deleteEmailStateRecord, listReviewedEmails, loadAirtableSave, loadAirtableSaves, saveStateToAirtable } from "../../integrations/airtable/saveActions";
import { EditorState, Email, Saves } from "../../schema";

const DEBUG = false;

type LoadSaveById = (id?: string, uuid?: string) => Promise<EditorState | undefined>;
type DeleteSaveById = (id?: string) => Promise<boolean>;
type SaveEditedState = (editedState?: EditorState) => Promise<boolean>;

const noopLoadSaveById: LoadSaveById = async () => undefined;
const noopDeleteSaveById: DeleteSaveById = async () => false;
const noopSaveEditedState: SaveEditedState = async () => false;

const CURRENT_EMAIL_NAME_KEY = "currentEmail";
const CURRENT_DRAFT_KEY = "currentEmailDraft";
const saveQueues = new Map<string, Promise<unknown>>();
const deletedDrafts = new Set<string>();

export function draftKey(state: EditorState): string {
    return state.email?.uuid ?? state.email?.airtableId ?? state.email?.name ?? "";
}

export function isDraftDeleted(state: EditorState) { return deletedDrafts.has(draftKey(state)); }

/** Keep the latest complete edit recoverable before awaiting a provider. */
export function saveEditorDraft(state: EditorState, isCurrent = true): boolean {
    const key = draftKey(state);
    if (!key || state.email?.isShortened || deletedDrafts.has(key)) return false;
    try {
        const serialized = JSON.stringify(state);
        saveStringToLocalStorage(`emailDraft:${key}`, serialized);
        if (isCurrent) {
            saveStringToSessionStorage(CURRENT_DRAFT_KEY, key);
            saveCurrentEmailName(state.email?.name ?? "");
            saveStringToSessionStorage("currentEmailUUID", state.email?.uuid ?? "");
        }
        return loadStringFromLocalStorage(`emailDraft:${key}`) === serialized;
    } catch {
        return false;
    }
}

const debugLog = (...args: unknown[]) => {
    if (DEBUG) {
        console.log(...args);
    }
};

export const SavedEmailsContext = createContext<[Saves, LoadSaveById, DeleteSaveById, SaveEditedState]>([
    [],
    noopLoadSaveById,
    noopDeleteSaveById,
    noopSaveEditedState,
]);

export async function saveScheduleOpen() {
    saveCurrentEmailName("");
    saveStringToSessionStorage(CURRENT_DRAFT_KEY, "");
    saveStringToSessionStorage("currentEmailUUID", "");
}

export async function markReviewedEmails(saves: Saves) {
    debugLog("[SAVE] Marking reviewed emails", saves);

    const reviewedIds = await listReviewedEmails();
    const reviewedEmails = getReviewedEmailNames(saves, reviewedIds);

    debugLog("[SAVE] Reviewed emails", reviewedEmails);
    return reviewedEmails;
}

export async function recoverCurrentEditorState(): Promise<EditorState> {
    try {
        const key = loadStringFromSessionStorage(CURRENT_DRAFT_KEY);
        const local = loadStringFromLocalStorage(`emailDraft:${key}`);
        if (key && local) {
            const draft = JSON.parse(local) as EditorState;
            if (draftKey(draft) === key && !draft.email?.isShortened) return reconstructEmail(draft);
        }
    } catch {
        // An inaccessible/corrupt local backup must not prevent remote recovery.
    }
    const currentEmailName = getCurrentEmailName();
    debugLog("[SAVE] Recovering email state", currentEmailName);

    if (!currentEmailName) {
        return { step: 0 };
    }

    const key = loadStringFromSessionStorage(CURRENT_DRAFT_KEY);
    const locator = key ? loadStringFromLocalStorage(`emailLocator:${key}`) : "";
    const email = await loadState(locator || currentEmailName, loadStringFromSessionStorage("currentEmailUUID") || undefined);
    if (email) {
        debugLog("[SAVE] Recovered email state", email);
        return email;
    }

    debugLog("[SAVE] No email state found for id", currentEmailName);
    return { step: 0 };
}

export async function loadState(id: string, uuid?: string): Promise<EditorState | undefined> {
    debugLog("[SAVE] Loading email state", id);

    if (!id) {
        return undefined;
    }

    for (const key of listKeysInLocalStorage().filter(key => key.startsWith("emailDraft:"))) {
        try {
            const draft = JSON.parse(loadStringFromLocalStorage(key)) as EditorState;
            if (!draft.email?.isShortened && (uuid ? draft.email?.uuid === uuid : [draft.email?.name, draft.email?.uuid, draft.email?.airtableId].includes(id))) return reconstructEmail(draft);
        } catch { /* Ignore an invalid backup, not the remote draft. */ }
    }

    const email = await loadAirtableSave(id, uuid);
    if (!email) {
        debugLog("[SAVE] No email state found for id", id);
        return undefined;
    }

    const reconstructedEmail = reconstructEmail(email);
    debugLog("[SAVE] Loaded email state", reconstructedEmail);
    return reconstructedEmail;
}

export async function saveState(state: EditorState | undefined, saves: Saves, isCurrent: boolean = true, recoveryStep = state?.step) {
    debugLog("[SAVE] Saving email state", state);

    if (!state?.email?.name) {
        debugLog("[SAVE] No email name found, not saving", state);
        return undefined;
    }

    const serialized = JSON.stringify(state);
    const snapshot = reconstructEmail(JSON.parse(serialized));
    const recovery = { ...snapshot, step: recoveryStep ?? snapshot.step };
    const draft = JSON.stringify(recovery);
    const key = draftKey(snapshot);
    saveEditorDraft(recovery, isCurrent);
    const saving = (saveQueues.get(key) ?? Promise.resolve()).catch(() => {}).then(async () => {
        if (deletedDrafts.has(key)) throw new Error("This draft was deleted; its pending save was cancelled.");
        const email = snapshot.email!;
        email.airtableId ??= loadStringFromLocalStorage(`emailLocator:${key}`) || undefined;
        const pendingKey = `emailCreatePending:${key}`;
        const pending = loadStringFromLocalStorage(pendingKey);
        if (!email.airtableId && pending) {
            const remote = await loadAirtableSave(pending, email.uuid);
            if (!remote?.email?.airtableId || remote.email.uuid !== email.uuid) {
                throw new Error("The previous draft creation has an unknown outcome. Inspect Airtable, then retry reconciliation; no second draft was created.");
            }
            email.airtableId = remote.email.airtableId;
        }
        const creating = !email.airtableId;
        if (creating) {
            saveStringToLocalStorage(pendingKey, email.name!);
            if (loadStringFromLocalStorage(pendingKey) !== email.name) throw new Error("Local recovery storage is unavailable. Keep this tab open and restore storage before creating a draft.");
        }
        if (snapshot.step > 1 && email.isPreliminary) email.isPreliminary = false;
        const result = await saveStateToAirtable(JSON.stringify(snapshot));
        if (result.status !== "confirmed") {
            if (creating && result.status === "failed") removeStringFromLocalStorage(pendingKey);
            throw Object.assign(new Error(result.error), { readOnly: result.readOnly });
        }
        email.airtableId = result.id;
        saveStringToLocalStorage(`emailLocator:${key}`, result.id);
        removeStringFromLocalStorage(pendingKey);
        if (loadStringFromLocalStorage(`emailDraft:${key}`) === draft) removeStringFromLocalStorage(`emailDraft:${key}`);
        const existing = saves.findIndex(save => email.uuid ? save.email?.uuid === email.uuid : save.email?.name === email.name);
        return upsertEditorState(saves, snapshot, existing);
    });
    saveQueues.set(key, saving);
    try {
        return await saving;
    } finally {
        if (saveQueues.get(key) === saving) saveQueues.delete(key);
    }
}

export async function deleteState(saves: Saves, id: string) {
    const state = saves.find(state => [state.email?.airtableId, state.email?.name].includes(id));
    if (!state) return undefined;
    const key = draftKey(state);
    const removing = (saveQueues.get(key) ?? Promise.resolve()).catch(() => {}).then(async () => {
        const remoteId = state.email?.airtableId || loadStringFromLocalStorage(`emailLocator:${key}`);
        if (remoteId) {
            if (!await deleteEmailStateRecord(remoteId)) return undefined;
        } else if (loadStringFromLocalStorage(`emailCreatePending:${key}`)) {
            throw new Error("Draft creation is still unconfirmed. Reconcile it before deleting; the local draft is retained.");
        }
        deletedDrafts.add(key);
        for (const prefix of ["emailDraft:", "emailLocator:", "emailCreatePending:"]) removeStringFromLocalStorage(prefix + key);
        if (loadStringFromSessionStorage(CURRENT_DRAFT_KEY) === key) await saveScheduleOpen();
        return saves.filter(save => draftKey(save) !== key);
    });
    saveQueues.set(key, removing);
    try { return await removing; }
    finally { if (saveQueues.get(key) === removing) saveQueues.delete(key); }
}

export async function loadAllRemotely() {
    const saves = await loadAirtableSaves();
    debugLog("[SAVE] Loaded remote emails", saves);
    return reconstructEmails(saves);
}

export async function saveAllRemotely(saves: Saves) {
    debugLog("[SAVE] Saving emails remotely", saves);

    let updatedSaves = saves;
    for (const state of saves) {
        const next = await saveState(state, updatedSaves, false);
        if (!next) throw new Error("A draft could not be saved.");
        updatedSaves = next;
    }

    return updatedSaves;
}

export function isPreApprovedTemplate(templatePath?: string, saves?: Saves) {
    debugLog("[SAVE] Checking if template is pre-approved", templatePath, saves);

    if (!templatePath || !saves) {
        return false;
    }

    const matchingEmails = saves.filter((email) => email.email?.template === templatePath);
    return matchingEmails.length > 3;
}

export function getReviewedEmailNames(saves: Saves, reviewedIds: string[]) {
    const reviewedIdSet = new Set(reviewedIds);
    const reviewedEmails: string[] = [];

    for (const state of saves) {
        const email = state.email;
        if (!email?.uuid || email.isReviewed) {
            continue;
        }

        if (reviewedIdSet.has(email.uuid) && email.name) {
            reviewedEmails.push(email.name);
        }
    }

    return reviewedEmails;
}

export function upsertEditorState(saves: Saves, state: EditorState, existingSaveIndex: number) {
    const updatedSaves = [...saves];
    if (existingSaveIndex === -1) {
        updatedSaves.push(state);
    } else {
        updatedSaves[existingSaveIndex] = state;
    }
    return updatedSaves;
}

export function addAirtableIdToEmailState(saves: Saves, id?: string, originalKey?: string): Saves {
    if (!saves.length || !id || !originalKey || originalKey === id) {
        return saves;
    }

    return saves.map((state) => {
        if (state.email?.name !== originalKey) {
            return state;
        }

        return {
            ...state,
            email: {
                ...state.email,
                airtableId: id,
            },
        };
    });
}

export function saveCurrentEmailName(id: string) {
    debugLog("[SAVE] Saving current email name", id);
    saveStringToSessionStorage(CURRENT_EMAIL_NAME_KEY, id);
}

export function getCurrentEmailName() {
    const id = loadStringFromSessionStorage(CURRENT_EMAIL_NAME_KEY);
    debugLog("[SAVE] Loaded current email name", id);
    return id;
}

export function reconstructEmails(states: Saves): Saves {
    return states.map((state) => ({ ...state, email: new Email(undefined, state.email) }));
}

export function reconstructEmail(state: EditorState): EditorState {
    return { ...state, email: new Email(undefined, state.email) };
}
