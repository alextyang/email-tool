import { parseTemplate } from "@/config/template-settings";
import { REQUIRED_VARIABLES } from "@/config/variable-settings";
import { getMissingRequiredValues } from "@/domain/values/validation";
import { Values } from "@/domain/values/valueCollection";
import { Variables } from "@/domain/variables/variableCollection";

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
    return getMissingRequiredValues(values, getTemplateRequiredKeys(variables));
}

export function templateHasAllRequiredValues(values: Values | undefined, variables: Variables) {
    return getTemplateMissingKeys(values, variables).length === 0;
}

export function renderApprovedTemplateHtml(templateHTML: string | undefined, values: Values | undefined) {
    const resolvedValues = values ?? new Values();
    const parsedTemplate = parseTemplate(templateHTML, resolvedValues) ?? "";
    return new Variables(parsedTemplate).resolveWith(resolvedValues);
}
