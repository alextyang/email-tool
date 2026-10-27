import { createVariableEdits } from "@/domain/integrations/google-drive/collabNotes";
import { copyGoogleDocByUrl, getGoogleDocContentByUrl, updateGoogleDocByUrl } from "@/domain/integrations/google-drive/googleActions";
import { createGoogleDocLink } from "@/domain/integrations/links";
import { createNotionCardForEmail } from "@/domain/integrations/notion/cards";
import { createReferenceDoc } from "@/domain/integrations/google-drive/reference-doc";
import { saveNotesDoc } from "@/domain/integrations/google-drive/notesActions";
import { EditorState, Email } from "@/domain/schema";
import { Values } from "@/domain/values/valueCollection";
import { Variables } from "@/domain/variables/variableCollection";

type LoadEmailState = (id?: string) => Promise<EditorState | undefined>;
type SaveEditedState = (editedState?: EditorState) => Promise<boolean>;

function createDraftEditorState(email: Email): EditorState {
    return {
        step: 1,
        email: {
            ...email,
            isPreliminary: true,
            uuid: crypto.randomUUID(),
        },
    };
}

async function loadOrCreateEditorState(loadEmail: LoadEmailState, email: Email) {
    return await loadEmail(email.values?.resolveValue("Email ID", true) ?? "") ?? createDraftEditorState(email);
}

export async function startScheduleEmailEntry(email: Email, savedState?: EditorState | null) {
    if (savedState && !savedState.email?.isPreliminary) {
        return savedState;
    }

    const serialized = await getEmailFromSchedule(email.values?.resolveValue("Email ID", true) ?? "");
    if (!serialized) throw new Error("The full schedule email could not be loaded. Retry without discarding the draft.");
    let parsedEmail: Email;
    try {
        parsedEmail = JSON.parse(serialized);
    } catch {
        throw new Error("The full schedule email response is invalid. Retry without discarding the draft.");
    }
    if (!Array.isArray(parsedEmail?.values?.initialValues) || !parsedEmail.values.initialValues.length) {
        throw new Error("The full schedule email is incomplete. Retry without discarding the draft.");
    }
    const fullEmail = new Email(parsedEmail.values, parsedEmail);
    fullEmail.values?.setValue("Last Populated", { value: new Date(), source: "remote" });

    if (!savedState) {
        fullEmail.uuid = crypto.randomUUID();
        return { step: 1, email: fullEmail } as EditorState;
    }
    for (const name of ["Collab Notes Link", "Collab PDF Link"]) {
        const value = savedState.email?.values?.getCurrentValue(name);
        if (value !== undefined) fullEmail.values?.setValue(name, { value, source: "user" });
    }

    return {
        step: 1,
        email: {
            ...savedState.email,
            uuid: savedState.email?.uuid ?? crypto.randomUUID(),
            isPreliminary: false,
            values: fullEmail.values,
        },
    } as EditorState;
}

export async function createScheduleEntryNotionCard({
    email,
    loadEmail,
    editEmail,
    googleAccessToken,
    isPreApproved,
}: {
    email: Email;
    loadEmail: LoadEmailState;
    editEmail: SaveEditedState;
    googleAccessToken?: string;
    isPreApproved: boolean;
}) {
    const state = await loadOrCreateEditorState(loadEmail, email);

    if (!state.email) {
        throw new Error("No state to create Notion card for email.");
    }

    state.email.values = new Values(state.email.values?.initialValues);

    const referenceDocEmail = await createReferenceDoc(state.email, googleAccessToken ?? "", email => editEmail({ ...state, email }));
    if (!referenceDocEmail) {
        throw new Error("Failed to create reference doc for email.");
    }

    const newEmail = await createNotionCardForEmail(referenceDocEmail, isPreApproved);

    if (!newEmail) {
        throw new Error("Failed to create Notion card for email.");
    }

    const nextState = {
        ...state,
        email: newEmail,
    };

    if (!await editEmail(nextState)) throw new Error("The Notion card was created, but saving its link was not confirmed. Retry saving before continuing.");
    return nextState;
}

