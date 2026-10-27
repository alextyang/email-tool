"use server";

import { providerFetch } from "../provider-fetch";

import { getRemoteReadOnlyMessage, isRemoteReadOnlyMode, warnRemoteMutationBlocked } from "@/config/remote-read-only";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_TOKEN_INFO_URL = "https://www.googleapis.com/oauth2/v1/tokeninfo";
const GOOGLE_DRIVE_FILE_ID_REGEX = /\/d\/([a-zA-Z0-9_-]+)/;
const GOOGLE_DRIVE_API_BASE_URL = "https://www.googleapis.com/drive/v3/files";
const GOOGLE_DOCS_API_BASE_URL = "https://docs.googleapis.com/v1/documents";

export type TokenResponse = {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    token_type?: string;
    [key: string]: unknown;
};
type GoogleApiErrorResponse = {
    error?: {
        message?: string;
    };
};
type DriveFileMetadata = {
    name?: string;
    parents?: string[];
};
type DriveFileCopyResponse = {
    id?: string;
    name?: string;
};
type GoogleDocResponse = {
    title?: string;
    body?: unknown;
};

type CopyDocResult = {
    success: boolean;
    newFileId?: string;
    newFileName?: string;
    error?: string;
};

export type GetContentDocResult = {
    success: boolean;
    content?: unknown;
    title?: string;
    error?: string;
};

type CreateSiblingDocResult = {
    success: boolean;
    newFileId?: string;
    newFileName?: string;
    error?: string;
};

type DeleteDocResult = {
    success: boolean;
    error?: string;
};

type GoogleDocsBatchUpdateRequest = Record<string, unknown>;

export async function getToken(code?: string, refreshToken?: string): Promise<TokenResponse> {
    const body = new URLSearchParams(
        code
            ? {
                code,
                client_id: process.env.GOOGLE_CLIENT_ID ?? "",
                client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
                redirect_uri: process.env.GOOGLE_REDIRECT_URI ?? "",
                grant_type: "authorization_code",
            }
            : {
                refresh_token: refreshToken ?? "",
                client_id: process.env.GOOGLE_CLIENT_ID ?? "",
                client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
                grant_type: "refresh_token",
            },
    );

    const res = await providerFetch(GOOGLE_TOKEN_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
    });

    if (!res.ok) {
        console.error("Failed to fetch token");
        console.error("Response: ", res);
    }

    return readGoogleJsonResponse<TokenResponse>(res);
}

export async function testGoogleToken(token: string): Promise<TokenResponse | undefined> {
    if (!token || token === "") {
        console.error("No token provided");
        return;
    }

    const res = await providerFetch(`${GOOGLE_TOKEN_INFO_URL}?access_token=${token}`, {
        method: "GET",
        headers: getBearerHeaders(token),
    });

    if (!res.ok) {
        console.error("Failed to test token: ", token);
        console.error("Response: ", res);
    }

    return readGoogleJsonResponse<TokenResponse>(res);
}

export async function copyGoogleDocByUrl(docUrl: string, newName: string, accessToken: string): Promise<CopyDocResult> {
    try {
        const fileId = extractGoogleDocId(docUrl);
        if (!fileId) {
            return { success: false, error: "Invalid Google Docs URL" };
        }

        console.log("Copying Google Doc:", fileId);

        const metadataResult = await fetchDriveFileMetadata(fileId, accessToken, "name,parents");
        if (!metadataResult.success) {
            console.log("Copying Google Doc:", metadataResult.response);
            return { success: false, error: "Failed to fetch file metadata" };
        }

        const copyResult = await copyDriveFile(fileId, newName, metadataResult.metadata.parents, accessToken);
        if (!copyResult.success) {
            return { success: false, error: copyResult.error };
        }

        return {
            success: true,
            newFileId: copyResult.file.id,
            newFileName: copyResult.file.name,
        };
    } catch (err: unknown) {
        return { success: false, error: getErrorMessage(err) };
    }
}

export async function getGoogleDocContentByUrl(docUrl: string, accessToken: string): Promise<GetContentDocResult> {
    try {
        const fileId = extractGoogleDocId(docUrl);
        if (!fileId) {
            return { success: false, error: "Invalid Google Docs URL" };
        }

        console.log("Reading Google Doc:", fileId);

        const contentRes = await providerFetch(`${GOOGLE_DOCS_API_BASE_URL}/${fileId}`, {
            headers: getBearerHeaders(accessToken),
        });

        if (!contentRes.ok) {
            return { success: false, error: "Failed to fetch document content" };
        }

        const docData = await readGoogleJsonResponse<GoogleDocResponse>(contentRes);

        return {
            success: true,
            content: docData.body,
            title: docData.title || "Untitled Document",
        };
    } catch (err: unknown) {
        return { success: false, error: getErrorMessage(err) };
    }
}

