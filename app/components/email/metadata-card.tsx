import { EditorContext } from "@/domain/context";
import { isPreApprovedTemplate, SavedEmailsContext } from "@/domain/email/save/saveData";
import { Values } from "@/domain/values/valueCollection";
import { Box, Button, Flex, Group, ScrollArea, Text, ThemeIcon, Title } from "@mantine/core";
import { IconCalendarEventFilled, IconRosetteDiscountCheck } from "@tabler/icons-react";
import moment from "moment-timezone";
import React, { JSX, ReactNode, useContext, useMemo } from "react";
import { CopyOverlay } from "../common/copy-overlay";
import { TemplateView } from "../template/html-preview";
import { VariableInput } from "../variables/variable-form";


export const EMAIL_EDIT_VALUES = ['Email Name', 'Send Date', 'Send Type', 'Subject', 'Preview'];
const EDIT_CARD_CLASSNAME = "p-4 border-gray-200 rounded-lg border-1 overflow-hidden relative";

function useEditorEmailValues() {
    const [editorState] = useContext(EditorContext);

    const emailValues = useMemo(() => {
        return new Values(editorState.email?.values?.initialValues ?? []);
    }, [editorState.email?.values?.initialValues]);

    return { editorState, emailValues };
}

function EmailPreviewPanel({ copyName, copyValue }: { copyName?: string; copyValue?: string }) {
    return (
        <div className="relative w-[9rem] h-[16rem]">
            <TemplateView setVariables={() => { }} className="absolute top-0 left-0 h-[64rem] w-[36rem] origin-top-left scale-25" showToggle={false} />
            {copyName ? <CopyOverlay name={copyName} value={copyValue} /> : null}
        </div>
    );
}

function EmailField({
    variableName,
    value,
    onChange,
    index,
    variant,
    className,
    size,
}: {
    variableName: string;
    value: unknown;
    onChange: (value: unknown) => void;
    index: number;
    variant?: string;
    className?: string;
    size?: "sm" | "md" | "xl";
}) {
    return (
        <VariableInput
            variableName={variableName}
            value={value}
            index={index}
            setValue={onChange}
            variant={variant}
            className={className}
            size={size}
        />
    );
}

function EmailEditFields({
    emailValues,
    setValue,
}: {
    emailValues: Values;
    setValue: (name: string, value: unknown) => void;
}) {
    return (
        <ScrollArea>
            <Flex>
                <Flex align="center" justify="start" bg="gray.1" className="rounded-full px-3 h-7 -ml-0.5">
                    <EmailField
                        variableName="Send Date"
                        value={emailValues.resolveValue("Send Date", true)}
                        index={0}
                        onChange={(value) => setValue("Send Date", value)}
                        variant="unstyled"
                        className="font-medium"
                        size="sm"
                    />
                </Flex>
            </Flex>
            <EmailField
                variableName="Email"
                value={emailValues.resolveValue("Email Name", true)}
                index={1}
                onChange={(value) => setValue("Email Name", value)}
                variant="unstyled"
                className="font-bold -mb-4 mt-0.5"
                size="xl"
            />
            <EmailField
                variableName="Subject"
                value={emailValues.resolveValue("Subject", true)}
                index={2}
                onChange={(value) => setValue("Subject", value)}
                variant="unstyled"
                className="font-semibold w-[24rem] mt-2 -mb-2.5 ml-0.5"
                size="md"
            />
            <EmailField
                variableName="Preview"
                value={emailValues.resolveValue("Preview", true)}
                index={3}
                onChange={(value) => setValue("Preview", value)}
                variant="unstyled"
                className="w-[24rem] font-normal opacity-50 ml-0.5"
                size="md"
            />
        </ScrollArea>
    );
}

function EmailEditFooter({
    emailValues,
    rightContent,
}: {
    emailValues: Values;
    rightContent?: ReactNode;
}) {
    if (rightContent !== undefined) {
        return <>{rightContent}</>;
    }

    return (
        <Text className="absolute bottom-0 right-1" opacity={0.25} size="xs">
            {emailValues.resolveValue("Send Type", true)}
        </Text>
    );
}

