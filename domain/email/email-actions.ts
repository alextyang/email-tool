import { updateNotionCard } from "../integrations/notion/notionActions";
import { markEmailSentInSlack, markEmailUnsentInSlack } from "../integrations/slack/slackActions";
import { EditorState } from "../schema";


export async function markEmailDone(editorState?: EditorState) {
    if (!editorState?.email) {
        return;
    }

    const slackRes = await markEmailSentInSlack(editorState.email?.uuid ?? '');

    if (!slackRes.success) {
        console.log("Error marking email sent in slack", slackRes.error);
    }

    const notionRes = await updateNotionCard(editorState.email?.notionId ?? '', editorState.email?.referenceDocURL ?? '', true);
    if (!notionRes.success) {
        console.log("Error marking email sent in notion", notionRes.error);
    }
}

export async function markEmailIncomplete(editorState?: EditorState) {
    if (!editorState?.email) {
        return;
    }

    const slackRes = await markEmailUnsentInSlack(editorState.email?.uuid ?? '');

    if (!slackRes.success) {
        console.log("Error marking email unsent in slack", slackRes.error);
    }

    const notionRes = await updateNotionCard(editorState.email?.notionId ?? '', editorState.email?.referenceDocURL ?? '', false);
    if (!notionRes.success) {
        console.log("Error marking email unsent in notion", notionRes.error);
    }
}
