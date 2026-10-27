import assert from "node:assert/strict";
import test from "node:test";

import React, { ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { HomeScreen, AppFlowStepComponents } from "../../app/home-screen";
import { EditorContext } from "../../domain/context";
import { EditorState } from "../../domain/schema";

function renderHomeScreen(step: number, isLoading: boolean = false) {
    const stepComponents: AppFlowStepComponents = {
        select: () => React.createElement("div", null, "select screen"),
        review: () => React.createElement("div", null, "review screen"),
        fill: () => React.createElement("div", null, "fill screen"),
        publish: () => React.createElement("div", null, "publish screen"),
    };
    const MenuWrapper: ComponentType = () => React.createElement("nav", null, "menu");
    const editorState: EditorState = { step };

    return renderToStaticMarkup(
        React.createElement(MantineProvider, null,
            React.createElement(
                EditorContext.Provider,
                {
                    value: [editorState, () => undefined, isLoading, () => undefined, { current: {} }],
                },
                React.createElement(HomeScreen, {
                    MenuWrapper,
                    stepComponents,
                }),
            ),
        ),
    );
}

test("HomeScreen renders each top-level flow step and includes the menu shell", () => {
    assert.match(renderHomeScreen(0), /menu[\s\S]*select screen/);
    assert.match(renderHomeScreen(1), /menu[\s\S]*review screen/);
    assert.match(renderHomeScreen(2), /menu[\s\S]*fill screen/);
    assert.match(renderHomeScreen(3), /menu[\s\S]*publish screen/);
    assert.match(renderHomeScreen(4), /menu[\s\S]*publish screen/);
});

test("HomeScreen renders a missing-step fallback for invalid editor steps", () => {
    assert.match(renderHomeScreen(99), /Missing step/);
});

test("HomeScreen toggles the loading overlay opacity from editor context", () => {
    assert.match(renderHomeScreen(0, false), /opacity:0/);
    assert.match(renderHomeScreen(0, true), /opacity:0.99/);
});
