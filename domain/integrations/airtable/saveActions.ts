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
export async function loadAirtableSave(id: string): Promise<EditorState | undefined> {
    const response = await airtableFetch(AT_EMAIL_BASE, AT_EMAIL_TABLE, 'GET', `?filterByFormula={Email ID}="${id}"`, undefined, false);

    if (!response.ok || response.status !== 200)
        return undefined;

    const data = await readAirtableResponse<AirtableEmailRecord>(response) as AirtableEmailResponse;
    if (data.records.length === 0) {
        console.error('No email found with the given ID');
        return undefined;
    }

    return parseSavedEmailRecord(data.records[0]);
}

/** Save the current editor state to Airtable. */
export async function saveStateToAirtable(stateStr: string) {
    const state = JSON.parse(stateStr) as EditorState;
    if (!state?.email) throw new Error('No email state found');
    if (state?.email?.isShortened) throw new Error('Cannot save shortened email state.');
    if (isRemoteReadOnlyMode()) {
        warnRemoteMutationBlocked(`save email state ${state.email.name ?? state.email.airtableId ?? "unknown"}`);
        return state.email.airtableId;
    }
    if (!state.email.airtableId) return await createNewSave(state);

    const airtableRecord = {
        id: state.email?.airtableId,
        fields: {
            "Email ID": state.email?.name ?? '',
            "Data": compressText(JSON.stringify(state)),
        }
    }

    const response = await airtableFetch(AT_EMAIL_BASE, AT_EMAIL_TABLE, 'PATCH', '', JSON.stringify({ records: [airtableRecord] }), false);

    if (!response.ok) {
        console.error(`Couldn't update email: ${response.status} ${response.statusText} ${await response.text()}`);
        return state.email?.airtableId;
    }

    const data = await readAirtableResponse<AirtableEmailRecord>(response) as AirtableEmailResponse;
    if (data.error || data.records.length === 0) {
        console.error(`Error updating email: ${data.error?.message ?? 'Unknown error'}`);
        return state.email?.airtableId;
    }

    return data.records[0].id;
}

/** Create a new Airtable save record. */
async function createNewSave(state: EditorState): Promise<string | undefined> {
    if (!state?.email) throw new Error('No email state found');
    if (!state.email.name) throw new Error('Email with no name sent');
    if (state?.email?.isShortened) throw new Error('Cannot save shortened email state.');
    if (isRemoteReadOnlyMode()) {
        warnRemoteMutationBlocked(`create email state ${state.email.name}`);
        return state.email.airtableId;
    }

    const existingId = await checkIfEmailExists(state.email.name);
    if (existingId) {
        state.email.airtableId = existingId;
        return await saveStateToAirtable(JSON.stringify(state));
    }

    const airtableRecord = {
        fields: {
            "Email ID": state.email?.name ?? '',
            "Data": compressText(JSON.stringify(state))
        }
    }

    const response = await airtableFetch(AT_EMAIL_BASE, AT_EMAIL_TABLE, 'POST', '', JSON.stringify({ records: [airtableRecord] }), false);

    if (!response.ok) {
        console.error(`Couldn't create email: ${response.status} ${response.statusText} ${await response.text()} ${compressText(JSON.stringify(state)).length}`);
        return undefined;
    }

    const data = await readAirtableResponse<AirtableEmailRecord>(response) as AirtableEmailResponse;
    if (data.error || data.records.length === 0) {
        console.error(`Error creating email: ${data.error?.message ?? 'Unknown error'}`);
        return undefined;
    }

    return data.records[0].id;
}

/** Check whether an email name already exists. */
async function checkIfEmailExists(emailName?: string): Promise<string | undefined> {
    if (!emailName) return undefined;

    const response = await airtableFetch(AT_EMAIL_BASE, AT_EMAIL_TABLE, 'GET', `?filterByFormula={Email ID}="${emailName}"`, undefined, false);

    if (!response.ok || response.status !== 200)
        return undefined;

    try {
        const data = await readAirtableResponse<AirtableEmailRecord>(response) as AirtableEmailResponse;
        if (data.records.length > 0) {
            return data.records[0].id;
        }
    }
    catch (error) {
        console.log('Error checking if record exists:', error);
    }

    return undefined;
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

    return true;
}
