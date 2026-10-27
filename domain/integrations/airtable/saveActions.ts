"use server"

import { isRemoteReadOnlyMode, warnRemoteMutationBlocked } from "@/config/remote-read-only";
import { compressText } from "@/domain/values/compression";
import { AT_EMAIL_BASE, AT_EMAIL_TABLE, AT_REVIEW_BASE, AT_REVIEW_TABLE } from "../../../config/save-settings";
import { EditorState, Saves } from "../../schema";
import { createShortenedSaveState, parseSavedEmailRecord } from "./saveAction-helpers";
import { airtableFetch, fetchRecords, readAirtableResponse } from "./airtableActions";

export type AirtableEmailRecord = {
    id: string;
    fields: Record<string, string>;
};

type AirtableEmailResponse = {
    records: AirtableEmailRecord[];
    error?: {
        message?: string;
    };
};

export type AirtableSaveResult =
    | { status: "confirmed"; id: string }
    | { status: "failed" | "unknown"; error: string; readOnly?: boolean };

/** Load all saved emails from Airtable. */
export async function loadAirtableSaves(): Promise<Saves> {
    const records = await fetchRecords<AirtableEmailRecord>(AT_EMAIL_BASE, AT_EMAIL_TABLE, false);

    const emails: Saves = [];
    records.forEach((record) => {
        const parsedState = parseSavedEmailRecord(record);
        if (!parsedState) {
            return;
        }

        emails.push(createShortenedSaveState(parsedState));
    });

    return emails;
}

/** Load one saved email by Email ID. */
export async function loadAirtableSave(id: string, uuid?: string): Promise<EditorState | undefined> {
    const byRecord = /^rec\w+$/.test(id);
    const params = byRecord ? `/${encodeURIComponent(id)}` : `?${new URLSearchParams({ filterByFormula: `{Email ID}=${JSON.stringify(id)}` })}`;
    const response = await airtableFetch(AT_EMAIL_BASE, AT_EMAIL_TABLE, "GET", params, undefined, false);
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error("The saved email could not be loaded. Keep the current draft and retry.");
    const data = await response.json();
    const records: AirtableEmailRecord[] = byRecord ? [data] : data.records;
    if (!Array.isArray(records) || (byRecord && records[0]?.id !== id)) throw new Error("Airtable returned an invalid saved-email response.");
    const matches = records.map(parseSavedEmailRecord).filter((state): state is EditorState => Boolean(state && (!uuid || state.email?.uuid === uuid)));
    if (matches.length > 1) throw new Error("More than one saved draft matches. Open it by its record ID; no draft was selected automatically.");
    return matches[0];
}

/** Save the current editor state to Airtable. */
export async function saveStateToAirtable(stateStr: string): Promise<AirtableSaveResult> {
    const state = JSON.parse(stateStr) as EditorState;
    if (!state?.email) throw new Error('No email state found');
    if (state?.email?.isShortened) throw new Error('Cannot save shortened email state.');
    if (isRemoteReadOnlyMode()) {
        warnRemoteMutationBlocked(`save email state ${state.email.name ?? state.email.airtableId ?? "unknown"}`);
        return { status: "failed", error: "Remote saving is disabled in read-only mode.", readOnly: true };
    }
    let dispatched = false;
    let creating = false;
    try {
        if (!state.email.airtableId) state.email.airtableId = await checkIfEmailExists(state.email.name, state.email.uuid);
        creating = !state.email.airtableId;
        if (!state.email.name) return { status: "failed", error: "An email name is required before saving." };
        const record = {
            ...(creating ? {} : { id: state.email.airtableId }),
            fields: { "Email ID": state.email.name, Data: compressText(JSON.stringify(state)) },
        };
        dispatched = true;
        const response = await airtableFetch(AT_EMAIL_BASE, AT_EMAIL_TABLE, creating ? "POST" : "PATCH", "", JSON.stringify({ records: [record] }), false);
        if (!response.ok) {
            return { status: creating && response.status >= 500 ? "unknown" : "failed", error: `Draft save was not confirmed (HTTP ${response.status}). Retry or inspect Airtable.` };
        }
        const data = await readAirtableResponse<AirtableEmailRecord>(response) as AirtableEmailResponse;
        const id = data.records?.length === 1 ? data.records[0].id : undefined;
        if (data.error || typeof id !== "string" || !id || (!creating && id !== state.email.airtableId)) {
            return { status: "unknown", error: "Airtable did not confirm the requested draft. Inspect the record before retrying a new save." };
        }
        return { status: "confirmed", id };
    } catch (error) {
        return { status: dispatched ? "unknown" : "failed", error: !dispatched && error instanceof Error ? error.message : "The draft save could not be confirmed. Keep the local draft and retry after inspecting Airtable." };
    }
}

