import { Values } from "@/domain/values/valueCollection";
import { Variables } from "@/domain/variables/variableCollection";
import { GetContentDocResult } from "./googleActions";

type GoogleDocReplaceRequest = {
    replaceAllText: {
        containsText: {
            text: string;
            matchCase: true;
        };
        replaceText: string;
    };
};

export function createVariableEdits(content: GetContentDocResult, values: Values) {
    const requests: GoogleDocReplaceRequest[] = [];

    const walkAndCollect = (obj: unknown) => {
        if (!obj || typeof obj !== "object") return;
        const record = obj as Record<string, unknown>;

        const textRun = record.textRun as { content?: string } | undefined;
        if (textRun?.content && typeof textRun.content === 'string') {
            const variables = textRun.content.match(/\{[^\}]+\}/g) || [];
            for (const variable of variables) {
                const originalText = variable;
                const resolvedText = new Variables(originalText).resolveWith(values);

                if (resolvedText !== originalText) {
                    requests.push({
                        replaceAllText: {
                            containsText: {
                                text: originalText,
                                matchCase: true,
                            },
                            replaceText: resolvedText,
                        },
                    });
                }

            }
        }

        for (const key in record) {
            if (typeof record[key] === 'object' && record[key] !== null) {
                walkAndCollect(record[key]);
            }
        }
    };

    walkAndCollect(content);

    return requests;

}
