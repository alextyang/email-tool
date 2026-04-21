export function openPopup(url: string) {
    if (!url || typeof window === "undefined") return null;

    const screenWidth = window.screen.availWidth;
    const screenHeight = window.screen.availHeight;
    const currentX = window.screenX;
    const currentWidth = window.outerWidth || screenWidth;
    const currentMidpoint = currentX + currentWidth / 2;
    const screenMidpoint = screenWidth / 2;
    const anchorLeft = currentMidpoint < screenMidpoint;

    const popupWidth = Math.max(Math.floor(screenWidth / 2), 480);
    const popupHeight = screenHeight;
    const popupLeft = anchorLeft ? screenWidth - popupWidth : 0;

    return window.open(
        url,
        "_blank",
        `toolbar=no,location=no,directories=no,status=no,menubar=no,scrollbars=yes,resizable=yes,width=${popupWidth},height=${popupHeight},left=${popupLeft},top=0`,
    );
}
