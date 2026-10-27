import { EditorContext, GlobalSettingsContext } from "@/domain/context";
import { createScheduleEntryCollabNotes } from "@/domain/email/schedule/entry-actions";
import { SavedEmailsContext } from "@/domain/email/save/saveData";
import { undoSaveNotesDoc } from "@/domain/integrations/google-drive/notesActions";
import { openPopup } from "@/domain/interface/popup";
import { Values } from "@/domain/values/valueCollection";
import { ActionIcon, Anchor, Button, Flex, Loader, Text, TextInput, ThemeIcon } from "@mantine/core";
import { IconExternalLink, IconFileAlert, IconFileText, IconFileTypePdf, IconLink, IconSticker2 } from "@tabler/icons-react";
import { useContext, useMemo, useRef } from "react";
import { RemoteStep, StateContent } from "../step-template";

export function CreateCollaborativeNotes({ shouldAutoStart, hasResolvedRemote }: { shouldAutoStart: boolean, hasResolvedRemote: boolean }) {
    const [globalSettings] = useContext(GlobalSettingsContext);
    const [editorState, setEditorState] = useContext(EditorContext);
    const [, , , editEmail] = useContext(SavedEmailsContext);
    const current = useRef(editorState);
    current.current = editorState;
    const needsNotes = useMemo(() => {
        const email = editorState.email;
        if (!email || !email.values) return false;
        const values = email.values;
        const templateNeedsNotes = email.templateHTML?.includes('{Collab Notes Link}');
        const collabPdfLink = values.resolveValue('Collab PDF Link', true);
        const hadPDFLink = Boolean(collabPdfLink && collabPdfLink.length > 0 && values.getValueObj('Collab PDF Link')?.currentSource === 'schedule');

        return templateNeedsNotes && !hadPDFLink;
    }, [editorState.email]);


    if (!needsNotes) return <></>;

    const stateContent: StateContent = {
        waiting: {
            icon: <ThemeIcon w={50} h={50} color="gray.2"><IconSticker2 size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Create Collaborative Notes',
            subtitle: 'Create Google Doc and PDF notes.',
            rightContent: '',
        },
        ready: {
            icon: <ThemeIcon w={50} h={50} color="blue.5"><IconSticker2 size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Create Collaborative Notes Document',
            subtitle: 'Create Google Doc and PDF notes.',
            rightContent: '',
        },
        manual: {
            icon: <ThemeIcon w={50} h={50} color="blue.5"><IconSticker2 size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Create Collaborative Notes Document',
            subtitle: 'Create Google Doc and PDF notes.',
            rightContent: <Button variant="outline" color="blue.5" h={40} >Link Notes</Button>,
        },
        pending: {
            icon: <ThemeIcon w={50} h={50} color="blue.5"><IconSticker2 size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Creating Collaborative Notes',
            subtitle: 'Creating documents for participant notes...',
            rightContent: <Loader variant="bars" color="blue.5" size={30} />
        },
        failed: {
            icon: <ThemeIcon w={50} h={50} color="gray.6"><IconFileAlert size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Couldn\'t Create Notes',
            subtitle: 'Input a document manually.',
            rightContent:
                <Anchor href={(editorState.email?.values?.resolveValue('Template Collab Notes Doc', true) ?? '')} target="_blank">
                    <Button variant="light" color="gray.9" h={40} rightSection={<IconExternalLink />} >
                        Open Source
                    </Button>
                </Anchor>,
            expandedContent:
                <Flex gap={20} direction="column" align="start" justify="space-between" w='100%' p={12}>
                    <Text size="xs">Retry resumes a confirmed copy or checks an unconfirmed one. Inspect Google Drive and paste the completed notes link below if needed.</Text>
                    <TextInput description='Link to Template Doc' value={editorState.email?.values?.resolveValue('Source Collab Notes Doc', true) ?? ''} w='100%' rightSection={<IconLink />}
                        onChange={(e) => {
                            const newValues = new Values(editorState.email?.values?.initialValues);
                            newValues.setValue('Source Collab Notes Doc', { value: e.target.value, source: 'user' });
                            setEditorState((prev) => ({
                                ...prev,
                                email: {
                                    ...prev.email,
                                    values: newValues,
                                }
                            }));
                        }} />
                    <TextInput description='Link to Final Notes Doc' value={editorState.email?.values?.resolveValue('Collab Notes Link', true) ?? ''} w='100%' rightSection={<IconLink />}
                        onChange={(e) => {
                            const nextValues = new Values(editorState.email?.values?.initialValues);
                            nextValues.setValue("Collab Notes Link", { value: e.target.value, source: "user" });
                            setEditorState((prev) => ({
                                ...prev,
                                email: {
                                    ...prev.email,
                                    values: nextValues,
                                    notesCopyIntent: undefined,
                                    notesEditsApplied: true,
                                }
                            }));
                        }} />
                </Flex>
        },
        succeeded: {
            icon: <ThemeIcon w={50} h={50} color="green.6"><IconSticker2 size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Created Collaborative Notes',
            subtitle: 'Created Google Doc and PDF notes.',
            rightContent:
                <Flex gap={10}>
                    <ActionIcon variant="light" color="green.4" h={40} w={40} onClick={() => openPopup((editorState.email?.values?.resolveValue('Collab PDF Link', true) ?? ''))}>
                        <IconFileTypePdf />
                    </ActionIcon>
                    <ActionIcon variant="light" color="green.4" h={40} w={40} onClick={() => openPopup((editorState.email?.values?.resolveValue('Collab Notes Link', true) ?? ''))}>
                        <IconFileText />
                    </ActionIcon>
                    {/* <Button variant="light" color="green.4" h={40} rightSection={<IconExternalLink />} onClick={() => openPopup((editorState.email?.values?.resolveValue('Collab Notes Link', true)))} >
                        Open Doc
                    </Button> */}
                </Flex>

        }
    };

    const isDone = () => {
        return (editorState.email?.values?.resolveValue('Collab Notes Link', true) ?? '').length > 0
            && (editorState.email?.values?.resolveValue('Collab PDF Link', true) ?? '').length > 0
            && editorState.email?.areNotesSaved === true;
    }

    const isReady = () => {
        return hasResolvedRemote && editorState.email?.notionURL !== undefined && editorState.email?.notionURL.length > 0 || isDone();
    }



    const tryAction = async (): Promise<boolean> => {
        const initial = editorState;
        if (!initial.email) throw new Error("No notes draft found.");
        let expectedValues = JSON.stringify(initial.email.values?.initialValues);
        await createScheduleEntryCollabNotes({
            email: initial.email,
            googleAccessToken: globalSettings.googleAccessToken,
            loadEmail: async () => initial,
            editEmail: async next => {
                const active = current.current;
                if (!next?.email || active.email?.uuid !== initial.email?.uuid || JSON.stringify(active.email?.values?.initialValues) !== expectedValues) return false;
                const values = new Values(active.email?.values?.initialValues);
                for (const name of ["Collab Notes Link", "Collab PDF Link"]) {
                    const value = next.email.values?.getCurrentValue(name);
                    if (value !== undefined) values.setValue(name, { value, source: "user" });
                }
                const state = { ...active, email: { ...active.email, values, notesCopyIntent: next.email.notesCopyIntent, notesEditsApplied: next.email.notesEditsApplied, areNotesSaved: next.email.areNotesSaved } };
                if (!await editEmail(state)) return false;
                expectedValues = JSON.stringify(values.initialValues);
                current.current = state;
                return true;
            },
        });
        return true;
    };

    const tryUndo = async (setMessage: (message: React.ReactNode) => void) => {
        const values = editorState.email?.values;
        if (!values) return true;
        const collabNotesLink = editorState.email?.values?.resolveValue('Collab Notes Link', true);
        if (!collabNotesLink) return true;

        let ids = [values.resolveValue('id', true)].filter((value): value is string => value !== undefined);
        let originalIds = [values.resolveValue('Original ID', true)].filter((value): value is string => value !== undefined);

        if (values.getCurrentValue('Is Combined Workshop Session') === 'Is Combined Workshop Session') {
            ids = [values.getCurrentValue('Lecture ID'), values.getCurrentValue('Coaching ID')].filter((value): value is string => value !== undefined);
            originalIds = [values.getCurrentValue('Original Lecture ID'), values.getCurrentValue('Original Coaching ID')].filter((value): value is string => value !== undefined);
        }
        if (values.getCurrentValue('Is Combined Options Session') === 'Is Combined Options Session') {
            ids = [values.getCurrentValue('First ID'), values.getCurrentValue('Second ID')].filter((value): value is string => value !== undefined);
            originalIds = [values.getCurrentValue('Original First ID'), values.getCurrentValue('Original Second ID')].filter((value): value is string => value !== undefined);
        }


        const undoRes = await undoSaveNotesDoc(ids, values.resolveValue('Calendar Table ID', true) ?? '', originalIds);

        if (!undoRes.success) {
            setMessage(undoRes.error ?? "Removing the notes links was not confirmed. Existing links have been retained.");
            return false;
        }

        setEditorState((prev) => prev.email?.uuid !== editorState.email?.uuid ? prev : ({
            ...prev,
            email: {
                ...prev.email,
                values: new Values(values.initialValues),
                areNotesSaved: false,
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
