import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { initializeSettings } from "../../domain/values/parseSettings";
import { Values } from "../../domain/values/valueCollection";

function settings(input: Record<string, unknown>) {
    const values = new Values();
    values.addDict(input, "schedule");
    return initializeSettings(values);
}

test("program/type settings select real HTML instead of a topic override or missing file", () => {
    const cases: Array<[Record<string, string>, string]> = [
        [{ Program: "Win", "Email Type": "Onboarding", Topic: "Pillar 2" }, "./templates/win/onboarding.html"],
        [{ Program: "Win", "Email Type": "Homework", "Session Type": "Live Lab 1", Topic: "Pillar 2" }, "./templates/win/homework-pillar-x-lab-1-new-branding.html"],
        [{ Program: "Win", "Email Type": "Homework", "Session Type": "Live Lab 2", Topic: "Pillar 1" }, "./templates/win/homework-pillar-x-lab-2-new-branding.html"],
        [{ Program: "AI", "Email Type": "Lightning Talk" }, "./templates/maven/lightning-talk.html"],
        [{ Program: "AI", "Email Type": "Before Week", "Next Week": "Week 2" }, "./templates/maven/before-week-x.html"],
        [{ Program: "AI", "Email Type": "Before Week", "Next Week": "Week 2", Week: "Week 1", "Is First Session Of Program": "Is First Session Of Program" }, "./templates/maven/before-week-1.html"],
    ];
    for (const [input, expected] of cases) {
        assert.equal(settings(input).resolveValue("Template", true), expected, JSON.stringify(input));
        assert.match(readFileSync(resolve(expected.replace("./templates/", "public/templates/")), "utf8"), /<html\b/i);
    }
});

test("Maven audience branches resolve their configured segment while LoA is preserved", () => {
    for (const [type, expected] of [["Vessel", "1645"], ["Content", "1669"]]) {
        assert.equal(settings({ Program: "AI", "Email Type": type, "Send To": "Maven" }).resolveValue("Segment ID", true), expected);
    }
    assert.equal(settings({ Program: "AI", "Email Type": "Vessel", "Send To": "LoA" }).resolveValue("Segment ID", true), "1258");
});

test("weekly subjects include exactly the available next-week topics", () => {
    for (const count of [1, 2]) {
        const values = settings({ Program: "Research", "Email Type": "Before Week", "Next Week": "Week 3", "Sessions in Next Week": String(count), "Week 3 Session #1 Topic": "Topic 5", ...(count === 2 ? { "Week 3 Session #2 Topic": "Topic 6" } : {}) });
        assert.equal(values.resolveValue("Subject", true), `Advanced Strategic UX Research: Week 3: Topics ${count === 1 ? "5" : "5 + 6"}`);
    }
});
