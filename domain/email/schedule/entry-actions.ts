import { createVariableEdits } from "@/domain/integrations/google-drive/collabNotes";
import { createSiblingGoogleDoc, getGoogleDocContentByUrl } from "@/domain/integrations/google-drive/googleActions";
import { createGoogleDocLink } from "@/domain/integrations/links";
import { createNotionCardForEmail } from "@/domain/integrations/notion/cards";
import { createReferenceDoc } from "@/domain/integrations/google-drive/reference-doc";
import { saveNotesDoc } from "@/domain/integrations/google-drive/notesActions";
import { EditorState, Email } from "@/domain/schema";
import { Values } from "@/domain/values/valueCollection";
import { Variables } from "@/domain/variables/variableCollection";

type LoadEmailState = (id?: string) => Promise<EditorState | undefined>;
type SaveEditedState = (editedState?: EditorState) => Promise<boolean>;
type LoadScheduleEmail = (emailId: string) => Promise<string | null | undefined>;

async function hydrateScheduleEmail(email: Email, loadScheduleEmail: LoadScheduleEmail) {
    const emailId = email.values?.resolveValue("Email ID", true) ?? "";
    const serializedEmail = await loadScheduleEmail(emailId) ?? "{}";
    const parsedEmail = JSON.parse(serializedEmail);

    return new Email(parsedEmail?.values, parsedEmail);
}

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

export async function startScheduleEmailEntry(
    email: Email,
    savedState?: EditorState | null,
    loadScheduleEmail: LoadScheduleEmail = getEmailFromSchedule,
) {
    if (!savedState) {
        email.values?.setValue("Last Populated", { value: new Date(), source: "remote" });
        const newEmail = await hydrateScheduleEmail(email, loadScheduleEmail);

        newEmail.uuid = crypto.randomUUID();
        return { step: 1, email: newEmail } as EditorState;
    }

    if (savedState.email && !savedState.email.uuid) {
        savedState.email.uuid = crypto.randomUUID();
    }

    if (!savedState.email?.isPreliminary) {
        return savedState;
    }

    const fullEmail = await hydrateScheduleEmail(email, loadScheduleEmail);

    fullEmail.values?.setValue("Collab Notes Link", {
        value: savedState.email.values?.getCurrentValue("Collab Notes Link"),
        source: "user",
    });
    fullEmail.values?.setValue("Collab PDF Link", {
        value: savedState.email.values?.getCurrentValue("Collab PDF Link"),
        source: "user",
    });

    return {
        step: 1,
        email: {
            ...savedState.email,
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

    const referenceDocEmail = await createReferenceDoc(state.email, googleAccessToken ?? "");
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

    await editEmail(nextState);
    return nextState;
}

export async function createScheduleEntryCollabNotes({
    email,
    loadEmail,
    editEmail,
    googleAccessToken,
}: {
    email: Email;
    loadEmail: LoadEmailState;
    editEmail: SaveEditedState;
    googleAccessToken?: string;
}) {
    const state = await loadOrCreateEditorState(loadEmail, email);
    const values = new Values(state.email?.values?.initialValues);
    const sourceDoc = values.resolveValue("Source Collab Notes Doc", true) ?? "";

    if (!sourceDoc || typeof sourceDoc !== "string") {
        throw new Error("No source doc for collab notes.");
    }

    const contentRes = await getGoogleDocContentByUrl(sourceDoc, googleAccessToken ?? "");
    if (!contentRes.success || !contentRes.content || !contentRes.title) {
        throw new Error(contentRes.error ?? "Failed to load collaborative notes source.");
    }

    const requests = createVariableEdits(contentRes, values);
    const newTitle = String(new Variables(contentRes.title).resolveWith(values));
    const createRes = await createSiblingGoogleDoc(sourceDoc, newTitle, requests, googleAccessToken ?? "");

    if (!createRes.success || !createRes.newFileId) {
        throw new Error(createRes.error ?? "Failed to create collaborative notes doc.");
    }

    const url = createGoogleDocLink(createRes.newFileId);
    values.setValue("Collab Notes Link", { value: url, source: "user" });

    const notesName = values.resolveValue("Collab Notes ID", true) ?? "";
    let pdfUrl = values.resolveValue("Collab PDF Link", true) ?? "";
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

    const pdfRes = await saveNotesDoc(
        String(notesName),
        url,
        ids,
        values.resolveValue("Calendar Table ID", true) ?? '',
        originalIds,
        String(pdfUrl),
    );

    if (!pdfRes.success) {
        throw new Error(pdfRes.error ?? "Failed to save collaborative notes PDF.");
    }

    pdfUrl = pdfRes.pdfUrl ?? '';
    values.setValue("Collab PDF Link", { value: pdfUrl, source: "user" });

    const nextState = {
        ...state,
        email: { ...state.email, values: new Values(values.initialValues) },
    };

    await editEmail(nextState);
    return nextState;
}

async function getEmailFromSchedule(emailId: string) {
    const { getEmailFromSchedule } = await import("./scheduleActions");
    return getEmailFromSchedule(emailId);
}
