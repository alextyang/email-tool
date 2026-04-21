import test from "node:test";
import assert from "node:assert/strict";

import {
    createProgramForm,
    getAllIdentifiers,
    getAllPossibleEmailTypes,
    matchEmailName,
    shortenIdentifier,
} from "../../../../domain/email/identifiers/parsePrograms";

const TEST_SCHEMA = {
    AI: {
        options: {
            "Email Type": ["Welcome", "Reminder"],
        },
        defaults: {
            "Email Type": "Welcome",
        },
        Cohort: {
            options: {
                Audience: ["Students"],
            },
            defaults: {
                Audience: "Students",
            },
        },
    },
    Research: {
        options: {
            "Email Type": ["Reminder", "Follow Up"],
            Channel: ["Email"],
        },
    },
};

test("createProgramForm builds nested options and defaults for matching identifiers", () => {
    const form = createProgramForm(
        {
            Program: "AI",
            Audience: "Cohort 12",
        },
        TEST_SCHEMA,
    );

    assert.deepEqual(form, {
        "Email Type": {
            options: ["Welcome", "Reminder"],
            default: "Welcome",
        },
        Audience: {
            options: ["Students"],
            default: "Students",
        },
    });
});

test("getAllPossibleEmailTypes and getAllIdentifiers collect nested options", () => {
    assert.deepEqual(getAllPossibleEmailTypes(TEST_SCHEMA), {
        "Email Type": ["Welcome", "Reminder", "Reminder", "Follow Up"],
        Audience: ["Students"],
        Channel: ["Email"],
    });

    assert.deepEqual(getAllIdentifiers(TEST_SCHEMA), [
        "Welcome",
        "Reminder",
        "Follow Up",
        "Students",
        "Email",
    ]);
});

test("shortenIdentifier and matchEmailName handle shorthand and exclusions", () => {
    const shortenCases = [
        {
            input: "Events of Week 3 Pillar 2",
            expected: "EOW 3 P2",
        },
        {
            input: "Cohort 4 Session 7 Before Week 2",
            expected: "C4 S7 BW2",
        },
        {
            input: "April Transition",
            expected: "Apr T",
        },
    ];

    for (const { input, expected } of shortenCases) {
        assert.equal(shortenIdentifier(input), expected);
    }

    const matchCases = [
        {
            src: "AI C4 S7 reminder",
            target: "AI Cohort 4 Session 7",
            excludedToken: undefined,
            expected: true,
        },
        {
            src: "AI Cohort 4 reminder",
            target: "AI Cohort 4 Session 7",
            excludedToken: "Session 7",
            expected: true,
        },
        {
            src: "Research Follow Up",
            target: "AI Cohort 4 Session 7",
            excludedToken: undefined,
            expected: false,
        },
    ];

    for (const { src, target, excludedToken, expected } of matchCases) {
        assert.equal(matchEmailName(src, target, excludedToken), expected);
    }
});
