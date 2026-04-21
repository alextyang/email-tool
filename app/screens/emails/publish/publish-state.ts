import type { Email, EmailStatus } from "@/domain/schema";
import { normalizeName } from "@/domain/variables/normalize";
import type { DefaultMantineColor } from "@mantine/core";
import moment from "moment-timezone";

export type PublishMode = "campaign" | "automation" | "postmark" | null;

const PUBLISH_STATUS_COLORS: Record<EmailStatus, DefaultMantineColor> = {
    Editing: "yellow",
    Uploaded: "blue",
    Review: "violet",
    Ready: "green",
    Scheduled: "green",
    Sent: "green",
};

export function getPublishMode(sendType: unknown): PublishMode {
    const normalizedSendType = normalizeName(typeof sendType === "string" ? sendType : "");

    if (normalizedSendType === "campaign") return "campaign";
    if (normalizedSendType === "automation") return "automation";
    if (normalizedSendType === "postmark") return "postmark";
    return null;
}

export function shouldConfirmPublishBackNavigation(email?: Email) {
    return email?.templateId !== undefined;
}

export function getPublishEmailStatus(email?: Email): EmailStatus | undefined {
    if (!email) return undefined;
    if (email.isSentOrScheduled === "skipped") {
        return moment(email.values?.resolveValue("Send Date", true)).isBefore(moment()) ? "Sent" : "Scheduled";
    }
    if (email.isPreliminary) return undefined;
    if (email.isSentOrScheduled) {
        return moment(email.values?.resolveValue("Send Date", true)).isBefore(moment()) ? "Sent" : "Scheduled";
    }
    if (!email.templateId) return "Editing";
    if (!email.sentTest) return "Uploaded";
    if (!email.isReviewed) return "Review";
    if (!email.isSentOrScheduled) return "Ready";
}

export function getPublishStatusColor(emailStatus?: EmailStatus): DefaultMantineColor | undefined {
    if (!emailStatus) return undefined;
    return PUBLISH_STATUS_COLORS[emailStatus];
}
