import { Values } from "../values/valueCollection";
import { Variable, Variables } from "./variableCollection";

const DEBUG = false;

export type QuillDeltaOp = {
    retain?: number;
    delete?: number;
    insert?: string;
};

function resolveVariableStringValue(variable: Variable, values: Values): string | undefined {
    let value = values.finalValue(variable.key);
    if (typeof value === 'string' && value.includes('{')) {
        if (DEBUG) console.log('Found internal variable in', value);
        value = new Variables(value, [variable.key])._fillVariables(value, values);
        if (DEBUG) console.log('Filled internal variables to', value);
    }

    const transformedValue = variable.resolveTransforms(value, values);
    return typeof transformedValue === 'string' ? transformedValue : undefined;
}

function getNestedVariableCount(variableText: string): number {
    return variableText.split('{').length - 2;
}

export function fillQuillVariables(variables: Variables, values: Values): QuillDeltaOp[] {
    let totalOffset = 0, lastVariableEndIndex = 0, skipCount = 0;
    const workingOps = [] as QuillDeltaOp[];

    if (DEBUG) console.log('Filling variables', variables, ' with ', values);
    variables.sortVariables().forEach(variable => {
        if (skipCount > 0) {
            if (DEBUG) console.log('Skipping', variable.writtenAs);
            skipCount--;
            return;
        }

        const startIndex = variable.index + totalOffset;
        const endIndex = variable.index + variable.writtenAs.length + 1 + totalOffset;
        const foundVariable = variable.writtenAs;
        const value = resolveVariableStringValue(variable, values);
        if (DEBUG) console.log('Found variable', foundVariable, 'with value', value);

        if (typeof value === 'string') {
            skipCount = getNestedVariableCount(foundVariable);
            if (DEBUG) console.log('Retaining:', startIndex - lastVariableEndIndex, ' deleting:', foundVariable.length, ' inserting:', value);
            workingOps.push({ retain: startIndex - lastVariableEndIndex });
            workingOps.push({ delete: foundVariable.length });
            workingOps.push({ insert: value });

            totalOffset += value.length - foundVariable.length;
            lastVariableEndIndex = endIndex + value.length - foundVariable.length + 1;
            if (DEBUG) console.log('length difference between ' + foundVariable + ' and ' + value + ' is ', value.length - foundVariable.length);
            if (DEBUG) console.log('End of ' + foundVariable + ' is ' + (endIndex + totalOffset + 1));
        }
    });
    return workingOps;
}
