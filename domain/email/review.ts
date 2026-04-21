import { PRE_APPROVED_VALUES } from "@/config/email-settings/email-settings";
import { Values } from "@/domain/values/valueCollection";
import { Variables } from "@/domain/variables/variableCollection";

type ReviewEmailState = {
    referenceDocURL?: string;
    notionURL?: string;
    notionId?: string;
};

type ParsedReviewEmail = ReviewEmailState & {
    values?: {
        initialValues?: unknown[];
    };
};

export function mergeReviewEmailState<TPrevious extends ReviewEmailState, TNext extends ReviewEmailState>(
    previousEmail: TPrevious | undefined,
    nextEmail: TNext,
) {
    return {
        ...previousEmail,
        ...nextEmail,
        referenceDocURL: previousEmail?.referenceDocURL,
        notionURL: previousEmail?.notionURL,
        notionId: previousEmail?.notionId,
    };
}

export function hydrateReviewedEmail(
    emailJson: string | undefined,
    userValues: Values | null | undefined,
) {
    const parsedEmail = JSON.parse(emailJson ?? "{}") as ParsedReviewEmail;

    if (!parsedEmail?.values) {
        return undefined;
    }

    const nextValues = new Values(parsedEmail.values.initialValues as never[] | undefined);
    nextValues.setValue("Last Populated", { value: new Date(), source: "remote" });

    if (userValues) {
        userValues.initialValues.forEach((value) => {
            nextValues.addValue(value.name, { value: value.getCurrentValue(), source: "user" });
        });
    }

    return {
        ...parsedEmail,
        values: nextValues,
    };
}

export function shouldDisplayReviewValue(
    name: string,
    values: Values | undefined,
    showHidden: boolean,
    excludedNames: string[] = [],
) {
    if (name === "id") {
        return false;
    }

    if (!showHidden && (values?.isHidden(name) || PRE_APPROVED_VALUES.includes(name) || excludedNames.includes(name))) {
        return false;
    }

    return true;
}

export function getReviewVariableNames(
    variables: Variables,
    values: Values | undefined,
    showHidden: boolean,
    excludedNames: string[] = [],
) {
    return variables
        .getDisplayVariables(values)
        .map((variable) => variable.name.replaceAll("*", ""))
        .filter((name) => shouldDisplayReviewValue(name, values, showHidden, excludedNames));
}
