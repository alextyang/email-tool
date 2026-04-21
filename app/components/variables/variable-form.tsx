import { PRE_APPROVED_VALUES } from "@/config/email-settings/email-settings";
import { REQUIRED_VARIABLES } from "@/config/variable-settings";
import { fuzzyParseDateToIsoString } from "@/domain/date/dates";
import { applyValueEdit, hasResolvedValue, isValidHttpUrl } from "@/domain/values/validation";
import { Values } from "@/domain/values/valueCollection";
import { Variable, Variables } from "@/domain/variables/variableCollection";
import { Flex, HoverCard, Loader, MantineSize, Textarea, ThemeIcon } from "@mantine/core";
import { DateInput, TimeInput } from "@mantine/dates";
import { IconCalendarEventFilled, IconExternalLink, IconExternalLinkOff, IconRefresh } from "@tabler/icons-react";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import moment from "moment-timezone";
import { ReactNode, useCallback, useMemo, useState, type ClipboardEvent } from "react";

const prependVariables = [
    new Variable("{Send Date}", 0),
    new Variable("{Subject}", 0),
    new Variable("{Preview}", 0),
    new Variable("{Send Type}", 0),
];
const appendVariables = [new Variable("{Global Styles}", 0)];

type VariableInputValue = unknown;
type VariableSetter = (value: VariableInputValue) => void;
type LinkState = "empty" | "link" | "broken";
type CommonFieldProps = {
    disabled: boolean | undefined;
    variant: string | undefined;
    className: string | undefined;
    size: MantineSize | undefined;
    classNames: {
        input: string | undefined;
    };
    name: string;
    label: string | undefined;
    placeholder: string;
    withAsterisk: boolean;
    error: string | undefined;
};
type VariableInputProps = {
    variable?: Variable;
    value: VariableInputValue;
    setValue: VariableSetter;
    index: number;
    variant?: string;
    variableName?: string;
    className?: string;
    size?: MantineSize;
    disabled?: boolean;
    highlightMissing?: boolean;
};
type VariableFormProps = {
    variables: Variables;
    values?: Values;
    setValue: (values: Values) => void;
    showHidden?: boolean;
    highlightMissing: boolean;
};

const isRelativeLink = (value: unknown) => typeof value === "string" && value.startsWith("./");
const isLinkValue = (value: unknown) =>
    typeof value === "string" && value.length > 5 && (isValidHttpUrl(value.trim()) || isRelativeLink(value));
const isDateInputValue = (value: unknown): value is string | number | Date =>
    typeof value === "string" || typeof value === "number" || value instanceof Date;

function resolveFieldProps(
    variable: Variable,
    {
        variant,
        className,
        size,
        disabled,
        highlightMissing,
        value,
    }: Pick<VariableInputProps, "variant" | "className" | "size" | "disabled" | "highlightMissing" | "value">,
): CommonFieldProps {
    const isRequired = variable.writtenAs.includes("*") || REQUIRED_VARIABLES.includes(variable.key);
    const isMissing = isRequired && highlightMissing && !hasResolvedValue(value);

    return {
        disabled: variable.hasParent || disabled,
        variant,
        className,
        size,
        classNames: {
            input: size === "xl" ? "!text-3xl" : undefined,
        },
        name: "noAutofillSearch",
        label: variant === "unstyled" ? undefined : variable.name.replaceAll("*", ""),
        placeholder: "No " + variable.name,
        withAsterisk: isRequired,
        error: isMissing ? variable.name + " is required." : undefined,
    };
}

function openValueLink(value: string) {
    window.open(value, "_blank");
}

function LinkValueInput({
    index,
    value,
    setValue,
    minRows,
    maxRows,
    sharedProps,
    action,
}: {
    index: number;
    value: string;
    setValue: (value: string) => void;
    minRows: number;
    maxRows?: number;
    sharedProps: CommonFieldProps;
    action: ReactNode;
}) {
    return (
        <Textarea
            key={"vi" + index}
            onChange={(event) => setValue(event.target.value)}
            value={value}
            rightSection={action || undefined}
            autosize
            minRows={minRows}
            maxRows={maxRows}
            {...sharedProps}
            className="relative"
            classNames={{ input: "!text-[#228BE6]" }}
        />
    );
}

function TextValueInput({
    index,
    value,
    setValue,
    sharedProps,
    minRows,
    maxRows,
}: {
    index: number;
    value: VariableInputValue;
    setValue: VariableSetter;
    sharedProps: CommonFieldProps;
    minRows: number;
    maxRows?: number;
}) {
    return (
        <Textarea
            key={"vi" + index}
            value={typeof value === "string" ? value : value?.toString() ?? ""}
            onChange={(event) => setValue(event.target.value)}
            autosize
            minRows={minRows}
            maxRows={maxRows}
            {...sharedProps}
        />
    );
}

