"use client";

import { PROGRAM_COLORS } from "@/config/app-settings";
import { EditorContext, GlobalSettingsContext, MessageContext } from "@/domain/context";
import { markEmailDone, markEmailIncomplete } from "@/domain/email/email-actions";
import { shortenIdentifier } from "@/domain/email/identifiers/parsePrograms";
import { SavedEmailsContext, saveScheduleOpen } from "@/domain/email/save/saveData";
import { getEmailFromSchedule } from "@/domain/email/schedule/scheduleActions";
import { deleteCampaign, deleteTemplate } from "@/domain/integrations/active-campaign/api";
import { createAutomationLink, createCampaignLink, createTemplateLink } from "@/domain/integrations/links";
import { openPopup } from "@/domain/interface/popup";
import { EditorState, Email, STATUS_COLORS, Saves, getStatusFromEmail } from "@/domain/schema";
import { Values } from "@/domain/values/valueCollection";
import { ActionIcon, Anchor, Badge, Box, Button, Flex, Loader, Menu, ScrollArea, Text, ThemeIcon } from "@mantine/core";
import { useClickOutside } from "@mantine/hooks";
import { IconArrowBackUp, IconArrowLeft, IconArrowRight, IconBackspace, IconCalendarFilled, IconCheck, IconDots, IconExternalLink, IconFile, IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand, IconMail, IconMailPlus, IconRouteOff, IconTrash } from "@tabler/icons-react";
import moment from "moment-timezone";
import { useContext, useEffect, useMemo, useRef, useState } from "react";

type SidebarSetter = (isOpen: boolean) => void;
type StatusColor = typeof STATUS_COLORS[keyof typeof STATUS_COLORS];

type EmailItemProps = {
    editorState: EditorState;
    selected: boolean;
    setSelectedEmail: React.Dispatch<React.SetStateAction<string | undefined>>;
    setPinSidebar: React.Dispatch<React.SetStateAction<boolean>>;
    setIsSidebarOpen: SidebarSetter;
};

type EmailItemDetails = {
    email?: Email;
    emailId: string;
    storageId: string;
    values: Values;
    sendDate: string;
    program: string;
    programColor: string;
    emailNameMinusProgram: string;
    status: string;
    statusColor: StatusColor;
    publishType: string | undefined;
    isMarkedDone: string | undefined;
    templateId: string | undefined;
    campaignId: string | undefined;
    automationId: string | undefined;
    variationVariable: string | undefined;
    variationValues: string | undefined;
    currentVariationValue: string | undefined;
    isVariation: boolean;
    hasVariation: boolean;
};

const SIDEBAR_WIDTH = 300;
const SIDEBAR_OPEN_CLASS = "translate-x-[300px]";
const DATE_FORMAT = "ddd, MMMM D";

function getSortedEmailStates(emailStates: Saves, showFinished: boolean) {
    const sorted = [...emailStates].sort((a, b) => {
        const aDate = moment(a.email?.values?.resolveValue("Send Date", true));
        const bDate = moment(b.email?.values?.resolveValue("Send Date", true));

        let score = showFinished
            ? (aDate.isAfter(bDate) ? -1 : 1)
            : (aDate.isAfter(bDate) ? 1 : -1);

        if (aDate.isSame(bDate)) {
            score = a.email?.name?.localeCompare(b.email?.name ?? "") ?? 0;
            if (a.email?.values?.getCurrentValue("Is Variation") === "Is Variation") {
                score = 1;
            }
        }

        return score;
    });

    if (showFinished) {
        return sorted;
    }

    return sorted.filter((state) => {
        const sendDate = state.email?.values?.resolveValue("Send Date", true);
        const isValidDate = moment(sendDate).isValid();
        const daysBeforeToday = moment(sendDate).diff(moment(), "days") > -5;
        return isValidDate && daysBeforeToday;
    });
}

