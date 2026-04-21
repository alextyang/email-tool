import { compressText } from "../../../domain/values/compression";
import type { Session, AirtableSessionRecord } from "../../../domain/email/schedule/sessions";
import type { AirtableEmailRecord } from "../../../domain/integrations/airtable/saveActions";
import { Values } from "../../../domain/values/valueCollection";

export function buildSessionRecord(overrides: {
    id?: string;
    fields?: Partial<AirtableSessionRecord["fields"]>;
} = {}): AirtableSessionRecord {
    return {
        id: overrides.id ?? "record-1",
        fields: {
            Date: "2026-01-08T15:00:00.000Z",
            Program: ["Focus"],
            "Calendar Title": "Focus • Kickoff • Lecture",
            Cohort: ["Alpha"],
            ...overrides.fields,
        },
    };
}

export function buildSession(overrides: Partial<Session> = {}): Session {
    return {
        id: "session-1",
        Program: "Focus",
        Topic: "Kickoff",
        "Session Type": "Lecture",
        "Session Date": new Date("2026-01-08T15:00:00.000Z"),
        ...overrides,
    };
}

export function buildValues(entries: Record<string, string>): Values {
    const values = new Values();

    Object.entries(entries).forEach(([key, value]) => {
        values.addValue(key, { value, source: "user" });
    });

    return values;
}

export function buildVariableText(...segments: string[]): string {
    return segments.join("");
}

export function buildSavedEmailRecord(data: object, overrides: Partial<AirtableEmailRecord> = {}): AirtableEmailRecord {
    return {
        id: overrides.id ?? "rec_123",
        fields: {
            "Email ID": "2026-01-08 kickoff",
            Data: compressText(JSON.stringify(data)),
            ...(overrides.fields ?? {}),
        },
    };
}
