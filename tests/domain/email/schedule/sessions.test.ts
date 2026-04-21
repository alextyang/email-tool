import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import moment from "moment-timezone";

import {
    applySessionTransformStages,
    createSessionsFromRecord,
    FULL_SESSION_TRANSFORM_STAGES,
    getSessionDateValues,
    getSessionSchedule,
    resolveSessionScheduleRecords,
    ABBREVIATED_SESSION_TRANSFORM_STAGES,
    type AirtableSessionRecord,
} from "../../../../domain/email/schedule/sessions";
import { buildSessionRecord } from "../../fixtures/builders";

async function loadSchedule(
    t: TestContext,
    records: AirtableSessionRecord[],
    options: { abbreviated?: boolean; refresh?: boolean } = {},
) {
    t.mock.method(console, "log", () => {});
    t.mock.method(globalThis, "fetch", async () => new Response(
        JSON.stringify({ records }),
        {
            status: 200,
            headers: { "content-type": "application/json" },
        },
    ));
    t.after(() => moment.tz.setDefault());

    const sessions = await getSessionSchedule(options.refresh ?? false, options.abbreviated ?? false);

    assert.ok(sessions);

    return sessions;
}

test("getSessionDateValues marks DST, weekday, and week parity for stable dates", () => {
    assert.deepEqual(
        getSessionDateValues(moment.tz("2026-07-01T12:00:00", "America/New_York")),
        {
            "Is DST": "Is DST",
            "Session Day of Week": "Wednesday",
            "Session Week Type": "Odd Week",
        },
    );

    assert.deepEqual(
        getSessionDateValues(moment.tz("2026-01-08T12:00:00", "America/New_York")),
        {
            "Session Day of Week": "Thursday",
            "Session Week Type": "Even Week",
        },
    );
});

test("getSessionSchedule expands one record into cohort-specific sessions", async (t) => {
    const sessions = await loadSchedule(t, [
        buildSessionRecord({
            id: "shared-session",
            fields: {
                Cohort: ["Alpha", "Beta"],
            },
        }),
    ]);

    assert.equal(sessions.length, 2);
    assert.deepEqual(
        sessions.map((session) => session.Cohort),
        ["Alpha", "Beta"],
    );
    assert.equal(sessions[0]["All Cohorts"], "Alpha, Beta");
    assert.equal(sessions[1]["All Cohorts"], "Alpha, Beta");
});

test("getSessionSchedule applies combination and context stages without network access", async (t) => {
    const sessions = await loadSchedule(t, [
        buildSessionRecord({
            id: "lecture-1",
            fields: {
                Date: "2026-01-08T15:00:00.000Z",
                "Calendar Title": "Focus • Kickoff • Lecture",
                Cohort: ["Alpha"],
                "Event Link": "https://events.example/lecture-1",
            },
        }),
        buildSessionRecord({
            id: "coaching-1",
            fields: {
                Date: "2026-01-08T17:00:00.000Z",
                "Calendar Title": "Focus • Kickoff • Coaching",
                Cohort: ["Alpha"],
                "Event Link": "https://events.example/coaching-1",
            },
        }),
        buildSessionRecord({
            id: "option-1",
            fields: {
                Date: "2026-01-15T15:00:00.000Z",
                "Calendar Title": "Focus • Deep Dive • Office Hours",
                Cohort: ["Alpha"],
                "Event Link": "https://events.example/option-1",
            },
        }),
        buildSessionRecord({
            id: "option-2",
            fields: {
                Date: "2026-01-15T18:00:00.000Z",
                "Calendar Title": "Focus • Deep Dive • Office Hours",
                Cohort: ["Alpha"],
                "Event Link": "https://events.example/option-2",
            },
        }),
        buildSessionRecord({
            id: "lecture-2",
            fields: {
                Date: "2026-01-29T15:00:00.000Z",
                "Calendar Title": "Focus • Wrap Up • Lecture",
                Cohort: ["Alpha"],
                "Event Link": "https://events.example/lecture-2",
            },
        }),
    ]);

    assert.equal(sessions.length, 3);

    const [combinedWorkshop, combinedOptions, wrapUp] = sessions;

    assert.equal(combinedWorkshop["Is Combined Workshop Session"], "Is Combined Workshop Session");
    assert.equal(combinedWorkshop["Lecture Event Link"], "https://events.example/lecture-1");
    assert.equal(combinedWorkshop["Coaching Event Link"], "https://events.example/coaching-1");
    assert.equal(combinedWorkshop["Session Type"], "");
    assert.equal(combinedWorkshop["Is First Session Of Program"], "Is First Session Of Program");
    assert.equal(combinedWorkshop["Last SessionTopic"], "Wrap Up");
    assert.equal(combinedWorkshop["Week 4 Session #1 Topic"], "Wrap Up");

    assert.equal(combinedOptions["Is Combined Options Session"], "Is Combined Options Session");
    assert.equal(combinedOptions["First Event Link"], "https://events.example/option-1");
    assert.equal(combinedOptions["Second Event Link"], "https://events.example/option-2");
    assert.equal(combinedOptions["Is Before Break"], "Is Before Break");
    assert.equal(combinedOptions.Week, "Week 2");

    assert.equal(wrapUp["Is After Break"], "Is After Break");
    assert.equal(wrapUp["Previous Topic"], "Deep Dive");
    assert.equal(wrapUp["Previous Session Type"], "Office Hours");
    assert.equal(wrapUp["Is Last Session Of Program"], "Is Last Session Of Program");
    assert.equal(wrapUp.Week, "Week 4");
    assert.equal(wrapUp["Session Day of Week"], "Thursday");
});

