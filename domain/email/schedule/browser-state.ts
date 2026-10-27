export function parseStoredScheduleSearch(savedSearch: string | null | undefined) {
    if (!savedSearch) {
        return [];
    }

    try {
        const parsedSearch = JSON.parse(savedSearch);
        return Array.isArray(parsedSearch) ? parsedSearch.filter((value): value is string => typeof value === "string").map(value => value.trim()).filter(Boolean) : [];
    } catch {
        return [];
    }
}

export function normalizeScheduleSearchQuery(searchQuery: string[] | null | undefined) {
    return (searchQuery ?? [])
        .map((query) => query.trim())
        .filter((query) => query.length > 0);
}

export function serializeScheduleSearch(searchQuery: string[] | null) {
    const normalizedSearchQuery = normalizeScheduleSearchQuery(searchQuery);
    return normalizedSearchQuery.length > 0
        ? JSON.stringify(normalizedSearchQuery)
        : "[]";
}

export function createScheduleRequestParams(sessionOffset: number, refresh: boolean, searchQuery: string[] | null) {
    const normalizedSearchQuery = normalizeScheduleSearchQuery(searchQuery);
    return new URLSearchParams({
        sessionOffset: String(sessionOffset),
        refresh: refresh ? "true" : "false",
        searchQuery: normalizedSearchQuery.join(","),
    });
}

export function shouldRequestNextSchedulePage({
    scrollTop,
    clientHeight,
    scrollHeight,
    threshold = 1000,
}: {
    scrollTop: number;
    clientHeight: number;
    scrollHeight: number;
    threshold?: number;
}) {
    return scrollTop + clientHeight >= scrollHeight - threshold;
}
