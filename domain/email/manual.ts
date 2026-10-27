import { Values } from "@/domain/values/valueCollection";
import { createProgramForm, type Form } from "@/domain/email/identifiers/parsePrograms";
import { Email } from "@/domain/schema";

export type ManualEmailValue = string | Date;
export type ManualEmailValues = Record<string, ManualEmailValue>;

export function getRetainedManualValues(values: ManualEmailValues, form: Form) {
    return Object.keys(values)
        .filter((key) => key in form || key === "Send Date" || (key === "Audience" && "Send To" in form && Boolean(values["Send To"])))
        .reduce<ManualEmailValues>((acc, key) => {
            acc[key] = values[key];
            return acc;
        }, {});
}

export function updateManualEmailValues(values: ManualEmailValues, key: string, value: ManualEmailValue) {
    const next = { ...values, [key]: value };
    if (key === "Send To") {
        next.Audience = value;
        next[key] = String(value).split(",")[0].trim();
    }
    return getRetainedManualValues(next, createProgramForm(next));
}

export function createManualEmailValues(values: ManualEmailValues) {
    const emailValues = new Values();
    emailValues.addDict(values, "email");
    emailValues.setValue("Creation Type", { value: "manual", source: "email" });
    return emailValues;
}

export function createVariationEmail(base: Email, variable: string, value: string, name: string, scheduled?: Email) {
    const values = new Values(base.values?.source("email").initialValues);
    values.setValue(variable, { value, source: "email" });
    const email = scheduled ? new Email(scheduled.values, scheduled) : new Email(values);
    email.name = name;
    email.uuid = crypto.randomUUID();
    email.values?.setValue("Is Variation", { value: "Is Variation", source: "user" });
    base.values?.source("user").initialValues.filter(part => ![variable, "Audience", "Email ID"].includes(part.name)).forEach(part => email.values?.addValue(part.name, { value: part.getCurrentValue(), source: "user" }));
    email.values?.setValue(variable, { value, source: "user" });
    email.values?.setValue("Email ID", { value: name, source: "user" });
    if (variable === "Send To") email.values?.setValue("Audience", { value, source: "user" });
    email.referenceDocURL = base.referenceDocURL;
    email.notionURL = base.notionURL;
    email.notionId = base.notionId;
    return email;
}
