import moment from "moment-timezone";

type ScheduleEntryEmailLike = {
    notionURL?: string;
    values?: {
        getCurrentValue: (key: string) => unknown;
    };
};

export function getScheduleEntrySendDateMessage(sendDate: unknown) {
    if (!sendDate) {
        return null;
    }

    if (typeof sendDate === "string" && Number.isNaN(Date.parse(sendDate))) {
        return null;
    }

    const sendDateMoment = moment.tz(sendDate as moment.MomentInput, "America/New_York");
    if (!sendDateMoment.isValid()) {
        return null;
    }

    const today = moment.tz("America/New_York").startOf("day");
    if (sendDateMoment.isSame(today, "day")) return "Today";
    if (sendDateMoment.isSame(today.clone().add(1, "day"), "day")) return "Tomorrow";
    return sendDateMoment.format("ddd, MMM D");
}

export function shouldShowNotionCard(
    email: ScheduleEntryEmailLike | undefined,
    emailStatus: string | undefined,
) {
    if (!email) {
        return true;
    }

    return (!email.notionURL || email.notionURL.length === 0) &&
        emailStatus !== "Scheduled" &&
        emailStatus !== "Sent";
}

export function shouldShowCollabNotes(
    email: ScheduleEntryEmailLike | undefined,
    madeNotes: boolean,
) {
    if (madeNotes || !email?.values) {
        return false;
    }

    const usesCollabNotes = email.values.getCurrentValue("Uses Collab Notes") === "Uses Collab Notes";
    if (!usesCollabNotes) {
        return false;
    }

    const collabNotes = email.values.getCurrentValue("Collab Notes Link");
    return typeof collabNotes !== "string" || collabNotes.length === 0;
}

export function shouldHideFinishedScheduleEntry(
    hideFinished: boolean | undefined,
    emailStatus: string | undefined,
) {
    return Boolean(hideFinished && (emailStatus === "Sent" || emailStatus === "Scheduled"));
}
