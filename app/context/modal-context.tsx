


"use client";

import { EditorContext, GlobalSettingsContext, MessageContext } from "@/domain/context";
import { SavedEmailsContext } from "@/domain/email/save/saveData";
import { deleteCampaign, deleteTemplate } from "@/domain/integrations/active-campaign/api";
import {
    ActiveCampaignLoginMessageOptions,
    DeleteWhileUploadedMessageOptions,
    EditWhileUploadedMessageOptions,
    MessageOptionsMap,
    MessageType,
    ResetWhileUploadedMessageOptions,
    ShowMessage,
} from "@/domain/schema";
import { Anchor, Box, Button, Flex, Loader, Modal, Text, TextInput } from "@mantine/core";
import { IconBrandGoogleDrive, IconExternalLink } from "@tabler/icons-react";
import { ChangeEvent, ReactNode, useContext, useState } from "react";

type Message = { title: string, body: ReactNode, onClose?: () => void };
type UploadedEntityOptions = {
    templateId?: string;
    campaignId?: string;
};
type UploadedMessageMode = "delete" | "reset" | "edit";
type UploadedMessageAction = {
    cancelLabel: string;
    secondaryLabel: string;
    primaryLabel: string;
    body: ReactNode;
    primaryColor?: string;
    secondaryColor?: string;
};

const buildUploadedEntityLabel = ({ templateId, campaignId }: UploadedEntityOptions) => {
    const parts = [templateId ? "Template" : "", campaignId ? "Campaign" : ""].filter(Boolean);

    return {
        summary: parts.join(" & "),
        nounPhrase: parts.join(" and "),
        managementArea: [templateId ? "Campaign Templates" : "", campaignId ? "Campaigns" : ""].filter(Boolean).join(" and "),
    };
};

function UploadedMessageLayout({
    body,
    cancelLabel,
    secondaryLabel,
    primaryLabel,
    onCancel,
    onSecondary,
    onPrimary,
    primaryColor = "red",
    secondaryColor = "red",
}: {
    body: ReactNode;
    cancelLabel: string;
    secondaryLabel: string;
    primaryLabel: string;
    onCancel: () => void;
    onSecondary: () => void;
    onPrimary: () => void;
    primaryColor?: string;
    secondaryColor?: string;
}) {
    return (
        <Flex direction="column" align="center" justify="center" gap={30} className="w-full h-full">
            <Text c="black">{body}</Text>
            <Flex justify="start" align="center" className="w-full" gap={20}>
                <Button variant="light" color="gray" className="min-h-10 max-w-48" onClick={onCancel}>
                    {cancelLabel}
                </Button>
                <Button variant="outline" color={secondaryColor} className="ml-auto min-h-10 max-w-48" onClick={onSecondary}>
                    {secondaryLabel}
                </Button>
                <Button variant="filled" color={primaryColor} className="min-h-10 max-w-48" onClick={onPrimary}>
                    {primaryLabel}
                </Button>
            </Flex>
        </Flex>
    );
}

function ActiveCampaignLoginBody({
    defaultToken,
    onChange,
    onCancel,
    onSubmit,
}: {
    defaultToken?: string;
    onChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onCancel: () => void;
    onSubmit: () => void;
}) {
    return (
        <Flex direction="column" align="center" justify="center" gap={30} className="w-full h-full">
            <Text c="black">
                <b>To take actions on your behalf, this program needs an Active Campaign OAuth token.</b> Active Campaign does not provide a way to generate a token, so you need to login to your Active Campaign account, and copy the <i>ac</i> token from <i>Session Storage</i>.
            </Text>
            <Box className="relative overflow-hidden rounded-md shadow-lg" w={700} h={400} mt={-20}>
                <video src="./tutorials/ac-token.mp4" autoPlay muted className=" absolute -top-0.5 -left-0.5 w-[705px] max-w-none h-[405px] "></video>
            </Box>
            <TextInput onChange={onChange} label={"Token"} w="100%" defaultValue={defaultToken} />
            <Flex justify="start" align="center" className="w-full" gap={20}>
                <Button variant="light" color="gray" className="min-h-10 max-w-48" onClick={onCancel}>
                    Cancel
                </Button>
                <Anchor
                    ml="auto"
                    href="https://centercentre.activehosted.com/admin/index.php?error_mesg=timeout&redir=aHR0cHM6Ly9jZW50ZXJjZW50cmUuYWN0aXZlaG9zdGVkLmNvbS9hcHAvb3ZlcnZpZXc_"
                    target="_blank"
                >
                    <Button variant="outline" color="blue" className="min-h-10" rightSection={<IconExternalLink size={24} />}>
                        Open Active Campaign
                    </Button>
                </Anchor>
                <Button variant="filled" color="blue" className="min-h-10 max-w-48" onClick={onSubmit}>
                    Submit
                </Button>
            </Flex>
        </Flex>
    );
}