function DateValueInput({
    index,
    value,
    setValue,
    sharedProps,
    variant,
}: {
    index: number;
    value: VariableInputValue;
    setValue: VariableSetter;
    sharedProps: CommonFieldProps;
    variant?: string;
}) {
    const resolvedDateValue = isDateInputValue(value) ? value : undefined;
    const parsedMoment = resolvedDateValue ? moment(resolvedDateValue) : undefined;
    const date = parsedMoment?.isValid() ? parsedMoment.toDate() : undefined;
    const time = parsedMoment?.isValid() ? parsedMoment.format("HH:mm") : "08:00";

    const handleDatePaste = useCallback((event: ClipboardEvent<HTMLInputElement>) => {
        event.preventDefault();
        const text = event.clipboardData.getData("text/plain");
        const parsedDate = fuzzyParseDateToIsoString(text);
        if (parsedDate) {
            setValue(parsedDate);
        } else {
            console.warn("Invalid date pasted:", text);
        }
    }, [setValue]);

    return (
        <Flex direction="row" align="end" key={"vi" + index} gap={variant === "unstyled" ? 0 : 2}>
            {variant === "unstyled" ? (
                <IconCalendarEventFilled size={18} opacity={0.8} className=" relative bottom-[0.55rem] mr-1.5" strokeWidth={1.5} />
            ) : null}
            <DateInput
                key={"vi" + index + "date"}
                valueFormat="dddd, MMMM D, YYYY"
                value={date}
                onChange={(nextDate) => setValue(nextDate)}
                {...sharedProps}
                styles={{ input: { minWidth: "1px" } }}
                onPasteCapture={handleDatePaste}
            />
            <TimeInput
                value={time}
                onChange={(event) => {
                    const [hours, minutes] = event.target.value.split(":");
                    const nextDateValue: string | number | Date | Dayjs | null | undefined = resolvedDateValue ?? date;
                    const newDate = dayjs(nextDateValue)
                        .hour(parseInt(hours, 10))
                        .minute(parseInt(minutes, 10))
                        .toDate();
                    setValue(newDate);
                }}
                {...sharedProps}
                label=""
                key={"vi" + index + "time"}
                mb={variant === "unstyled" ? -0.25 : 0}
                onPasteCapture={handleDatePaste}
            />
        </Flex>
    );
}

function TemplateValueInput({
    index,
    value,
    setValue,
    sharedProps,
    variant,
    linkState,
}: {
    index: number;
    value: string;
    setValue: VariableSetter;
    sharedProps: CommonFieldProps;
    variant?: string;
    linkState: LinkState;
}) {
    const [isRefreshing, setIsRefreshing] = useState(false);

    if (isRefreshing) {
        return <Loader color="black" type="dots" opacity={0.1} />;
    }

    return (
        <LinkValueInput
            index={index}
            value={value}
            setValue={(nextValue) => setValue(nextValue)}
            minRows={2}
            maxRows={variant === "unstyled" ? undefined : 10}
            sharedProps={sharedProps}
            action={
                linkState === "empty" ? null : linkState === "link" ? (
                    <ThemeIcon color="blue" pb={1} variant="light" className=" !absolute top-1.5 right-1 rounded-full" style={{ background: "none" }}>
                        <IconRefresh
                            size={26}
                            opacity={1}
                            className=" cursor-pointer  hover:stroke-blue-500 rounded-sm transition-all hover:bg-blue-100 pb-0.5 "
                            strokeWidth={1.75}
                            onMouseUp={() => {
                                setIsRefreshing(true);
                                setValue("");
                                setTimeout(() => {
                                    setValue(value);
                                    setIsRefreshing(false);
                                }, 400);
                            }}
                        />
                    </ThemeIcon>
                ) : (
                    <IconExternalLinkOff
                        size={20}
                        opacity={1}
                        strokeWidth={1.5}
                        className="transition-all cursor-pointer "
                        onMouseUp={() => openValueLink(value)}
                    />
                )
            }
        />
    );
}

