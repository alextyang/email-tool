import { fetchRecords } from "@/domain/integrations/airtable/airtableActions";
import moment, { Moment } from "moment-timezone";

export type AirtableSessionRecord = {
    id: string;
    fields: {
        "Record ID"?: string;
        Date: string;
        Program: string[];
        "Calendar Title": string;
        Cohort: string[];
        Title?: string;
        Description?: string;
        "Lecture Link"?: string;
        "Recording Link"?: string;
        "Event Link"?: string;
        "Collab Notes Link"?: string;
        "Collab PDF Link"?: string;
        "Collab Notes ID"?: string;
        "First Homework"?: string;
        "Second Homework"?: string;
    };
};

type SessionValue = string | Date | undefined;

export type Session = {
    id: string;
    "Original ID"?: string;
    "Session Date": Date;
    Program: string;
    Topic?: string;
    "Session Type"?: string;
    Cohort?: string;
    Description?: string;
    "Lecture Link"?: string;
    "Recording Link"?: string;
    "Event Link"?: string;
    "Collab Notes Link"?: string;
    "Collab PDF Link"?: string;
    "Collab Notes ID"?: string;
    "Topic Type"?: string;
    "Session of Week"?: string;
    "Sessions in Week"?: string;
    "Sessions in Next Week"?: string;
    "Sessions in Prev Week"?: string;
    "Is First Session Of Week"?: string;
    "Is Last Session Of Week"?: string;
    "Is First Session Of Program"?: string;
    "Is Last Session Of Program"?: string;
    "Is Before Break"?: string;
    "Is After Break"?: string;
    "Is Combined Workshop Session"?: string;
    "Lecture Date"?: Date;
    "Coaching Date"?: Date;
    "Lecture Event Link"?: string;
    "Coaching Event Link"?: string;
    "Is Combined Options Session"?: string;
    "First Date"?: Date;
    "Second Date"?: Date;
    "First Event Link"?: string;
    "Second Event Link"?: string;
    "First Homework"?: string;
    "Second Homework"?: string;
    "Previous Topic"?: string;
    "Previous Session Type"?: string;
    "Number of Upcoming Sessions"?: string;
    "Is DST"?: string;
    "Session Day of Week"?: string;
    "Session Week Type"?: string;
    [key: string]: SessionValue;
};

type SessionMetadata = {
    topic?: string;
    sessionType?: string;
    topicType?: string;
    lab?: string;
};
type SessionTransformStage = (sessions: Session[]) => Session[];
type AbbreviatedSessionTransformStage = SessionTransformStage | ((sessions: Session[], abbreviated: boolean) => Session[]);

const CONTEXT_EXCLUDED_KEYS = new Set(["id", "Program", "Cohort"]);
const DATE_ONLY_FORMAT = "YYYY-MM-DD";

export const DAYS_IN_PAST = 3;
export const EMAILS_IN_PAGE = 100;

export async function getSessionSchedule(refresh: boolean = false, abbreviated: boolean = false): Promise<Session[] | null> {
    try {
        const records: AirtableSessionRecord[] = await fetchRecords(undefined, undefined, !refresh);

        moment.tz.setDefault("America/New_York");
        return resolveSessionScheduleRecords(records, abbreviated);
    } catch (error) {
        console.error("Error fetching session schedule:", error);
        return null;
    }
}

export const SESSION_TRANSFORM_STAGES: SessionTransformStage[] = [
    sortSessionsByDate,
    combineWorkshopSessions,
    combineOptionsSessions,
    addSessionWeekContext,
    markPreviousSession,
    markBreaks,
    addSessionDateValues,
];

export const ABBREVIATED_SESSION_TRANSFORM_STAGES: AbbreviatedSessionTransformStage[] = [
    ...SESSION_TRANSFORM_STAGES,
    addSessionProgramContext,
    addWeekNumbers,
];

export const FULL_SESSION_TRANSFORM_STAGES: AbbreviatedSessionTransformStage[] = [
    ...ABBREVIATED_SESSION_TRANSFORM_STAGES,
    addProgramWeekSessionsContext,
];

export function resolveSessionScheduleRecords(records: AirtableSessionRecord[], abbreviated: boolean = false): Session[] {
    const sessions = records.flatMap(createSessionsFromRecord);
    const stages = abbreviated ? ABBREVIATED_SESSION_TRANSFORM_STAGES : FULL_SESSION_TRANSFORM_STAGES;

    return applySessionTransformStages(sessions, stages, abbreviated);
}

