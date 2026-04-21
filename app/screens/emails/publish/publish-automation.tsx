"use client";

import { CreatePostmarkAction } from "@/app/components/remote/active-campaign/automations/input-postmark-action";
import { CreateWaitAction } from "@/app/components/remote/active-campaign/automations/input-wait-action";
import { CreateTemplate } from "@/app/components/remote/active-campaign/templates/create-template";
import { RenderTemplate } from "@/app/components/remote/active-campaign/templates/render-template";
import { TestTemplate } from "@/app/components/remote/active-campaign/templates/test-template";
import { SendReview } from "@/app/components/remote/slack/send-review";
import { HadIssue } from "@/app/components/remote/step-template";
import { MarkComplete } from "@/app/components/remote/utility/mark-complete";
import { MarkReviewed } from "@/app/components/remote/utility/mark-reviewed";
import { EditorContext } from "@/domain/context";
import { saveScheduleOpen } from "@/domain/email/save/saveData";
import { useContext, useState } from "react";
import { PublishModeShell, PublishReturnToScheduleFooter } from "./publish-shared";

const REQUIRED_AUTOMATION_VALUES = [
    "Send Date",
    "Email Name",
    "Template Name",
    "Automation ID",
    "Subject",
    "From Name",
    "From Email",
    "Reply To",
];

export function AutomationPublisher() {
    const [editorState, setEditorState] = useContext(EditorContext);
    const [hadIssue, setHadIssue] = useState(false);

    const handleOpenSchedule = () => {
        saveScheduleOpen();
        setEditorState({
            step: 0
        });
    };

    return (
        <HadIssue.Provider value={[hadIssue, setHadIssue]}>
            <PublishModeShell requiredValues={[...REQUIRED_AUTOMATION_VALUES]}>
                <CreateTemplate shouldAutoStart={false} />
                <RenderTemplate shouldAutoStart={false} />
                <CreatePostmarkAction shouldAutoStart={false} />
                <CreateWaitAction shouldAutoStart={false} />
                <TestTemplate shouldAutoStart={!hadIssue} />
                <MarkReviewed shouldAutoStart={false} />
                <SendReview parentShouldAutoStart={editorState.email?.hasSentReview ?? false} />
                <MarkComplete shouldAutoStart={false} />
                <PublishReturnToScheduleFooter email={editorState.email} onReturn={handleOpenSchedule} />
            </PublishModeShell>
        </HadIssue.Provider >
    );
}
