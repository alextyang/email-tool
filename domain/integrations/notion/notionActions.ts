'use server';

import { getRemoteReadOnlyMessage, isRemoteReadOnlyMode, warnRemoteMutationBlocked } from '@/config/remote-read-only';
import { shortenIdentifier } from '@/domain/email/identifiers/parsePrograms';
import { filterCardByName, getDateOnly, type NotionCard } from './notion-helpers';
import { Client } from '@notionhq/client';
import { providerFetch } from '../provider-fetch';
import { BlockObjectRequest, BlockObjectResponse } from '@notionhq/client/build/src/api-endpoints';

type NotionActionResult = {
    success: boolean;
    error?: string | null;
};

type NotionCardResult = NotionActionResult & {
    url?: string;
    id?: string;
};

type FindNotionCardResult = NotionCardResult & {
    card?: NotionCard | null;
};

type StatusPayload = {
    id: string;
    name: string;
    color: string;
};

type BlockWithChildren = BlockObjectRequest & { children?: BlockObjectRequest[] };

const notion = new Client({ auth: process.env.NOTION_TOKEN, timeoutMs: 20_000, fetch: providerFetch });
const databaseId = process.env.NOTION_EMAIL_DB_ID as string;

export async function updateNotionCard(cardId: string, referenceDoc: string | undefined, isDone: boolean, isPreApproved?: boolean, isStarted?: boolean): Promise<NotionActionResult> {
    void isPreApproved;

    if (isRemoteReadOnlyMode()) {
        const identifier = cardId || "unknown";
        const error = getRemoteReadOnlyMessage(`update Notion card ${identifier}`);
        warnRemoteMutationBlocked(`update Notion card ${identifier}`);
        return { success: false, error };
    }

    try {
        const properties = {
            'Google Docs': {
                id: 'Google Docs',
                url: referenceDoc ?? '',
            },
            'Checkbox': {
                id: 'Checkbox',
                checkbox: isDone,
            },
            'Email Task/Status:': {
                id: 'Email Task/Status:',
                status: getStatusPayload(isDone, isStarted),
            },
        } as Parameters<typeof notion.pages.update>[0]["properties"];

        const response = await notion.pages.update({
            page_id: cardId,
            properties,
        });

        console.log('Updated Notion card:', response);

        return {
            success: true,
            error: null,
        };
    } catch (error) {
        console.error('Error updating Notion card:', error);
        return {
            success: false,
            error: getErrorMessage(error),
        };
    }
}

export async function deleteNotionCard(cardId: string): Promise<NotionCardResult> {
    if (isRemoteReadOnlyMode()) {
        const identifier = cardId || "unknown";
        const error = getRemoteReadOnlyMessage(`delete Notion card ${identifier}`);
        warnRemoteMutationBlocked(`delete Notion card ${identifier}`);
        return { success: false, error };
    }

    try {
        const response = await notion.pages.update({
            page_id: cardId,
            archived: true,
        });

        console.log('Deleted Notion card:', response);

        return {
            success: true,
            id: response.id,
            error: null,
        };
    } catch (error) {
        console.error('Error deleting Notion card:', error);
        return {
            success: false,
            error: getErrorMessage(error),
        };
    }
}

export async function findNotionCard(date: string, emailName: string, shareReviewBy: string | undefined): Promise<FindNotionCardResult> {
    const normalizedDate = getDateOnly(date);

    console.log('Finding Notion card with date:', normalizedDate, 'and emailName:', emailName);

    try {
        const cards = await queryNotionCardsByDate(normalizedDate);
        if (cards.length === 0) {
            console.log('No cards found for the given date:', normalizedDate);
            return {
                success: false,
            };
        }

        const filteredCards = cards.filter((card) => filterCardByName(card, emailName, shareReviewBy));
        if (filteredCards.length === 0) {
            console.log('No cards found matching the email name:', emailName);
            return {
                success: false,
            };
        }

        const card = filteredCards[0];

        console.log('Found card:', card);

        return {
            success: true,
            url: card.url,
            id: card.id,
            card,
            error: null,
        };
    } catch (error) {
        console.error('Error fetching Notion cards:', error);
        return {
            success: false,
            error: getErrorMessage(error),
        };
    }
}