function shouldRenderPendingEmail(editorState: EditorState, selected: boolean, showFinished: boolean) {
    if (editorState.email?.isPreliminary) {
        return false;
    }

    if (!selected && !showFinished) {
        const status = getStatusFromEmail(editorState.email);
        if (status === "Sent" || status === "Scheduled") {
            return false;
        }
    }

    return true;
}

function getEmailItemDetails(editorState: EditorState): EmailItemDetails {
    const email = editorState.email;
    const emailId = email?.name ?? "";
    const storageId = email?.airtableId ?? emailId;
    const values = new Values(email?.values?.initialValues);
    const program = values.resolveValue("Program", true) ?? "";
    const emailName = shortenIdentifier(values.resolveValue("Email Name", true) ?? "");
    const variationVariable = email?.values?.resolveValue("Variation Variable", true);
    const variationValues = email?.values?.resolveValue("Variation Values", true);
    const currentVariationValue = variationVariable ? values.getCurrentValue(variationVariable) : undefined;
    const status = getStatusFromEmail(email) ?? "Editing";

    return {
        email,
        emailId,
        storageId,
        values,
        sendDate: moment(values.resolveValue("Send Date", true) ?? undefined).format(DATE_FORMAT),
        program,
        programColor: PROGRAM_COLORS[program as keyof typeof PROGRAM_COLORS] + "ff",
        emailNameMinusProgram: Object.keys(PROGRAM_COLORS).reduce((acc, programName) => acc.replace(programName, ""), emailName),
        status,
        statusColor: STATUS_COLORS[status],
        publishType: email?.values?.resolveValue("Send Type", true) ?? undefined,
        isMarkedDone: email?.isSentOrScheduled,
        templateId: email?.templateId,
        campaignId: email?.campaignId,
        automationId: values.resolveValue("Automation ID", true) ?? undefined,
        variationVariable: variationVariable ?? undefined,
        variationValues: variationValues ?? undefined,
        currentVariationValue: currentVariationValue ?? undefined,
        isVariation: email?.values?.getCurrentValue("Is Variation") === "Is Variation",
        hasVariation: Boolean(variationVariable && variationValues && email?.values?.getCurrentValue("Is Variation") !== "Is Variation"),
    };
}

function getVariationId(editorState: EditorState, values: Values, variationVariable?: string, variationValues?: string, variationValue?: string) {
    if (!variationVariable || !variationValues || !variationValue) {
        return undefined;
    }

    let nextVariationValue = variationValue.trim();
    if (nextVariationValue.includes("20")) {
        nextVariationValue = nextVariationValue.substring(0, 3);
    }

    let currentVariationValue = values.getCurrentValue(variationVariable);
    if (currentVariationValue && currentVariationValue.includes("20")) {
        currentVariationValue = currentVariationValue.substring(0, 3);
    }

    return editorState.email?.name?.replace(currentVariationValue ?? '', nextVariationValue);
}

function SidebarHeader({ showFinished, onToggleShowFinished }: { showFinished: boolean; onToggleShowFinished: () => void }) {
    return (
        <Flex justify="space-between" align="center" direction="row" className="w-full pl-2 mt-4 ">
            <Text fz={14} fw={600} c="dimmed">{showFinished ? "All Saved Emails" : "Pending Emails"}</Text>
            <Anchor fz={14} fw={400} c="dimmed" onClick={onToggleShowFinished}>{showFinished ? "Hide Finished" : "Show All"}</Anchor>
        </Flex>
    );
}

function EmailStatusDisplay({ hovered, selected, status, statusColor }: { hovered: boolean; selected: boolean; status: string; statusColor: StatusColor }) {
    if (!hovered) {
        return (
            <ThemeIcon color={selected ? statusColor[1] as string : statusColor[1] as string} size={24} radius="sm" ml="auto">
                {statusColor[0]}
            </ThemeIcon>
        );
    }

    return (
        <Badge tt="none" radius="sm" ml="auto" px={6} h={24} color={statusColor[1] as string} rightSection={<IconArrowRight size={18} strokeWidth={2.5} opacity={1} color={statusColor[2] as string} />}>
            <Text fz={14} fw={600} c={statusColor[2] as string}>{status}</Text>
        </Badge>
    );
}

