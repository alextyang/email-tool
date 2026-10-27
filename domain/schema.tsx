import React from "react";
import { IconBrandTelegram, IconCalendarCheck, IconEdit, IconFileText, IconMailCheck, IconMessageQuestion } from "@tabler/icons-react";
import type { EmailSettingValue, EmailSettings, Settings, SettingDict } from "../config/types";
import moment from "moment-timezone";
import { initializeSettings } from "./values/parseSettings";
import { Values } from "./values/valueCollection";

export type GlobalSettings = {
    activeCampaignToken?: string;
    googleCode?: string;

    googleAccessToken?: string;
    googleRefreshToken?: string;
    googleRefreshTime?: number;

    colorScheme?: 'light' | 'dark';

}

export type DeleteWhileUploadedMessageOptions = {
    templateId?: string;
    campaignId?: string;
    deleteEmail: () => void;
};

export type ResetWhileUploadedMessageOptions = {
    templateId?: string;
    campaignId?: string;
    resetEmail: () => void;
};

export type EditWhileUploadedMessageOptions = {
    templateId?: string;
    campaignId?: string;
    onConfirm: () => void;
};

export type ActiveCampaignLoginMessageOptions = {
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
};

export type GoogleDriveLoginMessageOptions = Record<string, never>;

export type MessageOptionsMap = {
    'Deleting While Uploaded': DeleteWhileUploadedMessageOptions;
    'Resetting While Uploaded': ResetWhileUploadedMessageOptions;
    'Editing While Uploaded': EditWhileUploadedMessageOptions;
    'Google Drive Login': GoogleDriveLoginMessageOptions;
    'Active Campaign Login': ActiveCampaignLoginMessageOptions;
};

export type MessageType = keyof MessageOptionsMap;

export type ShowMessage = <T extends MessageType>(messageType: T, options: MessageOptionsMap[T]) => void;

export type EditorState = {
    email?: Email;
    step: number;
}


export type Saves = EditorState[];

export class Email {
    isShortened?: boolean; // Whether the email is shortened
    isPreliminary?: boolean; // Whether the email is a preliminary save

    airtableId?: string; // Airtable ID once uploaded
    name?: string; // unique name of the email
    uuid?: string; // unique ID of the email

    values?: Values;

    template?: string; // Current template file path
    templateHTML?: string; // Original template html
    HTML?: string; // Final HTML content of the email

    templateId?: string; // Template ID in Active Campaign
    messageId?: string; // Message ID in Active Campaign 
    // (Messages are an internal Active Campaign object that hold email content for campaigns)
    campaignId?: string; // Campaign ID in Active Campaign

    referenceDocURL?: string;
    referenceCopyIntent?: { id: string; source: string; name: string };
    notesCopyIntent?: { id: string; source: string; name: string };
    notesEditsApplied?: boolean;
    areNotesSaved?: boolean;
    notionURL?: string; // URL of the Notion card
    notionId?: string; // ID of the Notion card

    sentTest?: string; // Whether the test email has been sent
    hasRendered?: string; // Whether the template in Active Campaign has been rendered by Save + Exiting
    hasPostmarkAction?: string; // Whether the email has been sent to Postmark
    usesPostmarkTool?: boolean; // Whether the email was sent to Postmark Tool
    postmarkToolId?: string; // ID of the email in Postmark Tool
    hasWaitAction?: boolean; // Whether the email has a wait action
    hasPostedReview?: boolean; // Whether the email has been posted to Slack for review
    hasSentReview?: boolean; // Whether the email has a pending review ticket
    isDevReviewed?: boolean; // Whether the email has been reviewed
    isReviewed?: boolean; // Whether the email has been reviewed
    isSentOrScheduled?: string; // Whether the email template has been marked done

    constructor(values?: Values, email?: Email) {
        Object.assign(this, email);

        if (values)
            this.values = initializeSettings(values);
        else if (email)
            this.values = new Values(email.values?.initialValues ?? []);

        if (!this.values)
            this.values = new Values();

        if (!this.name)
            this.name = this.values.resolveValue('Email ID', true);
    }
}

export type EmailStatus = 'Editing' | 'Uploaded' | 'Review' | 'Ready' | 'Scheduled' | 'Sent';
export function getStatusFromEmail(email?: Email): EmailStatus | undefined {
    if (!email) return undefined;
    if (email.isSentOrScheduled === 'skipped')
        return moment(email.values?.resolveValue('Send Date', true)).isBefore(moment()) ? 'Sent' : 'Scheduled';
    if (email.isPreliminary) return undefined;
    if (email.isSentOrScheduled)
        return moment(email.values?.resolveValue('Send Date', true)).isBefore(moment()) ? 'Sent' : 'Scheduled';

    if (!email.templateId) return 'Editing';
    if (!email.sentTest) return 'Uploaded';
    if (!email.isReviewed) return 'Review';
    if (!email.isSentOrScheduled) return 'Ready';
}

export const STATUS_MESSAGES = {
    Editing: 'Editing',
    Uploaded: 'Uploaded to Active Campaign',
    Review: 'Under Review',
    Ready: 'Ready to Send',
    Scheduled: 'Scheduled',
    Sent: 'Sent',
};
export const STATUS_COLORS = {
    Editing: [<IconEdit key="editing" size={18} strokeWidth={2.5} color='#e8580c' />, 'yellow.3', '#e8580c'],
    Uploaded: [<IconFileText key="uploaded" size={18} strokeWidth={2.5} color='#1864ab' />, 'blue.1', '#1864ab'],
    Review: [<IconMessageQuestion key="review" size={18} strokeWidth={2.5} color='#862e9c' />, 'violet.1', '#862e9c'],
    Ready: [<IconBrandTelegram key="ready" size={18} strokeWidth={2.5} color='#1864ab' />, 'blue.1', '#1864ab'],
    Scheduled: [<IconCalendarCheck key="scheduled" size={18} strokeWidth={2.5} color='#2b8a3e' />, 'green.2', '#2b8a3e'],
    Sent: [<IconMailCheck key="sent" size={18} strokeWidth={2.5} color='#2b8a3e' />, 'green.2', '#2b8a3e'],
};





export type { Settings, SettingDict, EmailSettingValue, EmailSettings };
