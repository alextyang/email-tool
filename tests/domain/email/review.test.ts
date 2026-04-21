import test from "node:test";
import assert from "node:assert/strict";

import {
    getReviewVariableNames,
    hydrateReviewedEmail,
    mergeReviewEmailState,
    shouldDisplayReviewValue,
} from "../../../domain/email/review";
import { Values } from "../../../domain/values/valueCollection";
import { Variables } from "../../../domain/variables/variableCollection";

test("mergeReviewEmailState preserves review document links from the previous email", () => {
    const previousEmail = {
        referenceDocURL: "https://docs.example/ref",
        notionURL: "https://notion.example/card",
        notionId: "note-123",
    };
    const nextEmail = {
        name: "Updated Email",
        notionURL: "https://notion.example/new-card",
    };

    const mergedEmail = mergeReviewEmailState(previousEmail, nextEmail);

    assert.equal(mergedEmail.name, "Updated Email");
    assert.equal(mergedEmail.referenceDocURL, "https://docs.example/ref");
    assert.equal(mergedEmail.notionURL, "https://notion.example/card");
    assert.equal(mergedEmail.notionId, "note-123");
});

test("hydrateReviewedEmail restores schedule payloads and reapplies user edits", () => {
    const userValues = new Values();
    userValues.setValue("Subject", { value: "User override", source: "user" });

    const hydratedEmail = hydrateReviewedEmail(
        JSON.stringify({
            name: "Email A",
            values: {
                initialValues: [
                    {
                        name: "Subject",
                        key: "subject",
                        initialValues: [{ value: "Scheduled subject", source: "schedule" }],
                    },
                ],
            },
        }),
        userValues,
    );

    assert.ok(hydratedEmail);
    assert.equal(hydratedEmail?.values.getCurrentValue("Subject"), "User override");
    assert.ok((hydratedEmail?.values.getCurrentValue("Last Populated") as unknown) instanceof Date);
});

test("shouldDisplayReviewValue hides internal and excluded fields unless hidden values are enabled", () => {
    const values = new Values();
    values.setValue("Internal Note", { value: "secret", source: "user", hide: true });

    assert.equal(shouldDisplayReviewValue("id", values, false), false);
    assert.equal(shouldDisplayReviewValue("Internal Note", values, false), false);
    assert.equal(shouldDisplayReviewValue("Subject", values, false, ["Subject"]), false);
    assert.equal(shouldDisplayReviewValue("Subject", values, true, ["Subject"]), true);
});

test("getReviewVariableNames filters hidden and excluded values", () => {
    const variables = new Variables("{Subject}{Hidden Note}{Campaign Name}");
    const values = new Values();
    values.setValue("Hidden Note", { value: "secret", source: "user", hide: true });
    values.setValue("Subject", { value: "Hello", source: "user" });
    values.setValue("Campaign Name", { value: "Launch", source: "user" });

    assert.deepEqual(
        getReviewVariableNames(variables, values, false, ["Campaign Name"]),
        ["Subject"],
    );
});
