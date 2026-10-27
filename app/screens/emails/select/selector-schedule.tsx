import { EmailMenu } from "@/app/components/email/action-menu";
import { RemoteSource } from "@/app/components/remote/step-template";
import { DAY_OF_WEEK_COLOR, PROGRAM_COLORS, TIME_OF_DAY_COLOR } from "@/config/app-settings";
import { EditorContext, GlobalSettingsContext } from "@/domain/context";
import { shortenIdentifier } from "@/domain/email/identifiers/parsePrograms";
import { isPreApprovedTemplate, SavedEmailsContext } from "@/domain/email/save/saveData";
import {
    findSavedStateForEmail,
} from "@/domain/email/schedule/client-state";
import {
    createScheduleEntryCollabNotes,
    createScheduleEntryNotionCard,
    startScheduleEmailEntry,
} from "@/domain/email/schedule/entry-actions";
import {
    getScheduleEntrySendDateMessage,
    shouldHideFinishedScheduleEntry,
    shouldShowCollabNotes,
    shouldShowNotionCard,
} from "@/domain/email/schedule/entry-state";
import { Session } from "@/domain/email/schedule/sessions";
import { AIRTABLE_LINK } from "@/domain/integrations/links";
import { openPopup } from "@/domain/interface/popup";
import { Email, getStatusFromEmail, STATUS_COLORS } from "@/domain/schema";
import { ActionIcon, Badge, Button, Flex, Image, Loader, Modal, Pill, Progress, ScrollArea, TagsInput, Text } from "@mantine/core";
import { IconArrowRight, IconBrandTelegram, IconCalendarPlus, IconCalendarWeekFilled, IconCheck, IconClock, IconDots, IconEdit, IconFilePlus, IconMailFilled, IconMailPlus, IconRefresh, IconRosetteDiscountCheck, IconRosetteDiscountCheckOff, IconSearch } from "@tabler/icons-react";
import moment from "moment-timezone";
import { useContext, useEffect, useMemo, useState } from "react";
import { AuthStatus } from "../publish/publish-auth-status";
import { EmailCreator } from "./selector-manual";
import { useScheduleBrowser } from "./use-schedule-browser";

export function EmailSchedule() {
    const [savedStates] = useContext(SavedEmailsContext);
    const {
        createManual,
        closeManualCreator,
        handleRefresh,
        handleScroll,
        handleSearch,
        hideFinished,
        lastRefreshed,
        openManualCreator,
        ref,
        searchQuery,
        sessionsByEmail,
        setHideFinished,
        totalEmails,
        error,
        loading,
    } = useScheduleBrowser(savedStates);
    return (
        <Flex align="center" justify="center" direction='column' className="relative w-full h-screen p-20" gap={20}>
            <Flex align="start" direction='column' justify="center" className="h-full" gap={20}>



                <Flex align="start" justify="center" direction='column' className="p-4 border-gray-200 rounded-lg w-[38rem]  !bg-gray-50 border-1 relative" h={920} gap={20} pr={15}>
                    <Flex className=" absolute " top={-35} left={-5} ml={4} justify='space-between' w='38rem' dir="row" align='center' >
                        <RemoteSource
                            name="Airtable"
                            icon={<Flex className="" justify='center' align='center' w={16} h={16} mr={-2} ml={-4}><Image src='./interface/airtable.png' alt="Airtable" h={12} w={12} /></Flex>}
                            edit={() => openPopup(AIRTABLE_LINK)}
                            refresh={handleRefresh}
                            date={lastRefreshed}
                            className="!border-gray-200 !bg-gray-50 border-1 "
                        />
                        <AuthStatus className="pb-1" showAC={false} />
                    </Flex>

                    <Flex direction='row' align='center' justify='start' w="100%" gap={15}>
                        <TagsInput variant="unstyled" placeholder="Filter" bg='gray.1' pl="5" pr="sm" className=" rounded-md overflow-hidden" leftSection={<IconSearch stroke={2} opacity={0.6} className=" mr-2" />} onChange={handleSearch} value={searchQuery ?? []} maw={256} classNames={{ pill: ' !bg-gray-300' }} tt='uppercase' />
                        <ActionIcon aria-label="Refresh schedule" variant="light" color='gray.5' w={36} h={36} onClick={handleRefresh}><IconRefresh size={24} /></ActionIcon>
                        <ActionIcon aria-label={hideFinished ? "Show finished emails" : "Hide finished emails"} aria-pressed={hideFinished} variant="light" color='gray.5' w={36} h={36} onClick={() => setHideFinished(!hideFinished)}>{!hideFinished ? <IconRosetteDiscountCheck size={24} /> : <IconRosetteDiscountCheckOff size={24} />}</ActionIcon>

                        <Button variant="outline" color="blue" ml='auto' mr={16} onClick={openManualCreator} leftSection={<IconMailPlus size={20} strokeWidth={2.5} />} >Add Email</Button>
                    </Flex>
                    <Modal opened={createManual} onClose={closeManualCreator} classNames={{ content: " border-gray-200 rounded-xl w-96 bg-gray-50 border-1 p-3 overflow-visible", title: " !font-bold" }} styles={{ content: { minHeight: '32rem' } }} title='New Email' centered>
                        <EmailCreator />
                    </Modal>
                    {error ? <Flex align="center" gap="sm"><Text c="red" size="sm" role="alert">{error}</Text><Button aria-label="Retry schedule" size="compact-xs" variant="light" onClick={handleRefresh}>Retry</Button></Flex> : loading && sessionsByEmail ? <Text size="xs" c="dimmed" role="status">Updating schedule…</Text> : null}
                    <ScrollArea className="max-w-full w-full overflow-x-hidden h-full " onBottomReached={handleScroll} onScrollPositionChange={handleScroll} scrollbars="y" viewportRef={ref} type="hover" >
                        <Flex align="start" justify="start" direction='column' className="max-w-full w-full h-full " gap={15} pr={15} >
                            {sessionsByEmail ? sessionsByEmail.map((session, i) => {
                                if ((!session.session || (session.session as Session).Program === undefined) && session.email) {
                                    // console.log('Found manual email ', session);
                                    return (
                                        <EmailEntry key={'me' + i} email={session.email} hideFinished={hideFinished} />
                                    )
                                }
                                if (!session.session) return null;
                                return (
                                    <SessionEntry key={'s' + i} session={session.session} email={session.email} emailType={session.emailType ?? ''} hideFinished={hideFinished} />
                                )
                            }) : !error ? <Flex className="w-full min-h-96" justify="center" align="center"><TimedProgress seconds={15} /></Flex> : null}
                        </Flex>
                        {sessionsByEmail && sessionsByEmail.length > 0 && sessionsByEmail.length < totalEmails ? <Loader className=" my-6 ml-auto mr-auto" color="blue" size="md" type="bars" /> : null}
                    </ScrollArea>
                </Flex >
            </Flex>

        </Flex>
    )
}