function SidebarList({
    sortedEmailStates,
    selectedEmail,
    showFinished,
    setSelectedEmail,
    setPinSidebar,
    setIsSidebarOpen,
}: {
    sortedEmailStates: Saves;
    selectedEmail: string | undefined;
    showFinished: boolean;
    setSelectedEmail: React.Dispatch<React.SetStateAction<string | undefined>>;
    setPinSidebar: React.Dispatch<React.SetStateAction<boolean>>;
    setIsSidebarOpen: SidebarSetter;
}) {
    if (sortedEmailStates.length === 0) {
        return <Loader className="mt-4" size="md" color="gray" type="oval" />;
    }

    return (
        <>
            {sortedEmailStates.map((state) => {
                const selected = selectedEmail === state.email?.name;

                if (!shouldRenderPendingEmail(state, selected, showFinished)) {
                    return null;
                }

                return (
                    <EmailItem
                        key={state.email?.name}
                        editorState={state}
                        selected={selected}
                        setSelectedEmail={setSelectedEmail}
                        setPinSidebar={setPinSidebar}
                        setIsSidebarOpen={setIsSidebarOpen}
                    />
                );
            })}
        </>
    );
}

export function EmailMenuWrapper() {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    return (
        <Flex className="absolute top-0 bottom-0 left-0 w-0" gap={0}>
            <SidebarBumper setIsSidebarOpen={setIsSidebarOpen} />
            <ScheduleButton isSidebarOpen={isSidebarOpen} />
            <Sidebar isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} />
            <SidebarIcon isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} />
        </Flex>
    );
}

function ScheduleButton({ isSidebarOpen }: { isSidebarOpen: boolean }) {
    const [editorState, setEditorState] = useContext(EditorContext);

    const handleOpenSchedule = () => {
        saveScheduleOpen();
        setEditorState({ step: 0 });
    };

    if (editorState.step === 0) {
        return null;
    }

    return (
        <Button
            className={" absolute left-18 top-5.5 min-w-48 z-50 transition-transform  " + (isSidebarOpen ? " translate-x-[1px]" : "translate-x-0 ")}
            px={0}
            pr={8}
            h={36}
            color="gray.6"
            variant="light"
            leftSection={<IconArrowLeft size={20} strokeWidth={2.5} style={{ marginBottom: "1px" }} />}
            onClick={handleOpenSchedule}
        >
            Return to Schedule
        </Button>
    );
}

