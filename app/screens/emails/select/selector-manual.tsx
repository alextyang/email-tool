import { VariableInput } from "@/app/components/variables/variable-form";
import { MULTI_SELECT_MANUAL_EMAIL_PARAMS } from "@/config/email-selector";
import { EditorContext } from "@/domain/context";
import { createManualEmailValues, updateManualEmailValues, ManualEmailValues } from "@/domain/email/manual";
import { createProgramForm, Form } from "@/domain/email/identifiers/parsePrograms";
import { focusOnNext, focusOnPrev } from "@/domain/interface/focus";
import { Email } from "@/domain/schema";
import { normalizeName } from "@/domain/variables/normalize";
import { Button, Combobox, Flex, MultiSelect, Text, TextInput, useCombobox } from "@mantine/core";
import { useContext, useEffect, useMemo, useState } from "react";

export function EmailCreator() {
    const [, setEditorState] = useContext(EditorContext);
    const [values, setValues] = useState<ManualEmailValues>({
        'Send Date': new Date(),
        'Audience': '',
    });
    const [error, setError] = useState("");


    const formSchema = useMemo(() => {
        return createProgramForm(values);
    }, [values]);

    const handleValueChange = (key: string, value: string | Date) => {
        setValues(previous => updateManualEmailValues(previous, key, value));
        setError("");
    }

    const handleSubmit = async () => {
        const missing = Object.keys(formSchema).filter(key => !String(values[key] ?? formSchema[key].default ?? "").trim() && formSchema[key].options.length);
        if (missing.length || !values["Send Date"] || Number.isNaN(new Date(values["Send Date"]).valueOf())) {
            setError(`Choose ${missing.join(", ") || "a valid send date"} before creating this email.`);
            return;
        }
        const email = new Email(createManualEmailValues(values));
        email.uuid = crypto.randomUUID();
        setEditorState({ step: 1, email });
    }

    const handleReset = () => {
        setValues({});
    }

    return (
        <Flex align="start" justify="center" direction='column' className="" gap={20}>
            <VariableInput value={values['Send Date']} variableName={'Send Date'} setValue={(value) => handleValueChange('Send Date', value as string | Date)} index={0} />
            <FormBuilder form={formSchema} values={values} handleValueChange={handleValueChange} />
            {error ? <Text c="red" size="sm" role="alert">{error}</Text> : null}
            <Flex align="center" justify="center" gap={10}>
                <Button variant="light" color="gray" onClick={handleReset}>Reset</Button>
                <Button variant="filled" onClick={handleSubmit}>Create</Button>
            </Flex>
        </Flex>
    )
}

function FormBuilder({ form, values, handleValueChange }: { form: Form, values: ManualEmailValues, handleValueChange: (key: string, value: string | Date) => void }) {

    return (
        <>
            {Object.keys(form).map((key, index) => {
                if (MULTI_SELECT_MANUAL_EMAIL_PARAMS.includes(key))
                    return (
                        <MultiSelect
                            key={key}
                            label={key}
                            value={String(values.Audience ?? "").split(",").map(value => value.trim()).filter(Boolean)}
                            data={form[key].options}
                            onChange={(value) => {
                                handleValueChange(key, value.join(', '));
                            }}
                            searchable
                            clearable
                            placeholder={`Select ${key}`}
                            maxDropdownHeight={300}
                            style={{ width: '100%' }}
                        />
                    )
                return (
                    <QuickAutocomplete
                        key={key}
                        value={String(values[key] ?? form[key].default ?? '')}
                        label={key}
                        data={form[key].options}
                        index={index}
                        onChange={(value) => {
                            handleValueChange(key, value);
                        }}
                    />
                )
            })}
        </>
    )
}

function QuickAutocomplete({ value, label, data, onChange, index }: { value: string, label: string, data: string[], onChange: (value: string) => void, index?: number }) {
    const combobox = useCombobox({
        onDropdownClose: () => combobox.resetSelectedOption(),
    });

    const setValue = onChange;
    const [lostFocus, setLostFocus] = useState(false);

    const filteredOptions = data.filter((item) => item.toLowerCase().includes(value.toLowerCase()));
    const options = filteredOptions.map((item) => (
        <Combobox.Option value={item} key={item}>
            {item}
        </Combobox.Option>
    ));

    const firstOption = filteredOptions[0];

    useEffect(() => {
        if (!firstOption) return;
        combobox.selectFirstOption();

        if (value.length > 0 && normalizeName(firstOption) === normalizeName(value) && !lostFocus) {
            onChange(firstOption);
            setLostFocus(true);
            combobox.closeDropdown();
            focusOnNext(document);
        }
    }, [combobox, firstOption, lostFocus, onChange, value]);

    return (
        <Combobox
            onOptionSubmit={(optionValue) => {
                setValue(optionValue);
                combobox.closeDropdown();
                focusOnNext(document);
            }}
            store={combobox}
            withinPortal={false}
        >
            <Combobox.Target>
                <TextInput
                    label={label}
                    placeholder={label}
                    name={label + '-search'}
                    id={'input' + index}
                    value={value}
                    onChange={(event) => {
                        setValue(event.currentTarget.value);
                    }}
                    onClick={() => combobox.openDropdown()}
                    onFocus={() => combobox.openDropdown()}
                    onBlur={() => {
                        combobox.closeDropdown()
                        setLostFocus(true);
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Backspace' && lostFocus && value !== '') {
                            setValue('');
                        } else if (event.key === 'Backspace' && value === '') {
                            focusOnPrev(document);
                            event.preventDefault();
                        }
                        else if (event.key === 'Enter') {

                        }
                        else {
                            combobox.openDropdown();
                            setLostFocus(false);
                        }
                    }}
                />
            </Combobox.Target>

            <Combobox.Dropdown>
                <Combobox.Options>
                    {options.length === 0 ? <Combobox.Empty>Press Enter to use Other Value</Combobox.Empty> : options}
                </Combobox.Options>
            </Combobox.Dropdown>
        </Combobox>
    )
}