export function EmailEditCard({ rightContent }: { rightContent?: JSX.Element }) {
    const { editorState, emailValues } = useEditorEmailValues();
    const [, setEditorState] = useContext(EditorContext);

    const setValue = (name: string, value: unknown) => {
        const nextValues = new Values(editorState.email?.values?.initialValues ?? []);
        nextValues.setValue(name, { value, source: "user" });
        setEditorState({ ...editorState, email: { ...editorState.email, values: nextValues } });
    };

    return (
        <Flex align="stretch" justify="start" direction="row" className={`${EDIT_CARD_CLASSNAME} w-[38rem]`} gap={25}>
            <PreApprovalBadge className=" !absolute top-0 right-0 scale-[300%]" />
            <EmailPreviewPanel />
            <Flex align="start" justify="start" direction="column" className="h-[16rem] relative" gap={0}>
                <EmailEditFields emailValues={emailValues} setValue={setValue} />
                <EmailEditFooter emailValues={emailValues} rightContent={rightContent} />
            </Flex>
        </Flex >
    );
}

export function EmailViewCard() {
    const { editorState, emailValues } = useEditorEmailValues();
    const [, setEditorState] = useContext(EditorContext);
    const formattedSendDate = moment(emailValues.resolveValue('Send Date', true)).format('dddd, MMMM Do YYYY [at] hh:mma');

    const handleContinue = () => {
        setEditorState((prev) => ({ ...prev, step: prev.step + 1, email: { ...prev.email } }));
    };


    if (editorState.step === 2)
        return (
            <EmailEditCard rightContent={
                <Group className=" absolute bottom-0 right-1">

                    <Button color='blue' onClick={handleContinue}>
                        Confirm
                    </Button>
                </Group>}
            />
        );
    else if (editorState.step === 3)
        return (
            <Flex align="stretch" justify="start" direction='row' className={`${EDIT_CARD_CLASSNAME} w-full`} gap={25}>
                <PreApprovalBadge className=" !absolute top-0 right-0 scale-[300%]" />
                <EmailPreviewPanel copyName="HTML" copyValue={editorState.email?.HTML} />
                <Flex align="start" justify="start" direction='column' className=" h-[16rem] relative w-full px-1.5 " gap={0}>

                    <Box className=" w-full h-full overflow-x-visible overflow-y-visible" >
                        <Flex direction='row' gap={10} >
                            <Flex align='center' justify='start' bg='gray.1' className=" rounded-full pl-3 pr-4 h-9 -ml-0.5 relative " gap={8}>
                                <IconCalendarEventFilled size={20} strokeWidth={3} className=" -mt-0.5" />
                                <Text size="md" fw={500}>{formattedSendDate}</Text>
                                <CopyOverlay name="Send Date" value={formattedSendDate} />
                            </Flex>
                        </Flex>

                        <Box className=" relative w-full mt-3">
                            <Title fw={600} className=" !text-3xl ">{emailValues.resolveValue('Email Name Shorthand', true)}</Title>
                            <CopyOverlay name="Email Name Shorthand" />
                        </Box>

                        <Box className=" relative w-full mt-3 ml-[1px]">
                            <Text fw={500} className=" !text-md">{emailValues.resolveValue('Subject', true)}</Text>
                            <CopyOverlay name="Subject" />
                        </Box>

                        <Box className=" relative w-full mt-4  ml-[1px]">
                            <Text fw={500} className=" !text-md">{emailValues.resolveValue('Preview', true)}</Text>
                            <CopyOverlay name="Preview" />
                        </Box>

                        <Box className=" absolute right-2 bottom-6">
                            <Text fw={300} className=" opacity-60">{emailValues.resolveValue('Template Name', true)}</Text>
                            <CopyOverlay name="Template Name" value={emailValues.resolveValue('Template Name', true)} />
                        </Box>

                        <Box className=" absolute right-2 bottom-0">
                            <Text fw={300} className=" opacity-20">{emailValues.resolveValue('Email Tag', true)}</Text>
                            <CopyOverlay name="Email Tag" value={emailValues.resolveValue('Email Tag', true)} />
                        </Box>
                    </Box>
                </Flex>
            </Flex >
        );
}

function PreApprovalBadge({ className }: { className?: string }) {
    const [editorState] = useContext(EditorContext);
    const [emailStates] = useContext(SavedEmailsContext);

    const isPreApproved = isPreApprovedTemplate(editorState.email?.template, emailStates);

    if (!isPreApproved)
        return null;

    return (
        <ThemeIcon
            className={className}
            c="gray.2"
            bg='none'
            size={32}
        >
            <IconRosetteDiscountCheck size={36} strokeWidth={2} />
        </ThemeIcon>
    )
}
