import test from "node:test";
import assert from "node:assert/strict";

import { createVariableEdits } from "../../../../domain/integrations/google-drive/collabNotes";
import { Values } from "../../../../domain/values/valueCollection";

test("createVariableEdits walks nested doc content and resolves placeholders", () => {
    const values = new Values();
    values.setValue("First Name", { value: "Ada", source: "user" });
    values.setValue("Greeting", { value: "Hello {First Name}", source: "settings" });
    values.setValue("Program", { value: "AI", source: "user" });

    const content = {
        body: {
            content: [
                {
                    paragraph: {
                        elements: [
                            { textRun: { content: "{Greeting}" } },
                        ],
                    },
                },
                {
                    table: {
                        tableRows: [
                            {
                                tableCells: [
                                    {
                                        content: [
                                            {
                                                paragraph: {
                                                    elements: [
                                                        { textRun: { content: "Program: {Program}" } },
                                                    ],
                                                },
                                            },
                                        ],
                                    },
                                ],
                            },
                        ],
                    },
                },
            ],
        },
    };

    assert.deepEqual(
        createVariableEdits({ success: true, content }, values),
        [
            {
                replaceAllText: {
                    containsText: {
                        text: "{Greeting}",
                        matchCase: true,
                    },
                    replaceText: "Hello Ada",
                },
            },
            {
                replaceAllText: {
                    containsText: {
                        text: "{Program}",
                        matchCase: true,
                    },
                    replaceText: "AI",
                },
            },
        ],
    );
});

test("createVariableEdits ignores static text and removes unresolved placeholders", () => {
    const values = new Values();
    values.setValue("Program", { value: "AI", source: "user" });

    const content = {
        body: {
            content: [
                {
                    paragraph: {
                        elements: [
                            { textRun: { content: "No placeholders here" } },
                            { textRun: { content: "{Missing Value}" } },
                            { textRun: { content: "{Program}" } },
                        ],
                    },
                },
            ],
        },
    };

    assert.deepEqual(
        createVariableEdits({ success: true, content }, values),
        [
            {
                replaceAllText: {
                    containsText: {
                        text: "{Missing Value}",
                        matchCase: true,
                    },
                    replaceText: "",
                },
            },
            {
                replaceAllText: {
                    containsText: {
                        text: "{Program}",
                        matchCase: true,
                    },
                    replaceText: "AI",
                },
            },
        ],
    );
});
