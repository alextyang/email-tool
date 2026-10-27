"use server";

import { providerFetch } from "../provider-fetch";

import { isRemoteReadOnlyMode, isRemoteWriteMethod, warnRemoteMutationBlocked } from "@/config/remote-read-only";
import { SESSION_BASE, SESSION_TABLE } from "@/config/email-schedule";
import { AirtableSessionRecord } from "@/domain/email/schedule/sessions";
import { revalidateTag } from "next/cache";

type AirtableMethod = "GET" | "POST" | "PATCH" | "DELETE";

export type AirtableRecord = {
    fields: Record<string, unknown>;
};

export type AirtableDataResponse<TRecord extends AirtableRecord = AirtableRecord> = {
    records?: TRecord[];
    offset?: string;
};

export async function readAirtableResponse<TRecord extends AirtableRecord = AirtableRecord>(
    response: Response,
): Promise<AirtableDataResponse<TRecord>> {
    if (!response.ok) {
        throw new Error(`Network response was not ok: ${response.statusText}`);
    }

    return await response.json() as AirtableDataResponse<TRecord>;
}

export async function fetchAirtableData<TRecord extends AirtableRecord = AirtableRecord>(
    url: string,
): Promise<AirtableDataResponse<TRecord>> {
    const response = await providerFetch(url, {
        headers: {
            'Authorization': `Bearer ${process.env.AIRTABLE_READ_API_KEY}`
        }
    });

    return readAirtableResponse<TRecord>(response);
}

export async function fetchRecords<T extends AirtableRecord = AirtableSessionRecord>(
    base: string = SESSION_BASE,
    table: string = SESSION_TABLE,
    cache: boolean = true,
): Promise<T[]> {
    let records: T[] = [];
    let offset: string | undefined = '';

    while (offset !== undefined) {
        const response = await airtableFetch(base, table, 'GET', offset ? '?offset=' + offset : '', undefined, cache);
        const data = await readAirtableResponse<T>(response);
        if (data.records) {
            records = records.concat(data.records);
        }
        console.log(`Fetched ${data.records?.length ?? 0} records from Airtable`);
        offset = data.offset ?? undefined;
    }
    return records;
}

export async function airtableFetch(base: string, table: string, method: AirtableMethod, params?: string, body?: string, cache: boolean = true, revalidate: number = 60 * 60 * 60, cacheTag: string = 'airtable'): Promise<Response> {
    if (isRemoteWriteMethod(method) && isRemoteReadOnlyMode()) {
        warnRemoteMutationBlocked(`Airtable ${method} ${base}/${table}`);
        return new Response(JSON.stringify({ error: "remote-read-only" }), {
            status: 423,
            statusText: "Locked",
            headers: { "content-type": "application/json" },
        });
    }

    if (!cache)
        revalidateTag(cacheTag);

    return await providerFetch(`https://api.airtable.com/v0/${base}/${table}${params ?? ''}`, {
        method,
        headers: {
            'Authorization': `Bearer ${process.env.AIRTABLE_READ_API_KEY}`,
            'Content-Type': 'application/json'
        },
        cache: 'force-cache',
        next: { revalidate, tags: [cacheTag] },
        body
    });
}
