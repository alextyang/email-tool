import moment from "moment-timezone";
import { fetchAirtableData } from "../integrations/airtable/airtableActions";
import { normalizeName } from "../variables/normalize";
import { Variable, Variables } from "../variables/variableCollection";
import type { TransformValue } from "../variables/transform-resolver";


const DEBUG = false;
const DEFAULT_VALUE_SOURCE: ValueSource = 'user';
export type ResolvedValue = string;

function resolveDateValue(value: TransformValue): TransformValue {
    if (value instanceof Date) {
        return value;
    }

    if (typeof value === "string") {
        const nativeDate = new Date(value);
        if (!Number.isNaN(nativeDate.valueOf()) && /(?:^\d{4}-\d{2}-\d{2}|GMT|T\d{2}:)/.test(value)) {
            return nativeDate;
        }

        const isoDate = moment(value, moment.ISO_8601, true);
        if (!isoDate.isValid()) {
            return value;
        }

        return isoDate.toDate();
    }

    if (!moment(value as moment.MomentInput).isValid()) return value;

    try {
        return moment(value as moment.MomentInput).toDate();
    }
    catch (e) {
        if (DEBUG) console.log("Couldn't cast " + value + ' to date', e);
        return value;
    }
}

function compareValueParts<T>(left: ValuePart<T | string>, right: ValuePart<T | string>): number {
    const leftSourceIndex = VALUE_SOURCE_ORDER.indexOf(left.source ?? DEFAULT_VALUE_SOURCE);
    const rightSourceIndex = VALUE_SOURCE_ORDER.indexOf(right.source ?? DEFAULT_VALUE_SOURCE);

    if (leftSourceIndex !== rightSourceIndex) {
        return leftSourceIndex - rightSourceIndex;
    }

    const leftPart = left.part ?? Number.MAX_SAFE_INTEGER;
    const rightPart = right.part ?? Number.MAX_SAFE_INTEGER;
    return leftPart - rightPart;
}

export class Values {
    initialValues: Value[] = [];

    private findValue(key: string): Value | undefined {
        return this.initialValues.find((v) => v.key === key);
    }

    addValue(name: string, value: ValuePart<unknown>) {
        const key = this._resolveKey(name);
        const loc = this.findValue(key);
        if (loc) loc.addValue(value as ValuePart);
        else this.initialValues.push(new Value(name, value as ValuePart));
    }

    setValue(name: string, value: ValuePart<unknown>) {
        const key = this._resolveKey(name);
        const loc = this.findValue(key);
        if (DEBUG) console.log('Setting value', key, value, loc ? 'for another time' : 'for the first time');
        if (loc) loc.setValue(value.value as ResolvedValue | undefined, value.source ?? DEFAULT_VALUE_SOURCE);
        else this.initialValues.push(new Value(name, value as ValuePart));
    }

    getValueObj(key: string): Value | undefined {
        key = this._resolveKey(key);
        return this.findValue(key);
    }

    getCurrentValue(key: string): ResolvedValue | undefined {
        key = this._resolveKey(key);
        return this.findValue(key)?.currentValue as ResolvedValue | undefined;
    }

    getAllValuesForTesting(key: string): (ResolvedValue | undefined)[][] | undefined {
        key = this._resolveKey(key);
        return this.findValue(key)?.getAllValues() as (ResolvedValue | undefined)[][] | undefined;
    }

    finalValue(key: string, showOnlyEditable: boolean = false): ResolvedValue | undefined {
        key = this._resolveKey(key);
        return this.findValue(key)?.resolveWith(this, showOnlyEditable) as ResolvedValue | undefined;
    }

    isFetching(key: string): boolean {
        key = this._resolveKey(key);
        const value = this.findValue(key);
        if (value === undefined) return false;
        return value.currentSource !== 'remote' && value.remoteType !== undefined;
    }

    resolveValue(key: Variable | string, ignoreRecursionRisk: boolean = false, showOnlyEditable: boolean = false): ResolvedValue | undefined {
        if (typeof key === 'string') {
            if (!ignoreRecursionRisk)
                console.warn('Resolving value for string, unsure of recursion', key);
            key = this._resolveKey(key);
            key = new Variable('{' + key + '}', 0, []);
        }
        let value = this.finalValue(key.key, showOnlyEditable);
        if (typeof value === 'string')
            value = new Variables(value, [key.key, ...key.parentKeys]).resolveWith(this);

        const transformedValue: TransformValue = key.type === 'Date'
            ? resolveDateValue(value)
            : value;

        return key.resolveTransforms(transformedValue, this) as ResolvedValue | undefined;
    }

    remoteType(key: string): FetchType | undefined {
        key = this._resolveKey(key);
        const type = this.findValue(key)?.remoteType
        return type as FetchType;
    }

    addDict(dict: Record<string, unknown>, source: string) {
        Object.keys(dict).forEach((key) => {
            const value = dict[key];
            if (value !== undefined) {
                this.addValue(key, {
                    value: value,
                    source: (source) as ValueSource,
                });
            }
        });
    }