export async function createSiblingGoogleDoc(docUrl: string, newName: string, edits: GoogleDocsBatchUpdateRequest[], accessToken: string): Promise<CreateSiblingDocResult> {
    if (isRemoteReadOnlyMode()) {
        const identifier = newName || docUrl || "unknown";
        const error = getRemoteReadOnlyMessage(`create Google doc copy ${identifier}`);
        warnRemoteMutationBlocked(`create Google doc copy ${identifier}`);
        return { success: false, error };
    }

    try {
        const fileId = extractGoogleDocId(docUrl);
        if (!fileId) {
            return { success: false, error: "Invalid Google Docs URL" };
        }

        console.log("Creating sibling Google Doc:", fileId);

        const metadataResult = await fetchDriveFileMetadata(fileId, accessToken, "parents");
        if (!metadataResult.success) {
            return { success: false, error: "Failed to fetch file metadata" };
        }

        const copyResult = await copyDriveFile(fileId, newName, metadataResult.metadata.parents, accessToken);
        if (!copyResult.success) {
            return { success: false, error: copyResult.error };
        }
        if (!copyResult.file.id) {
            return { success: false, error: "Copy failed: Unknown error" };
        }

        const updateRes = await providerFetch(`${GOOGLE_DOCS_API_BASE_URL}/${copyResult.file.id}:batchUpdate`, {
            method: "POST",
            headers: getJsonBearerHeaders(accessToken),
            body: JSON.stringify({ requests: edits }),
        });

        if (!updateRes.ok) {
            const error = await updateRes.text();
            console.log("Update failed:", error);
            return { success: false, error };
        }

        const updateData = await readGoogleJsonResponse<unknown>(updateRes);
        console.log("Document updated successfully:", updateData);

        return {
            success: true,
            newFileId: copyResult.file.id,
            newFileName: newName,
        };
    } catch (err: unknown) {
        return { success: false, error: getErrorMessage(err) };
    }
}

export async function deleteGoogleDocByUrl(url: string, accessToken: string): Promise<DeleteDocResult> {
    if (isRemoteReadOnlyMode()) {
        const identifier = url || "unknown";
        const error = getRemoteReadOnlyMessage(`delete Google doc ${identifier}`);
        warnRemoteMutationBlocked(`delete Google doc ${identifier}`);
        return { success: false, error };
    }

    if (!url || !accessToken) {
        return { success: false, error: "Missing file ID or access token" };
    }

    const fileId = extractGoogleDocId(url);
    if (!fileId) {
        return { success: false, error: "Invalid Google Docs URL" };
    }

    try {
        const res = await providerFetch(`${GOOGLE_DRIVE_API_BASE_URL}/${fileId}?supportsAllDrives=true`, {
            method: "PATCH",
            headers: getJsonBearerHeaders(accessToken),
            body: JSON.stringify({ trashed: true }),
        });

        if (res.status === 204 || res.status === 200) {
            return { success: true };
        }

        return { success: false, error: await readGoogleApiError(res, "Failed to delete document") };
    } catch (err: unknown) {
        return { success: false, error: getErrorMessage(err) };
    }
}

export async function readGoogleJsonResponse<TResponse>(response: Response): Promise<TResponse> {
    return await response.json() as TResponse;
}

export async function readGoogleApiError(response: Response, fallbackMessage: string): Promise<string> {
    try {
        const error = await readGoogleJsonResponse<GoogleApiErrorResponse>(response);
        return error.error?.message || fallbackMessage;
    } catch {
        return fallbackMessage;
    }
}

function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "Unexpected error";
}

function extractGoogleDocId(docUrl: string): string | undefined {
    const match = docUrl.match(GOOGLE_DRIVE_FILE_ID_REGEX);
    return match?.[1]?.trim();
}

function getBearerHeaders(accessToken: string): HeadersInit {
    return {
        Authorization: `Bearer ${accessToken}`,
    };
}

function getJsonBearerHeaders(accessToken: string): HeadersInit {
    return {
        ...getBearerHeaders(accessToken),
        "Content-Type": "application/json",
    };
}

async function fetchDriveFileMetadata(
    fileId: string,
    accessToken: string,
    fields: string,
): Promise<
    | { success: true; metadata: DriveFileMetadata }
    | { success: false; response: Response }
> {
    const response = await providerFetch(`${GOOGLE_DRIVE_API_BASE_URL}/${fileId}?fields=${fields}&supportsAllDrives=true`, {
        headers: getBearerHeaders(accessToken),
    });

    if (!response.ok) {
        return { success: false, response };
    }

    const metadata = await readGoogleJsonResponse<DriveFileMetadata>(response);
    return { success: true, metadata };
}

async function copyDriveFile(
    fileId: string,
    newName: string,
    parents: string[] | undefined,
    accessToken: string,
): Promise<
    | { success: true; file: DriveFileCopyResponse }
    | { success: false; error: string }
> {
    const response = await providerFetch(`${GOOGLE_DRIVE_API_BASE_URL}/${fileId}/copy?supportsAllDrives=true`, {
        method: "POST",
        headers: getJsonBearerHeaders(accessToken),
        body: JSON.stringify({
            name: newName,
            parents,
        }),
    });

    if (!response.ok) {
        return {
            success: false,
            error: `Copy failed: ${await readGoogleApiError(response, "Unknown error")}`,
        };
    }

    const file = await readGoogleJsonResponse<DriveFileCopyResponse>(response);
    return { success: true, file };
}