function Sidebar({ isSidebarOpen, setIsSidebarOpen }: { isSidebarOpen: boolean; setIsSidebarOpen: SidebarSetter }) {
    const [editorState, setEditorState] = useContext(EditorContext);
    const [emailStates] = useContext(SavedEmailsContext);
    const [pinSidebar, setPinSidebar] = useState(false);
    const [selectedEmail, setSelectedEmail] = useState<string | undefined>(editorState.email?.name ?? undefined);
    const [isLoaded, setIsLoaded] = useState(false);
    const [showFinished, setShowFinished] = useState(false);
    const ref = useClickOutside(() => setIsSidebarOpen(false));

    useEffect(() => {
        setSelectedEmail(editorState.email?.name ?? undefined);
    }, [editorState.email?.name]);

    useEffect(() => {
        setIsLoaded(true);
    }, []);

    const sortedEmailStates = useMemo(
        () => getSortedEmailStates(emailStates, showFinished),
        [emailStates, showFinished],
    );

    const handleDefaultClick = (event: React.MouseEvent<HTMLDivElement>) => {
        if (event.target === event.currentTarget) {
            setEditorState({ step: 0 });
        }
    };

    if (!isLoaded) {
        return null;
    }

    return (
        <Flex
            className={" flex-col items-center  absolute transition-transform z-40 border-gray-200 border-r-1 overflow-y-hidden " + (isSidebarOpen || pinSidebar ? SIDEBAR_OPEN_CLASS : "translate-x-0")}
            w={SIDEBAR_WIDTH}
            h="100vh"
            left={-SIDEBAR_WIDTH}
            top={0}
            bottom={0}
            bg="gray.0"
            suppressHydrationWarning
            ref={ref}
            pb={72}
            pt={72}
        >
            <ScrollArea className="w-full h-full" type="hover" offsetScrollbars scrollbarSize={8} styles={{ scrollbar: { backgroundColor: "transparent" } }} viewportProps={{ onClick: handleDefaultClick }}>
                <Flex className=" flex-col items-center justify-start px-2.5" gap={12}>
                    <SidebarHeader showFinished={showFinished} onToggleShowFinished={() => setShowFinished((prev) => !prev)} />
                    <SidebarList
                        sortedEmailStates={sortedEmailStates}
                        selectedEmail={selectedEmail}
                        showFinished={showFinished}
                        setSelectedEmail={setSelectedEmail}
                        setPinSidebar={setPinSidebar}
                        setIsSidebarOpen={setIsSidebarOpen}
                    />
                </Flex>
            </ScrollArea>
        </Flex>
    );
}

