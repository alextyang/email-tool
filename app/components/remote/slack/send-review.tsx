import { FINAL_REVIEWERS, FINAL_REVIEWER_IDS, MARKETING_REVIEWERS, MARKETING_REVIEWER_IDS, PRIORITY_FLAGS, PRIORITY_ICONS, SLACK_LIST_URL, USERS } from "@/config/integration-settings";
import { REVIEW_ACTIVE_REFRESH_INTERVAL } from "@/config/save-settings";
import { EditorContext } from "@/domain/context";
import { SavedEmailsContext, isPreApprovedTemplate, loadState, markReviewedEmails } from "@/domain/email/save/saveData";
import { getScreenshotOfPostmarkScheduledEmail } from "@/domain/integrations/airtable/postmarkScheduleActions";
import { updateNotionCard } from "@/domain/integrations/notion/notionActions";
import { calculatePriority, getLastReviewer, getNextFinalReviewer, getNextReviewer, getSelf, logFinalReviewer, logReviewer, logSelf } from "@/domain/integrations/slack/reviews";
import { createEmailInSlack as createTicketInSlack, deleteEmailInSlack, postPostmarkScheduledEmailInSlack } from "@/domain/integrations/slack/slackActions";
import { Values } from "@/domain/values/valueCollection";
import { Anchor, Box, Button, Flex, Image, Loader, Select, Text, ThemeIcon } from "@mantine/core";
import { IconArrowBackUp, IconCheck, IconExternalLink, IconMessage, IconMessageCheck, IconMessageSearch, IconMessageX } from "@tabler/icons-react";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { RemoteStep, StateContent } from "../step-template";

type SendReviewProps = {
    shouldAutoStart?: boolean;
    parentShouldAutoStart?: boolean;
};

