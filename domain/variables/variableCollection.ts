import { PRE_APPROVED_VALUES } from "../../config/email-settings/email-settings";
import { VARIABLE_OVERRIDES, VARIABLE_TYPES, VariableType } from "../../config/variable-settings";
import { Values } from "../values/valueCollection";
import { resolveTransforms, type TransformValue } from "./transform-resolver";
import { normalizeName } from "./normalize";

const DEBUG = false;

export function applyVariableOverrides(writtenAs: string): string {
    const replaceAll = (str: string, strReplace: string, strWith: string) => {
        const esc = strReplace.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        const reg = new RegExp(esc, 'ig');
        return str.replace(reg, strWith);
    };

    Object.keys(VARIABLE_OVERRIDES).forEach((override) => {
        writtenAs = replaceAll(writtenAs, ' ' + override, ' ' + VARIABLE_OVERRIDES[override]);
        writtenAs = replaceAll(writtenAs, override + ' ', VARIABLE_OVERRIDES[override] + ' ');
    });

    return writtenAs;
}

export function updateStyleTagDepth(text: string, index: number, styleTagDepth: number): number {
    if (text.substring(index, index + 6) === '<style') return styleTagDepth + 1;
    if (text.substring(index, index + 7) === '</style') return styleTagDepth - 1;
    return styleTagDepth;
}

export function findVariableStartIndex(text: string, endIndex: number): number {
    let startIndex = endIndex - 1;
    let tempInternalVariableCount = 0;

    while ((text[startIndex] !== '{' || tempInternalVariableCount > 0) && startIndex >= 0) {
        if (text[startIndex] === '}')
            tempInternalVariableCount++;
        else if (text[startIndex] === '{' && tempInternalVariableCount > 0)
            tempInternalVariableCount--;
        startIndex--;
    }

    return startIndex;
}

export function getVariableTransforms(writtenNoBraces: string): string[] {
    const lastInternalEndIndex = writtenNoBraces.lastIndexOf('}');

    let transformArea;
    if (lastInternalEndIndex === -1) transformArea = writtenNoBraces;
    else transformArea = writtenNoBraces.substring(lastInternalEndIndex + 1);

    const tokens = transformArea.match(/\(([^)]+)\)/g);
    return tokens?.map(token => token.substring(1, token.length - 1)) ?? [];
}

export function getVariableName(writtenNoBraces: string): string {
    const lastInternalEndIndex = writtenNoBraces.lastIndexOf('}');

    let nameArea;
    if (lastInternalEndIndex === -1) {
        const firstTransformIndex = writtenNoBraces.indexOf('(');
        if (firstTransformIndex === -1) nameArea = writtenNoBraces;
        else nameArea = writtenNoBraces.substring(0, firstTransformIndex);
    }
    else {
        const transformArea = writtenNoBraces.substring(lastInternalEndIndex + 1);
        const firstTransformIndex = transformArea.indexOf('(');
        if (firstTransformIndex === -1) nameArea = writtenNoBraces;
        else nameArea = writtenNoBraces.substring(0, firstTransformIndex + lastInternalEndIndex + 1);
    }

    return nameArea.trim().replaceAll('*', '');
}

export class Variables {
    variables: Variable[] = [];
    parentKeys: string[] = [];
    source: string;

    constructor(text: string, parentKeys: string[] = []) {
        if (DEBUG) console.log('Parsing variable collection for', text);
        this.parentKeys = parentKeys;
        this._parseVariables(text, this.parentKeys);
        this.source = text;
    }

    addVariable(writtenAs: string, at: number) {
        const variable = new Variable(writtenAs, at, this.parentKeys);
        this.variables.push(variable);
        this.sortVariables();
    }

    resolveWith(values: Values): string {
        return this._fillVariables(this.source, values);
    }

    sortVariables() {
        return this.variables.sort((a, b) => a.index - b.index);
    }

    getUniqueVariables(variables: Variable[] = this.variables): Variable[] {
        const uniqueVariables: Variable[] = [];
        variables.forEach(variable => {
            if (uniqueVariables.find(v => v.key === variable.key) === undefined) {
                uniqueVariables.push(variable);
            }
        }
        );
        return uniqueVariables;
    }

    getDisplayVariables(values?: Values, prepend?: Variable[], append?: Variable[]): Variable[] {
        let sum = [
            ...(prepend ? prepend : []),
            ...this.variables.map(variable => {
                if (values === undefined) return variable;
                return variable.resolveDependencies(values);
            }),
            ...(values ? this.getValueVariables(values).map(variable => variable.resolveDependencies(values)) : []),
            ...(values ? this.getIterableVariables(values).map(variable => variable.resolveDependencies(values)) : []),
            ...(append ? append : [])
        ]
        sum = sum.filter(variable => PRE_APPROVED_VALUES.includes(variable.name) === false);
        return this.getUniqueVariables(sum);
    }

    getValueVariables(values: Values): Variable[] {
        return new Variables(values.asArray().join(','), this.parentKeys).variables;
    }

