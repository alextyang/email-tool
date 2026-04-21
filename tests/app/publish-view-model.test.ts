import assert from "node:assert/strict";
import test from "node:test";

import { Email, type EditorState } from "../../domain/schema";
import { Values } from "../../domain/values/valueCollection";
import {
    getPublishBackConfirmation,
    getPublishBackState,
    getPublishPublisherKey,
    getPublishScreenViewModel,
} from "../../app/screens/emails/publish/publish-view-model";

function buildEditorState(sendType?: string): EditorState {
    const values = new Values();
    if (sendType) {
        values.setValue("Send Type", { source: "user", value: sendType });
    }

    return {
        step: 3,
        email: new Email(values, {
            templateId: "template-123",
            values,
        }),
    };
}

test("getPublishPublisherKey maps recognized send types and rejects unknown ones", () => {
    assert.equal(getPublishPublisherKey("Campaign"), "campaign");
    assert.equal(getPublishPublisherKey("automation"), "automation");
    assert.equal(getPublishPublisherKey("Postmark"), "postmark");
    assert.equal(getPublishPublisherKey("sms"), null);
    assert.equal(getPublishPublisherKey(undefined), null);
});

test("getPublishScreenViewModel returns publisher and publish status metadata", () => {
    const editorState = buildEditorState("Campaign");
    const viewModel = getPublishScreenViewModel(editorState);

    assert.equal(viewModel.publisherKey, "campaign");
    assert.equal(viewModel.emailStatus, "Uploaded");
    assert.equal(viewModel.statusColor, "blue");
});

test("getPublishScreenViewModel uses resolved send type values, not only current user values", () => {
    const values = new Values();
    values.addValue("Send Type", { source: "settings", value: "Postmark" });

    const editorState: EditorState = {
        step: 3,
        email: new Email(values, {
            templateId: "template-123",
            values,
        }),
    };

    const viewModel = getPublishScreenViewModel(editorState);
    assert.equal(viewModel.publisherKey, "postmark");
});

test("getPublishBackState decrements the step and preserves a shallow email copy", () => {
    const editorState = buildEditorState("Automation");
    const nextState = getPublishBackState(editorState);

    assert.equal(nextState.step, 2);
    assert.notEqual(nextState.email, editorState.email);
    assert.equal(nextState.email?.templateId, editorState.email?.templateId);
});

test("getPublishBackConfirmation only prompts when the email is already uploaded", () => {
    const uploadedState = buildEditorState("Postmark");
    const draftState: EditorState = {
        step: 3,
        email: new Email(new Values(), {}),
    };

    const uploadedConfirmation = getPublishBackConfirmation(uploadedState);
    assert.equal(uploadedConfirmation?.messageType, "Editing While Uploaded");
    assert.equal(uploadedConfirmation?.options.templateId, "template-123");

    assert.equal(getPublishBackConfirmation(draftState), null);
});