function EmailItem({ editorState, selected, setSelectedEmail, setPinSidebar, setIsSidebarOpen }: EmailItemProps) {
    const [, setEditorState, , setEditorStateDelayed] = useContext(EditorContext);
    const [globalSettings] = useContext(GlobalSettingsContext);
    const [emailStates, loadEmail, deleteEmail, editEmail] = useContext(SavedEmailsContext);
    const showMessage = useContext(MessageContext);

    const [hovered, setHovered] = useState(false);
    const [newlySelected, setNewlySelected] = useState(false);
    const [processing, setProcessing] = useState(false);

    const details = useMemo(() => getEmailItemDetails(editorState), [editorState]);

    const variationOptions = useMemo(() => {
        if (!details.hasVariation || !details.variationValues) {
            return [];
        }

        return details.variationValues
            .split(",")
            .map((value) => value.trim())
            .filter((value) => value !== details.currentVariationValue)
            .filter((value) => !emailStates.find((state) => state.email?.name === getVariationId(editorState, details.values, details.variationVariable, details.variationValues, value)));
    }, [
        details.currentVariationValue,
        details.hasVariation,
        details.values,
        details.variationValues,
        details.variationVariable,
        editorState,
        emailStates,
    ]);

    const runWithSidebarLock = async (action: () => Promise<void>) => {
        setPinSidebar(true);
        setIsSidebarOpen(true);
        setProcessing(true);

        try {
            await action();
        } finally {
            setProcessing(false);
            setPinSidebar(false);
        }
    };

    const handleToggleMarkDone = async () => {
        await runWithSidebarLock(async () => {
            const nextEmail = {
                ...details.email,
                isSentOrScheduled: details.email?.isSentOrScheduled ? undefined : (details.email?.templateId ?? "skipped"),
                templateId: details.email?.isSentOrScheduled
                    ? (details.email?.templateId === "skipped" ? undefined : details.email?.templateId)
                    : (details.email?.templateId ?? "skipped"),
            };

            const nextState = {
                ...editorState,
                email: nextEmail,
            };

            if (nextState.email?.isSentOrScheduled !== undefined) {
                await markEmailDone(editorState);
            } else {
                await markEmailIncomplete(editorState);
            }

            await editEmail(nextState);
        });
    };

    const handleDeleteTemplate = async () => {
        if (!details.templateId) {
            return;
        }

        const templateId = details.templateId;

        await runWithSidebarLock(async () => {
            const response = await deleteTemplate(templateId);

            if (response) {
                await editEmail({
                    ...editorState,
                    email: {
                        ...details.email,
                        templateId: undefined,
                    },
                });
            }
        });
    };

    const handleDeleteCampaign = async () => {
        if (!details.campaignId) {
            return;
        }

        const campaignId = details.campaignId;

        await runWithSidebarLock(async () => {
            const response = await deleteCampaign(campaignId, globalSettings.activeCampaignToken ?? "");

            if (response) {
                await editEmail({
                    ...editorState,
                    email: {
                        ...details.email,
                        campaignId: undefined,
                    },
                });
            }
        });
    };

    const handleDelete = async (event: React.MouseEvent<HTMLButtonElement>, force: boolean = false) => {
        if ((details.templateId || details.campaignId) && !force) {
            return showMessage("Deleting While Uploaded", {
                templateId: details.templateId,
                campaignId: details.campaignId,
                deleteEmail: () => handleDelete(event, true),
            });
        }

        await runWithSidebarLock(async () => {
            await deleteEmail(details.storageId);
        });
    };

    const handleSelect = async (event: React.MouseEvent<HTMLDivElement>) => {
        if (event.target !== event.currentTarget) {
            return;
        }

        setNewlySelected(true);
        setSelectedEmail(details.emailId);

        const loadedState = await loadEmail(details.emailId);
        if (!loadedState) {
            return;
        }

        setEditorStateDelayed({
            ...loadedState,
            email: {
                ...loadedState.email,
                values: new Values(loadedState.email?.values?.initialValues),
            },
        });
    };

    const createVariation = async (variationValue: string) => {
        if (!details.variationVariable || !details.variationValues) {
            return;
        }

        await runWithSidebarLock(async () => {
            const userValues = details.values.source("user");
            const newEmailId = getVariationId(editorState, details.values, details.variationVariable, details.variationValues, variationValue);
            const variationVariable = details.variationVariable;

            if (!newEmailId || !variationVariable) {
                return;
            }

            let newEmail: Email | undefined;

            if (details.values.getCurrentValue("Creation Type") === "manual") {
                const manualValues = details.values.source("email");
                const newValues = new Values(manualValues.initialValues);
                newValues.setValue(variationVariable, { value: variationValue, source: "email" });

                newEmail = new Email(newValues);
                newEmail.name = newEmailId;
                newEmail.template = details.email?.template;
            } else {
                const newEmailStr = await getEmailFromSchedule(newEmailId);
                newEmail = JSON.parse(newEmailStr ?? "{}");
                newEmail = new Email(newEmail?.values, newEmail);
            }

            if (!newEmail || !newEmail.values) {
                console.error("Failed to create new email:", newEmailId);
                return;
            }

            newEmail.values.setValue("Last Populated", { value: new Date(), source: "remote" });
            newEmail.values.setValue("Is Variation", { value: "Is Variation", source: "user" });

            newEmail.notionURL = editorState.email?.notionURL;
            newEmail.notionId = editorState.email?.notionId;
            newEmail.referenceDocURL = editorState.email?.referenceDocURL;
            newEmail.uuid = crypto.randomUUID();

            userValues.initialValues.map((value) => {
                newEmail?.values?.addValue(value.name, { value: value.getCurrentValue(), source: "user" });
            });

            await newEmail.values.populateRemote();

            editEmail({ step: 1, email: newEmail });
            setEditorState({ step: 1, email: newEmail });
        });
    };

    return (
        <Flex
            className={"relative flex-col justify-start items-start w-full h-18 px-2.5 py-2.5 border-gray-200  rounded-sm border-1 cursor-pointer transition-all duration-75 " + (selected ? " !border-blue-200 !border-1" : "") + (hovered ? " scale-[103%] opacity-100 !border-gray-200" : " opacity-95")}
            bg={hovered && !newlySelected ? (selected ? "blue.1" : "gray.2") : (selected ? "blue.1" : "gray.1")}
            gap={8}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => {
                setHovered(false);
                setNewlySelected(false);
            }}
        >
            <Flex gap={8} align="center" className="z-40 w-full">
                <Box className="absolute top-0 bottom-0 left-0 right-0 z-40 " onClick={handleSelect} />
                <Flex className={" justify-center items-center absolute top-0 left-0 right-0 bottom-0 z-30 pointer-events-none " + (processing ? " backdrop-blur-xs" : "")}>
                    {processing ? <Loader size="md" color="blue" type="dots" /> : null}
                </Flex>

                <EmailItemMenu
                    hovered={hovered}
                    setPinSidebar={setPinSidebar}
                    isMarkedDone={Boolean(details.isMarkedDone)}
                    templateId={details.templateId}
                    campaignId={details.campaignId}
                    automationId={details.automationId}
                    publishType={details.publishType}
                    hasVariation={details.hasVariation}
                    variationOptions={variationOptions}
                    variationVariable={details.variationVariable}
                    onToggleMarkDone={handleToggleMarkDone}
                    onDeleteTemplate={handleDeleteTemplate}
                    onDeleteCampaign={handleDeleteCampaign}
                    onDelete={handleDelete}
                    onCreateVariation={createVariation}
                />

                <Badge tt="none" radius="sm" px={4} color={details.programColor} className="pointer-events-none ">
                    <Text fz={14} fw={600} c="white">{details.program}</Text>
                </Badge>
                <Text fz={14} fw={600} className="pointer-events-none ">{(details.isVariation ? "+ " : "") + details.emailNameMinusProgram}</Text>
            </Flex>
            <Flex gap={6} ml={0} w="100%" align="center" className="w-full pointer-events-none">
                <Badge tt="none" radius="sm" px={4} color="gray.3" autoContrast leftSection={<IconCalendarFilled size={14} strokeWidth={2.5} opacity={1} className=" mb-[1.5px]" />}>
                    <Text fz={14} fw={600}>{details.sendDate}</Text>
                </Badge>
                <EmailStatusDisplay hovered={hovered} selected={selected} status={details.status} statusColor={details.statusColor} />
            </Flex>
        </Flex>
    );
}

