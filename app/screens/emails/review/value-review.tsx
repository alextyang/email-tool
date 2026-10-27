"use client";

import { EMAIL_EDIT_VALUES, EmailEditCard } from "@/app/components/email/metadata-card";
import { CreateCollaborativeNotes } from "@/app/components/remote/drive/collaborative-notes";
import { CreateReferenceDoc } from "@/app/components/remote/drive/reference-doc";
import { GetNotionPage } from "@/app/components/remote/notion/create-card";
import { HadIssue, RemoteSource } from "@/app/components/remote/step-template";
import { VariableInput } from "@/app/components/variables/variable-form";
import { EditorContext, MessageContext } from "@/domain/context";
import {
    getReviewVariableNames,
    hydrateReviewedEmail,
    mergeReviewEmailState,
} from "@/domain/email/review";
import { SavedEmailsContext } from "@/domain/email/save/saveData";
import { getEmailFromSchedule } from "@/domain/email/schedule/scheduleActions";
import { AIRTABLE_LINK } from "@/domain/integrations/links";
import { openPopup } from "@/domain/interface/popup";
import { Email } from "@/domain/schema";
import { Values } from "@/domain/values/valueCollection";
import { Variables } from "@/domain/variables/variableCollection";
import { Box, Button, Flex, Image, Loader, ScrollArea, Table, TableData, Text } from "@mantine/core";
import { useCallback, useContext, useMemo, useState, useEffect } from "react";
import { AuthStatus } from "../publish/publish-auth-status";