/** Check whether an email name already exists. */
async function checkIfEmailExists(emailName?: string, uuid?: string): Promise<string | undefined> {
    if (!emailName) return undefined;

    const response = await airtableFetch(AT_EMAIL_BASE, AT_EMAIL_TABLE, 'GET', `?${new URLSearchParams({ filterByFormula: `{Email ID}=${JSON.stringify(emailName)}` })}`, undefined, false);

    if (!response.ok || response.status !== 200)
        throw new Error("Existing drafts could not be checked. No new draft was created.");

    const data = await readAirtableResponse<AirtableEmailRecord>(response) as AirtableEmailResponse;
    if (!Array.isArray(data.records)) throw new Error("Existing drafts could not be checked. No new draft was created.");
    if (!data.records.length) return undefined;
    const matching = data.records.filter(record => uuid && parseSavedEmailRecord(record)?.email?.uuid === uuid);
    if (matching.length !== 1 || typeof matching[0].id !== "string" || !matching[0].id) throw new Error("This name belongs to another or ambiguous saved draft. Open the existing draft or use a unique email identity; nothing was overwritten.");
    return matching[0].id;
}

/** Check whether an email UUID has a review record. */
export async function isEmailReviewed(uuid: string): Promise<boolean> {
    const response = await airtableFetch(AT_REVIEW_BASE, AT_REVIEW_TABLE, 'GET', `?filterByFormula={UUID}="${uuid}"`, undefined, false);

    if (!response.ok || response.status !== 200)
        return false;

    try {
        const data = await readAirtableResponse<AirtableEmailRecord>(response) as AirtableEmailResponse;

        if (data.records.length !== 0)
            return true;
    }
    catch (error) {
        console.log('Error checking if record exists:', error);
    }

    return false;
}

export async function listReviewedEmails(): Promise<string[]> {
    // Limit to the most recent 100 reviewed emails
    const formula = '?fields[]=UUID&sort[0][field]=Last Modified&sort[0][direction]=desc&maxRecords=100';
    const response = await airtableFetch(AT_REVIEW_BASE, AT_REVIEW_TABLE, 'GET', formula, undefined, true, 60, 'reviewed-emails');


    if (!response.ok || response.status !== 200) {
        console.log('Error checking if record exists:', await response.text());
        return [];
    }

    try {
        const data = await readAirtableResponse<AirtableEmailRecord>(response) as AirtableEmailResponse;
        console.log('[REVIEW-POLL] Found ' + data.records.length + ' reviewed emails.');

        return data.records.map((record) => record.fields['UUID']);
    }
    catch (error) {
        console.log('Error checking if record exists:', error);
    }
    return [];
}

/** Delete an Airtable save record by Airtable ID. */
export async function deleteEmailStateRecord(id: string) {
    if (isRemoteReadOnlyMode()) {
        warnRemoteMutationBlocked(`delete email state ${id}`);
        return false;
    }

    const response = await airtableFetch(AT_EMAIL_BASE, AT_EMAIL_TABLE, 'DELETE', `?records[]=${id}`, undefined, false);

    if (response.status === 404) {
        console.error(`Email record not found: ${id}`);
        return true;
    }

    if (!response.ok) {
        console.error(`Couldn't delete email: ${response.status} ${response.statusText} ${await response.text()}`);
        return false;
    }

    try {
        const data = await response.json() as { records?: Array<{ id?: string; deleted?: boolean }> };
        return data.records?.length === 1 && data.records[0].id === id && data.records[0].deleted === true;
    } catch { return false; }
}
