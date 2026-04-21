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

    const sendDateMoment = moment(sendDate);
    if (!sendDateMoment.isValid()) {
        return null;
    }

    const day1 = sendDateMoment.dayOfYear();
    const day2 = moment().dayOfYear();
    if (day1 === day2) return "Today";
    if (day1 - 1 === day2) return "Tomorrow";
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
