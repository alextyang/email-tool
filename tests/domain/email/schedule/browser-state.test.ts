import test from "node:test";
import assert from "node:assert/strict";

import {
    createScheduleRequestParams,
    normalizeScheduleSearchQuery,
    parseStoredScheduleSearch,
    serializeScheduleSearch,
    shouldRequestNextSchedulePage,
} from "../../../../domain/email/schedule/browser-state";

test("parseStoredScheduleSearch returns an empty array for invalid payloads", () => {
    assert.deepEqual(parseStoredScheduleSearch(undefined), []);
    assert.deepEqual(parseStoredScheduleSearch("not-json"), []);
    assert.deepEqual(parseStoredScheduleSearch('{"value":"nope"}'), []);
});

test("parseStoredScheduleSearch and serializeScheduleSearch round-trip query arrays", () => {
    const serializedSearch = serializeScheduleSearch(["review", "campaign"]);

    assert.equal(serializedSearch, '["review","campaign"]');
    assert.deepEqual(parseStoredScheduleSearch(serializedSearch), ["review", "campaign"]);
    assert.equal(serializeScheduleSearch([]), "[]");
});

test("normalizeScheduleSearchQuery trims whitespace and removes empty terms", () => {
    assert.deepEqual(
        normalizeScheduleSearchQuery(["  review  ", "", " campaign ", "   "]),
        ["review", "campaign"],
    );
});

test("createScheduleRequestParams builds the expected schedule query string", () => {
    assert.equal(
        createScheduleRequestParams(40, true, [" review ", "", "campaign "]).toString(),
        "sessionOffset=40&refresh=true&searchQuery=review%2Ccampaign",
    );
});

test("shouldRequestNextSchedulePage only returns true near the bottom of the scroll area", () => {
    assert.equal(
        shouldRequestNextSchedulePage({ scrollTop: 100, clientHeight: 400, scrollHeight: 2000 }),
        false,
    );
    assert.equal(
        shouldRequestNextSchedulePage({ scrollTop: 700, clientHeight: 400, scrollHeight: 2000 }),
        true,
    );
});
