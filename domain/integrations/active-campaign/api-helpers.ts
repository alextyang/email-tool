export async function readActiveCampaignResponse<TResponse>(res: Response): Promise<TResponse> {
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
