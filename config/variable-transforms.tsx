import React from "react";
import type { CSSProperties } from "react";
import { Markdown } from "@react-email/markdown";
import { resolveTransforms as resolveVariableTransforms, type TransformValue } from "../domain/variables/transform-resolver";
import { Values } from "../domain/values/valueCollection";

export type { TransformValue } from "../domain/variables/transform-resolver";

export function resolveTransforms(transforms: string[], value: TransformValue, context: Values): TransformValue {
    return resolveVariableTransforms(transforms, value, context, { renderMarkdown });
}

function renderMarkdown(value: string, context: Values): string {
    const defaultStyles: CSSProperties = {
        fontFamily: `${context.getCurrentValue("Font") ?? "arial"}, helvetica neue, helvetica, sans-serif`,
        margin: 0,
        color: "#333333",
        letterSpacing: "0",
        marginBottom: "24px",
        lineHeight: "24px",
        fontSize: "16px",
    };

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { renderToStaticMarkup } = require("react-dom/server") as typeof import("react-dom/server");

    return renderToStaticMarkup(
        <Markdown
            markdownCustomStyles={{
                p: {
                    ...defaultStyles,
                },
                li: {
                    ...defaultStyles,
                    marginBottom: "0.75rem",
                },
                ul: {
                    ...defaultStyles,
                    marginTop: "-0.66rem",
                },
                ol: {
                    ...defaultStyles,
                    marginTop: "-0.66rem",
                },
                h1: {
                    ...defaultStyles,
                    fontSize: "28px",
                    paddingTop: "0rem",
                    paddingBottom: "0.25rem",
                    lineHeight: "36px",
                },
                h2: {
                    ...defaultStyles,
                    fontSize: "24px",
                    paddingTop: "1rem",
                    paddingBottom: "0.25rem",
                },
                h3: {
                    ...defaultStyles,
                    fontSize: "20px",
                    paddingTop: "1.25rem",
                    paddingBottom: "0.25rem",
                },
                blockQuote: {
                    margin: 0,
                    background: "none",
                    borderLeft: "none",
                    padding: 0,
                    marginLeft: "1.5rem",
                    marginBottom: "1.5rem",
                },
                link: {
                    textDecoration: (context.getCurrentValue("Link Text Decoration") as string | undefined) ?? "underline",
                    color: (context.getCurrentValue("Link Color") as string | undefined) ?? "#007bff",
                },
            }}
        >
            {fixLineBreak(removeEscapes(value))}
        </Markdown>,
    )
        .replaceAll("<li", "<li><p")
        .replaceAll("/li>", "/p></li>");
}

function removeEscapes(str: string): string {
    return str.replaceAll("\\_", "_").replaceAll("\\**", "**").replaceAll("\\-", "-");
}

function fixLineBreak(str: string): string {
    return str
        .split("\n").map((line) => line.trim())
        .join("\n")
        .replaceAll("\n\n", "<newline />")
        .replaceAll("\n", "<br />")
        .replaceAll("<br />* ", "\n* ")
        .replaceAll("<br />- ", "\n- ")
        .replace(/<br\s*\/>\s*(\d+\.\s)/g, "\n$1")
        .replaceAll("<newline />", "\n\n");
}