function EmailItemMenu({
    hovered,
    setPinSidebar,
    isMarkedDone,
    templateId,
    campaignId,
    automationId,
    publishType,
    hasVariation,
    variationOptions,
    variationVariable,
    onToggleMarkDone,
    onDeleteTemplate,
    onDeleteCampaign,
    onDelete,
    onCreateVariation,
}: {
    hovered: boolean;
    setPinSidebar: React.Dispatch<React.SetStateAction<boolean>>;
    isMarkedDone: boolean;
    templateId?: string;
    campaignId?: string;
    automationId?: string;
    publishType?: string;
    hasVariation: boolean;
    variationOptions: string[];
    variationVariable?: string;
    onToggleMarkDone: () => Promise<void>;
    onDeleteTemplate: () => Promise<void>;
    onDeleteCampaign: () => Promise<void>;
    onDelete: (event: React.MouseEvent<HTMLButtonElement>, force?: boolean) => Promise<void> | void;
    onCreateVariation: (variationValue: string) => Promise<void>;
}) {
    return (
        <Menu
            shadow="sm"
            width={200}
            radius="md"
            position="bottom-end"
            onClose={() => setPinSidebar(false)}
            onOpen={() => setPinSidebar(true)}
            onDismiss={() => setPinSidebar(false)}
            closeOnItemClick
        >
            <Menu.Target>
                <ActionIcon className=" !absolute top-0 right-0 z-50" style={{ background: "none" }} size={32}>
                    {hovered ? <IconDots size={18} strokeWidth={2.5} color="black" /> : null}
                </ActionIcon>
            </Menu.Target>

            <Menu.Dropdown bg="gray.0">
                <Menu.Item color="blue" onClick={onToggleMarkDone} leftSection={isMarkedDone ? <IconArrowBackUp size={14} /> : <IconCheck size={14} />}>
                    {isMarkedDone ? "Mark incomplete" : "Mark as Done"}
                </Menu.Item>

                {templateId ? (
                    <Menu.Item color="blue" onClick={() => openPopup(createTemplateLink(templateId))} leftSection={<IconExternalLink size={14} />}>
                        Open Template
                    </Menu.Item>
                ) : (
                    <Menu.Item color="gray" disabled leftSection={<IconFile size={14} />}>
                        No Template Made
                    </Menu.Item>
                )}

                {campaignId ? (
                    <Menu.Item color="blue" onClick={() => openPopup(createCampaignLink(campaignId))} leftSection={<IconExternalLink size={14} />}>
                        Open Campaign
                    </Menu.Item>
                ) : null}

                {!campaignId && publishType === "CAMPAIGN" ? (
                    <Menu.Item color="gray" disabled leftSection={<IconMail size={14} />}>
                        No Campaign Made
                    </Menu.Item>
                ) : null}

                {automationId ? (
                    <Menu.Item color="blue" onClick={() => openPopup(createAutomationLink(automationId))} leftSection={<IconExternalLink size={14} />}>
                        Open Automation
                    </Menu.Item>
                ) : null}

                {!automationId && publishType === "AUTOMATION" ? (
                    <Menu.Item color="gray" disabled leftSection={<IconRouteOff size={14} />}>
                        No Automation Setting
                    </Menu.Item>
                ) : null}

                <Menu.Divider />

                {hasVariation ? (
                    <>
                        <Menu.Label>Create Variation</Menu.Label>
                        {variationOptions.map((value) => (
                            <Menu.Item key={value} onClick={() => onCreateVariation(value)} leftSection={<IconMailPlus size={14} />}>
                                {variationVariable} - {value}
                            </Menu.Item>
                        ))}
                        <Menu.Divider />
                    </>
                ) : null}

                {templateId ? (
                    <Menu.Item color="red" onClick={onDeleteTemplate} leftSection={<IconBackspace size={14} />}>
                        Delete Template
                    </Menu.Item>
                ) : null}

                {campaignId ? (
                    <Menu.Item color="red" onClick={onDeleteCampaign} leftSection={<IconBackspace size={14} />}>
                        Delete Campaign
                    </Menu.Item>
                ) : null}

                <Menu.Item color="red" onClick={onDelete} leftSection={<IconTrash size={14} />}>
                    Remove Email
                </Menu.Item>
            </Menu.Dropdown>
        </Menu>
    );
}

