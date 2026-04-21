import test from "node:test";
import assert from "node:assert/strict";

import {
    buildScheduleCacheKey,
    findSavedStateForEmail,
    hydrateScheduleEmails,
    mergeScheduleEmails,
} from "../../../../domain/email/schedule/client-state";
import { Values } from "../../../../domain/values/valueCollection";

test("buildScheduleCacheKey combines offset and search terms", () => {
    assert.equal(buildScheduleCacheKey(20, ["newsletter", "review"]), "20+newsletter,review");
    assert.equal(buildScheduleCacheKey(0, null), "0+");
});

test("hydrateScheduleEmails revives parsed entries with the provided email hydrator", () => {
    const hydratedEntries = hydrateScheduleEmails(
        {
            emails: JSON.stringify([
                {
                    emailType: "campaign",
                    email: { name: "Email A" },
                },
            ]),
        },
        (email) => ({ ...email, name: email.name + " hydrated" }),
    );

    assert.equal(hydratedEntries[0].email?.name, "Email A hydrated");
    assert.equal(hydratedEntries[0].emailType, "campaign");
});

test("mergeScheduleEmails replaces the paginated window and preserves surrounding entries", () => {
    const previousEmails = Array.from({ length: 30 }, (_, index) => ({ emailType: "old-" + index }));
    const nextEmails = [{ emailType: "new-0" }, { emailType: "new-1" }];

    const mergedEmails = mergeScheduleEmails(previousEmails, nextEmails, 20);

    assert.equal(mergedEmails[0].emailType, "old-0");
    assert.equal(mergedEmails[20].emailType, "new-0");
    assert.equal(mergedEmails[21].emailType, "new-1");
});

test("findSavedStateForEmail matches by normalized email id", () => {
    const values = new Values();
    values.setValue("Email ID", { value: "Weekly Update", source: "user" });

    const savedState = {
        email: { name: "Weekly Update" },
        step: 1,
    };
    const matchedState = findSavedStateForEmail(
        [savedState],
        {
            values,
        },
    );

    assert.deepEqual(matchedState, savedState);
});
