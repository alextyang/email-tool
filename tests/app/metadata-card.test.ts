import assert from "node:assert/strict";
import test from "node:test";

import { MantineProvider } from "@mantine/core";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { EmailViewCard } from "../../app/components/email/metadata-card";
import { EditorContext } from "../../domain/context";
import { Email, type EditorState } from "../../domain/schema";
import { Values } from "../../domain/values/valueCollection";

function renderReviewCard() {
    const values = new Values();
    values.setValue("Send Date", { value: new Date("2026-04-18T15:00:00.000Z"), source: "user" });
    values.setValue("Email Name Shorthand", { value: "Weekly Update", source: "user" });
    values.setValue("Subject", { value: "Subject line", source: "user" });
    values.setValue("Preview", { value: "Preview copy", source: "user" });
    values.setValue("Template Name", { value: "Main Template", source: "user" });
    values.setValue("Email Tag", { value: "newsletter", source: "user" });

    const editorState: EditorState = {
        step: 3,
        email: new Email(values, {
            HTML: "<html><body>Approved</body></html>",
            values,
        }),
    };

    return renderToStaticMarkup(
        React.createElement(
            MantineProvider,
            null,
            React.createElement(
                EditorContext.Provider,
                {
                    value: [editorState, () => undefined, false, () => undefined, { current: {} }],
                },
                React.createElement(EmailViewCard),
            ),
        ),
    );
}

test("EmailViewCard keeps the HTML copy affordance in the review step", () => {
    assert.match(renderReviewCard(), /Copy HTML/);
});