export function applySessionTransformStages(
    sessions: Session[],
    stages: AbbreviatedSessionTransformStage[],
    abbreviated: boolean,
): Session[] {
    return stages.reduce((currentSessions, stage) => {
        if (stage === addSessionProgramContext) {
            return stage(currentSessions, abbreviated);
        }

        return (stage as SessionTransformStage)(currentSessions);
    }, sessions);
}

export function createSessionsFromRecord(record: AirtableSessionRecord): Session[] {
    const cohorts = record.fields.Cohort;

    if (cohorts && cohorts.length >= 1) {
        return cohorts.map((cohort) =>
            createSession(record, {
                Cohort: cohort,
                "All Cohorts": cohorts.join(", "),
            }),
        );
    }

    return [createSession(record)];
}

export function createSession(record: AirtableSessionRecord, overrides: Partial<Session> = {}): Session {
    const { topic, sessionType, topicType, lab } = getSessionMetadata(record);

    return {
        id: record.id,
        "Original ID": record.fields["Record ID"] || record.id,
        "Session Date": moment(record.fields.Date).toDate(),
        Program: record.fields.Program[0],
        Topic: topic,
        "Session Type": sessionType,
        Lab: lab,
        TopicType: topicType,
        Title: record.fields.Title,
        Description: record.fields.Description,
        "Lecture Link": record.fields["Lecture Link"],
        "Recording Link": record.fields["Recording Link"],
        "Event Link": record.fields["Event Link"],
        "Collab Notes Link": record.fields["Collab Notes Link"],
        "Collab PDF Link": record.fields["Collab PDF Link"],
        "Collab Notes ID": record.fields["Collab Notes ID"],
        "First Homework": record.fields["First Homework"],
        "Second Homework": record.fields["Second Homework"],
        ...overrides,
    };
}

export function getSessionMetadata(record: AirtableSessionRecord): SessionMetadata {
    const program = record.fields.Program[0];
    const splitTitle = record.fields["Calendar Title"].split("•");

    let topic: string | undefined = splitTitle.length === 3 ? splitTitle[1].trim() : undefined;
    let sessionType: string | undefined = splitTitle.length === 3 ? splitTitle[2].trim() : splitTitle[1]?.trim();
    let topicType: string | undefined;
    let lab: string | undefined;

    if (program === "TUXS") {
        const nextTopic = sessionType;
        const nextSessionType = topic;

        topic = nextTopic;
        sessionType = nextSessionType;
        sessionType = sessionType + " Topic";
        topicType = sessionType;
    }

    if (program === "Win" && sessionType) {
        lab = sessionType.replace("Live ", "");
    }

    return { topic, sessionType, topicType, lab };
}

export function addWeekNumbers(sessions: Session[]): Session[] {
    sessions.forEach((session) => {
        const sessionDate = moment(session["Session Date"]);
        const weekNumber = sessionDate.isoWeek();
        let firstSessionOfProgram = sessions.find((candidate) => (
            candidate.id !== session.id
            && isSameProgramAndCohort(candidate, session)
            && moment(candidate["Session Date"]).isBefore(sessionDate)
        ));

        if (!firstSessionOfProgram) {
            firstSessionOfProgram = session;
        }

        const firstSessionWeek = moment(firstSessionOfProgram["Session Date"]).isoWeek();
        const weekNumberInProgram = weekNumber - firstSessionWeek + 1;

        session.Week = "Week " + weekNumberInProgram;
        session["Next Week"] = "Week " + (weekNumberInProgram + 1);
        session["Last Week"] = "Week " + (weekNumberInProgram - 1);
    });

    return sessions;
}

export function addProgramWeekSessionsContext(sessions: Session[]): Session[] {
    const programs = [...new Set(sessions.map((session) => session.Program))];

    programs.forEach((program) => {
        if (program === "TUXS") {
            return;
        }

        const cohorts = [...new Set(sessions.filter((session) => session.Program === program).map((session) => session.Cohort))];

        cohorts.forEach((cohort) => {
            const weeklySessionContext: Record<string, SessionValue> = {};
            let programSessions = sessions.filter((session) => session.Cohort === cohort && session.Program === program);

            if (program === "Stand Out") {
                programSessions = programSessions.slice(-10);
            }

            programSessions.forEach((session, index) => {
                const prefix = session.Week + " " + session["Session of Week"] + " ";
                assignSessionContext(weeklySessionContext, session, prefix);

                if (index === 0) {
                    assignSessionContext(weeklySessionContext, session, "First Session");
                }

                if (index === programSessions.length - 1) {
                    assignSessionContext(weeklySessionContext, session, "Last Session");
                }
            });

            sessions.forEach((session) => {
                if (session.Cohort === cohort && session.Program === program) {
                    Object.assign(session, weeklySessionContext);
                }
            });
        });
    });

    return sessions;
}

