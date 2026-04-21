import test from "node:test";
import assert from "node:assert/strict";

import {
    getTemplateMissingKeys,
    getTemplateRequiredKeys,
    renderApprovedTemplateHtml,
    templateHasAllRequiredValues,
} from "../../../../domain/email/templates/fill";
import { Values } from "../../../../domain/values/valueCollection";
import { Variables } from "../../../../domain/variables/variableCollection";

test("getTemplateRequiredKeys merges starred template variables with configured required keys", () => {
    const variables = new Variables("Hello {First Name*}, your subject is {Subject}.");

    const requiredKeys = getTemplateRequiredKeys(variables);

    assert.ok(requiredKeys.includes("firstname"));
    assert.ok(requiredKeys.includes("senddate"));
});

test("getTemplateMissingKeys reports unresolved template requirements", () => {
    const variables = new Variables("Hello {First Name*}");
    const values = new Values();

    values.setValue("First Name", { value: "Alex", source: "user" });
    values.setValue("Send Date", { value: new Date("2026-04-17T10:00:00.000Z"), source: "user" });

    assert.deepEqual(getTemplateMissingKeys(values, variables), ["subject"]);
    assert.equal(templateHasAllRequiredValues(values, variables), false);
});

test("renderApprovedTemplateHtml applies filled values and template transforms", () => {
    const values = new Values();
    values.setValue("Accent Color", { value: "#112233", source: "user" });
    values.setValue("Banner Topic", { value: "Launch Week", source: "user" });
    values.setValue("Global Styles", { value: "body [ color: red; ]", source: "user" });

    const renderedHtml = renderApprovedTemplateHtml(
        "<style>.base { color: blue; }</style><div style='color:#2CB543'>UX {Banner Topic}</div>",
        values,
    );

    assert.match(renderedHtml, /#112233 !important/);
    assert.match(renderedHtml, /Launch Week/);
    assert.match(renderedHtml, /body \{ color: red; \}/);
});
