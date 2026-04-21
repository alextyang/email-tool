"use server";

import { Email } from "../../schema";
import { isActiveCampaignEntity } from "./api-helpers";
import { createCampaignMessage, createEmptyCampaign, editMessage, getCampaign, getMessage, getTemplate, populateCampaign, postTemplate } from "./api";

export async function createTemplate(email: Email) {
    if (!email.values) return 'No email found.';
    if (!email.values.resolveValue("Subject")) {
        console.error("Subject is required and wasn't found.", email);
        return 'Subject is required and wasn\'t found.';
    }
    if (!email.HTML) {
        console.error("HTML is required and wasn't found.", email);
        return 'HTML is required and wasn\'t found.';
    }
    const emailName = email.values.resolveValue("Email Name") ?? "";
    const emailHtml = email.HTML;

    return await postTemplate(emailName, emailHtml);
}


export async function createCampaign(email: Email, token: string) {
    if (!email.values) return 'No email found.';

    const name = email.values.resolveValue("Email Name") ?? "";

    const postCampaignResponse = await createEmptyCampaign({
        name: name,
    });

    const campaignID = postCampaignResponse.id;

    const messageResponse = await createCampaignMessage(campaignID, {
        subject: 'Test Subject',
        fromEmail: 'jared.m.spool@centercentre.com',
        replyToEmail: 'jared.m.spool@centercentre.com',
        preHeader: 'Test preheader text',
        fromName: 'Jared Spool',
        editorVersion: 3,
    }, token);

    const upgradedMessageResponse = await editMessage(messageResponse.id, { editorVersion: "3", }, token);
    const messageID = upgradedMessageResponse.id;

    const templateResponse = await createTemplate(email);
    if (typeof templateResponse === "string") return templateResponse;
    if (!isActiveCampaignEntity(templateResponse.template)) return "Failed to create template.";
    const templateID = templateResponse.template.id;


    await populateCampaign(campaignID + '', messageID + '', templateID, token);


    const usedTemplate = await getTemplate(templateID);
    const finalMessage = await getMessage(messageID);
    const finalCampaign = await getCampaign(campaignID);

    return { usedTemplate, finalMessage, finalCampaign };
}