export function ValueReview() {
    const [editorState, setEditorState] = useContext(EditorContext);
    const values = editorState.email?.values;
    const [hasResolvedRemote, setHasResolvedRemote] = useState(false);
    const template = editorState.email?.templateHTML;
    const [, , deleteEmail] = useContext(SavedEmailsContext);
    const [isLoading, setIsLoading] = useState(false);
    const [showHidden, setShowHidden] = useState(false);
    const [hadIssue, setHadIssue] = useState(false);
    const showMessage = useContext(MessageContext);
    const templateId = editorState.email?.templateId;
    const campaignId = editorState.email?.campaignId;
    const isUploaded = Boolean(templateId || campaignId);
    const isVariation = useMemo(() => {
        return values?.getCurrentValue('Is Variation') === 'Is Variation';
    }, [values]);

    const variables = useMemo(() => {
        return new Variables('{Template}' + (template ?? '') + (values?.getCurrentValue("Subject") ?? ""));
    }, [template, values]);

    const setReviewedValue = useCallback((name: string, value: unknown) => {
        if (!values) {
            return;
        }

        setEditorState((prev) => ({
            ...prev,
            email: prev.email
                ? {
                    ...prev.email,
                    values: (() => {
                        const nextValues = new Values(values.initialValues);
                        nextValues.setValue(name, { value, source: "user" });
                        return nextValues;
                    })(),
                }
                : prev.email,
        }));
    }, [setEditorState, values]);

    const reviewVariableNames = useMemo(() => {
        return getReviewVariableNames(variables, values, showHidden, EMAIL_EDIT_VALUES);
    }, [showHidden, values, variables]);

    const tableData = useMemo<TableData>(() => ({
        head: ['Variable', 'Value'],
        body: reviewVariableNames.map((name, index) => {
            const value = values?.resolveValue(name, true, true);
            const displayValue = values?.isFetching(name)
                ? <Loader color="black" type="dots" opacity={0.1} />
                : <VariableInput variableName={name} value={value} index={index} setValue={(nextValue) => setReviewedValue(name, nextValue)} variant="unstyled" highlightMissing={false} />;

            return [name, displayValue];
        }),
    }), [reviewVariableNames, setReviewedValue, values]);

    const handleUploadedState = (retry: () => void, force: boolean) => {
        if (!isUploaded || force) {
            return false;
        }

        showMessage('Deleting While Uploaded', {
            templateId,
            campaignId,
            deleteEmail: retry,
        });
        return true;
    };

    const refreshEmail = async ({ keepUserValues, force = false }: { keepUserValues: boolean, force?: boolean }) => {
        if (handleUploadedState(() => refreshEmail({ keepUserValues, force: true }), force)) {
            return;
        }
        if (isLoading) {
            return;
        }

        setIsLoading(true);

        const emailId = editorState.email?.name ?? undefined;
        const userValues = keepUserValues ? values?.source('user') : null;
        const refreshedEmail = hydrateReviewedEmail((await getEmailFromSchedule(emailId, true)) ?? undefined, userValues);
        const nextEmail = refreshedEmail ? new Email(refreshedEmail.values, refreshedEmail) : undefined;

        if (nextEmail) {
            setEditorState((prev) => ({
                ...prev,
                email: prev.email?.uuid === editorState.email?.uuid && prev.email?.name === editorState.email?.name && JSON.stringify(prev.email?.values?.initialValues) === JSON.stringify(values?.initialValues)
                    ? mergeReviewEmailState(prev.email, nextEmail) : prev.email,
            }));
        }

        setIsLoading(false);
        setHasResolvedRemote(false);
    };

    const handleDelete = async (force: boolean = false) => {
        if (handleUploadedState(() => handleDelete(true), force)) {
            return;
        }

        await deleteEmail(editorState.email?.airtableId ?? editorState.email?.name);
    };

    const handleSubmit = async () => {
        if (!values) {
            return;
        }

        await values.populateRemote();
        setEditorState((prev) => ({
            ...prev,
            step: 2,
            email: { ...prev.email, values },
        }));
    };

    useEffect(() => {
        if (!hasResolvedRemote && values) {
            values.populateRemote();
            setHasResolvedRemote(true);
        }
    }, [hasResolvedRemote, values]);

    if (!values)
      return <></>;

    return (
        <Flex align="center" justify="center" direction='column' className="w-full h-full " gap={20}>
            <ScrollArea type="never" className="w-full" >
                <Flex align="center" justify="center" direction='column' className="px-5 py-20" gap={20} style={{ position: 'relative' }}>

                    <EmailEditCard />

                    <Flex direction='column' align="center" justify="center" className="w-[38rem]" gap={10} mt={-10} mb={isVariation ? 0 : 6} >
                        <Box w='100%' mt={10} mb={10} >
                            <AuthStatus className=" !justify-start " showAC={false} />
                        </Box>

                        <HadIssue.Provider value={[hadIssue, setHadIssue]}>
                            <CreateReferenceDoc shouldAutoStart={false} />
                            <GetNotionPage shouldAutoStart={!hadIssue} />
                            <CreateCollaborativeNotes shouldAutoStart={!hadIssue} hasResolvedRemote={hasResolvedRemote} />
                        </HadIssue.Provider>
                    </Flex>


                    <Flex align="start" justify="center" direction='column' className="p-4 border-gray-200 rounded-lg w-[38rem] border-1 relative" mt={28} gap={20}>
                        <Box className="absolute " top={-34} left={-2.5} ml={4} >
                            <RemoteSource
                                name="Airtable"
                                icon={<Flex className="" justify='center' align='center' w={16} h={16} mr={-2} ml={-4}><Image src='./interface/airtable.png' alt="Airtable" h={12} w={12} /></Flex>}
                                edit={() => openPopup(AIRTABLE_LINK)}
                                refresh={() => refreshEmail({ keepUserValues: true })}
                                date={values?.resolveValue('Last Populated', true) ? new Date(values.resolveValue('Last Populated', true) ?? '') : undefined}
                                className="!border-gray-200 !bg-gray-0 border-1 "
                                refreshMessage="Reset"
                                isLoading={isLoading}
                            />
                        </Box>
                        <Box className="absolute" top={-20} right={5} >
                            <Text c='gray.5' fz='10' onClick={() => setShowHidden((prev) => !prev)} className="cursor-pointer ">{showHidden ? 'Hide Internal Values' : 'Show Hidden Values'}</Text>
                        </Box>
                        {

                            isLoading ?
                                <Flex className="w-full" align="center" justify="center" gap={10} mih={360}>
                                    <Loader color="blue" type="bars" />
                                </Flex>
                                :
                                <>
                                    <Table data={tableData} />
                                    <Flex className="w-full" align="center" justify="space-between" gap={10}>
                                        <Button variant="outline" color="red.7" c='red.7' onClick={() => handleDelete()}>Delete</Button>
                                        <Button variant="light" color="gray" onClick={() => refreshEmail({ keepUserValues: false })}>Reset</Button>
                                        <Button variant="filled" className="ml-auto " onClick={handleSubmit} disabled={!hasResolvedRemote || !template}>{template ? 'Approve Values' : 'Needs Working Template'}</Button>
                                    </Flex>
                                </>
                        }
                    </Flex>
                </Flex>
            </ScrollArea >
        </Flex >
    );
}
