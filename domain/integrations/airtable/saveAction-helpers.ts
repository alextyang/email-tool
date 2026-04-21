import { decompressText } from "@/domain/values/compression";
import { EditorState } from "../../schema";
import { Values } from "../../values/valueCollection";
import type { AirtableEmailRecord } from "./saveActions";

export function parseSavedEmailRecord(record: AirtableEmailRecord): EditorState | undefined {
    if (!record.fields['Email ID'] || !record.fields['Data']) {
        return undefined;
    }

    try {
        const emailId = record.fields['Email ID'];
        const data = decompressText(record.fields['Data']);
        const parsedData = JSON.parse(data);

        return {
            ...parsedData,
            email: {
                ...parsedData.email,
                airtableId: record.id,
                name: emailId,
            }
        };
    } catch (error) {
        console.error('Error parsing email data', error);
        return undefined;
    }
}

export function createShortenedSaveState(state: EditorState): EditorState {
    const minimalKeys = ['Email ID', 'Email Name', 'Program', 'Send Date', 'Send Type', 'Automation ID', 'Cohort', 'Email Type', 'Session Date', 'Collab Notes Link', 'Uses Collab Notes', 'Collab PDF Link', 'Is Variation', 'Variation Variable', 'Variation Values', 'Sent QA Email ID', 'QA Email ID'];
    const shortValues = new Values();
    minimalKeys.forEach((key: string) => {
        shortValues.addValue(key, {
            value: new Values(state.email?.values?.initialValues).resolveValue(key, true) ?? '',
            source: 'email',
        });
    });

    const shortenedState = {
        ...state,
        email: {
            ...state.email,
            values: shortValues,
            HTML: '',
            templateHTML: '',
            isShortened: true,
        }
    };

    return JSON.parse(JSON.stringify(shortenedState)) as EditorState;
}
