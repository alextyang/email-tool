import Validator from "validatorjs";
import { Values, ValueSource } from "./valueCollection";

export function isValidHttpUrl(string: string) {
    const validator = new Validator({ url: string }, { url: 'url' });
    return validator.passes();
}

export type ValueEditAction = {
    name: string;
    value: unknown;
    source?: ValueSource;
};

export function hasResolvedValue(value: unknown) {
    if (value === undefined || value === null) {
        return false;
    }

    if (typeof value === "string") {
        return value.trim().length > 0;
    }

    return true;
}

export function getMissingRequiredValues(values: Values | undefined, requiredValues: string[]) {
    return requiredValues.filter((name) => !hasResolvedValue(values?.resolveValue(name, true)));
}

export function applyValueEdit(values: Values | undefined, action: ValueEditAction) {
    const nextValues = new Values(values?.initialValues);
    nextValues.setValue(action.name, {
        value: action.value,
        source: action.source ?? "user",
    });
    return nextValues;
}
