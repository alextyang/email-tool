import { parseTemplate } from "@/config/template-settings";
import { EditorContext } from "@/domain/context";
import { Values } from "@/domain/values/valueCollection";
import { Variables } from "@/domain/variables/variableCollection";
import { Anchor, Flex, Loader, Text, Textarea } from "@mantine/core";
import { Editor } from "@monaco-editor/react";
import { IconFileUnknown } from "@tabler/icons-react";
import React, { useContext, useEffect, useMemo, useRef, useState } from "react";

const RENDER_DELAY = 1000;

const hasUsableTemplate = (templateHTML?: string) => Boolean(templateHTML && templateHTML.length >= 100);

export function TemplateView({ setVariables, className, showToggle }: { setVariables: (v: Variables) => void, className?: string, showToggle: boolean }) {
    const [editorState, setEditorState] = useContext(EditorContext);
    const [filledTemplate, setFilledTemplate] = useState("");
    const [isRendering, setIsRendering] = useState(false);
    const values = useMemo(() => editorState.email?.values ?? new Values(), [editorState.email?.values]);
    const [showOriginal, setShowOriginal] = useState(false);
    const activeTemplate = editorState.email?.template ?? "";
    const currentlyRenderedEmail = useRef<string>(activeTemplate);
    const waitingTimeout = useRef<NodeJS.Timeout | null>(null);

    const noTemplateFound = useMemo(() => {
        return !hasUsableTemplate(editorState.email?.templateHTML);
    }, [editorState.email?.templateHTML]);

    useEffect(() => {
        let cancelled = false;
        const requestedEmail = editorState.email;
        const fetchTemplate = async () => {
            const nextValues = new Values(values.initialValues);
            const templateObject = nextValues.getValueObj("template");
            if (!templateObject) {
                return;
            }
            const templateValue = templateObject.source('user', 'settings');
            if (!templateValue) {
                return;
            }

            try {
                await templateValue.populateRemote(values);
                if (cancelled) return;
                setEditorState((prev) => prev.email !== requestedEmail ? prev : ({
                    ...prev,
                    email: {
                        ...prev.email,
                        templateHTML: templateValue.source("remote").currentValue,
                        template: templateObject.source("user", "settings").currentValue,
                    },
                }));
            } catch {
                if (cancelled) return;
                setEditorState((prev) => prev.email !== requestedEmail ? prev : ({
                    ...prev,
                    email: {
                        ...prev.email,
                        templateHTML: "",
                        template: templateObject.source("user", "settings").currentValue,
                    },
                }));
            }
        };

        const selectedTemplate = values.getValueObj("template")?.source("user", "settings").currentValue;
        if (values.getCurrentValue("template")
            && selectedTemplate !== activeTemplate
        ) {
            setFilledTemplate("");
            fetchTemplate();
        }
        return () => { cancelled = true; };
    }, [activeTemplate, setEditorState, values, editorState.email]);

    useEffect(() => {
        if (waitingTimeout.current) {
            clearTimeout(waitingTimeout.current);
        }

        setIsRendering(true);
        waitingTimeout.current = setTimeout(() => {
            waitingTimeout.current = null;

            const templateHTML = parseTemplate(editorState.email?.templateHTML, values);
            if (!templateHTML) {
                setIsRendering(false);
                return;
            }
            if (templateHTML.includes("data-mantine-color-scheme")) {
                setEditorState((prev) => ({
                    ...prev,
                    email: { ...prev.email, templateHTML: "", template: "" },
                }));
                setIsRendering(false);
                return;
            }

            const variables = new Variables(templateHTML);
            setVariables(variables);
            const filled = variables.resolveWith(values);
            currentlyRenderedEmail.current = activeTemplate;

            if (filled !== filledTemplate) {
                setFilledTemplate(filled);
            }
            setIsRendering(false);
        }, RENDER_DELAY);

        return () => {
            if (waitingTimeout.current) {
                clearTimeout(waitingTimeout.current);
                waitingTimeout.current = null;
            }
            setIsRendering(false);
        };
    }, [activeTemplate, editorState.email?.templateHTML, filledTemplate, setEditorState, setVariables, values]);

    const previewHtml = currentlyRenderedEmail.current !== activeTemplate
        ? ""
        : showOriginal
            ? editorState.email?.templateHTML
            : filledTemplate;
    const showLoadingOverlay = isRendering || noTemplateFound || currentlyRenderedEmail.current !== activeTemplate;

    return (
        <div className={className + ' relative'} >
            <Flex
                className={"absolute top-0 left-0 right-0 bottom-0 z-10 backdrop-blur-sm transition-opacity delay-100 overflow-hidden pointer-events-none " + (showLoadingOverlay ? 'opacity-100' : 'opacity-0') + (noTemplateFound ? ' bg-gray-50 ' : '')}
                align={"center"}
                justify="center"
                gap={30}
                direction='column'
            >
                {
                    noTemplateFound ?
                        <>
                            <IconFileUnknown
                                size={200}
                                color="gray"
                                className="opacity-50"
                                stroke={2}
                            />
                            <Text className="opacity-80 scale-[280%]" size="xl" fw={900} c='gray'>Couldn&apos;t find</Text>
                            <Text className="opacity-80 scale-[280%]" size="xl" fw={900} c='gray'>Template</Text>
                        </>
                        : <Loader size="xl" color="blue" variant="lines" className="" />
                }
            </Flex>
            <iframe
                className="w-full h-full"
                style={{
                    border: "1px solid #e5e7eb",
                    borderRadius: "0.5rem",
                }}
                srcDoc={previewHtml} >
            </iframe>
            {showToggle ? <Anchor c='dimmed' size="xs" className=" absolute right-4 top-3 hover:underline cursor-pointer opacity-60" onClick={() => setShowOriginal((prev) => !prev)}>{showOriginal ? 'Show filled' : 'Show original'}</Anchor> : null}
        </div>
    )
}