    getIterableVariables(values: Values): Variable[] {
        const iterables = this.variables.filter(v => v.writtenAs.includes('Iterate x'));
        const iteratedValues = iterables.map(v => {
            const iterable = new Variable(v.writtenAs, 0, this.parentKeys);
            const resolvedIterable = iterable.resolveDependencies(values);
            const resolvedValue = resolvedIterable.resolveTransforms(values.getCurrentValue(v.key), new Values([]));
            if (DEBUG) {
                console.log('Found iterable', v.writtenAs);
                console.log('With value', values.getCurrentValue(v.key));
                console.log('Resolving to object', iterable);
                console.log('Resolving to key', resolvedIterable);
                console.log('Resolving to', resolvedValue);
            }
            return resolvedValue;
        })
        return new Variables(iteratedValues.join(','), this.parentKeys).variables;
    }

    _fillVariables(text: string, values: Values): string {
        // console.warn('Filling variables inside of', this.parentKeys.join(', '));
        if (DEBUG) console.log('- Using', values);
        if (DEBUG) console.log('- Variable Stack', this.parentKeys);

        this._parseVariables(text, this.parentKeys, (variable, startIndex, endIndex) => {
            if (DEBUG) console.log('Filling variable', variable.writtenAs, 'at', startIndex, endIndex);

            if (this.parentKeys.find(v => v === variable.key) !== undefined) {
                if (DEBUG) console.warn('Circular reference detected for', variable);
                return text;
            }

            const value = values.resolveValue(variable);
            if (DEBUG) console.log('Found variable', variable.writtenAs, 'with value[' + variable.key + ']' + value);

            if ((typeof value === 'string' && value.length > 0) || (typeof value !== 'string' && value !== undefined)) {
                const stringValue = String(value);
                text = text.slice(0, startIndex) + stringValue + text.slice(endIndex + 1);
                if (DEBUG) console.log('Replaced', variable.writtenAs, 'with', stringValue, 'offset', stringValue.length - variable.writtenAs.length);
                return text;
            }

            if (DEBUG) console.log('Replaced', variable.writtenAs, 'with', value, 'offset', text.length - (text.slice(0, startIndex) + text.slice(endIndex + 1)).length);
            text = text.slice(0, startIndex) + text.slice(endIndex + 1); // if the variable is not found, remove it
            return text;
        });

        return text;
    }

    _parseVariables(text: string, used: string[], callback?: (variable: Variable, startIndex: number, endIndex: number) => string) {
        let index = 0, isInStyleTag = 0;
        while (index < text.length) {
            isInStyleTag = updateStyleTagDepth(text, index, isInStyleTag);

            if (isInStyleTag !== 0 || text[index] !== '}') { index++; continue; }

            const startIndex = findVariableStartIndex(text, index);
            if (startIndex < 0) {
                console.error('Un-opened closing bracket at', index);
                index++;
                break;
            }

            const writtenAs = text.substring(startIndex, index + 1);
            const variable = new Variable(writtenAs, startIndex, [...this.parentKeys, ...used]);
            let newText = text;

            if (used.find(v => v === variable.key) !== undefined) {
                if (DEBUG) console.warn('Circular reference detected for', variable);
                return text;
            }

            if (!callback)
                this.variables.push(variable);
            else
                newText = callback(variable, startIndex, index);

            index += (newText.length - text.length) + 1;
            text = newText;
        }
        if (DEBUG) console.log('Parsed variables', this.variables);
    }
}

export class Variable {
    writtenAs: string;
    index: number;
    parentKeys: string[] = [];

    constructor(writtenAs: string, at: number, parentKeys: string[] = []) {
        this.parentKeys = parentKeys;
        this.writtenAs = writtenAs;
        this.index = at;

        this.replaceOverrides();
    }

    replaceOverrides() {
        this.writtenAs = applyVariableOverrides(this.writtenAs);
    }

    get writtenNoBraces(): string {
        return this.writtenAs.substring(1, this.writtenAs.length - 1).trim();
    }

    get transforms(): string[] {
        return getVariableTransforms(this.writtenNoBraces);
    }

    get name(): string {
        return getVariableName(this.writtenNoBraces);
    }

    get key() {
        return normalizeName(this.name).replaceAll('*', '');
    }

    get type() {
        let result = 'String';
        Object.keys(VARIABLE_TYPES).forEach(type => {
            if ((VARIABLE_TYPES[type as VariableType].keywords as string[]).find(keyword => this.key.includes(keyword)) !== undefined) {
                result = type;
            }
        });
        return result;
    }

    get hasParent() {
        return this.writtenNoBraces.includes('{');
    }

    get parents(): Variables {
        return new Variables(this.writtenNoBraces, [this.key, ...this.parentKeys]);
    }

    resolveDependencies(values: Values): Variable {
        return new Variable('{' + new Variables(this.writtenNoBraces, [this.key, ...this.parentKeys]).resolveWith(values) + '}', this.index, [this.key, ...this.parentKeys]);
    }

    resolveTransforms(value: TransformValue, context: Values): TransformValue {
        return resolveTransforms(this.transforms, value, context);
    }

}
