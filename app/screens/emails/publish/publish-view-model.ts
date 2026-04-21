import type { EditorState, MessageOptionsMap } from "@/domain/schema";
import {
    getPublishEmailStatus,
    getPublishMode,
    getPublishStatusColor,
    type PublishMode,
} from "./publish-state";

export type PublishPublisherKey = Exclude<PublishMode, null>;

export function getPublishPublisherKey(sendType: unknown): PublishPublisherKey | null {
    const publishMode = getPublishMode(sendType);
    return publishMode ?? null;
}

// Keep publish mode and badge state testable without mounting the child publishers.
export function getPublishScreenViewModel(editorState: EditorState) {
    const publisherKey = getPublishPublisherKey(
        editorState.email?.values?.resolveValue("Send Type", true),
    );
    const emailStatus = getPublishEmailStatus(editorState.email);

    return {
        publisherKey,
        emailStatus,
        statusColor: getPublishStatusColor(emailStatus),
    };
}

export function getPublishBackState(editorState: EditorState): EditorState {
    return {
        ...editorState,
        step: editorState.step - 1,
        email: editorState.email ? { ...editorState.email } : undefined,
    };
}

export function getPublishBackConfirmation(editorState: EditorState): {
    messageType: "Editing While Uploaded";
    options: MessageOptionsMap["Editing While Uploaded"];
} | null {
    // Ask for confirmation before editing an uploaded template.
    if (editorState.email?.templateId === undefined) return null;

    return {
        messageType: "Editing While Uploaded",
        options: {
            templateId: editorState.email.templateId,
            onConfirm: () => undefined,
        },
    };
}
