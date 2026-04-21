import { matchEmailName } from '@/domain/email/identifiers/parsePrograms';

const DATE_ONLY_SEPARATOR = 'T';

type StatusPayload = {
    id: string;
    name: string;
    color: string;
};

export type NotionCard = {
    object: "page";
    id: string;
    archived: boolean;
    in_trash: boolean;
    properties: {
        Tags: {
            id: string;
            type: "multi_select";
            multi_select: Array<unknown>;
        };
        Checkbox: {
            id: string;
            type: "checkbox";
            checkbox: boolean;
        };
        name: {
            id: string;
            type: "title";
            title: Array<{
                type: "text";
                text: {
                    content: string;
                    link: string | null;
                };
                annotations: {
                    bold: boolean;
                    italic: boolean;
                    strikethrough: boolean;
                    underline: boolean;
                    code: boolean;
                    color: string;
                };
                plain_text: string;
                href: string | null;
            }>;
        };
        "Google Docs": {
            id: string;
            type: "url";
            url: string | null;
        };
        "Schedule Date": {
            id: string;
            type: "date";
            date: {
                start: string;
                end: string | null;
                time_zone: string | null;
            };
        };
        "Email Task/Status:": {
            id: string;
            type: "status";
            status: StatusPayload;
        };
    };
    url: string;
    public_url: string | null;
};

export function filterCardByName(card: NotionCard, emailName: string, shareReviewBy?: string): boolean {
    const cardName = card.properties.name.title[0]?.text.content;
    if (!cardName) {
        return false;
    }

    const normalizedShareReviewBy = normalizeShareReviewBy(shareReviewBy);
    const isMatch = matchEmailName(cardName, emailName, normalizedShareReviewBy);

    return isMatch;
}

export function getDateOnly(date: string): string {
    return date.split(DATE_ONLY_SEPARATOR)[0];
}

function normalizeShareReviewBy(shareReviewBy?: string): string | undefined {
    if (shareReviewBy?.trim().length === 0) {
        return undefined;
    }

    return shareReviewBy;
}
