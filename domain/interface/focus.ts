const INPUT_ID_PREFIX = "input";
const FOCUS_RETRY_DELAY_MS = 50;

function getActiveInputIndex(document: Document): number | undefined {
    const activeId = document.activeElement?.id;
    if (!activeId?.startsWith(INPUT_ID_PREFIX)) return undefined;

    const index = Number.parseInt(activeId.slice(INPUT_ID_PREFIX.length), 10);
    return Number.isNaN(index) ? undefined : index;
}

function focusByOffset(document: Document, offset: number) {
    const currentIndex = getActiveInputIndex(document);
    if (currentIndex === undefined) return;

    const nextId = `${INPUT_ID_PREFIX}${currentIndex + offset}`;
    const focusTarget = () => document.getElementById(nextId)?.focus();

    focusTarget();
    setTimeout(focusTarget, FOCUS_RETRY_DELAY_MS);
}

export function focusOnNext(document: Document) {
    focusByOffset(document, 1);
}

export function focusOnPrev(document: Document) {
    focusByOffset(document, -1);
}
