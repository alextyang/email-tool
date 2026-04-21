import test from "node:test";
import assert from "node:assert/strict";

import { Variable, Variables } from "../../../domain/variables/variableCollection";
import { buildValues, buildVariableText } from "../fixtures/builders";

test("Variables skip placeholders inside style tags but keep placeholders in markup", () => {
    const variables = new Variables(
        buildVariableText(
            '<style>.button::after { content: "{Ignored Value}"; color: red; }</style>',
            "<p>{Visible Value}</p>",
        ),
    );

    assert.deepEqual(
        variables.variables.map((variable) => variable.name),
        ["Visible Value"],
    );
});

test("Variable resolves nested dependencies, extracts transforms, and infers key and type", () => {
    const values = buildValues({
        Audience: "Members",
    });

    const variable = new Variable("{Session Time {Audience} (Separate: , )(Caps)}", 3);
    const resolved = variable.resolveDependencies(values);

    assert.equal(variable.name, "Session Date {Audience}");
    assert.equal(variable.key, "sessiondate{audience}");
    assert.equal(variable.type, "Date");
    assert.deepEqual(variable.transforms, ["Separate: , ", "Caps"]);
    assert.equal(variable.hasParent, true);
    assert.deepEqual(variable.parents.variables.map((parent) => parent.name), ["Audience"]);
    assert.equal(resolved.writtenAs, "{Session Date Members (Separate: , )(Caps)}");
});

test("Variables leave circular references unresolved instead of recursing forever", () => {
    const values = buildValues({
        Loop: "{Loop}",
    });

    assert.equal(new Variables("{Loop}").resolveWith(values), "{Loop}");
});

test("Variable iterable expansion surfaces referenced variables and display variables stay unique", () => {
    const values = buildValues({
        "Visible Value": "Alpha",
        Program: "AI",
        "Session Entry": "Session [Session Number #1]",
    });

    const variables = new Variables("{Visible Value}{Visible Value}{Program}{Session Entry (Iterate x2)}");
    const prepended = [new Variable("{Prepended Value}", 0)];
    const appended = [new Variable("{Visible Value}", 999)];

    assert.deepEqual(
        variables.getIterableVariables(values).map((variable) => variable.name),
        ["Session Number #1", "Session Number #2"],
    );

    assert.deepEqual(
        variables.getDisplayVariables(values, prepended, appended).map((variable) => variable.name),
        ["Prepended Value", "Visible Value", "Session Entry", "Session Number #1", "Session Number #2"],
    );
});
