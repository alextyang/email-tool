"use client";

import { RequireValues } from "@/app/components/variables/require-values";
import { EditorContext, MessageContext } from "@/domain/context";
import { STATUS_MESSAGES } from "@/domain/schema";
import { Button, Flex } from "@mantine/core";
import { type ComponentType, useContext } from "react";
import { AutomationPublisher } from "./publish-automation";
import { CampaignPublisher } from "./publish-campaign";
import { PostmarkPublisher } from "./publish-postmark";
import { getPublishBackConfirmation, getPublishBackState, getPublishScreenViewModel, type PublishPublisherKey } from "./publish-view-model";

const PUBLISHERS: Record<PublishPublisherKey, ComponentType> = {
    campaign: CampaignPublisher,
    automation: AutomationPublisher,
    postmark: PostmarkPublisher,
};

export function EmailPublisher() {
    const [editorState, setEditorState] = useContext(EditorContext);
    const showMessage = useContext(MessageContext);
    const { publisherKey, emailStatus, statusColor } = getPublishScreenViewModel(editorState);

    const handleBack = () => {
        const confirmation = getPublishBackConfirmation(editorState);
        if (confirmation) {
            return showMessage(confirmation.messageType, {
                ...confirmation.options,
                onConfirm: () => {
                    setEditorState((prev) => getPublishBackState(prev));
                },
            });
        }

        setEditorState((prev) => getPublishBackState(prev));
    };

    const SelectedPublisher = publisherKey ? PUBLISHERS[publisherKey] : null;

    return (
        <Flex align="center" justify="center" direction='column' className=" h-full  py-20" gap={20}>
            <RequireValues requiredValues={['Send Type']} />
            <Flex align="center" justify="center" direction='column' className=" h-full w-[48rem] p-20 relative" gap={20}>
                <Flex justify="space-between" align="start" className="w-full px-4">
                    <Button color='gray' variant="outline" onClick={handleBack}>
                        Edit Email
                    </Button>
                    {emailStatus && statusColor ? (
                        <Button variant="light" className=" pointer-events-none" color={statusColor}>
                            {STATUS_MESSAGES[emailStatus]}
                        </Button>
                    ) : null}
                </Flex>
                {SelectedPublisher ? <SelectedPublisher /> : null}
            </Flex>
        </Flex>
    );
}
