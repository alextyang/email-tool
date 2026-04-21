import test from "node:test";
import assert from "node:assert/strict";

import { Value, Values } from "../../../domain/values/valueCollection";
import { Variable } from "../../../domain/variables/variableCollection";
import { buildValues } from "../fixtures/builders";

test("Values respect source precedence and resolve variable-based keys", () => {
    const values = new Values();
    values.setValue("Program", { value: "AI", source: "user" });
    values.setValue("Subject", { value: "From email", source: "email" });
    values.setValue("Subject", { value: "From settings", source: "settings" });
    values.setValue("AI URL", { value: "https://ai.example", source: "settings" });

    assert.equal(values.getCurrentValue("Subject"), "From settings");
    assert.equal(values.getCurrentValue("{Program} URL"), "https://ai.example");
    assert.equal(values.hasValueFor("{Program} URL"), true);
    assert.equal(values.getValueObj("{Program} URL")?.key, "aiurl");
    assert.equal(values._resolveKey("{Program} URL"), "aiurl");
});

test("Values assemble multipart values and expose all parts for regression checks", () => {
    const values = new Values([
        new Value(
            "Body",
            { value: "Hello ", source: "email", part: 0 },
            { value: "world", source: "email", part: 1 },
        ),
    ]);

    assert.equal(values.getCurrentValue("Body"), "Hello world");
    assert.deepEqual(values.getAllValuesForTesting("Body"), [["Hello "], ["world"]]);
    assert.equal(values.maxParts(), 1);
});

test("Values expose hidden state and editable fallbacks for remote text values", () => {
    const values = new Values([
        new Value(
            "Template",
            { value: "https://example.com/template.html", source: "settings", fetch: "text", hide: true },
            { value: "<p>Remote template</p>", source: "remote" },
        ),
    ]);

    assert.equal(values.isHidden("Template"), true);
    assert.equal(values.finalValue("Template"), "<p>Remote template</p>");
    assert.equal(values.finalValue("Template", true), "https://example.com/template.html");
    assert.equal(values.isFetching("Template"), false);
});

test("Values resolve nested value references, date formatting, and transform application", () => {
    const values = buildValues({
        "First Name": "Ada",
        Greeting: "Hello {First Name}",
        "Send Date": "2026-04-17T10:00:00.000Z",
    });

    assert.equal(values.resolveValue(new Variable("{Greeting}", 0)), "Hello Ada");
    assert.equal(values.resolveValue(new Variable("{Send Date (YYYY-MM-DD)}", 0)), "2026-04-17");
});
