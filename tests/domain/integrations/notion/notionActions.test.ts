import assert from "node:assert/strict";
import test from "node:test";

import { updateNotionCard } from "../../../../domain/integrations/notion/notionActions";
import { filterCardByName, type NotionCard } from "../../../../domain/integrations/notion/notion-helpers";

function buildCard(name: string): NotionCard {
    return {
        object: "page",
        id: "page_123",
        archived: false,
        in_trash: false,
        properties: {
            Tags: { id: "tags", type: "multi_select", multi_select: [] as unknown[] },
            Checkbox: { id: "checkbox", type: "checkbox", checkbox: false },
            name: {
                id: "title",
                type: "title",
                title: [
                    {
                        type: "text",
                        text: {
                            content: name,
                            link: null,
                        },
                        annotations: {
                            bold: false,
                            italic: false,
                            strikethrough: false,
                            underline: false,
                            code: false,
                            color: "default",
                        },
                        plain_text: name,
                        href: null,
                    },
                ],
            },
            "Google Docs": { id: "docs", type: "url", url: null },
            "Schedule Date": {
                id: "date",
                type: "date",
                date: {
                    start: "2026-01-08",
                    end: null,
                    time_zone: null,
                },
            },
            "Email Task/Status:": {
                id: "status",
                type: "status",
                status: {
                    id: "status-id",
                    name: "Not started",
                    color: "default",
                },
            },
        },
        url: "https://notion.so/page_123",
        public_url: null,
    };
}

test("filterCardByName matches shorthand names and respects shareReviewBy exclusions", () => {
    const matchingCard = buildCard("AI C4 S7 reminder");
    const nonMatchingCard = buildCard("Research Follow Up");

    assert.equal(filterCardByName(matchingCard, "AI Cohort 4 Session 7", undefined), true);
    assert.equal(filterCardByName(matchingCard, "AI Cohort 4 Session 7", "Session 7"), true);
    assert.equal(filterCardByName(nonMatchingCard, "AI Cohort 4 Session 7", undefined), false);
});

test("updateNotionCard blocks remote writes in read-only mode", async (t) => {
    process.env.EMAIL_TOOL_REMOTE_READ_ONLY = "true";
    t.after(() => {
        delete process.env.EMAIL_TOOL_REMOTE_READ_ONLY;
    });

    t.mock.method(console, "warn", () => {});

    const result = await updateNotionCard("page_123", "https://docs.google.com/document/d/test/edit", true);

    assert.equal(result.success, false);
    assert.match(result.error ?? "", /REMOTE-READ-ONLY/);
});
