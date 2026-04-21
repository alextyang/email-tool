"use client";

import { CreateTemplate } from "@/app/components/remote/active-campaign/templates/create-template";
import { RenderTemplate } from "@/app/components/remote/active-campaign/templates/render-template";
import { SchedulePostmark } from "@/app/components/remote/airtable/schedule-postmark";
import { SendReview } from "@/app/components/remote/slack/send-review";
import { HadIssue } from "@/app/components/remote/step-template";
import { MarkComplete } from "@/app/components/remote/utility/mark-complete";
import { MarkReviewed } from "@/app/components/remote/utility/mark-reviewed";
import { EditorContext } from "@/domain/context";
import { saveScheduleOpen } from "@/domain/email/save/saveData";
import { useContext, useState } from "react";
import { PublishModeShell, PublishReturnToScheduleFooter } from "./publish-shared";

const REQUIRED_POSTMARK_VALUES = [
    "Send Date",
    "Email Name",
    "Template Name",
    "Automation ID",
    "Subject",
    "From Name",
    "From Email",
    "Reply To",
];

export function PostmarkPublisher() {
    const [editorState, setEditorState] = useContext(EditorContext);
    const [hadIssue, setHadIssue] = useState(false);

    const handleOpenSchedule = () => {
        saveScheduleOpen();
        setEditorState({
            step: 0
        })
    }

    return (
        <HadIssue.Provider value={[hadIssue, setHadIssue]}>
            <PublishModeShell requiredValues={[...REQUIRED_POSTMARK_VALUES]}>
                <CreateTemplate shouldAutoStart={false} />
                <RenderTemplate shouldAutoStart={false} />
                <SchedulePostmark shouldAutoStart />
                <MarkReviewed shouldAutoStart={false} />
                <SendReview parentShouldAutoStart={editorState.email?.hasSentReview ?? false} />
                <MarkComplete shouldAutoStart={false} />
                <PublishReturnToScheduleFooter email={editorState.email} onReturn={handleOpenSchedule} />
            </PublishModeShell>
        </HadIssue.Provider >
    );
}
