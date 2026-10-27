import { Email } from "@/domain/schema";
import { isValidHttpUrl } from "@/domain/values/validation";
import { createGoogleDocLink } from "../links";
import { copyGoogleDocByUrl } from "./googleActions";

export async function createReferenceDoc(email: Email, googleAccessToken: string, persist: (email: Email) => Promise<boolean>): Promise<Email> {
    const values = email?.values;

    if (!email || !values) throw new Error('No email found.');
    if (email.referenceDocURL && isValidHttpUrl(email.referenceDocURL)) {
        if (!await persist(email)) throw new Error("The document link could not be saved before continuing.");
        return email;
    }

    const sourceDoc = values.resolveValue("Source Reference Doc", true) ?? '';
    const docName = values.resolveValue("Template Name", true) ?? '';

    if (!sourceDoc || !isValidHttpUrl(sourceDoc)) {
        throw new Error('Invalid source document link.');
    }

    const resume = Boolean(email.referenceCopyIntent);
    const intent = email.referenceCopyIntent ?? { id: crypto.randomUUID(), source: sourceDoc, name: docName };
    const pending = { ...email, referenceCopyIntent: intent };
    if (!await persist(pending)) throw new Error("The copy intent could not be saved. No Google copy was dispatched.");
    const res = await copyGoogleDocByUrl(intent.source, intent.name, googleAccessToken, { id: intent.id, resume });

    if (!res.success || !res.newFileId) {
        if (!res.unknown) await persist({ ...pending, referenceCopyIntent: undefined });
        throw new Error(res.error ?? "Google copy was not confirmed.");
    }

    const copied = {
        ...email,
        referenceDocURL: createGoogleDocLink(res.newFileId),
        referenceCopyIntent: undefined,
    };
    if (!await persist(copied)) throw new Error("The confirmed document could not be saved. Retry reconciliation; do not create another copy.");
    return copied;
}