export function addSessionProgramContext(sessions: Session[], abbreviated: boolean): Session[] {
    sessions.forEach((session) => {
        const sessionBeforeInProgram = sessions.find((candidate) => (
            candidate.id !== session.id
            && isSameProgramAndCohort(candidate, session)
            && moment(candidate["Session Date"]).isBefore(session["Session Date"])
        ));

        const sessionsAfterInProgram = sessions.filter((candidate) => (
            candidate.id !== session.id
            && isSameProgramAndCohort(candidate, session)
            && moment(candidate["Session Date"]).isAfter(session["Session Date"])
        ));

        if (sessionsAfterInProgram.length === 0) {
            session["Is Last Session Of Program"] = "Is Last Session Of Program";
        }

        if (!sessionBeforeInProgram) {
            session["Is First Session Of Program"] = "Is First Session Of Program";
        }

        session["Number of Upcoming Sessions"] = String(sessionsAfterInProgram.length);

        if (session.Program === "TUXS" && !abbreviated) {
            sessionsAfterInProgram.forEach((upcomingSession, index) => {
                assignSessionContext(session, upcomingSession, "Upcoming Session #" + (index + 1) + " ");
            });
        }
    });

    return sessions;
}

export function addSessionWeekContext(sessions: Session[]): Session[] {
    sessions.forEach((session) => {
        const sessionDate = moment(session["Session Date"]);
        const sessionWeek = sessionDate.isoWeek();

        const sessionsInWeek = sessions.filter((candidate) => (
            isSameProgramAndCohort(candidate, session)
            && moment(candidate["Session Date"]).isoWeek() === sessionWeek
        ));

        const sessionBeforeInWeek = sessionsInWeek.find((candidate) => (
            candidate.id !== session.id
            && moment(candidate["Session Date"]).isBefore(sessionDate)
        ));

        const sessionAfterInWeek = sessionsInWeek.find((candidate) => (
            candidate.id !== session.id
            && moment(candidate["Session Date"]).isAfter(sessionDate)
        ));

        if (!sessionAfterInWeek) {
            session["Is Last Session Of Week"] = "Is Last Session Of Week";
        }

        if (!sessionBeforeInWeek) {
            session["Is First Session Of Week"] = "Is First Session Of Week";
        }

        const indexInWeek = sessionsInWeek.findIndex((candidate) => candidate.id === session.id);
        const sessionsInNextWeek = sessions.filter((candidate) => (
            isSameProgramAndCohort(candidate, session)
            && moment(candidate["Session Date"]).isoWeek() === sessionWeek + 1
        ));
        const sessionsInPrevWeek = sessions.filter((candidate) => (
            isSameProgramAndCohort(candidate, session)
            && moment(candidate["Session Date"]).isoWeek() === sessionWeek - 1
        ));

        session["Session of Week"] = "Session #" + (indexInWeek + 1);
        session["Sessions in Week"] = String(sessionsInWeek.length);
        session["Sessions in Next Week"] = String(sessionsInNextWeek.length);
        session["Sessions in Prev Week"] = String(sessionsInPrevWeek.length);
    });

    return sessions;
}

export function sortSessionsByDate(sessions: Session[]): Session[] {
    const filteredSessions = sessions.filter((session) => session["Session Date"] !== undefined && session["Session Date"] !== null);

    return filteredSessions.sort((a, b) => {
        const dateA = new Date(a["Session Date"]).getTime();
        const dateB = new Date(b["Session Date"]).getTime();
        return dateA - dateB;
    });
}

export function markPreviousSession(sessions: Session[]): Session[] {
    sessions.forEach((session) => {
        const sessionsBefore = sessions.filter((candidate) => (
            isSameProgramAndCohort(candidate, session)
            && moment(candidate["Session Date"]).isBefore(session["Session Date"])
        ));
        const lastSession = sessionsBefore[sessionsBefore.length - 1];

        if (!lastSession || !lastSession.Topic) {
            return;
        }

        session["Previous Topic"] = lastSession.Topic;
        session["Previous Session Type"] = lastSession["Session Type"];
    });

    return sessions;
}

export function markBreaks(sessions: Session[]): Session[] {
    const programs = [...new Set(sessions.map((session) => session.Program))];

    programs.forEach((program) => {
        const cohorts = [...new Set(sessions.filter((session) => session.Program === program).map((session) => session.Cohort))];

        cohorts.forEach((cohort) => {
            sessions = markBreaksForProgram(sessions, program, cohort);
        });
    });

    return sessions;
}