function ExternalLinkValueInput({
    index,
    value,
    setValue,
    sharedProps,
    variant,
    variable,
    linkState,
}: {
    index: number;
    value: string;
    setValue: VariableSetter;
    sharedProps: CommonFieldProps;
    variant?: string;
    variable: Variable;
    linkState: LinkState;
}) {
    return (
        <LinkValueInput
            index={index}
            value={value}
            setValue={(nextValue) => setValue(nextValue)}
            minRows={2}
            maxRows={variant === "unstyled" ? undefined : 10}
            sharedProps={sharedProps}
            action={
                linkState === "empty" ? null : linkState === "link" ? (
                    <HoverCard disabled={value.includes("leaders") || variable.name.includes("Banner")}>
                        <HoverCard.Target>
                            <ThemeIcon color="blue" pb={1} variant="light" className=" !absolute top-1.5 right-1 rounded-full" style={{ background: "none" }}>
                                <IconExternalLink
                                    size={26}
                                    opacity={1}
                                    className=" cursor-pointer  hover:stroke-blue-500 rounded-sm transition-all hover:bg-blue-100 pb-0.5 "
                                    strokeWidth={1.75}
                                    onMouseUp={() => openValueLink(value)}
                                />
                            </ThemeIcon>
                        </HoverCard.Target>
                        <HoverCard.Dropdown className="!w-[250px] !h-[375px] !p-0 overflow-hidden">
                            <div className=" scale-[0.25] origin-top-left">
                                <div className="w-[1000px] h-[1500px] relative">
                                    <iframe src={value} className="absolute top-0 left-0 h-full w-full"></iframe>
                                </div>
                            </div>
                        </HoverCard.Dropdown>
                    </HoverCard>
                ) : (
                    <IconExternalLinkOff
                        size={20}
                        opacity={1}
                        strokeWidth={1.5}
                        className="transition-all cursor-pointer "
                        onMouseUp={() => openValueLink(value)}
                    />
                )
            }
        />
    );
}

export function VariableForm({ variables, values, setValue, showHidden, highlightMissing }: VariableFormProps) {
    const formVariables = useMemo(
        () => variables.getDisplayVariables(values, prependVariables, showHidden ? appendVariables : []),
        [showHidden, values, variables],
    );

    const handleVariableChange = useCallback((name: string, value: VariableInputValue) => {
        setValue(applyValueEdit(values, { name, value, source: "user" }));
    }, [setValue, values]);

    return (
        <Flex direction="column" align="stretch" justify="center" className="h-full" gap={20} key="form">
            {formVariables.map((variable, index) => {
                if (!showHidden && (values?.isHidden(variable.key) || PRE_APPROVED_VALUES.includes(variable.key))) {
                    return null;
                }

                return (
                    <VariableInput
                        key={"ve" + index}
                        index={index}
                        variable={variable}
                        value={
                            variable.type === "String"
                                ? values?.getCurrentValue(variable.key)
                                : values?.resolveValue(variable.key, true, true)
                        }
                        setValue={(nextValue) => handleVariableChange(variable.key, nextValue)}
                        highlightMissing={highlightMissing}
                    />
                );
            })}
        </Flex>
    );
}

export function VariableInput({
    variable,
    value,
    setValue,
    index,
    variant,
    variableName,
    className,
    size,
    disabled,
    highlightMissing,
}: VariableInputProps) {
    const resolvedVariable = useMemo(
        () => variable ?? new Variable("{" + variableName + "}", 0),
        [variable, variableName],
    );
    const sharedProps = useMemo(
        () => resolveFieldProps(resolvedVariable, { variant, className, size, disabled, highlightMissing, value }),
        [className, disabled, highlightMissing, resolvedVariable, size, value, variant],
    );
    const linkState = useMemo<LinkState>(() => {
        if (typeof value !== "string" || value.trim().length === 0) {
            return "empty";
        }

        return isLinkValue(value) ? "link" : "broken";
    }, [value]);
    const stringValue = typeof value === "string" ? value : "";

    if (resolvedVariable.type === "Date") {
        return (
            <DateValueInput
                index={index}
                value={value}
                setValue={setValue}
                sharedProps={sharedProps}
                variant={variant}
            />
        );
    }

    if (resolvedVariable.key === "template") {
        return (
            <TemplateValueInput
                index={index}
                value={stringValue}
                setValue={setValue}
                sharedProps={sharedProps}
                variant={variant}
                linkState={linkState}
            />
        );
    }

    if (
        resolvedVariable.type === "Link" ||
        resolvedVariable.type === "Banner" ||
        resolvedVariable.type === "Image" ||
        isLinkValue(value)
    ) {
        return (
            <ExternalLinkValueInput
                index={index}
                value={stringValue}
                setValue={setValue}
                sharedProps={sharedProps}
                variant={variant}
                variable={resolvedVariable}
                linkState={linkState}
            />
        );
    }

    return (
        <TextValueInput
            index={index}
            value={value}
            setValue={setValue}
            sharedProps={sharedProps}
            minRows={resolvedVariable.type === "Body" ? 2 : 1}
            maxRows={variant === "unstyled" ? undefined : 10}
        />
    );
}
