
export function copyToClipboard(text: string): Promise<void> {
    if (typeof window === "undefined" || typeof document === "undefined") {
        return Promise.resolve();
    }

    if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text);
    }

    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.opacity = "0";
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();

    try {
        document.execCommand("copy");
    } finally {
        document.body.removeChild(textArea);
    }

    return Promise.resolve();
}
