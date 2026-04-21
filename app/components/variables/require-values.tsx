import { EditorContext } from "@/domain/context";
import { useCallback, useContext, useEffect, useMemo, useState } from "react";

import { applyValueEdit, getMissingRequiredValues } from "@/domain/values/validation";
import { Button, Flex, Group, Modal, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { VariableInput } from "./variable-form";

export function RequireValues({ requiredValues, handleReturn }: { requiredValues: string[], handleReturn?: () => void }) {
    const [editorState, setEditorState] = useContext(EditorContext);
    const [missingValues, setMissingValues] = useState<string[]>([]);
    const [originalMissingValues, setOriginalMissingValues] = useState<string[]>([]);
    const [opened, { open, close }] = useDisclosure(false);

    const nextMissingValues = useMemo(() => {
        return getMissingRequiredValues(editorState.email?.values, requiredValues);
    }, [editorState.email?.values, requiredValues]);

    const handleBack = useCallback(() => {
        setEditorState((prev) => ({ ...prev, step: prev.step - 1 }));
        close();
    }, [close, setEditorState]);

    const handleClose = useCallback(() => {
        if (handleReturn) {
            handleReturn();
        } else {
            handleBack();
        }
        close();
    }, [close, handleBack, handleReturn]);

    const handleContinue = useCallback(() => {
        close();
        setOriginalMissingValues([]);
    }, [close]);

    useEffect(() => {
        if (nextMissingValues.length > 0) {
            open();
        }

        setMissingValues(nextMissingValues);
        if (originalMissingValues.length === 0) {
            setOriginalMissingValues(nextMissingValues);
        }
    }, [nextMissingValues, open, originalMissingValues.length]);

    const handleValueEdit = useCallback((name: string, value: unknown) => {
        setEditorState((prev) => ({
            ...prev,
            email: prev.email
                ? {
                    ...prev.email,
                    values: applyValueEdit(prev.email.values, { name, value, source: "user" }),
                }
                : prev.email,
        }));
    }, [setEditorState]);

    return (
        <Modal opened={opened} onClose={handleClose} centered withCloseButton={false}>
            <Flex gap={20} direction='column' align='start' justify='center' className="h-full" p={10}>
                <Title order={3} fw={600}>The following values are required <br></br> for this step:</Title>
                <ul>
                    {originalMissingValues.map((value) => (
                        <VariableInput
                            variableName={value}
                            value={editorState.email?.values?.resolveValue(value, true)}
                            index={0}
                            setValue={(nextValue) => handleValueEdit(value, nextValue)}
                            className=""
                            size="sm"
                            key={value + 'MissingForm'}
                        />
                    ))}
                </ul>
                <Group>
                    <Button color="gray" onClick={handleBack}>Return</Button>
                    <Button onClick={handleContinue} disabled={missingValues.length > 0}>Continue</Button>
                </Group>


            </Flex>
        </Modal>
    );
}
