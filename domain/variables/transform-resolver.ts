import moment from "moment-timezone";
import converter from "number-to-words";
import { shortenIdentifier } from "../email/identifiers/parsePrograms";
import { Values } from "../values/valueCollection";
import { Variables } from "./variableCollection";

export type TransformValue = string | number | boolean | Date | moment.Moment | null | undefined;
type TransformMatcher = (transform: string) => boolean;
type DateTransformValue = Date | moment.Moment;

type TransformRenderers = {
    renderMarkdown?: (value: string, context: Values) => string;
};

const EASTERN_TIMEZONE = "America/New_York";
const DAY_BEFORE_SUFFIX = " Before";
const DAY_AFTER_SUFFIX = " After";

class TransformQueue {
    private transforms: string[];

    constructor(transforms: string[]) {
        this.transforms = [...transforms];
    }

    find(matcher: TransformMatcher): string | undefined {
        return this.transforms.find(matcher);
    }

    take(matcher: TransformMatcher): string | undefined {
        const transform = this.find(matcher);
        this.transforms = this.transforms.filter((candidate) => candidate !== transform);
        return transform;
    }

    get remaining(): string[] {
        return this.transforms;
    }
}

export function resolveTransforms(
    transforms: string[],
    value: TransformValue,
    context: Values,
    renderers: TransformRenderers = {},
): TransformValue {
    const remainingTransforms = new TransformQueue(transforms);

    if (isDateLike(value)) {
        value = resolveDateTransforms(value, remainingTransforms);
    }

    if (typeof value === "string") {
        value = resolveStringTransforms(value, remainingTransforms, context, renderers);
    }

    if (remainingTransforms.remaining.length > 0) {
        console.warn("Unrecognized transforms: ", remainingTransforms.remaining);
    }

    return value;
}

function resolveDateTransforms(value: Date | moment.Moment, remainingTransforms: TransformQueue): TransformValue {
    let resolvedValue: DateTransformValue = moment(value).tz(EASTERN_TIMEZONE, true);

    const timezoneTransform = remainingTransforms.take(
        (transform) => moment.tz.names().includes(transform) || transform === "GMT",
    );
    if (timezoneTransform) {
        resolvedValue = moment(resolvedValue).tz(timezoneTransform);
    }

    resolvedValue = applySignedDateAdjustment(resolvedValue, remainingTransforms.take(matchesSignedDayDelta), "days");
    resolvedValue = applySignedDateAdjustment(resolvedValue, remainingTransforms.take(matchesSignedHourDelta), "hours");
    resolvedValue = applySignedDateAdjustment(resolvedValue, remainingTransforms.take(matchesSignedMonthDelta), "months");
    resolvedValue = applyWeekdayBoundary(resolvedValue, remainingTransforms.take((transform) => transform.endsWith(DAY_BEFORE_SUFFIX)), "before");
    resolvedValue = applyWeekdayBoundary(resolvedValue, remainingTransforms.take((transform) => transform.endsWith(DAY_AFTER_SUFFIX)), "after");
    resolvedValue = applyTimeOverride(resolvedValue, remainingTransforms.take((transform) => /^\d{1,2}:\d{2}(am|pm)$/.test(transform)));

    const asapTransform = remainingTransforms.find((transform) => transform === "ASAP");
    if (asapTransform && moment(resolvedValue).isBefore(moment())) {
        resolvedValue = moment().toDate();
    }

    const formatTransform = remainingTransforms.take(
        (transform) =>
            transform.includes("YY")
            || transform.includes("MM")
            || transform.includes("DD")
            || transform.includes("hh")
            || transform.includes("mm")
            || transform.includes("ss")
            || transform.includes("dd")
            || transform === "z",
    );
    if (formatTransform) {
        return moment(resolvedValue).format(formatTransform.replaceAll("Do", "D"));
    }

    return resolvedValue;
}