function GoogleDriveLoginBody({
    onCancel,
    onLogin,
}: {
    onCancel: () => void;
    onLogin: () => void;
}) {
    return (
        <Flex direction="column" align="center" justify="center" gap={30} className="w-full h-full">
            <Text c="black">
                <b>To create reference documents in Google Drive, you need to authenticate to your Google account.</b> Please click the button below to authenticate.
            </Text>
            <Flex justify="start" align="center" className="w-full" gap={20}>
                <Button variant="light" color="gray" className="min-h-10 max-w-48" onClick={onCancel}>
                    Cancel
                </Button>
                <Anchor ml="auto" onClick={onLogin}>
                    <Button variant="outline" color="blue" className="min-h-10 max-w-48" leftSection={<IconBrandGoogleDrive size={24} />}>
                        Click to login
                    </Button>
                </Anchor>
            </Flex>
        </Flex>
    );
}

export function MessageContextProvider({ children }: { children: React.ReactNode }) {
    const [globalSettings, setGlobalSettings] = useContext(GlobalSettingsContext);
    const [message, setMessage] = useState<Message | null>(null);
    const [processing, setProcessing] = useState(false);
    const [actionError, setActionError] = useState("");
    const [editorState] = useContext(EditorContext);
    const [saves, , , editEmail] = useContext(SavedEmailsContext);
    const activeCampaignToken = globalSettings.activeCampaignToken ?? "";

    const handleClose = () => {
        setMessage(null);
        if (message?.onClose)
            message.onClose();
    };

    const deleteUploadedEntities = async ({ templateId, campaignId }: UploadedEntityOptions) => {
        const templateDeleted = !templateId || await deleteTemplate(templateId);
        const campaignDeleted = !campaignId || await deleteCampaign(campaignId, activeCampaignToken);
        const matches = (state: typeof editorState) => Boolean((templateId && state.email?.templateId === templateId) || (campaignId && state.email?.campaignId === campaignId));
        const owner = matches(editorState) ? editorState : saves.find(matches);
        if (owner && ((templateId && templateDeleted) || (campaignId && campaignDeleted))) {
            if (!await editEmail({ ...owner, email: { ...owner.email,
                templateId: templateDeleted && templateId ? undefined : owner.email?.templateId,
                campaignId: campaignDeleted && campaignId ? undefined : owner.email?.campaignId,
            } })) throw new Error("Provider deletion completed, but saving the remaining IDs failed. Retry saving before continuing.");
        }
        return templateDeleted && campaignDeleted;
    };

    const runProcessedAction = async (action: () => Promise<void>) => {
        setProcessing(true);
        setActionError("");
        try {
            await action();
            handleClose();
        } catch (error) {
            setActionError(error instanceof Error ? error.message : "Deletion was not confirmed. The email and its IDs have been retained.");
        } finally {
            setProcessing(false);
        }
    };

    const buildUploadedMessageAction = (
        mode: UploadedMessageMode,
        entities: UploadedEntityOptions,
    ): UploadedMessageAction => {
        const { summary, nounPhrase, managementArea } = buildUploadedEntityLabel(entities);

        if (mode === "delete") {
            return {
                cancelLabel: "Cancel",
                secondaryLabel: "Just Remove Email",
                primaryLabel: "Delete All",
                body: (
                    <>
                        <b>This email has been uploaded to Active Campaign as a {nounPhrase}.</b> If you remove this email from the editor, it will be removed from the editor but not from Active Campaign. You will still be able to delete the old email in Active Campaign by going to the {managementArea} page.
                    </>
                ),
            };
        }

        if (mode === "reset") {
            return {
                cancelLabel: "Cancel",
                secondaryLabel: "Just Remove Email",
                primaryLabel: "Delete All",
                body: (
                    <>
                        <b>This email has been uploaded to Active Campaign as a {nounPhrase}.</b> If you reset this email in the editor, it will be unlinked from the existing {nounPhrase}. You will still be able to delete the old email in Active Campaign by going to the {managementArea} page.
                    </>
                ),
            };
        }

        return {
            cancelLabel: "Cancel",
            secondaryLabel: "Edit Out-of-Sync",
            primaryLabel: `Delete ${summary.replace(" & ", " and ")}`,
            primaryColor: "red",
            secondaryColor: "red",
            body: (
                <>
                    This email has already been uploaded to Active Campaign. <b>Further edits will not be reflected in the {nounPhrase.replace(" and ", " or ")}.</b><br /><br /> If you edit out-of-sync and upload a duplicate, it will be difficult to distinguish.
                </>
            ),
        };
    };

    const createUploadedMessage = (
        mode: UploadedMessageMode,
        options: UploadedEntityOptions,
        onProceed: () => void,
    ): Message => {
        const { summary } = buildUploadedEntityLabel(options);
        const action = buildUploadedMessageAction(mode, options);
        const titlePrefix = mode === "delete" ? "Remove before deleting" : mode === "reset" ? "Remove before resetting" : "Remove";
        const titleSuffix = mode === "edit" ? "from Active Campaign before editing?" : "from Active Campaign?";

        return {
            title: `${titlePrefix} ${summary}${titleSuffix}`,
            body: (
                <UploadedMessageLayout
                    body={action.body}
                    cancelLabel={action.cancelLabel}
                    secondaryLabel={action.secondaryLabel}
                    primaryLabel={action.primaryLabel}
                    primaryColor={action.primaryColor}
                    secondaryColor={action.secondaryColor}
                    onCancel={handleClose}
                    onSecondary={() => {
                        onProceed();
                        handleClose();
                    }}
                    onPrimary={() => {
                        void runProcessedAction(async () => {
                            const result = await deleteUploadedEntities(options);
                            if (result) {
                                onProceed();
                            } else throw new Error("Deletion was not confirmed for every item. Remaining IDs have been retained; inspect ActiveCampaign or retry.");
                        });
                    }}
                />
            ),
        };
    };

    const deletingWhileUploaded = (options: DeleteWhileUploadedMessageOptions): Message => {
        return createUploadedMessage("delete", options, options.deleteEmail);
    };

    const resettingWhileUploaded = (options: ResetWhileUploadedMessageOptions): Message => {
        return createUploadedMessage("reset", options, options.resetEmail);
    };

    const editingWhileUploaded = (options: EditWhileUploadedMessageOptions): Message => {
        return createUploadedMessage("edit", options, options.onConfirm);
    };

    const loginToActiveCampaign = (options: ActiveCampaignLoginMessageOptions): Message => {
        const handleCancel = () => {
            options.onChange({ target: { value: "" } } as ChangeEvent<HTMLInputElement>);
            handleClose();
        };

        return {
            title: `Authenticate with Active Campaign`,
            body: (
                <ActiveCampaignLoginBody
                    defaultToken={globalSettings.activeCampaignToken}
                    onChange={options.onChange}
                    onCancel={handleCancel}
                    onSubmit={handleClose}
                />
            ),
        };
    };

    const loginToGoogle = (): Message => {
        const handleLogin = () => {
            setGlobalSettings((prev) => ({ ...prev, googleAccessToken: undefined, googleRefreshToken: undefined, googleRefreshTime: undefined }));
            window.location.href = "/api/google/auth-url";
        };

        return {
            title: `Authenticate Google Drive`,
            body: <GoogleDriveLoginBody onCancel={handleClose} onLogin={handleLogin} />,
        };
    };

    const messages: { [K in MessageType]: (options: MessageOptionsMap[K]) => Message } = {
        'Deleting While Uploaded': deletingWhileUploaded,
        'Resetting While Uploaded': resettingWhileUploaded,
        'Editing While Uploaded': editingWhileUploaded,
        'Google Drive Login': loginToGoogle,
        'Active Campaign Login': loginToActiveCampaign,
    };

    const getMessage = <T extends MessageType>(messageType: T, options: MessageOptionsMap[T]) => {
        return messages[messageType](options);
    };

    const showMessage: ShowMessage = (messageType, options) => {
        const message = getMessage(messageType, options);
        setProcessing(false);
        setActionError("");
        setMessage(message);
    };


    return (
        <MessageContext.Provider value={showMessage}>
            <Modal opened={!!message} onClose={handleClose} title={message?.title} centered size="xl" classNames={{
                title: '!text-2xl !font-bold',
                content: 'p-2'
            }}>
                {processing ? <Flex className="absolute top-0 left-0 items-center justify-center w-full h-full "><Loader color="black" type="dots" opacity={0.1} /></Flex> : null}
                <Flex direction="column" align="center" justify="center" gap={10} className={"w-full h-full transition-opacity " + (processing ? 'opacity-0' : 'opacity-100')} >
                    {message?.body}
                    {actionError ? <Text c="red" role="alert" size="sm">{actionError}</Text> : null}
                </Flex>
            </Modal>
            {children}
        </MessageContext.Provider>
    );
}