    addArrayDict(dict: Record<string, unknown[]>, source: string) {
        Object.keys(dict).forEach((key) => {
            const values = dict[key];
            if (values !== undefined) {
                values.forEach((value) => {
                    this.addValue(key, {
                        value: value,
                        source: (source) as ValueSource,
                    });
                });
            }
        });
    }

    get keys(): string[] {
        return this.initialValues.map((v) => v.key);
    }

    get names(): string[] {
        return this.initialValues.map((v) => v.name);
    }

    asArray(source?: string): string[] {
        void source;
        return this.initialValues.map((v) => v.getCurrentValue()).filter((v) => v !== undefined) as string[];
    }

    _addArray(strings: string[], source?: string) {
        strings.forEach((s) => {
            this.addValue(s, {
                value: s,
                source: (source ?? 'user') as ValueSource,
            });
        });
    }

    async populateRemote() {
        await Promise.all(this.initialValues.map((v) => v.populateRemote(this)));
    }

    hasValueFor(key: string): boolean {
        key = this._resolveKey(key);
        return this.findValue(key)?.getCurrentValue() !== undefined;
    }

    hasValueOf(value: unknown): boolean {
        value = this._resolveKey(value);
        return this.initialValues.find((a) => a.initialValues.find((v) => normalizeName(v.value) === value)) !== undefined;
    }

    hasValueForOf(key: string, value: unknown): boolean {
        key = this._resolveKey(key);
        value = this._resolveKey(value);
        return this.findValue(key)?.initialValues.find((v) => normalizeName(v.value) === value) !== undefined;
    }

    isHidden(key: string): boolean {
        key = this._resolveKey(key);
        const value = this.findValue(key);
        if (value === undefined) return false;
        return value.initialValues.find((part) => part.hide)?.hide ?? false;
    }

    source(source: string): Values {
        const values = new Values();
        this.initialValues.forEach((v) => {
            const value = v.source(source);
            if (value.initialValues.length > 0) values.initialValues.push(value);
        });
        return values;
    }

    asDict(): Record<string, Value> {
        return this.initialValues.reduce((acc, v) => {
            if (v !== undefined) acc[v.key] = v;
            return acc;
        }, {} as Record<string, Value>) ?? {};
    }

    maxParts(): number {
        return this.initialValues.reduce((acc, v) => {
            const maxPart = v.initialValues.reduce((acc, part) => {
                if (part.part === undefined) return acc;
                return Math.max(acc, part.part);
            }, 0);
            return Math.max(acc, maxPart);
        }, 0);
    }

    _resolveKey(key: unknown) {
        const normalizedKey = normalizeName(key);
        return normalizeName(new Variables(normalizedKey, [normalizedKey]).resolveWith(this));
    }

    constructor(initalValues?: Value[]) {
        this.initialValues = initalValues?.map((v) => {
            return new Value(v.name, ...v.initialValues);
        }) ?? [];
    }
}

export type ValueSource = 'schedule' | 'email' | 'settings' | 'remote' | 'user';
export const VALUE_SOURCE_ORDER: ValueSource[] = ['schedule', 'email', 'settings', 'remote', 'user'];
export type ValuePart<T = ResolvedValue> = {
    value: T;
    part?: number;
    fetch?: FetchType;
    source?: ValueSource;
    message?: string;
    hide?: boolean;
}
export type FetchType = 'text' | 'airtable' | undefined;
export const EDITABLE_FETCH_TYPES = ['text'];

export class Value<T = ResolvedValue> {
    initialValues: ValuePart<T | string>[] = [];
    name: string;
    key: string;

    constructor(name: string, ...values: ValuePart<T>[]) {
        this.initialValues.push(...values);
        this.name = name;
        this.key = normalizeName(name);
    }

    addValue(value: ValuePart<T | string>) {
        this.initialValues.push(value);
        this.sortValues();
    }

    setValue(value: T | string | undefined, source: ValueSource) {
        if (value === undefined) {
            this.initialValues = this.initialValues.filter((part) => part.source !== source);
            this.sortValues();
        } else {
            this.initialValues = this.initialValues.filter((part) => part.source !== source);
            this.initialValues.push({
                value: value,
                source: source,
            });
            this.sortValues();
        }
    }

    partialValueSource(values?: ValuePart<T | string>[]): string | undefined {
        if (!values) values = this.initialValues;
        this.sortValues();
        const currentSource = values[values.length - 1].source;
        return values.length > 1 && values.find((part) => part.part === undefined && part.source === currentSource) === undefined ? currentSource : undefined;
    }

    get currentSource(): string {
        return this.partialValueSource() ?? this.initialValues[this.initialValues.length - 1].source ?? 'user';
    }

    source(...source: string[]): Value<T | string> {
        const values = this.initialValues.filter((part) => source.includes(part.source ?? ''));
        if (values.length === 0) return new Value(this.name);
        return new Value(this.name, ...values);
    }

    notSource(...source: string[]): Value<T | string> {
        const values = this.initialValues.filter((part) => !source.includes(part.source ?? ''));
        if (values.length === 0) return new Value(this.name);
        return new Value(this.name, ...values);
    }

