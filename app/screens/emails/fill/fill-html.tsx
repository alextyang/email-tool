"use client";

import { TemplateEditor, TemplateView } from "@/app/components/template/html-preview";
import { VariableForm } from "@/app/components/variables/variable-form";
import { EditorContext } from "@/domain/context";
import { parseTemplate } from "@/config/template-settings";
import {
    renderApprovedTemplateHtml,
    getTemplateMissingKeys,
    templateHasAllRequiredValues,
} from "@/domain/email/templates/fill";
import { Values } from "@/domain/values/valueCollection";
import { Variables } from "@/domain/variables/variableCollection";
import { Anchor, Box, Button, Flex, Image, ScrollArea, Text } from "@mantine/core";
import { useCallback, useContext, useEffect, useMemo, useState } from "react";

export function TemplateFill() {
    const [editorState, setEditorState] = useContext(EditorContext);
    const [editorMode, setEditorMode] = useState<'variables' | 'code'>('variables');
    const [variables, setVariables] = useState<Variables>(new Variables(''));
    const [showHidden, setShowHidden] = useState(false);
    const [showMobile, setShowMobile] = useState(false);
    const [highlightMissing, setHighlightMissing] = useState(false);
    const values = editorState.email?.values;
    const templateHTML = editorState.email?.templateHTML ?? "";
    const stripoLink = values?.resolveValue('Stripo Link', true);

    const handleValueInput = useCallback((nextValues: Values) => {
        setEditorState((prev) => ({
            ...prev,
            email: prev.email ? { ...prev.email, values: nextValues } : prev.email,
        }));
    }, [setEditorState]);

    const handleBack = useCallback(() => {
        setEditorState((prev) => ({ ...prev, step: 1, email: { ...prev.email } }));
    }, [setEditorState]);

    const hasRequiredVariables = useMemo(() => {
        return Boolean(templateHTML.trim()) && templateHasAllRequiredValues(values, new Variables(parseTemplate(templateHTML, values ?? new Values()) ?? ""));
    }, [values, templateHTML]);

    const approvedHtml = useMemo(() => {
        return renderApprovedTemplateHtml(templateHTML, values);
    }, [templateHTML, values]);

    const handleSubmit = useCallback(() => {
        if (!hasRequiredVariables) {
            return setHighlightMissing(true);
        }
        setEditorState((prev) => ({ ...prev, step: 3, email: { ...prev.email, HTML: approvedHtml } }));
    }, [approvedHtml, hasRequiredVariables, setEditorState]);

    const switchEditorMode = useCallback(() => {
        setEditorMode((prev) => prev === 'variables' ? 'code' : 'variables');
    }, []);

    useEffect(() => {
        if (highlightMissing && hasRequiredVariables)
            setHighlightMissing(false);
    }, [hasRequiredVariables, highlightMissing]);

    return (
        <Flex justify="center" className={" h-[calc(100vh)] p-20 " + (editorMode === 'code' ? "flex-col 2xl:flex-row" : 'flex-row')} gap={20}>
            <Flex direction='column' className={"h-full w-full " + (editorMode === 'code' ? " max-h-[36rem] max-w-none 2xl:max-w-[36rem] 2xl:max-h-full" : '')} gap={20}>
                {
                    editorMode === 'code' ?
                        <Flex direction='row' className="w-full" align="center" justify="end" gap={20}>
                            {
                                stripoLink ?
                                    <Anchor href={stripoLink} target="_blank" rel="noopener noreferrer">
                                        <Button variant="light" color="green" className=" min-h-10 max-w-48 ml-auto" leftSection={<Flex justify='center' align='center' w={20} pl={4}><Image src='./interface/stripo.png' alt="Stripo" w={36} h={36}></Image></Flex>}>Edit in Stripo</Button>
                                    </Anchor>
                                    : null
                            }
                            <Button variant="filled" color="blue" className=" min-h-10 max-w-48" onClick={switchEditorMode}>Return to Variables</Button>
                        </Flex>
                        : null
                }
                <TemplateView setVariables={setVariables} className={" w-full h-full !min-w-[28rem] " + (showMobile ? ' max-w-[24rem] mx-auto ' : '')} showToggle />
            </Flex>
            {
                editorMode === 'variables' ?
                    <Flex direction='column' className=" h-full py-6 pr-2 w-1/2 relative " gap={20}>
                        <Flex className="w-full" align="center" justify="space-between" gap={10}>
                            <Button variant="light" color="gray" miw='6rem' onClick={handleBack}>Back</Button>
                            <Button variant="light" color="green" w='100%' onClick={switchEditorMode}>Edit HTML</Button>
                        </Flex>
                        <Box className="absolute" top={70} right={10} >
                            <Text c='gray.5' fz='10' onClick={() => setShowHidden((prev) => !prev)} className=" !cursor-pointer !z-20 ">{showHidden ? 'Hide Internal Values' : 'Show Hidden Values'}</Text>
                        </Box>
                        <ScrollArea className=" overflow-y-scroll pb-4 pt-2  ">
                            <VariableForm variables={variables} values={values} setValue={handleValueInput} showHidden={showHidden} highlightMissing={highlightMissing} />
                        </ScrollArea>
                        <Flex className="w-full" align="center" justify="start" gap={10}>
                            <Button variant="light" color="yellow" onClick={() => setShowMobile(prev => !prev)}>{showMobile ? 'Hide Mobile' : 'Show Mobile'}</Button>
                            <Button color={highlightMissing ? 'red.8' : 'blue'} variant="filled" onClick={handleSubmit} className=" ml-auto">Approve Email</Button>
                        </Flex>
                        {highlightMissing ? <Text c="red" size="sm" role="alert">Complete or correct required values before approval: {getTemplateMissingKeys(values, variables).join(", ") || "template"}.</Text> : null}
                    </Flex>

                    : null
            }
            {
                editorMode === 'code' ?
                    <TemplateEditor />

                    : null
            }
        </Flex >
    );
}
