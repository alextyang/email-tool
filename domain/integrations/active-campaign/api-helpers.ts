export async function readActiveCampaignResponse<TResponse>(res: Response, deleting = false): Promise<TResponse> {
    if (deleting) {
        if (res.status === 204 || res.status === 404) return { success: true } as TResponse;
        if (res.status !== 200) return { success: false } as TResponse;
        try {
            const data = await res.json();
            return { success: Boolean(data && typeof data === "object" && !Array.isArray(data) && (Object.keys(data).length === 0 || data.success === true) && data.ok !== false && !data.error && (!data.errors || (Array.isArray(data.errors) && data.errors.length === 0))) } as TResponse;
        } catch { return { success: false } as TResponse; }
    }
    try {
        if (!res.ok) {
            const text = await res.text();
            console.error("Error calling Active Campaign: ", text);
            return text as TResponse;
        }

        return JSON.parse(JSON.stringify(await res.json())) as TResponse;
    } catch {
        console.error("Couldn't parse ActiveCampaign response:", res);
        return {
            ok: res.ok,
            status: res.status,
            statusText: res.statusText,
        } as TResponse;
    }
}

export function isActiveCampaignEntity(value: unknown): value is { id: string } {
    return typeof value === "object" && value !== null && "id" in value && typeof value.id === "string";
}