    getCurrentValue(showOnlyEditable: boolean = false): T | string | undefined {
        if (this.initialValues.length === 0) return undefined;
        else if (this.initialValues.length === 1) return this.initialValues[0].value;

        if (this.currentSource === 'remote' && EDITABLE_FETCH_TYPES.includes(this.originalRemoteType as string) && showOnlyEditable)
            return this.source('user').getCurrentValue() ?? this.source('settings').getCurrentValue();

        if (!this.partialValueSource(this.initialValues))
            return this.initialValues[this.initialValues.length - 1].value;

        const currentSource = this.initialValues[this.initialValues.length - 1].source;
        const parts = this.initialValues.filter((v) => v.source === currentSource)
            .reduce((acc, part) => {
                if (part.part === undefined) return acc;
                while (acc.length <= part.part)
                    acc.push('');
                acc[part.part] = part.value as string;
                return acc;
            }, [] as string[]);
        return parts.join('');
    }

    getAllValues(): (T | string | undefined)[][] | undefined {
        if (this.initialValues.length === 0) return undefined;
        else if (this.initialValues.length === 1) return [[this.initialValues[0].value]];
        const searchedValues = structuredClone(this.initialValues);

        if (!this.partialValueSource(searchedValues))
            return [[searchedValues[searchedValues.length - 1].value]];

        const array = searchedValues.reduce((acc, part) => {
            if (part.part === undefined) {
                acc[0] = [part.value];
            } else {
                while (acc.length <= part.part) {
                    acc.push([]);
                }
                acc[part.part].push(part.value);
            }
            return acc;
        }, [] as (T | string | undefined)[][]);

        return array;
    }

    get currentValue(): ResolvedValue | undefined {
        return this.getCurrentValue() as ResolvedValue | undefined;
    }

    get remoteType(): FetchType {
        const source = this.partialValueSource();
        if (source === undefined)
            return this.initialValues[this.initialValues.length - 1].fetch;
        else
            return this.initialValues.find((part) => part.fetch)?.fetch;
    }

    get originalRemoteType(): FetchType {
        return this.initialValues.find((part) => part.fetch)?.fetch;
    }

    get isHidden(): boolean {
        return this.source(this.currentSource).initialValues.find((part) => part.hide)?.hide ?? false;
    }

    resolveWith(values: Values, showOnlyEditable: boolean = false): ResolvedValue | undefined {
        const resolvedValue = this.getCurrentValue(showOnlyEditable);
        if (typeof resolvedValue === 'string')
            return new Variables(resolvedValue, [this.key]).resolveWith(values) as ResolvedValue | undefined;
        return resolvedValue as ResolvedValue | undefined;
    }

    async populateRemote(values: Values) {
        try {
            const resolvedValue = this.notSource('remote').resolveWith(values);
            let promise = undefined;

            if (this.shouldFetchRemote(resolvedValue))
                promise = await this._fetchRemoteValue(resolvedValue);
            if (promise)
                this.setValue(promise, 'remote');
            else if (this.shouldFetchRemote(resolvedValue))
                this.setValue('', 'remote');
        } catch (e) {
            console.warn('Error fetching remote value', e);
            this.setValue('', 'remote');
        }

    }

    private shouldFetchRemote(resolvedValue: unknown): resolvedValue is string {
        return Boolean(
            this.originalRemoteType
            && typeof resolvedValue === 'string'
            && this.currentSource !== 'remote'
            && typeof this.currentValue === 'string'
            && this.currentValue.length > 0
        );
    }

    sortValues() {
        this.initialValues = this.initialValues.sort(compareValueParts);
    }

    toString() {
        return this.initialValues.map((part) => part.value).join(', ');
    }

    toArray() {
        return this.initialValues.map((part) => part.value);
    }



    async _fetchRemoteValue(url: string) {
        const fetchDef = [...this.initialValues].reverse().find((part) => part.fetch);

        if (DEBUG) console.log('[VALUE][' + this.key.toUpperCase() + '] Populating remote value from ' + this.remoteType + ' at ' + url);

        if (fetchDef && fetchDef.fetch === 'airtable') {
            if (DEBUG) console.log('[Airtable] Fetching setting', this.name, 'with url', url);
            const response = await fetchAirtableData(url);
            if (DEBUG) console.log('[Airtable] Fetched data', this.name, response);
            if (response && response.records && response.records.length > 0) {
                const fieldName = Object.keys(response.records[0].fields)[0];
                return response.records[0].fields[fieldName] as ResolvedValue;
            }
        } else if (fetchDef && fetchDef.fetch === 'text') {
            if (DEBUG) console.log('[Text] Fetching setting', this.name, 'with url', url);
            const response = await fetch(url);
            if (response.ok) {
                if (DEBUG) console.log('[Text] Fetched data', this.name, response);
                const text = await response.text();
                if (DEBUG) console.log('[Text] Fetched data', this.name, text);
                return text;
            } else {
                throw new Error('Failed to fetch text: ' + url);
            }
        }
        return undefined;
    }

}
