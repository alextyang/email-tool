import test from "node:test";
import assert from "node:assert/strict";

import { Values } from "../../../domain/values/valueCollection";
import { Variables } from "../../../domain/variables/variableCollection";
import { fillQuillVariables } from "../../../domain/variables/quill-fill-variables";

test("fillQuillVariables returns delta ops for multiple placeholders", () => {
    const variables = new Variables("Hi {First Name}, from {Program}!");
    const values = new Values();
    values.setValue("First Name", { value: "Ada", source: "user" });
    values.setValue("Program", { value: "AI", source: "user" });

    assert.deepEqual(fillQuillVariables(variables, values), [
        { retain: 3 },
        { delete: 12 },
        { insert: "Ada" },
        { retain: 5 },
        { delete: 9 },
        { insert: "AI" },
    ]);
});

test("fillQuillVariables resolves nested placeholder values before insertion", () => {
    const variables = new Variables("{Greeting}");
    const values = new Values();
    values.setValue("First Name", { value: "Ada", source: "user" });
    values.setValue("Greeting", { value: "Hello {First Name}", source: "settings" });

    assert.deepEqual(fillQuillVariables(variables, values), [
        { retain: 0 },
        { delete: 10 },
        { insert: "Hello Ada" },
    ]);
});
