"use client";

import { CreateCampaign } from "@/app/components/remote/active-campaign/campaigns/create-campaign";
import { TestCampaign } from "@/app/components/remote/active-campaign/campaigns/test-campaign";
import { CreateTemplate } from "@/app/components/remote/active-campaign/templates/create-template";
import { SendReview } from "@/app/components/remote/slack/send-review";
import { HadIssue } from "@/app/components/remote/step-template";
import { MarkComplete } from "@/app/components/remote/utility/mark-complete";
import { MarkReviewed } from "@/app/components/remote/utility/mark-reviewed";
import { EditorContext } from "@/domain/context";
import { saveScheduleOpen } from "@/domain/email/save/saveData";
import { useContext, useState } from "react";
import { PublishModeShell, PublishReturnToScheduleFooter } from "./publish-shared";

const REQUIRED_VALUES = [
    "Send Date",
    "Subject",
    "Email Name",
    "Campaign Name",
    "Template Name",
    "List ID",
    "Segment ID",
    "From Name",
    "From Email",
    "Reply To",
] as const;

export function CampaignPublisher() {
    const [editorState, setEditorState] = useContext(EditorContext);
    const [hadIssue, setHadIssue] = useState<boolean>(false);

    const handleOpenSchedule = () => {
        saveScheduleOpen();
        setEditorState({
            step: 0,
        });
    };

    return (
        <HadIssue.Provider value={[hadIssue, setHadIssue]}>
            <PublishModeShell requiredValues={[...REQUIRED_VALUES]}>
                <CreateTemplate shouldAutoStart={false} />
                <CreateCampaign shouldAutoStart={!hadIssue} />
                <TestCampaign shouldAutoStart={false} />
                <MarkReviewed shouldAutoStart={false} />
                <SendReview parentShouldAutoStart={false} />
                <MarkComplete shouldAutoStart={false} />
                <PublishReturnToScheduleFooter email={editorState.email} onReturn={handleOpenSchedule} />
            </PublishModeShell>
        </HadIssue.Provider>
    );
}
