import { EditorContext, GlobalSettingsContext } from "@/domain/context";
import { deleteGoogleDocByUrl } from "@/domain/integrations/google-drive/googleActions";
import { createReferenceDoc } from "@/domain/integrations/google-drive/reference-doc";
import { SavedEmailsContext } from "@/domain/email/save/saveData";
import { openPopup } from "@/domain/interface/popup";
import { isValidHttpUrl } from "@/domain/values/validation";
import { Values } from "@/domain/values/valueCollection";
import { Anchor, Button, Flex, Loader, Text, TextInput, ThemeIcon } from "@mantine/core";
import { IconClipboardCheck, IconClipboardText, IconClipboardX, IconExternalLink, IconLink } from "@tabler/icons-react";
import { useContext, useRef } from "react";
import { RemoteStep, StateContent } from "../step-template";

export function CreateReferenceDoc({ shouldAutoStart }: { shouldAutoStart: boolean }) {
    const [globalSettings] = useContext(GlobalSettingsContext);
    const [editorState, setEditorState] = useContext(EditorContext);
    const [, , , editEmail] = useContext(SavedEmailsContext);
    const current = useRef(editorState);
    current.current = editorState;

    if (editorState.email?.values?.getCurrentValue('Is Variation') === 'Is Variation') {
        return null; // Skip if this is a variation email
    }

    const stateContent: StateContent = {
        waiting: {
            icon: <ThemeIcon w={50} h={50} color="gray.2"><IconClipboardText size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Create Reference Document',
            subtitle: 'Create a Google Doc for content reference',
            rightContent: '',
        },
        ready: {
            icon: <ThemeIcon w={50} h={50} color="blue.5"><IconClipboardText size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Create Reference Document',
            subtitle: 'Create a Google Doc for content reference',
            rightContent: '',
        },
        manual: {
            icon: <ThemeIcon w={50} h={50} color="blue.5"><IconClipboardText size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Create Reference Document',
            subtitle: 'Create a Google Doc for content reference',
            rightContent: <Button variant="outline" color="blue.5" h={40} >Create Doc</Button>,
        },
        pending: {
            icon: <ThemeIcon w={50} h={50} color="blue.5"><IconClipboardText size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Creating Reference Document',
            subtitle: 'Creating a Google Doc for content reference...',
            rightContent: <Loader variant="bars" color="blue.5" size={30} />
        },
        failed: {
            icon: <ThemeIcon w={50} h={50} color="gray.6"><IconClipboardX size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Couldn\'t Find Reference Doc',
            subtitle: 'Input a document manually.',
            rightContent:
                <Anchor href={(editorState.email?.values?.resolveValue('Source Reference Doc', true))} target="_blank">
                    <Button variant="light" color="gray.9" h={40} rightSection={<IconExternalLink />} >
                        Open Source
                    </Button>
                </Anchor>,
            expandedContent:
                <Flex gap={20} direction="column" align="start" justify="space-between" w='100%' p={12}>
                    <Text size="xs">Retry checks any unconfirmed copy without making another. Inspect Google Drive and paste the completed document link below if needed.</Text>
                    <TextInput description='Link to Source Reference Doc' value={editorState.email?.values?.resolveValue('Source Reference Doc', true)} w='100%' rightSection={<IconLink />}
                        onChange={(e) => {
                            const newValues = new Values(editorState.email?.values?.initialValues);
                            newValues.setValue('Source Reference Doc', { value: e.target.value, source: 'user' });
                            setEditorState((prev) => ({
                                ...prev,
                                email: {
                                    ...prev.email,
                                    values: newValues,
                                }
                            }));
                        }} />
                    <TextInput description='Link to Final Reference Doc' value={editorState.email?.referenceDocURL} w='100%' rightSection={<IconLink />}
                        onChange={(e) => {
                            setEditorState((prev) => ({
                                ...prev,
                                email: {
                                    ...prev.email,
                                    referenceDocURL: e.target.value,
                                    referenceCopyIntent: undefined,
                                }
                            }));
                        }} />
                </Flex>
        },
        succeeded: {
            icon: <ThemeIcon w={50} h={50} color="green.6"><IconClipboardCheck size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Created Reference Doc',
            subtitle: 'Created content reference doc.',
            rightContent:
                <Flex gap={10}>
                    <Button variant="light" color="green.4" h={40} rightSection={<IconExternalLink />} onClick={() => openPopup((editorState.email?.referenceDocURL ?? ''))} >
                        Open Doc
                    </Button>
                </Flex>

        }
    };

    const isReady = () => {
        return true;
    }

    const isDone = () => {
        return Boolean(editorState.email?.referenceDocURL && isValidHttpUrl(editorState.email.referenceDocURL));
    }

    const tryAction = async (setMessage: (m: React.ReactNode) => void): Promise<boolean | void> => {

        const email = editorState.email;
        const values = email?.values;

        if (!email || !values) return setMessage('No email found.');

        const sourceDoc = values.resolveValue("Source Reference Doc", true) ?? '';

        if (!sourceDoc || !isValidHttpUrl(sourceDoc)) {
            return setMessage('Invalid source document link.');
        }

        await createReferenceDoc(email, globalSettings.googleAccessToken ?? '', async nextEmail => {
            const active = current.current;
            if (active.email?.uuid !== email.uuid || JSON.stringify(active.email?.values?.initialValues) !== JSON.stringify(values.initialValues)) return false;
            return editEmail({ ...active, email: { ...active.email, referenceDocURL: nextEmail.referenceDocURL, referenceCopyIntent: nextEmail.referenceCopyIntent } });
        });

        return true;
    }

    const tryUndo = async () => {
        const referenceDocURL = editorState.email?.referenceDocURL;
        if (!referenceDocURL) return true;

        const res = await deleteGoogleDocByUrl(referenceDocURL, globalSettings.googleAccessToken ?? '');
        if (!res.success) {
            return;
        }

        setEditorState((prev) => prev.email?.referenceDocURL !== referenceDocURL ? prev : ({
            ...prev,
            email: {
                ...prev.email,
                referenceDocURL: undefined,
                referenceCopyIntent: undefined,
            }
        }));

        return true;
    }

    return (
        <RemoteStep
            shouldAutoStart={shouldAutoStart}
            stateContent={stateContent}
            isReady={isReady}
            isDone={isDone}
            tryAction={tryAction}
            tryUndo={tryUndo}
            allowsUndo
            noUndoOnRedo
        />
    )
}