export function SendReview({ shouldAutoStart, parentShouldAutoStart }: SendReviewProps) {
    const pollInterval = useRef<NodeJS.Timeout | null>(null);

    const [editorState, setEditorState] = useContext(EditorContext);
    const [emailStates, , , editEmail] = useContext(SavedEmailsContext);

    const resolvedShouldAutoStart = shouldAutoStart ?? parentShouldAutoStart ?? false;

    const email = editorState.email;
    const values = email?.values;
    const sendType = values?.getCurrentValue("Send Type");
    const usesPostmarkTool = email?.usesPostmarkTool ?? false;
    const isVariation = values?.getCurrentValue("Is Variation") === "Is Variation";
    const isExcludedFromQaReview = values?.getCurrentValue("Is Excluded From QA Review") === "Is Excluded From QA Review";
    const shouldSkipReview = isVariation || isExcludedFromQaReview;

    const [reviewer, setReviewer] = useState<number | null>(() => getNextReviewer());
    const [finalReviewer, setFinalReviewer] = useState<number | null>(null);
    const [user, setUser] = useState<number>(getSelf());
    const [priority, setPriority] = useState<number | null>(() => values ? calculatePriority(email) : null);
    const [isPostPending, setIsPostPending] = useState(false);
    const [hasPosted, setHasPosted] = useState(email?.hasPostedReview ?? false);

    const slackEmailId = useMemo(() => {
        return values?.resolveValue("Sent QA Email ID", true) ?? values?.resolveValue("QA Email ID", true) ?? "";
    }, [values]);
    const isPreApproved = isPreApprovedTemplate(email?.template, emailStates);
    const reviewTicketSubtitle = `Create Slack review ticket for '${slackEmailId}'.`;
    const pendingSubtitle = `Polling for ticket '${slackEmailId}'.`;
    const lastReviewerLabel = MARKETING_REVIEWERS[getLastReviewer()];
    const reviewInstruction = `Add screenshots and switch Review to '${isPreApproved ? "Pre-Approved" : ""} Template Email Review' to post the review ticket. Then mark sent.`;

    const updateEmailState = (patch: Partial<NonNullable<typeof email>>) => {
        setEditorState((prev) => prev.email?.uuid !== email?.uuid || prev.email?.name !== email?.name ? prev : ({
            ...prev,
            email: {
                ...prev.email,
                ...patch,
            },
        }));
    };

    const clearPollInterval = () => {
        if (pollInterval.current) {
            clearInterval(pollInterval.current);
            pollInterval.current = null;
        }
    };

    useEffect(() => {
        if (priority === null && values) {
            setPriority(calculatePriority(email));
        }
    }, [email, priority, values]);

    useEffect(() => {
        if (finalReviewer === null && reviewer !== null) {
            setFinalReviewer(getNextFinalReviewer(reviewer));
        }
    }, [finalReviewer, reviewer]);

    useEffect(() => clearPollInterval, []);

    const handleCreateTicket = async () => {
        if (isPostPending || reviewer === null || finalReviewer === null) {
            return;
        }

        setIsPostPending(true);

        const priorityFlag = PRIORITY_FLAGS[priority ?? 0] ?? PRIORITY_FLAGS[0];
        const userId = MARKETING_REVIEWER_IDS[reviewer ?? 0] ?? MARKETING_REVIEWER_IDS[0];
        const finalUserId = FINAL_REVIEWER_IDS[finalReviewer ?? 0] ?? FINAL_REVIEWER_IDS[0];
        const notionUrl = email?.notionURL ?? "";
        const qaEmailId = values?.resolveValue("QA Email ID", true) ?? "";
        const uuid = email?.uuid ?? "";
        const subject = values?.resolveValue("Test Subject", true) ?? "";
        let usingPostmarkScheduler = "No";
        let screenshotUrl = "";

        if (sendType === "POSTMARK") {
            usingPostmarkScheduler = "Yes";
            const scheduledItem = await getScreenshotOfPostmarkScheduledEmail(email?.postmarkToolId);
            if (scheduledItem) {
                screenshotUrl = scheduledItem;
            }
        }

        await createTicketInSlack(
            notionUrl,
            email?.referenceDocURL ?? "",
            subject,
            qaEmailId,
            userId,
            finalUserId,
            priorityFlag,
            uuid,
            usingPostmarkScheduler,
            screenshotUrl
        );

        values?.setValue("Sent QA Email ID", { value: qaEmailId, source: "user" });
        logReviewer(reviewer ?? 0);
        logFinalReviewer(finalReviewer ?? 0);
        logSelf(user);

        const notionId = email?.notionId;
        const referenceDocURL = email?.referenceDocURL ?? "";
        updateNotionCard(notionId ?? '', referenceDocURL, false, isPreApproved, true);

        setHasPosted(true);

        updateEmailState({
            hasPostedReview: true,
            hasSentReview: false,
            values: new Values(values?.initialValues ?? []),
        });
        setIsPostPending(false);
    };

    const handleDeleteTicket = async (forceRefresh: boolean = false) => {
        if (isPostPending) {
            return;
        }

        setIsPostPending(true);
        await deleteEmailInSlack(email?.uuid ?? "");

        setHasPosted(false);
        updateEmailState({
            hasPostedReview: false,
            hasSentReview: false,
        });
        setIsPostPending(false);

        if (forceRefresh) {
            setTimeout(() => {
                window.location.reload();
            }, 2500);
        }
    };

    const checkIfApproved = async (): Promise<boolean> => {
        const newSaves = await markReviewedEmails(emailStates);
        const saveMatch = newSaves?.find((s) => s === email?.name);

        let fullSave = await loadState(saveMatch ?? '');
        if (fullSave) {
            fullSave = {
                ...fullSave,
                email: {
                    ...fullSave.email,
                    isReviewed: true,
                }
            }
            await editEmail(fullSave);
        }

        return !!saveMatch;
    };

    const tryAction = async (): Promise<boolean | void> => {
        const uuid = email?.uuid ?? "";

        if (sendType === "POSTMARK" && !email?.hasSentReview) {
            await postPostmarkScheduledEmailInSlack(uuid);
        }

        updateEmailState({
            hasPostedReview: true,
            hasSentReview: true,
        });
        clearPollInterval();

        return await new Promise((resolve) => {
            pollInterval.current = setInterval(async () => {
                const saveMatch = await checkIfApproved();

                if (saveMatch) {
                    clearPollInterval();
                    resolve(true);
                }
            }, REVIEW_ACTIVE_REFRESH_INTERVAL)
        });
    };

    const handleSkipReview = () => {
        updateEmailState({
            hasPostedReview: true,
            hasSentReview: true,
            isReviewed: true,
        });
    };

    const reviewTicketIcon = <ThemeIcon w={50} h={50} color="blue.5"><IconMessageSearch size={30} strokeWidth={2.5} /></ThemeIcon>;
    const waitingIcon = <ThemeIcon w={50} h={50} color="gray.2"><IconMessageSearch size={30} strokeWidth={2.5} /></ThemeIcon>;
    const manualActionButton = !hasPosted ? (
        <Button variant="light" color="gray.6" h={40} disabled={isPostPending} loading={isPostPending}>Already has Ticket</Button>
    ) : sendType === "POSTMARK" ? (
        <Button variant="outline" color="blue.5" h={40} rightSection={<IconMessage />}>Send</Button>
    ) : (
        <Button variant="outline" color="blue.5" h={40} leftSection={<IconCheck />}>Mark Sent</Button>
    );

    const stateContent: StateContent = {
        waiting: {
            icon: waitingIcon,
            title: "Create Review Ticket",
            subtitle: reviewTicketSubtitle,
            rightContent: '',
        },
        ready: {
            icon: reviewTicketIcon,
            title: "Create Review Ticket",
            subtitle: reviewTicketSubtitle,
            rightContent: '',
        },
        manual: {
            icon: reviewTicketIcon,
            title: "Create Review Ticket",
            subtitle: reviewTicketSubtitle,
            rightContent: manualActionButton,
            expandedContent:
                <Flex gap={14} direction="column" align="start" justify="space-between" w='100%'>
                    <Flex gap={20} direction="row" p={10} align="start" justify="space-between" w='100%'>
                        <Flex gap={20} direction="column" align="start" justify="start" w={320}>
                            {
                                !hasPosted ?
                                    <Flex gap={10} direction="column" align="stretch" justify="start">
                                        <Flex gap={10} direction="row" align="start" justify="space-between">
                                            <Box className=" relative w-full mt-2">
                                                <Select
                                                    description='Sender'
                                                    value={USERS[user]}
                                                    data={USERS}
                                                    onChange={(v) => setUser(USERS.indexOf(v ?? ''))}
                                                    disabled={isPostPending || hasPosted}
                                                />
                                            </Box>
                                            <Box className=" relative w-24 mt-2">
                                                <Select
                                                    description='Priority'
                                                    value={PRIORITY_ICONS[priority ?? 0]}
                                                    defaultValue={PRIORITY_ICONS[priority ?? 0]}
                                                    data={PRIORITY_ICONS}
                                                    onChange={(v) => setPriority(PRIORITY_ICONS.indexOf(v ?? ''))}
                                                    disabled={isPostPending || hasPosted}
                                                />
                                            </Box>
                                        </Flex>
                                        <Flex gap={10} direction="row" align="start" justify="space-between">
                                            <Box className=" relative w-full mt-2">
                                                <Select
                                                    description='Reviewer'
                                                    value={MARKETING_REVIEWERS[reviewer ?? 0]}
                                                    data={MARKETING_REVIEWERS}
                                                    onChange={(v) => setReviewer(MARKETING_REVIEWERS.indexOf(v ?? ''))}
                                                    disabled={isPostPending || hasPosted}
                                                />
                                            </Box>
                                            <Box className=" relative w-full mt-2">
                                                <Select
                                                    description='Final Reviewer'
                                                    value={finalReviewer === null ? null : FINAL_REVIEWERS[finalReviewer]}
                                                    data={FINAL_REVIEWERS}
                                                    onChange={(v) => setFinalReviewer(FINAL_REVIEWERS.indexOf(v ?? ''))}
                                                    disabled={isPostPending || hasPosted}
                                                />
                                            </Box>
                                        </Flex>
                                    </Flex>
                                    :
                                    usesPostmarkTool ?
                                        '' : (<Flex gap={20} direction="column" align="start" justify="space-between">
                                            <Text size="xs">{reviewInstruction}</Text>

                                            <Box className=" relative w-full mt-2 overflow-hidden rounded-lg" w={200} h={100} >
                                                <Image src={'./tutorials/upload-screenshots.gif'} alt="Upload screenshots tutorial" />
                                            </Box>
                                            <Box className=" relative w-full mt-2 overflow-hidden rounded-lg" w={200} h={270}>
                                                <Image src={'./tutorials/send-review.gif'} alt="Send review tutorial" />
                                            </Box>
                                        </Flex>)

                            }
                        </Flex>
                        {
                            (!hasPosted ?
                                <Flex direction="column" align="end" justify="start" mt={10} mr={-5} gap={15}>
                                    <Button variant="outline" color="blue.5" mt={10} h={40} onClick={handleCreateTicket} disabled={isPostPending || reviewer === null || finalReviewer === null} loading={isPostPending}>Create Ticket</Button>
                                </Flex>
                                :
                                usesPostmarkTool ? ''
                                    : (<Flex direction="column" align="end" justify="start" mt={10} mr={-5} gap={20}>
                                        <Anchor href={SLACK_LIST_URL} target="_blank">
                                            <Button variant="outline" color="blue.5" h={40} rightSection={<IconExternalLink />} >
                                                Open Slack List
                                            </Button>
                                        </Anchor>
                                        <Button variant="light" color="gray" h={40} leftSection={<IconArrowBackUp />} onClick={() => handleDeleteTicket()} >
                                            Delete Ticket
                                        </Button>
                                    </Flex>))

                        }
                    </Flex>
                    <Box px={10}>
                        {hasPosted && !usesPostmarkTool ?
                            <Text size="xs">The last reviewer was {lastReviewerLabel}.</Text>
                            : ''
                        }
                    </Box>
                </Flex>
        },
        pending: {
            icon: reviewTicketIcon,
            title: 'Waiting for Reviews',
            subtitle: pendingSubtitle,
            rightContent: <Loader variant="bars" color="blue.5" size={30} />,
            expandedContent:
                <Flex gap={14} direction="column" align="start" justify="space-between" w='100%'>
                    <Flex gap={20} direction="row" p={10} align="start" justify="space-between" w='100%'>
                        <Flex direction="row" align="end" justify="end" mt={10} mr={-5} gap={20} w='100%'>
                            <Button variant="outline" color="red" h={40} mr={'auto'} leftSection={<IconArrowBackUp />} onClick={() => handleDeleteTicket(true)} >
                                Delete Ticket
                            </Button>
                            <Button variant="light" color="gray" h={40} leftSection={<IconCheck />} onClick={() => handleSkipReview()} >
                                Mark Reviewed
                            </Button>
                            <Anchor href={SLACK_LIST_URL} target="_blank">
                                <Button variant="outline" color="blue.5" h={40} rightSection={<IconExternalLink />} >
                                    Open Slack List
                                </Button>
                            </Anchor>
                        </Flex>
                    </Flex>
                    {/* <Box px={10}>
                        <Text size="xs">Remember to add screenshots and switch Review to 'Template Email Review'.</Text>
                        <Text size="xs" c="dimmed" >Remember to screenshot the final wait action for review.</Text>
                    </Box> */}
                </Flex>
        },
        failed: {
            icon: <ThemeIcon w={50} h={50} color="orange.6"><IconMessageX size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Couldn\'t Find Review Ticket',
            subtitle: 'Try to send the review again.',
            rightContent:
                <Anchor href={SLACK_LIST_URL} target="_blank">
                    <Button variant="outline" color="blue.5" h={40} rightSection={<IconExternalLink />}>Open Slack</Button>
                </Anchor >
        },
        succeeded: {
            icon: <ThemeIcon w={50} h={50} color="green.6"><IconMessageCheck size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Email Approved',
            subtitle: 'Ticket was marked as approved.',
            rightContent: null
            // rightContent: <ThemeIcon size={36} bg='none' c='blue' ml={12} mr={0}><IconConfetti strokeWidth={2.5} size={36} /></ThemeIcon>
        }
    };

    const isReady = () => {
        return email?.templateId !== undefined
            && email.templateId.length > 0
            && email.sentTest !== undefined
            && (
                email.sentTest === email.templateId
                || email.sentTest === email.campaignId
            )
            && email.notionURL !== undefined
            && email.notionURL.length > 0
            && (
                (
                    email.hasPostmarkAction !== undefined
                    && email.hasPostmarkAction === email.templateId
                    && email.hasWaitAction !== undefined
                    && email.hasWaitAction === true
                ) || (
                    email.campaignId !== undefined
                    && email.campaignId === email.campaignId
                )
            )
            && email.isDevReviewed !== undefined
            && email.isDevReviewed === true;
    };

    const isDone = () => email?.isReviewed !== undefined && email.isReviewed === true;

    const tryUndo = async (): Promise<boolean | void> => {
        await handleDeleteTicket();

        clearPollInterval();

        updateEmailState({
            hasSentReview: false,
            isReviewed: false,
        });

        setHasPosted(false);
        setIsPostPending(false);

        return true;
    };

    if (shouldSkipReview) {
        return null;
    }

    return (
        <RemoteStep
            shouldAutoStart={resolvedShouldAutoStart}
            stateContent={stateContent}
            isReady={isReady}
            isDone={isDone}
            tryAction={tryAction}
            tryUndo={tryUndo}
            allowsUndo={false}
            allowsRedo={true}
            locksNavigation={false}
        />
    );
}
