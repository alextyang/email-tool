export type ScheduleRequestParams = {
    sessionOffset: number;
    searchQuery: string[];
    refresh: boolean;
};

export type ScheduleSuccessResponse = {
    ok: true;
    data: {
        emails: string;
        offset: number;
        totalEmails: number;
    };
};

export type ScheduleErrorCode = "invalid_offset" | "invalid_refresh";

export type ScheduleErrorResponse = {
    ok: false;
    error: {
        code: ScheduleErrorCode;
        message: string;
    };
};

export type ScheduleResponse = ScheduleSuccessResponse | ScheduleErrorResponse;