export async function createScheduleEntryCollabNotes({
    email, loadEmail, editEmail, googleAccessToken = "",
}: { email: Email; loadEmail: LoadEmailState; editEmail: SaveEditedState; googleAccessToken?: string }) {
    let state = await loadOrCreateEditorState(loadEmail, email);
    if (!state.email) throw new Error("No notes draft found.");
    const values = new Values(state.email.values?.initialValues);
    const checkpoint = async () => {
        state = { ...state, email: { ...state.email, values: new Values(values.initialValues) } };
        if (!await editEmail(state)) throw new Error("The document checkpoint could not be saved. No further provider action was taken.");
    };
    let url = values.resolveValue("Collab Notes Link", true) ?? "";
    const source = state.email.notesCopyIntent?.source ?? values.resolveValue("Source Collab Notes Doc", true) ?? "";
    let content: Awaited<ReturnType<typeof getGoogleDocContentByUrl>> | undefined;
    if (!url) {
        if (!source) throw new Error("No source document for collaborative notes.");
        content = await getGoogleDocContentByUrl(source, googleAccessToken);
        if (!content.success || !content.content || !content.title) throw new Error(content.error ?? "The source notes could not be loaded.");
        const resume = Boolean(state.email.notesCopyIntent);
        const intent = state.email.notesCopyIntent ?? { id: crypto.randomUUID(), source, name: new Variables(content.title).resolveWith(values) };
        state = { ...state, email: { ...state.email, notesCopyIntent: intent } };
        await checkpoint();
        const copied = await copyGoogleDocByUrl(intent.source, intent.name, googleAccessToken, { id: intent.id, resume });
        if (!copied.success || !copied.newFileId) {
            if (!copied.unknown) { state.email!.notesCopyIntent = undefined; await checkpoint(); }
            throw new Error(copied.error ?? "The notes copy is unconfirmed. Inspect Drive before retrying.");
        }
        url = createGoogleDocLink(copied.newFileId);
        values.setValue("Collab Notes Link", { value: url, source: "user" });
        state.email!.notesEditsApplied = false;
        await checkpoint(); // Copy ID is durable before edits or PDF publication.
    }
    if (state.email!.notesEditsApplied === false) {
        content ??= await getGoogleDocContentByUrl(source, googleAccessToken);
        if (!content.success || !content.content) throw new Error(content.error ?? "The source notes could not be loaded.");
        const updated = await updateGoogleDocByUrl(url, createVariableEdits(content, values), googleAccessToken);
        if (!updated.success) throw new Error(updated.error ?? "Notes update was not confirmed; retry with the same document.");
        state.email!.notesEditsApplied = true;
        state.email!.notesCopyIntent = undefined;
        await checkpoint();
    }
    const notesName = values.resolveValue("Collab Notes ID", true) ?? "";
    const pdfUrl = values.resolveValue("Collab PDF Link", true) ?? "";
    let ids = [values.resolveValue("id", true)].filter((value): value is string => value !== undefined);
    let originalIds = [values.resolveValue("Original ID", true)].filter((value): value is string => value !== undefined);
    if (values.getCurrentValue("Is Combined Workshop Session") === "Is Combined Workshop Session") {
        ids = [values.getCurrentValue("Lecture ID"), values.getCurrentValue("Coaching ID")].filter((value): value is string => value !== undefined);
        originalIds = [values.getCurrentValue("Original Lecture ID"), values.getCurrentValue("Original Coaching ID")].filter((value): value is string => value !== undefined);
    }
    if (values.getCurrentValue("Is Combined Options Session") === "Is Combined Options Session") {
        ids = [values.getCurrentValue("First ID"), values.getCurrentValue("Second ID")].filter((value): value is string => value !== undefined);
        originalIds = [values.getCurrentValue("Original First ID"), values.getCurrentValue("Original Second ID")].filter((value): value is string => value !== undefined);
    }
    const result = await saveNotesDoc(String(notesName), url, ids, values.resolveValue("Calendar Table ID", true) ?? "", originalIds, pdfUrl);
    if (result.pdfUrl) {
        values.setValue("Collab PDF Link", { value: result.pdfUrl, source: "user" });
        await checkpoint();
    }
    if (!result.success) throw new Error(result.error ?? "The notes PDF was not saved.");
    state.email!.areNotesSaved = true;
    await checkpoint();
    return state;
}

async function getEmailFromSchedule(emailId: string) {
    const { getEmailFromSchedule } = await import("./scheduleActions");
    return getEmailFromSchedule(emailId);
}
