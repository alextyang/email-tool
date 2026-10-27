import { Values } from "@/domain/values/valueCollection";
import { createProgramForm, type Form } from "@/domain/email/identifiers/parsePrograms";
import { Email } from "@/domain/schema";

export type ManualEmailValue = string | Date;
export type ManualEmailValues = Record<string, ManualEmailValue>;

export function getRetainedManualValues(values: ManualEmailValues, form: Form) {
    const retained = Object.keys(values)
        .filter((key) => key in form || key === "Send Date" || (key === "Audience" && "Send To" in form && Boolean(values["Send To"])))
        .reduce<ManualEmailValues>((acc, key) => {
            acc[key] = values[key];
            return acc;
        }, {});
    if (form["Send To"]) {
        const selected = String(values.Audience || values["Send To"] || "").split(",").map(value => value.trim()).filter(value => form["Send To"].options.includes(value));
        if (selected.length) {
            retained.Audience = selected.join(", ");
            retained["Send To"] = selected.includes(String(retained["Send To"])) ? retained["Send To"] : selected[0];
        } else { delete retained.Audience; delete retained["Send To"]; }
    }
    return retained;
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

export function createVariationEmail(base: Email, variable: string, value: string, name: string, scheduled?: Email, pending?: Email) {
    if (pending) {
        if (pending.name !== name || pending.values?.getCurrentValue("Is Variation") !== "Is Variation" || pending.values.resolveValue(variable, true) !== value) throw new Error("An existing draft has this identity but a different target. Inspect it before creating another variation.");
        return new Email(undefined, pending);
    }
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
