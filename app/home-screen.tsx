"use client";

import { EditorContext } from "@/domain/context";
import { Flex, Loader, ScrollArea } from "@mantine/core";
import React, { ComponentType, useContext } from "react";
import { AppFlowStep, getAppFlowStep } from "./flow";

export type AppFlowStepComponents = Record<AppFlowStep, ComponentType>;

// Map the current editor step to its screen component.
export function HomeScreen({
    MenuWrapper,
    stepComponents,
}: {
    MenuWrapper: ComponentType;
    stepComponents: AppFlowStepComponents;
}) {
    const [editorState, , isLoading] = useContext(EditorContext);
    const currentStep = getAppFlowStep(editorState.step);
    const CurrentStep = currentStep ? stepComponents[currentStep] : undefined;

    return (
        <div className="font-[family-name:var(--font-dm-sans)]">
            <main className="h-screen max-h-screen">
                <MenuWrapper />
                <ScrollArea className=" h-full max-h-screen w-full" type="hover">
                    {/* Keep the current screen visible under the loading overlay. */}
                    <Flex
                        pos="absolute"
                        top={0}
                        left={0}
                        right={0}
                        bottom={0}
                        bg="white"
                        justify="center"
                        align="center"
                        className=" transition-opacity z-10 pointer-events-none"
                        opacity={isLoading ? 0.99 : 0}
                    >
                        <Loader size="xl" type="bars" />
                    </Flex>

                    {CurrentStep ? <CurrentStep key={editorState.email?.uuid ?? editorState.email?.name ?? "schedule"} /> : "Missing step"}
                </ScrollArea>
            </main>
        </div>
    );
}
