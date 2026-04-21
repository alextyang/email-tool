"use client";

import { useCallback, useContext, useEffect, useMemo, useState } from "react";

import { PlainTextEditor } from "@/app/components/template/html-preview";
import { VariableForm } from "@/app/components/variables/variable-form";
import { EditorContext } from "@/domain/context";
import { Values } from "@/domain/values/valueCollection";
import { Variables } from "@/domain/variables/variableCollection";
import { Flex } from "@mantine/core";

export function ContentHelper() {
    const [editorState] = useContext(EditorContext);
    const [variables, setVariables] = useState<Variables>(new Variables(''));
    const [displayRendered, setDisplayRendered] = useState(false);
    const initialValues = useMemo(
        () => new Values(editorState.email?.values?.initialValues ?? []),
        [editorState.email?.values],
    );
    const [values, setValues] = useState<Values>(initialValues);

    useEffect(() => {
        setValues(initialValues);
    }, [initialValues]);

    const handleVariableChange = useCallback((newVariables: Variables) => {
        setVariables(newVariables);
    }, []);

    const handleValueInput = useCallback((nextValues: Values) => {
        setDisplayRendered(true);
        setValues(nextValues);
    }, []);

    const handleEditorFocus = useCallback(() => {
        setDisplayRendered(false);
    }, []);

    return (
        <Flex dir="column" align="center" justify="center" className="w-full h-full" gap={20} style={{ position: 'relative' }}>
            <Flex align="center" justify="center" className="w-full h-full" gap={20} style={{ position: 'relative' }}>
                <PlainTextEditor variables={variables} values={values} setVariables={handleVariableChange} displayRendered={displayRendered} handleEditorFocus={handleEditorFocus} />
                <VariableForm variables={variables} values={values} setValue={handleValueInput} highlightMissing={false} />
            </Flex>

        </Flex>


    );
}