export function TemplateEditor({ className }: { className?: string }) {
    const [editorState, setEditorState] = useContext(EditorContext);

    const handleChange = (value: string | undefined) => {
        setEditorState((prev) => ({ ...prev, email: { ...prev.email, templateHTML: value } }));
    }


    if (!hasUsableTemplate(editorState.email?.templateHTML))
        return (
            <div className="flex items-center justify-center h-full border-[1px] border-gray-200 rounded-lg">
                <Loader></Loader>
            </div>
        )

    return (
        <Editor height="100%" width='100%'
            defaultLanguage="html"
            defaultValue={editorState.email?.templateHTML ?? ""}
            onChange={handleChange}
            className={"rounded-lg overflow-hidden absolute top-0 bottom-0 right-0 left-0 " + className}
            wrapperProps={{
                className: "relative",
                style: {
                    flex: 1,
                    height: undefined
                }
            }}
            theme="vs-dark"
            options={{
                wordWrap: "on",
            }} />
    )
}



export function PlainTextEditor({ variables, values, setVariables, displayRendered, handleEditorFocus }: { variables: Variables, values?: Values, setVariables: (variables: Variables) => void, displayRendered: boolean, handleEditorFocus: () => void }) {
    const [content, setContent] = useState<string>('');

    const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setContent(e.target.value);
        setVariables(new Variables(e.target.value));
    };

    const filledContent = useMemo(() => {
        if (!values) return content;
        return variables.resolveWith(values);
    }, [content, variables, values]);

    return (
        <div style={{ height: 820, width: 520, position: 'relative' }} onClick={handleEditorFocus}>
            <Textarea onChange={handleInput} style={{
                fontFamily: 'var(--ant-font-family)',
                borderRadius: ' 0 0 6px 6px',
                transition: 'all 0.2s',
                // display: displayRaw ? 'block' : 'none'
                height: 750, width: 520, overflowY: 'scroll'
            }} />
            <div className="renderView" style={{
                position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: displayRendered ? '1' : '0', pointerEvents: displayRendered ? 'unset' : 'none', transition: 'all 0.2s'
            }}>
                <Textarea
                    value={filledContent}
                    onChange={() => { }}
                    style={{
                        fontFamily: 'var(--ant-font-family)',
                        borderRadius: ' 0 0 6px 6px',
                        transition: 'all 0.2s',
                        zIndex: 10,
                        backgroundColor: 'white',
                    }} />
            </div>
        </div>
    );
};