function TimedProgress({ seconds }: { seconds: number }) {
    const [progress, setProgress] = useState(0);
    const intervalTime = 500;

    useEffect(() => {
        const interval = setInterval(() => {
            setProgress((prev) => {
                return prev + (intervalTime / (seconds * 1000)) * 100;
            });
        }, intervalTime);
        return () => clearInterval(interval);
    }, [seconds]);

    return (
        <Progress value={progress} transitionDuration={intervalTime * 2} w="100%" h={10} mx={20} />
    );
}

function SessionEntry({ session, email, emailType, hideFinished }: { session: Session, email?: Email, emailType?: string, hideFinished?: boolean }) {
    const colorMain = PROGRAM_COLORS[session.Program as keyof typeof PROGRAM_COLORS] + '44';
    const colorPill = PROGRAM_COLORS[session.Program as keyof typeof PROGRAM_COLORS] + 'ff';
    const sessionDateMessage = moment(session["Session Date"])?.format('ddd, MMM D');
    const [savedStates] = useContext(SavedEmailsContext);


    const emails = {
        ...(emailType ? { [emailType]: email } : {}),
    }


    const emailSave = useMemo(() => findSavedStateForEmail(savedStates, email), [email, savedStates]);

    const status = getStatusFromEmail(emailSave?.email);

    if (!emails) return null;
    if (hideFinished && emailSave && (status === 'Sent' || status === 'Scheduled')) return null;


    return (
        <Flex direction='column' align='start' justify='start' className="w-full relative" gap={10}>
            <Flex align="center" justify="start" gap={10} mt={0} className={`p-2 rounded-md w-full bg-gray-100 hover:bg-gray-100 cursor-pointer  overflow-hidden whitespace-nowrap`}
                style={{ backgroundColor: colorMain }}
            >
                <Pill fw={700} bg={colorPill} radius={5} pl={7} >
                    <Flex pt={2.25} gap={3}>
                        <IconCalendarWeekFilled size={16} stroke={2} color="white" />
                        <Text fw={700} size="sm" c="white" mt={-1.25}>{session.Program}</Text>
                    </Flex>
                </Pill>

                {session.Cohort ? (
                    <Badge fw={700} color={colorPill} c={'white'} radius={5} px={6} >
                        {session.Cohort}
                    </Badge>
                ) : ''}

                {session.Topic && session.Topic.length < 20 ? (
                    <Badge fw={700} color={colorPill} c={'white'} radius={5} px={6} >
                        {shortenIdentifier(session.Topic)}
                    </Badge>
                ) : ''}

                {session["Session Type"] ? (
                    <Badge fw={700} color={colorPill} c={'white'} radius={5} px={6} >
                        {shortenIdentifier(session["Session Type"])}
                    </Badge>
                ) : ''}

                <Pill fw={700} bg={DAY_OF_WEEK_COLOR[moment(session["Session Date"])?.format('dddd') as keyof typeof DAY_OF_WEEK_COLOR] + '.2'} radius={5} mr={1} ml={'auto'} >
                    <Flex pt={2.5} gap={6}>
                        <Text fw={700} size="sm" c={DAY_OF_WEEK_COLOR[moment(session["Session Date"])?.format('dddd') as keyof typeof DAY_OF_WEEK_COLOR] + '.9'} mt={-2}>
                            {sessionDateMessage}
                        </Text>
                    </Flex>
                </Pill>
                {
                    session["Is Combined Workshop Session"] === undefined
                        && session["Is Combined Options Session"] === undefined ?
                        <Pill fw={700} bg={TIME_OF_DAY_COLOR(parseInt(moment(session["Session Date"])?.format('H') ?? '0')) + '.2'} radius={5} mr={-3} >
                            <Flex pt={2.5} gap={6}>
                                <Text fw={700} size="sm" c={TIME_OF_DAY_COLOR(parseInt(moment(session["Session Date"])?.format('H') ?? '0')) + '.9'} mt={-2}>
                                    {moment(session["Session Date"])?.format('h:mma').replace(':00', '')}
                                </Text>
                            </Flex>
                        </Pill>
                        : null
                }
                {
                    session["Is Combined Workshop Session"] !== undefined ?
                        <>
                            <Pill fw={700} bg={TIME_OF_DAY_COLOR(parseInt(moment(session["Lecture Date"])?.format('H') ?? '0')) + '.2'} radius={5} mr={-3} >
                                <Flex pt={2.5} gap={6}>
                                    <Text fw={700} size="sm" c={TIME_OF_DAY_COLOR(parseInt(moment(session["Lecture Date"])?.format('H') ?? '0')) + '.9'} mt={-2}>
                                        {moment(session["Lecture Date"])?.format('h:mma').replace(':00', '')}
                                    </Text>
                                </Flex>
                            </Pill>
                            <Pill fw={700} bg={TIME_OF_DAY_COLOR(parseInt(moment(session["Coaching Date"])?.format('H') ?? '0')) + '.2'} radius={5} mr={-3} >
                                <Flex pt={2.5} gap={6}>
                                    <Text fw={700} size="sm" c={TIME_OF_DAY_COLOR(parseInt(moment(session["Coaching Date"])?.format('H') ?? '0')) + '.9'} mt={-2}>
                                        {moment(session["Coaching Date"])?.format('h:mma').replace(':00', '')}
                                    </Text>
                                </Flex>
                            </Pill>
                        </>
                        : null
                }
                {
                    session["Is Combined Options Session"] !== undefined ?
                        <>
                            <Pill fw={700} bg={TIME_OF_DAY_COLOR(parseInt(moment(session["First Date"])?.format('H') ?? '0')) + '.2'} radius={5} mr={-3} >
                                <Flex pt={2.5} gap={6}>
                                    <Text fw={700} size="sm" c={TIME_OF_DAY_COLOR(parseInt(moment(session["First Date"])?.format('H') ?? '0')) + '.9'} mt={-2}>
                                        {moment(session["First Date"])?.format('h:mma').replace(':00', '')}
                                    </Text>
                                </Flex>
                            </Pill>
                            <Pill fw={700} bg={TIME_OF_DAY_COLOR(parseInt(moment(session["Second Date"])?.format('H') ?? '0')) + '.2'} radius={5} mr={-3} >
                                <Flex pt={2.5} gap={6}>
                                    <Text fw={700} size="sm" c={TIME_OF_DAY_COLOR(parseInt(moment(session["Second Date"])?.format('H') ?? '0')) + '.9'} mt={-2}>
                                        {moment(session["Second Date"])?.format('h:mma').replace(':00', '')}
                                    </Text>
                                </Flex>
                            </Pill>
                        </>
                        : null
                }
            </Flex>
            {Object.keys(emails).length > 0 ? <Flex direction='column' align='start' justify='start' className="w-full" gap={10} mb={10} pl={15}>
                {Object.keys(emails).map((key, i) => {
                    if (!emails[key]) return null;
                    return (
                        <EmailEntry key={session.id + i + 'email'} email={emails[key]} />
                    )
                })}
            </Flex> : ''}
        </Flex>
    )
}

