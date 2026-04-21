import { ScheduleErrorResponse, ScheduleRequestParams, ScheduleSuccessResponse } from '@/domain/email/schedule/contracts';
import { getEmailSchedule } from '@/domain/email/schedule/scheduleActions';
import { NextRequest } from 'next/server';

// Parse and validate schedule query params before loading data.
export async function GET(request: NextRequest) {
    const parsedRequest = parseScheduleRequest(request);
    if ("error" in parsedRequest) {
        return Response.json(parsedRequest, { status: 400 });
    }

    const data = await getEmailSchedule(
        parsedRequest.sessionOffset,
        parsedRequest.searchQuery,
        parsedRequest.refresh,
    );

    const response: ScheduleSuccessResponse = {
        ok: true,
        data,
    };

    return Response.json(response);
}

function parseScheduleRequest(request: NextRequest): ScheduleRequestParams | ScheduleErrorResponse {
    const offsetParam = request.nextUrl.searchParams.get("sessionOffset") ?? "0";
    const refreshParam = request.nextUrl.searchParams.get("refresh") ?? "false";
    const queryParam = request.nextUrl.searchParams.get("searchQuery") ?? "";

    const sessionOffset = Number.parseInt(offsetParam, 10);
    if (Number.isNaN(sessionOffset) || sessionOffset < 0) {
        return {
            ok: false,
            error: {
                code: "invalid_offset",
                message: "sessionOffset must be a non-negative integer.",
            },
        };
    }

    if (refreshParam !== "true" && refreshParam !== "false") {
        return {
            ok: false,
            error: {
                code: "invalid_refresh",
                message: 'refresh must be "true" or "false".',
            },
        };
    }

    return {
        sessionOffset,
        refresh: refreshParam === "true",
        searchQuery: queryParam
            .split(",")
            .map((query) => query.trim())
            .filter(Boolean),
    };
}