function SidebarIcon({ isSidebarOpen, setIsSidebarOpen }: { isSidebarOpen: boolean; setIsSidebarOpen: SidebarSetter }) {
    return (
        <ActionIcon c="gray.6" bg="none" size={45} className={"!absolute transition-transform top-4 left-4 z-50 " + (isSidebarOpen ? " translate-x-[1px]" : "translate-x-0 ")} onClick={() => setIsSidebarOpen(!isSidebarOpen)}>
            {isSidebarOpen ? <IconLayoutSidebarLeftCollapse width={30} height={30} /> : <IconLayoutSidebarLeftExpand width={30} height={30} />}
        </ActionIcon>
    );
}

function SidebarBumper({ setIsSidebarOpen }: { setIsSidebarOpen: SidebarSetter }) {
    const timeoutId = useRef<NodeJS.Timeout | null>(null);

    const handleMouseEnter = () => {
        if (timeoutId.current) {
            clearTimeout(timeoutId.current);
        }

        timeoutId.current = setTimeout(() => {
            setIsSidebarOpen(true);
        }, 200);
    };

    const handleMouseExit = () => {
        if (timeoutId.current) {
            clearTimeout(timeoutId.current);
        }
    };

    return (
        <Box className="absolute bottom-0 left-0 z-40 w-24 top-24" onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseExit} />
    );
}