function EmailEntry({ email, hideFinished }: { email: Email, hideFinished?: boolean }) {
    const [, , , setEditorStateDelayed] = useContext(EditorContext);
    const [savedStates, loadEmail, , editEmail] = useContext(SavedEmailsContext);
    const [globalSettings] = useContext(GlobalSettingsContext);
    const [hovering, setHovering] = useState(false);
    const [isStarting, setIsStarting] = useState(false);

    const program = email.values?.getCurrentValue('Program');
    const colorMain = PROGRAM_COLORS[program as keyof typeof PROGRAM_COLORS] + '22';
    const colorPill = PROGRAM_COLORS[program as keyof typeof PROGRAM_COLORS] + 'ff';

    const type = email.values?.getCurrentValue('Email Type');
    const sendDate = email.values?.resolveValue('Send Date', true);

    const isManual = email.values?.getCurrentValue('Creation Type') === 'manual';

    const sendDateMoment = sendDate ? moment(sendDate) : null;
    const sendDateMessage = getScheduleEntrySendDateMessage(sendDate);


    const emailSave = useMemo(() => findSavedStateForEmail(savedStates, email), [email, savedStates]);


    const handleSubmit = async () => {
        setIsStarting(true);
        try {
            setEditorStateDelayed(() => startScheduleEmailEntry(email, emailSave));
        } finally {
            setIsStarting(false);
        }
    };

    const emailStatus = getStatusFromEmail(isManual ? email : emailSave?.email);


    const isPreApproved = emailSave?.email
        ? isPreApprovedTemplate(emailSave.email.template, savedStates)
        : false;

    const needsNotionCard = shouldShowNotionCard(emailSave?.email, emailStatus);

    const [cardPending, setCardPending] = useState(false);

    const createCard = async () => {
        if (cardPending) return;

        setCardPending(true);
        try {
            await createScheduleEntryNotionCard({
                email,
                loadEmail,
                editEmail,
                googleAccessToken: globalSettings.googleAccessToken,
                isPreApproved,
            });
        } catch (error) {
            console.error("Failed to create Notion card for email", email, error);
        } finally {
            setCardPending(false);
        }
    };

    const [notesPending, setNotesPending] = useState(false);
    const [madeNotes, setMadeNotes] = useState(false);

    const needsCollabNotes = shouldShowCollabNotes(emailSave?.email ?? email, madeNotes);

    const createCollabNotes = async () => {
        if (notesPending) return;

        setNotesPending(true);
        try {
            await createScheduleEntryCollabNotes({
                email,
                loadEmail,
                editEmail,
                googleAccessToken: globalSettings.googleAccessToken,
            });
            setMadeNotes(true);
        } catch (error) {
            console.error("Failed to create collab notes for email", email, error);
        } finally {
            setNotesPending(false);
        }
    };


    const button = (() => {
        const sharedProps = {
            h: 24,
            onClick: handleSubmit,
            variant: 'filled',
            color: '',
            px: 12,
            loading: isStarting,
            loaderProps: { type: 'bars', size: 'xs', h: 16, pb: 2 }
        };
        if (!emailStatus)
            return <Button {...sharedProps}>Start</Button>;

        sharedProps.color = (STATUS_COLORS[emailStatus][1] as string).split('.')[0] + '.8';

        if (emailStatus === 'Editing')
            return <Button {...sharedProps} pr={10} rightSection={<IconEdit size={16} strokeWidth={2.5} className=" -ml-1" />}>Editing</Button>;
        if (emailStatus === 'Uploaded')
            return <Button {...sharedProps} pr={10} rightSection={<IconArrowRight size={16} strokeWidth={2.5} className=" -ml-1" />} >Uploaded</Button>;
        if (emailStatus === 'Review')
            return <Button {...sharedProps} pl={8} leftSection={<IconClock size={16} strokeWidth={2.5} className=" -mr-1" />}>Review</Button>;
        if (emailStatus === 'Ready')
            return <Button {...sharedProps} pr={10} rightSection={<IconBrandTelegram size={16} strokeWidth={2.5} className=" -ml-1" />} >Ready</Button>;
        if (emailStatus === 'Scheduled')
            return <Button {...sharedProps} pl={10} leftSection={<IconCheck size={16} strokeWidth={3} className=" -mr-0.5" />}>Done</Button>;
        if (emailStatus === 'Sent')
            return <Button {...sharedProps} pl={10} leftSection={<IconCheck size={16} strokeWidth={3} className=" -mr-0.5" />}>Done</Button>;
        return <Button h={24} onClick={handleSubmit}>Open</Button>;
    })();



    if (shouldHideFinishedScheduleEntry(hideFinished, emailStatus))
        return null;

    return (
        <Flex align="center" justify="start" gap={10} className={`p-2 rounded-md w-full bg-gray-100 cursor-pointer relative overflow-hidden whitespace-nowrap hover:bg-gray-300 max-w-[545px]`}
            style={{ backgroundColor: colorMain }}
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
        >
            <Pill fw={700} bg={colorPill} radius={5} >
                <Flex pt={2.5} gap={6}>
                    <IconMailFilled size={16} stroke={2} color="white" />
                    <Text fw={700} size="sm" c="white" mt={-2}>{type}</Text>
                </Flex>
            </Pill>
            <Pill fw={700} bg={DAY_OF_WEEK_COLOR[sendDateMoment?.format('dddd') as keyof typeof DAY_OF_WEEK_COLOR] + '.2'} radius={5} ml={1} >
                <Flex pt={2.5} gap={6}>
                    <Text fw={700} size="sm" c={DAY_OF_WEEK_COLOR[sendDateMoment?.format('dddd') as keyof typeof DAY_OF_WEEK_COLOR] + '.9'} mt={-2}>{sendDateMessage}</Text>
                </Flex>
            </Pill>
            <Pill fw={700} bg={TIME_OF_DAY_COLOR(parseInt(sendDateMoment?.format('H') ?? '0')) + '.2'} radius={5} ml={-3} >
                <Flex pt={2.5} gap={6}>
                    <Text fw={700} size="sm" c={TIME_OF_DAY_COLOR(parseInt(sendDateMoment?.format('H') ?? '0')) + '.9'} mt={-2}>{sendDateMoment?.format('h:mma').replace(':00', '')}</Text>
                </Flex>
            </Pill>
            {/* {sendDate ? (
                <>
                    <Text fw={600} size="sm" ml='auto' opacity={0.6} >{daysAwayMessage}</Text>
                    <Flex className=" absolute left-48" align='center' justify='center' gap={5} >
                        <Text fw={700} size="sm">{sendDate}</Text>
                        <Text fw={700} size="sm">•</Text>
                        <Text fw={700} size="sm"  >{sendTimeMessage?.replace(':00', '')}</Text>
                    </Flex>

                </>
            ) : null} */}
            {
                savedStates ? (
                    <>
                        <EmailMenu editorState={emailSave ?? { step: 1, email: email }} target={
                            <ActionIcon c={colorPill} bg='none' radius='sm' size={24} w={24} ml='auto' opacity={hovering ? 1 : 0} className=" transition-opacity duration-200 ease-in-out" >
                                <IconDots size={30} strokeWidth={2} />
                            </ActionIcon>
                        } loader={
                            <ActionIcon radius='sm' size={24} w={30} ml='auto' opacity={1} className=" transition-opacity duration-200 ease-in-out">
                                <Loader color="white" type="dots" size={16} />
                            </ActionIcon>
                        } />
                        {needsNotionCard ? <ActionIcon
                            color={((STATUS_COLORS[emailStatus ?? 'Ready'][1] as string).split('.')[0] + '.6')}
                            size={24}
                            aria-label="Create Notion card"
                            disabled={cardPending || notesPending || isStarting}
                            onClick={createCard}
                        >
                            {
                                !cardPending ?
                                    <IconCalendarPlus size={16} strokeWidth={2.5} className="" />
                                    : <Loader color="white" type="oval" size={12} />
                            }
                        </ActionIcon> : null}
                        {needsCollabNotes ? <ActionIcon
                            color={((STATUS_COLORS[emailStatus ?? 'Ready'][1] as string).split('.')[0] + '.6')}
                            size={24}
                            aria-label="Create collaborative notes"
                            disabled={notesPending || cardPending || isStarting}
                            onClick={createCollabNotes}
                        >
                            {
                                !notesPending ?
                                    <IconFilePlus size={16} strokeWidth={2.5} className="" />
                                    : <Loader color="white" type="oval" size={12} />
                            }
                        </ActionIcon> : null}
                        {button}
                    </>)
                    : (<Loader color={colorPill} size={24} type="bars" className=" ml-auto mr-2" />)
            }
        </Flex>
    )
}