export async function createNotionCard(date: string, emailName: string): Promise<NotionCardResult> {
    if (isRemoteReadOnlyMode()) {
        const identifier = emailName || date || "unknown";
        const error = getRemoteReadOnlyMessage(`create Notion card ${identifier}`);
        warnRemoteMutationBlocked(`create Notion card ${identifier}`);
        return { success: false, error };
    }

    try {
        const response = await notion.pages.create({
            parent: { database_id: databaseId },
            properties: {
                'Schedule Date': {
                    date: {
                        start: date,
                    },
                },
                name: {
                    title: [
                        {
                            text: {
                                content: shortenIdentifier(emailName),
                            },
                        },
                    ],
                },
            },
        });

        console.log('Created Notion card:', response);

        return {
            success: true,
            id: response.id,
            url: (response as NotionCard).url,
            error: null,
        };
    } catch (error) {
        console.error('Error creating Notion card:', error);
        return {
            success: false,
            error: getErrorMessage(error),
        };
    }
}

export async function queryNotionCardsByDate(date: string): Promise<NotionCard[]> {
    const response = await notion.databases.query({
        database_id: databaseId,
        filter: {
            and: [
                {
                    property: 'Schedule Date',
                    date: {
                        equals: date,
                    },
                },
            ],
        },
    });

    return (response.results as NotionCard[]).filter((result) => !result.in_trash && !result.archived);
}

export async function getBlocksRecursively(blockId: string): Promise<BlockWithChildren[]> {
    const blocks: BlockWithChildren[] = [];
    let cursor: string | undefined;

    do {
        const response = await notion.blocks.children.list({
            block_id: blockId,
            start_cursor: cursor,
        });

        for (const block of response.results) {
            const typedBlock = block as BlockObjectResponse;
            const newBlock = createBlockRequest(typedBlock);

            if (typedBlock.has_children) {
                newBlock.children = await getBlocksRecursively(typedBlock.id);
            }

            console.log('Found Block:', newBlock.type);
            blocks.push(newBlock);
        }

        cursor = response.has_more ? response.next_cursor ?? undefined : undefined;
    } while (cursor);

    return blocks;
}

export async function appendBlockWithChildren(parentId: string, block: BlockWithChildren): Promise<void> {
    if (isRemoteReadOnlyMode()) {
        warnRemoteMutationBlocked(`append Notion blocks to ${parentId || "unknown"}`);
        return;
    }

    const { children, ...blockWithoutChildren } = block;

    const created = await notion.blocks.children.append({
        block_id: parentId,
        children: [blockWithoutChildren],
    });

    if (children && created.results.length > 0) {
        const newBlockId = (created.results[0] as BlockObjectResponse).id;
        for (const child of children) {
            await appendBlockWithChildren(newBlockId, child);
        }
    }
}

function createBlockRequest(block: BlockObjectResponse): BlockWithChildren {
    const blockRecord = block as Record<string, unknown>;
    const blockData = block.type in blockRecord ? { [block.type]: blockRecord[block.type] } : {};

    return {
        type: block.type,
        ...blockData,
    } as BlockWithChildren;
}

function getStatusPayload(isDone: boolean, isStarted?: boolean): StatusPayload {
    if (isDone) {
        return {
            id: '4438c2fc-a667-469e-b9f1-69227231716c',
            name: 'Sent/Scheduled',
            color: 'green',
        };
    }

    if (isStarted) {
        return {
            id: ':IMV',
            name: 'Review Email FSOEs',
            color: 'pink',
        };
    }

    return {
        id: 'fe8e79fc-138f-46fd-a5ea-04e986b1725b',
        name: 'Not started',
        color: 'default',
    };
}

function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
