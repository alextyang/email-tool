import { createContext } from "react";
import { loadStringFromSessionStorage, saveStringToSessionStorage } from "../../browser/localStorage";
import { deleteEmailStateRecord, listReviewedEmails, loadAirtableSave, loadAirtableSaves, saveStateToAirtable } from "../../integrations/airtable/saveActions";
import { EditorState, Email, Saves } from "../../schema";

const DEBUG = false;

type LoadSaveById = (id?: string) => Promise<EditorState | undefined>;
type DeleteSaveById = (id?: string) => Promise<boolean>;
type SaveEditedState = (editedState?: EditorState) => Promise<boolean>;

const noopLoadSaveById: LoadSaveById = async () => undefined;
const noopDeleteSaveById: DeleteSaveById = async () => false;
const noopSaveEditedState: SaveEditedState = async () => false;

const CURRENT_EMAIL_NAME_KEY = "currentEmail";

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
}

export async function markReviewedEmails(saves: Saves) {
    debugLog("[SAVE] Marking reviewed emails", saves);

    const reviewedIds = await listReviewedEmails();
    const reviewedEmails = getReviewedEmailNames(saves, reviewedIds);

    debugLog("[SAVE] Reviewed emails", reviewedEmails);
    return reviewedEmails;
}

export async function recoverCurrentEditorState(): Promise<EditorState> {
    const currentEmailName = getCurrentEmailName();
    debugLog("[SAVE] Recovering email state", currentEmailName);

    if (!currentEmailName) {
        return { step: 0 };
    }

    const email = await loadState(currentEmailName);
    if (email) {
        debugLog("[SAVE] Recovered email state", email);
        return email;
    }

    debugLog("[SAVE] No email state found for id", currentEmailName);
    return { step: 0 };
}

export async function loadState(id: string): Promise<EditorState | undefined> {
    debugLog("[SAVE] Loading email state", id);

    if (!id) {
        return undefined;
    }

    const email = await loadAirtableSave(id);
    if (!email) {
        debugLog("[SAVE] No email state found for id", id);
        return undefined;
    }

    const reconstructedEmail = reconstructEmail(email);
    debugLog("[SAVE] Loaded email state", reconstructedEmail);
    return reconstructedEmail;
}

export async function saveState(state: EditorState | undefined, saves: Saves, isCurrent: boolean = true) {
    debugLog("[SAVE] Saving email state", state);

    if (!state?.email?.name) {
        debugLog("[SAVE] No email name found, not saving", state);
        return undefined;
    }

    if (state.step > 1 && state.email.isPreliminary) {
        state.email.isPreliminary = false;
    }

    const result = await saveStateToAirtable(JSON.stringify(state));
    if (result.status !== "confirmed") throw new Error(result.error);
    const airtableId = result.id;
    const existingSaveIndex = saves.findIndex((email) => email.email?.name === state.email?.name);

    const savesWithAirtableId = addAirtableIdToEmailState(
        upsertEditorState(saves, state, existingSaveIndex),
        airtableId,
        state.email.name,
    );
    saveCurrentEmailName(isCurrent ? state.email.name : "");

    debugLog("[SAVE] Finished saving emails", savesWithAirtableId);
    return savesWithAirtableId;
}

export async function deleteState(saves: Saves, id: string) {
    debugLog("[SAVE] Deleting email state", id);

    const isDeleted = await deleteEmailStateRecord(id);
    const updatedSaves = [...saves];

    const remoteIndex = updatedSaves.findIndex((state) => state.email?.airtableId === id);
    const localIndex = updatedSaves.findIndex((state) => state.email?.name === id);

    if (remoteIndex === -1) {
        if (localIndex !== -1) {
            updatedSaves.splice(localIndex, 1);
            return updatedSaves;
        }

        console.error("[SAVE] No email state found for id", id);
        return updatedSaves;
    }

    if (!isDeleted) {
        console.error("[SAVE] Failed to delete email state from remote storage", id);
        return saves;
    }

    updatedSaves.splice(remoteIndex, 1);
    saveCurrentEmailName("");

    return updatedSaves;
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
        const result = await saveStateToAirtable(JSON.stringify(state));
        if (result.status !== "confirmed") throw new Error(result.error);
        updatedSaves = addAirtableIdToEmailState(updatedSaves, result.id, state.email?.name);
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