test("getSessionSchedule skips program-wide prefixed context in abbreviated mode", async (t) => {
    const sessions = await loadSchedule(
        t,
        [
            buildSessionRecord({
                id: "lecture-1",
                fields: {
                    Date: "2026-01-08T15:00:00.000Z",
                    "Calendar Title": "Focus • Kickoff • Lecture",
                },
            }),
            buildSessionRecord({
                id: "lecture-2",
                fields: {
                    Date: "2026-01-15T15:00:00.000Z",
                    "Calendar Title": "Focus • Deep Dive • Lecture",
                },
            }),
        ],
        { abbreviated: true },
    );

    assert.equal(sessions.length, 2);
    assert.equal(sessions[0].Week, "Week 1");
    assert.equal("Last SessionTopic" in sessions[0], false);
    assert.equal("Week 2 Session #1 Topic" in sessions[0], false);
});

test("resolveSessionScheduleRecords matches the exported stage pipelines", () => {
    const records = [
        buildSessionRecord({
            id: "lecture-1",
            fields: {
                Date: "2026-01-08T15:00:00.000Z",
                "Calendar Title": "Focus • Kickoff • Lecture",
                Cohort: ["Alpha"],
            },
        }),
        buildSessionRecord({
            id: "lecture-2",
            fields: {
                Date: "2026-01-15T15:00:00.000Z",
                "Calendar Title": "Focus • Deep Dive • Lecture",
                Cohort: ["Alpha"],
            },
        }),
    ];

    const baseSessions = records.flatMap(createSessionsFromRecord);
    const directAbbreviated = resolveSessionScheduleRecords(records, true);
    const pipelineAbbreviated = applySessionTransformStages(
        baseSessions.map((session) => ({ ...session })),
        ABBREVIATED_SESSION_TRANSFORM_STAGES,
        true,
    );
    const directFull = resolveSessionScheduleRecords(records, false);
    const pipelineFull = applySessionTransformStages(
        baseSessions.map((session) => ({ ...session })),
        FULL_SESSION_TRANSFORM_STAGES,
        false,
    );

    assert.deepEqual(
        pipelineAbbreviated.map((session) => ({
            id: session.id,
            week: session.Week,
            lastSessionTopic: session["Last SessionTopic"],
        })),
        directAbbreviated.map((session) => ({
            id: session.id,
            week: session.Week,
            lastSessionTopic: session["Last SessionTopic"],
        })),
    );
    assert.deepEqual(
        pipelineFull.map((session) => ({
            id: session.id,
            week: session.Week,
            lastSessionTopic: session["Last SessionTopic"],
        })),
        directFull.map((session) => ({
            id: session.id,
            week: session.Week,
            lastSessionTopic: session["Last SessionTopic"],
        })),
    );
});
