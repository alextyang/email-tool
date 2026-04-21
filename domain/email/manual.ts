import { Values } from "@/domain/values/valueCollection";
import type { Form } from "@/domain/email/identifiers/parsePrograms";

export type ManualEmailValue = string | Date;
export type ManualEmailValues = Record<string, ManualEmailValue>;

export function getRetainedManualValues(values: ManualEmailValues, form: Form) {
    return Object.keys(values)
        .filter((key) => Object.keys(form).includes(key) || key === "Send Date" || key === "Audience")
        .reduce<ManualEmailValues>((acc, key) => {
            acc[key] = values[key];
            return acc;
        }, {});
}

export function createManualEmailValues(values: ManualEmailValues) {
    const emailValues = new Values();
    emailValues.addDict(values, "email");
    emailValues.setValue("Creation Type", { value: "manual", source: "email" });
    return emailValues;
}
