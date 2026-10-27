import { parseTemplate } from "@/config/template-settings";
import { REQUIRED_VARIABLES } from "@/config/variable-settings";
import { hasResolvedValue, isValidHttpUrl } from "@/domain/values/validation";
import { Values } from "@/domain/values/valueCollection";
import { Variable, Variables } from "@/domain/variables/variableCollection";

export function getTemplateRequiredKeys(variables: Variables) {
    return Array.from(
        new Set(
            variables.variables
                .filter((variable) => variable.writtenAs.includes("*"))
                .map((variable) => variable.key)
                .concat(REQUIRED_VARIABLES),
        ),
    );
}

export function getTemplateMissingKeys(values: Values | undefined, variables: Variables) {
    const valid = (variable: Variable, parents: string[] = []): boolean => {
        if (!values) return false;
        const resolved = variable.resolveDependencies(values);
        if (parents.includes(resolved.key)) return false;
        const value = values.resolveValue(variable);
        if (!hasResolvedValue(value)) return false;
        if (/(?:link|url|href|anchor)$/i.test(resolved.key) && !isValidHttpUrl(String(value).trim())) return false;
        if (resolved.type === "Date" && Number.isNaN(new Date(value ?? "").valueOf())) return false;
        const raw = values.getCurrentValue(resolved.key);
        return typeof raw !== "string" || new Variables(raw).variables.every(child => valid(child, [...parents, resolved.key]));
    };
    return getTemplateRequiredKeys(variables).filter(key => {
        const variable = variables.variables.find(variable => variable.key === key) ?? new Variable(`{${key}}`, 0);
        return !valid(variable);
    });
}

export function templateHasAllRequiredValues(values: Values | undefined, variables: Variables) {
    return getTemplateMissingKeys(values, variables).length === 0;
}

export function renderApprovedTemplateHtml(templateHTML: string | undefined, values: Values | undefined) {
    const resolvedValues = values ?? new Values();
    const parsedTemplate = parseTemplate(templateHTML, resolvedValues) ?? "";
    return new Variables(parsedTemplate).resolveWith(resolvedValues);
}