function resolveStringTransforms(
    initialValue: string,
    remainingTransforms: TransformQueue,
    context: Values,
    renderers: TransformRenderers,
): string {
    let value = initialValue;

    let separator = "";
    const separateTransform = remainingTransforms.take((transform) => transform.startsWith("Separate: "));
    if (separateTransform) {
        separator = separateTransform.substring(9);
        value = value.split(separator).map((part) => part.trim()).join(separator);
    }

    const iterateTransform = remainingTransforms.take((transform) => transform.includes("Iterate x"));
    if (iterateTransform) {
        const number = parseInt(iterateTransform.substring(iterateTransform.indexOf("x") + 1));
        const repeatedText = Array.from({ length: number }, (_, index) =>
            value
                .replaceAll("#1", "#" + (index + 1).toString())
                .replaceAll("|[", "{|{")
                .replaceAll("]|", "}|}")
                .replaceAll("[", "{")
                .replaceAll("]", "}")
                .replaceAll("{|{", "[")
                .replaceAll("}|}", "]"),
        ).join(separator);
        value = context.initialValues.length > 0 ? new Variables(repeatedText).resolveWith(context) : repeatedText;
    }

    const addToNumberTransform = remainingTransforms.take(
        (transform) => transform.includes("+") && !Number.isNaN(parseInt(transform.substring(1))),
    );
    if (addToNumberTransform) {
        value = applyNumericReplacement(value, parseInt(addToNumberTransform.substring(1)), "add");
    }

    const subtractFromNumberTransform = remainingTransforms.take(
        (transform) => transform.includes("-") && !Number.isNaN(parseInt(transform.substring(1))),
    );
    if (subtractFromNumberTransform) {
        value = applyNumericReplacement(value, parseInt(subtractFromNumberTransform.substring(1)), "subtract");
    }

    const asapTransform = remainingTransforms.take((transform) => transform === "ASAP");
    if (asapTransform) {
        const time = moment().format("h:mmA");
        if (value.includes(time)) {
            value = value.replaceAll(time, "ASAP");
        }
    }

    if (remainingTransforms.take((transform) => transform.includes(":00"))) {
        value = value.replace(/:00/g, "");
    }

    if (remainingTransforms.take((transform) => transform.includes("Next Cohort"))) {
        value = applyNextCohortTransform(value);
    }

    if (remainingTransforms.take((transform) => transform.includes("Shorthand"))) {
        value = shortenIdentifier(value);
    }

    if (remainingTransforms.take((transform) => transform.includes("First Word"))) {
        value = value.split(" ")[0];
    }

    if (remainingTransforms.take((transform) => transform === "#")) {
        value = value.replace(/[^0-9]/g, "");
    }

    if (remainingTransforms.take((transform) => transform === "/")) {
        value = value.split(",").map((part) => part.trim()).join("/");

        const slashShortenTransform = remainingTransforms.take((transform) => transform.includes("Letters"));
        if (slashShortenTransform) {
            const maxLetters = parseInt(slashShortenTransform.replace(" Letters", ""));
            value = value.split("/").map((part) => part.substring(0, maxLetters)).join("/");
        }
    }

    if (remainingTransforms.take((transform) => transform === ", " || transform === ",")) {
        value = value.replaceAll("/", ", ");
    }

    if (remainingTransforms.take((transform) => transform.includes("Caps"))) {
        value = value.toUpperCase();
    }

    if (remainingTransforms.take((transform) => transform.includes("Title Case"))) {
        value = value.split(" ").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
    }

    const shortenTransform = remainingTransforms.take((transform) => transform.includes(" Letters"));
    if (shortenTransform) {
        value = value.substring(0, parseInt(shortenTransform.replace(" Letters", "")));
    }

    if (remainingTransforms.take((transform) => transform.includes("Tag"))) {
        value = value.replaceAll("  ", " ").replaceAll(" ", "-");
    }

    if (remainingTransforms.take((transform) => transform.includes("Number to Adverb"))) {
        const number = parseInt(value);
        if (!Number.isNaN(number)) {
            value = number === 1 ? "once" : number === 2 ? "twice" : numberToName(number);
        } else {
            console.warn("Value is not a number for Number to Adverb transform:", value);
        }
    }

    if (remainingTransforms.take((transform) => transform.includes("Number to Word"))) {
        const number = parseInt(value);
        if (!Number.isNaN(number)) {
            value = numberToName(number);
        } else {
            console.warn("Value is not a number for Number to Word transform:", value);
        }
    }

    if (remainingTransforms.take((transform) => transform.includes("1st Person"))) {
        value = value
            .replaceAll("Jared Spool", "me")
            .replaceAll("Jared", "me")
            .replaceAll(" he ", " I ")
            .replaceAll(" explores ", " explore ")
            .replaceAll(" his ", " my ");
    }

    const prefixTransform = remainingTransforms.take((transform) => transform.startsWith("pre:"));
    if (prefixTransform && value) {
        const prefix = prefixTransform.substring(4);
        value = value.trim() !== "" ? prefix + " " + value : "";
    }

    if (remainingTransforms.take((transform) => transform.includes("Last Paragraph"))) {
        const paragraphs = value.trim().split("\n");
        value = paragraphs[paragraphs.length - 1];
    }

    if (remainingTransforms.take((transform) => transform.includes("MD to HTML"))) {
        value = renderers.renderMarkdown ? renderers.renderMarkdown(value, context) : value;
    }

    return value;
}

