import assert from "node:assert/strict";
import test from "node:test";
import moment from "moment-timezone";

import { createEmailsFromSession } from "../../../../domain/email/schedule/create-email-schedule";
import type { Settings } from "../../../../domain/schema";
import { buildSession } from "../../fixtures/builders";

function assertMomentValue(value: unknown): moment.Moment {
    assert.equal(moment.isMoment(value), true);
    return value as moment.Moment;
}

test("createEmailsFromSession includes emails from every matching schedule branch", () => {
    const schedule: Settings<string> = {
        "Program:Focus": {
            emails: {
                "Today's Session": {
                    "Send Date": "{Session Date(8:00am)}",
                },
            },
            "Is First Session Of Program": {
                emails: {
                    Welcome: {
                        "Send Date": "{Session Date(-1d)(10:00am)}",
                    },
                },
            },
            "Session Type:Lecture": {
                emails: {
                    Reminder: {
                        "Send Date": "{Session Date(-2h)}",
                    },
                },
            },
        },
        "Program:Other": {
            emails: {
                IgnoreMe: {
                    "Send Date": "{Session Date}",
                },
            },
        },
    };

    const emails = createEmailsFromSession(buildSession({
        "Is First Session Of Program": "Is First Session Of Program",
    }), schedule);

    assert.deepEqual(Object.keys(emails).sort(), [
        "Reminder",
        "Today's Session",
        "Welcome",
    ]);

    assert.equal(emails["Today's Session"].values?.getCurrentValue("Email Type"), "Today's Session");
    assert.equal(emails.Welcome.values?.getCurrentValue("Email Type"), "Welcome");
    assert.ok(typeof emails.Reminder.uuid === "string" && emails.Reminder.uuid.length > 0);

    const todaySendDate = emails["Today's Session"].values?.resolveValue("Send Date", true);
    const welcomeSendDate = emails.Welcome.values?.resolveValue("Send Date", true);
    const reminderSendDate = emails.Reminder.values?.resolveValue("Send Date", true);

    assert.equal(assertMomentValue(todaySendDate).toISOString(), "2026-01-08T10:00:00.000Z");
    assert.equal(assertMomentValue(welcomeSendDate).toISOString(), "2026-01-07T15:00:00.000Z");
    assert.equal(assertMomentValue(reminderSendDate).toISOString(), "2026-01-08T07:00:00.000Z");
});

test("createEmailsFromSession ignores branches whose conditions do not match the session", () => {
    const schedule: Settings<string> = {
        "Program:Focus": {
            "Session Type:Workshop": {
                emails: {
                    WorkshopReminder: {
                        "Send Date": "{Session Date(-1d)}",
                    },
                },
            },
        },
    };

    const emails = createEmailsFromSession(buildSession(), schedule);

    assert.deepEqual(emails, {});
});

test("createEmailsFromSession removes an email when a deeper matching branch omits its send date", () => {
    const schedule: Settings<string> = {
        "Program:Focus": {
            emails: {
                Certificate: {
                    "Send Date": "{Session Date(+1d)(10:00am)}",
                },
            },
            "Is Last Session Of Program": {
                emails: {
                    Certificate: {},
                },
            },
        },
    };

    const emails = createEmailsFromSession(buildSession({
        "Is Last Session Of Program": "Is Last Session Of Program",
    }), schedule);

    assert.deepEqual(emails, {});
});