export function markBreaksForProgram(sessions: Session[], program: string, cohort?: string): Session[] {
    let lastSession: Session | null = null;

    sessions.forEach((session) => {
        if (session.Program !== program) {
            return;
        }

        if (!cohort || session.Cohort !== cohort) {
            return;
        }

        if (lastSession && session.Cohort === lastSession.Cohort) {
            const lastSessionWeek = moment(lastSession["Session Date"]).isoWeek();
            const currentSessionWeek = moment(session["Session Date"]).isoWeek();

            if (currentSessionWeek - lastSessionWeek > 1) {
                lastSession["Is Before Break"] = "Is Before Break";
                session["Is After Break"] = "Is After Break";
            }
        }

        lastSession = session;
    });

    return sessions;
}

export function combineWorkshopSessions(sessions: Session[]): Session[] {
    const combinedSessions: Session[] = [];
    const skippedSessions = new Set<Session>();

    sessions.forEach((session) => {
        if (skippedSessions.has(session)) {
            return;
        }

        const secondSession = sessions.find((candidate) => (
            candidate !== session
            && isSameProgramAndCohort(candidate, session)
            && candidate.Topic === session.Topic
            && session["Session Type"] === "Lecture"
            && candidate["Session Type"] === "Coaching"
            && isSameSessionDay(candidate, session)
        ));

        if (!secondSession) {
            combinedSessions.push(session);
            return;
        }

        combinedSessions.push({
            ...session,
            "Is Combined Workshop Session": "Is Combined Workshop Session",
            "Lecture Date": session["Session Date"],
            "Coaching Date": secondSession["Session Date"],
            "Lecture Event Link": session["Event Link"],
            "Coaching Event Link": secondSession["Event Link"],
            "Session Type": "",
            "Lecture ID": session.id,
            "Coaching ID": secondSession.id,
            "Original Lecture ID": session["Original ID"],
            "Original Coaching ID": secondSession["Original ID"],
        });
        skippedSessions.add(secondSession);
    });

    return combinedSessions;
}

export function combineOptionsSessions(sessions: Session[]): Session[] {
    const combinedSessions: Session[] = [];
    const skippedSessions = new Set<Session>();

    sessions.forEach((session) => {
        if (skippedSessions.has(session)) {
            return;
        }

        const secondSession = sessions.find((candidate) => (
            candidate !== session
            && isSameProgramAndCohort(candidate, session)
            && candidate.Topic === session.Topic
            && candidate["Session Type"] === session["Session Type"]
            && isSameSessionDay(candidate, session)
        ));

        if (!secondSession) {
            combinedSessions.push(session);
            return;
        }

        combinedSessions.push({
            ...session,
            "Is Combined Options Session": "Is Combined Options Session",
            "First Date": session["Session Date"],
            "Second Date": secondSession["Session Date"],
            "First Event Link": session["Event Link"],
            "Second Event Link": secondSession["Event Link"],
            "First ID": session.id,
            "Second ID": secondSession.id,
            "Original First ID": session["Original ID"],
            "Original Second ID": secondSession["Original ID"],
        });
        skippedSessions.add(secondSession);
    });

    return combinedSessions;
}

export function addSessionDateValues(sessions: Session[]): Session[] {
    return sessions.map((session) => ({
        ...session,
        ...getSessionDateValues(moment(session["Session Date"])),
    }));
}

export function assignSessionContext(target: Record<string, SessionValue>, source: Session, prefix: string): void {
    Object.keys(source).forEach((key) => {
        if (CONTEXT_EXCLUDED_KEYS.has(key)) {
            return;
        }

        target[prefix + normalizeContextKey(key)] = source[key];
    });
}

export function normalizeContextKey(key: string): string {
    return key.replaceAll("Sessions", "").replaceAll("Session", "");
}

export function isSameProgramAndCohort(left: Session, right: Session): boolean {
    return left.Cohort === right.Cohort && left.Program === right.Program;
}

export function isSameSessionDay(left: Session, right: Session): boolean {
    return moment(left["Session Date"]).format(DATE_ONLY_FORMAT) === moment(right["Session Date"]).format(DATE_ONLY_FORMAT);
}

/**
 * Generates contextual, time-based identifiers for emails based on the provided date.
 * @param date - The date to generate identifiers for.
 * @returns An array of global identifiers.
 */
export function getSessionDateValues(date: Moment): { [key: string]: string } {
    const globalIdentifiers: { [key: string]: string } = {};

    if (date.isDST()) {
        globalIdentifiers["Is DST"] = "Is DST";
    }

    globalIdentifiers["Session Day of Week"] = date.format("dddd");

    const weekOfYear = date.format("w");
    const isOddWeek = parseInt(weekOfYear) % 2 === 1;
    globalIdentifiers["Session Week Type"] = isOddWeek ? "Odd Week" : "Even Week";

    return globalIdentifiers;
}