function isDateLike(value: TransformValue): value is Date | moment.Moment {
    return value instanceof Date || moment.isMoment(value);
}

function applySignedDateAdjustment(
    value: DateTransformValue,
    transform: string | undefined,
    unit: moment.unitOfTime.DurationConstructor,
): DateTransformValue {
    if (!transform) {
        return value;
    }

    return moment(value).add(parseInt(transform.substring(0, transform.length - 1)), unit).toDate();
}

function applyWeekdayBoundary(value: DateTransformValue, transform: string | undefined, direction: "before" | "after"): DateTransformValue {
    if (!transform) {
        return value;
    }

    const suffix = direction === "before" ? DAY_BEFORE_SUFFIX : DAY_AFTER_SUFFIX;
    const targetWeekday = transform.substring(0, transform.length - suffix.length);
    const nextValue = moment(value);

    while (nextValue.format("dddd") !== targetWeekday) {
        if (direction === "before") {
            nextValue.subtract(1, "days");
        } else {
            nextValue.add(1, "days");
        }
    }

    return nextValue.isValid() ? nextValue.toDate() : value;
}

function applyTimeOverride(value: DateTransformValue, transform: string | undefined): DateTransformValue {
    if (!transform) {
        return value;
    }

    const time = moment(transform, "hh:mmA");
    const nextValue = moment(moment(value).set("hour", time.hour()).set("minute", time.minute()));
    return nextValue.isValid() ? nextValue.toDate() : value;
}

function matchesSignedDayDelta(transform: string): boolean {
    return isSignedDateTransform(transform, "d");
}

function matchesSignedHourDelta(transform: string): boolean {
    return isSignedDateTransform(transform, "h");
}

function matchesSignedMonthDelta(transform: string): boolean {
    return isSignedDateTransform(transform, "M");
}

function isSignedDateTransform(transform: string, unit: string): boolean {
    return (transform.substring(0, 1) === "+" || transform.substring(0, 1) === "-")
        && transform.substring(transform.length - 1) === unit;
}

function applyNumericReplacement(value: string, delta: number, operation: "add" | "subtract"): string {
    const number = parseInt(value.split(" ")[value.split(" ").length - 1]);
    if (Number.isNaN(number)) {
        return value;
    }

    const nextNumber = operation === "add" ? number + delta : number - delta;
    return value.replaceAll(number.toString(), nextNumber.toString());
}

function applyNextCohortTransform(value: string): string {
    const cohortRegex = /Cohort (\d+)/;
    const cohortMatch = value.match(cohortRegex);
    if (cohortMatch) {
        const cohortNumber = parseInt(cohortMatch[1]) + 1;
        return value.replace(cohortRegex, `Cohort ${cohortNumber}`);
    }

    const dateRegex = /(\w+ \d{4})/;
    const dateMatch = value.match(dateRegex);
    if (!dateMatch) {
        return value;
    }

    const date = moment(dateMatch[0]);
    date.add(1, "month");
    return value.replace(dateRegex, date.format("MMMM YYYY"));
}

function numberToName(i: number): string {
    return converter.toWords(i);
}
