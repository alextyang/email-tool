import { FINAL_REVIEWER_IDS, FINAL_REVIEWERS, MARKETING_REVIEWER_IDS, MARKETING_REVIEWERS, USER_IDS } from "@/config/integration-settings";
import { loadStringFromLocalStorage, saveStringToLocalStorage } from "@/domain/browser/localStorage";
import { getWorkingHourDiff } from "@/domain/date/dates";
import { Email } from "@/domain/schema";

export const getNextReviewer = (): number => {
    const lastReviewed = getLastReviewer();
    const nextReviewer = (lastReviewed + 1) % MARKETING_REVIEWERS.length;
    return nextReviewer;
}

export const getLastReviewer = (): number => {
    try {
        const lastReviewedStr = loadStringFromLocalStorage('lastReviewed');
        const lastReviewed = lastReviewedStr ? parseInt(lastReviewedStr) : 0;
        return lastReviewed;
    } catch (error) {
        console.error('Error getting last reviewer:', error);
        saveStringToLocalStorage('lastReviewed', '0');
        return 0;
    }
}

export const logReviewer = (index: number): void => {
    saveStringToLocalStorage('lastReviewed', index.toString());
}

export const getNextFinalReviewer = (currentReviewerIndex: number): number | null => {
    const stored = getLastFinalReviewer();
    const lastReviewed = Number.isInteger(stored) && stored >= 0 ? stored : 0;
    for (let offset = 1; offset <= FINAL_REVIEWERS.length; offset++) {
        const next = (lastReviewed + offset) % FINAL_REVIEWERS.length;
        if (FINAL_REVIEWER_IDS[next] && FINAL_REVIEWER_IDS[next] !== USER_IDS[getSelf()] && FINAL_REVIEWER_IDS[next] !== MARKETING_REVIEWER_IDS[currentReviewerIndex]) return next;
    }
    return null;
}

export const getLastFinalReviewer = (): number => {
    try {
        const lastReviewedStr = loadStringFromLocalStorage('lastFinalReviewed');
        const lastReviewed = lastReviewedStr ? parseInt(lastReviewedStr) : 0;
        return lastReviewed;
    } catch (error) {
        console.error('Error getting last final reviewer:', error);
        saveStringToLocalStorage('lastFinalReviewed', '0');
        return 0;
    }
}

export const logFinalReviewer = (index: number): void => {
    saveStringToLocalStorage('lastFinalReviewed', index.toString());
}

export const getSelf = (): number => {
    try {
        const selfStr = loadStringFromLocalStorage('self');
        const self = selfStr ? parseInt(selfStr) : 0;
        return self;
    } catch (error) {
        console.error('Error getting self index:', error);
        saveStringToLocalStorage('self', '0');
        return 0;
    }
}

export const logSelf = (index: number): void => {
    saveStringToLocalStorage('self', index.toString());
}

export const calculatePriority = (email?: Email) => {
    if (!email)
        return 1;

    email = new Email(email.values, email);
    const sendDate = email.values?.resolveValue('Send Date', true);
    if (!sendDate)
        return 1;

    const hoursFromNow = getWorkingHourDiff(new Date(), new Date(sendDate));

    if (hoursFromNow < 3) {
        return 2;
    } else if (hoursFromNow < 18) {
        return 1;
    } else {
        return 0;
    }
}
