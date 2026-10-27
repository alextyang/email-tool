import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createServer as createPortServer } from "node:net";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import puppeteer, { type Browser } from "puppeteer";
import { compressText } from "../domain/values/compression";
import { AT_EMAIL_TABLE } from "../config/save-settings";
import { Values } from "../domain/values/valueCollection";
import { Email, type EditorState } from "../domain/schema";

async function main() {
    const subject = "Acceptance subject";
    const values = {
        "Email ID": "Acceptance draft", "Email Name": "Acceptance draft", Program: "Research",
        "Creation Type": "manual", "Email Type": "Content", "Send Date": "2030-08-12T16:00:00Z",
        Subject: subject, "Send Type": "CAMPAIGN", Template: "./templates/workshop/content.html",
    };
    const fixtureValues = new Values();
    fixtureValues.addDict(values, "user");
    if (process.env.CHECK_PENDING === "true") fixtureValues.addDict({ "Send Type": "POSTMARK", "Automation ID": "1", "Template Name": "Fixture", "Campaign Name": "Fixture", "List ID": "1", "Segment ID": "2", "From Name": "Fixture", "From Email": "test@example.test", "Reply To": "test@example.test" }, "user");
    if (process.env.CHECK_COPY === "true") fixtureValues.addDict({ "Source Reference Doc": "https://docs.google.com/document/d/source/edit", "Template Name": "Reference fixture" }, "user");
    let remoteState: EditorState = {
        step: 1,
        email: new Email(undefined, { name: "Acceptance draft", uuid: "browser-draft", airtableId: "rec_acceptance", template: values.Template,
            templateHTML: `<html><body><p>{Subject}</p>${"<p>Fixture email body</p>".repeat(5)}</body></html>`, values: fixtureValues }),
    };
    let failWrites = true;
    let failDeletes = true;
    let deletes = 0;
    let copies = 0;
    let copyVisible = false;
    let copyProperties: unknown;
    let templateRequested = false;
    let releaseTemplate!: () => void;
    const templateReleased = new Promise<void>(done => { releaseTemplate = done; });
    if (process.env.CHECK_PENDING === "true") {
        remoteState.step = 3;
        remoteState.email!.HTML = "<html><body>Approved fixture email</body></html>";
    }
    const provider = createServer(async (request, response) => {
        let body = "";
        for await (const chunk of request) body += chunk;
        response.setHeader("content-type", "application/json");
        if (request.url?.includes("/api/3/templates") && process.env.CHECK_PENDING === "true") {
            templateRequested = true;
            await templateReleased;
            response.end('{"template":{"id":"12345"}}');
            return;
        }
        if (request.url?.includes("/drive/v3/files")) {
            if (request.url.includes("/copy")) {
                copies++; copyProperties = JSON.parse(body).appProperties;
                response.writeHead(503); response.end('{"error":{"message":"copy applied, response lost"}}');
            } else if (request.url.includes("?q=")) response.end(JSON.stringify({ files: copyVisible ? [{ id: "copied_reference", mimeType: "application/vnd.google-apps.document", appProperties: copyProperties }] : [] }));
            else response.end('{"name":"Source","parents":[]}');
            return;
        }
        if (request.method === "DELETE") {
            deletes++;
            response.writeHead(failDeletes ? 503 : 200);
            response.end(JSON.stringify({ records: [{ id: "rec_acceptance", deleted: !failDeletes }] }));
            return;
        }
        if (request.method === "PATCH" || request.method === "POST") {
            if (failWrites) { response.writeHead(503); response.end('{"error":{"message":"fixture unavailable"}}'); return; }
            const { decompressText } = await import("../domain/values/compression");
            const record = JSON.parse(body).records[0];
            remoteState = JSON.parse(decompressText(record.fields.Data));
        }
        const record = { id: "rec_acceptance", fields: { "Email ID": "Acceptance draft", Data: compressText(JSON.stringify(remoteState)) } };
        response.end(JSON.stringify(request.url?.includes(`${AT_EMAIL_TABLE}/rec_acceptance`) ? record : { records: request.url?.includes(AT_EMAIL_TABLE) ? [record] : [] }));
    });
    await new Promise<void>(done => provider.listen(0, "127.0.0.1", done));
    const address = provider.address();
    assert(address && typeof address !== "string");
    const portServer = createPortServer();
    await new Promise<void>(done => portServer.listen(0, "127.0.0.1", done));
    const appAddress = portServer.address();
    assert(appAddress && typeof appAddress !== "string");
    const port = appAddress.port;
    await new Promise<void>(done => portServer.close(() => done()));
    const production = process.env.CHECK_PRODUCTION === "true";
    const child = spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), production ? "start" : "dev", "-p", String(port)], {
        env: { ...process.env, NODE_ENV: production ? "production" : "development", NODE_OPTIONS: `--require="${resolve("tests/helpers/provider-preload.cjs")}"`,
            EMAIL_TEST_PROVIDER: `http://127.0.0.1:${address.port}`, EMAIL_TOOL_REMOTE_READ_ONLY: "false",
            AIRTABLE_READ_API_KEY: "fixture-only", ACTIVECAMPAIGN_API_KEY: "fixture-only", NOTION_TOKEN: "fixture-only", GOOGLE_CLIENT_SECRET: "fixture-only" },
        stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", data => process.stdout.write(data));
    child.stderr.on("data", data => process.stderr.write(data));
    let browser: Browser | undefined;
    try {
        const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
        browser = await puppeteer.launch({ headless: true, protocolTimeout: 30_000, executablePath: process.env.CHROME_PATH ?? (existsSync(chrome) ? chrome : undefined), args: ["--no-sandbox"] });
        const origin = `http://127.0.0.1:${port}`;
        for (let attempt = 0; ; attempt++) {
            if (child.exitCode !== null) throw Error(`Development server exited: ${child.exitCode}`);
            try { if ((await fetch(origin, { signal: AbortSignal.timeout(30_000) })).ok) break; } catch { /* starting */ }
            if (attempt > 100) throw Error("Development server did not start");
            await delay(200);
        }
        const page = await browser.newPage();
        page.setDefaultTimeout(10_000);
        page.on("pageerror", error => console.error("Browser error:", error));
        page.on("dialog", dialog => void dialog.accept());
        await page.setViewport({ width: 1440, height: 1000 });
        const scheduleMode = process.env.CHECK_SCHEDULE;
        let failRefresh = false;
        let slowRequested = false;
        if (scheduleMode) {
            await page.evaluateOnNewDocument(value => {
                if (!localStorage.getItem("scheduleScroll")) localStorage.setItem("scheduleScroll", value);
            }, compressText("1500"));
            await page.setRequestInterception(true);
            page.on("request", async request => {
                const url = new URL(request.url());
                if (url.pathname !== "/api/schedule") { await request.continue(); return; }
                const query = url.searchParams.get("searchQuery") ?? "";
                if (query.includes("slow") && !query.includes("fast")) { slowRequested = true; await delay(1100); }
                const marker = query.includes("fast") ? "Fast result" : query.includes("slow") ? "Slow result" : "";
                const rows = Array.from({ length: marker ? 1 : 100 }, (_, index) => {
                    const row = new Values();
                    row.addDict({ "Email ID": index ? `Scheduled ${index}` : "Acceptance draft", "Email Name": marker || `Scheduled ${index}`, Program: "Research", "Email Type": marker || "Content", "Creation Type": "manual", "Send Date": new Date(Date.UTC(2030, 7, 12, 16, index)).toISOString() }, "email");
                    row.addDict({ "Email ID": index ? `Scheduled ${index}` : "Acceptance draft", "Email Name": marker || `Scheduled ${index}` }, "user");
                    return { email: new Email(row) };
                });
                try {
                    await request.respond({ status: failRefresh && url.searchParams.get("refresh") === "true" ? 503 : 200, contentType: "application/json", body: JSON.stringify({ ok: !failRefresh, data: { emails: JSON.stringify(rows), offset: 0, totalEmails: rows.length } }) });
                } catch { /* The current query may have cancelled this older request. */ }
            });
        } else {
            await page.evaluateOnNewDocument(value => {
                if (!sessionStorage.getItem("currentEmail")) sessionStorage.setItem("currentEmail", value);
            }, compressText("Acceptance draft"));
            await page.setRequestInterception(true);
            page.on("request", async request => {
                if (new URL(request.url()).pathname === "/api/schedule") await request.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: { emails: "[]", offset: 0, totalEmails: 0 } }) });
                else await request.continue();
            });
        }
        await page.goto(origin, { waitUntil: "domcontentloaded" });
        if (process.env.CHECK_PENDING === "true") {
            failWrites = false;
            let exportButton;
            try { exportButton = await page.waitForSelector('xpath/.//button[contains(., "Export Template")]', { timeout: 6000 }); }
            catch (error) { console.log("Publisher fixture", (await page.evaluate(() => document.body.innerText)).slice(0, 2500)); throw error; }
            assert(exportButton); await exportButton.click();
            for (let attempt = 0; !templateRequested && attempt < 100; attempt++) await delay(20);
            assert(templateRequested);
            const leave = await page.waitForSelector('xpath/.//button[contains(., "Return to Schedule")]');
            assert(leave); await leave.click();
            await page.waitForFunction(() => [...document.querySelectorAll("[role=alert]")].some(node => /pending.*action|action.*pending/i.test(node.textContent ?? "")), { timeout: 3500 });
            releaseTemplate();
            await page.waitForSelector('xpath/.//button[contains(., "Edit Template")]');
            await leave.click();
            await page.waitForFunction(() => [...document.querySelectorAll("button")].some(node => node.textContent?.includes("Add Email")));
            assert.equal(remoteState.email?.templateId, "12345");
            console.log("PASS: navigation waits for the provider action and preserves its confirmed ID");
            return;
        }
        if (scheduleMode) {
            await page.waitForFunction(() => document.querySelectorAll("button").length > 95);
            if (scheduleMode !== "keyboard") {
                await page.waitForFunction(() => [...document.querySelectorAll(".mantine-ScrollArea-viewport")].some(node => node.scrollTop > 1400), { timeout: 3500 });
                console.log("PASS: schedule restores its stored scroll position after loading");
                failRefresh = true;
                await page.click("button:has(svg.tabler-icon-refresh)");
                await page.waitForFunction(() => [...document.querySelectorAll("[role=alert]")].some(node => /schedule/i.test(node.textContent ?? "")), { timeout: 3500 });
                assert(await page.evaluate(() => document.querySelectorAll("button").length > 95), "Refresh failure must retain the loaded schedule");
                failRefresh = false;
                await page.click('button[aria-label="Retry schedule"]');
                await page.waitForFunction(() => ![...document.querySelectorAll("[role=alert]")].some(node => /schedule/i.test(node.textContent ?? "")));
                const search = await page.waitForSelector('input[placeholder="Filter"]');
                assert(search); await search.type("slow"); await search.press("Enter");
                for (let attempt = 0; !slowRequested && attempt < 100; attempt++) await delay(20);
                assert(slowRequested, "The slow-filter request must have started");
                await search.press("Backspace"); await search.type("fast"); await search.press("Enter");
                await page.waitForFunction(() => document.body.innerText.includes("Fast result"), { timeout: 4000 });
                await delay(1300);
                assert(!await page.evaluate(() => document.body.innerText.includes("Slow result")), "An older schedule response cannot replace the current filter");
                console.log("PASS: refresh failure retains rows; Retry works; stale filter results cannot win");
                return;
            }
            await page.evaluate(() => { for (const node of document.querySelectorAll(".mantine-ScrollArea-viewport")) node.scrollTo(0, 0); });
            failWrites = false;
            const open = await page.waitForSelector('xpath/.//button[contains(., "Editing")]');
            assert(open); await open.focus(); await page.keyboard.press("Enter");
            try {
                await page.waitForFunction(() => [...document.querySelectorAll("textarea")].some(input => input.value === "Acceptance subject"), { timeout: 4000 });
            } catch (error) {
                console.log("Keyboard failure page", (await page.evaluate(() => document.body.innerText)).slice(0, 1500));
                throw error;
            }
            console.log("PASS: schedule email activation works with the keyboard");
            return;
        }
        await page.waitForFunction(value => [...document.querySelectorAll("input, textarea")].some(input => (input as HTMLInputElement).value === value), {}, subject);
        const click = async (text: string) => {
            const button = await page.waitForSelector(`xpath/.//button[contains(., '${text}')]`);
            assert(button); await button.click();
        };
        if (process.env.CHECK_COPY === "true") {
            failWrites = false;
            await click("Create Doc");
            await page.waitForSelector('button[aria-label^="Retry"]');
            assert.equal(copies, 1);
            await page.reload({ waitUntil: "domcontentloaded" });
            await click("Create Doc");
            await page.waitForSelector('button[aria-label^="Retry"]');
            assert.equal(copies, 1, "Reload and query miss must not create another document");
            copyVisible = true;
            await page.click('button[aria-label^="Retry"]');
            await page.waitForFunction(() => [...document.querySelectorAll("button")].some(node => node.textContent?.includes("Open Doc")));
            assert.ok(remoteState.email?.referenceDocURL?.includes("copied_reference"));
            assert.equal(copies, 1);
            console.log("PASS: rendered copy/reload/retry reconciles one document without a duplicate");
            return;
        }
        if (process.env.CHECK_DELETE === "true") {
            failWrites = false;
            await click("Delete");
            await page.waitForFunction(() => [...document.querySelectorAll("[role=alert]")].some(node => /delet/i.test(node.textContent ?? "")), { timeout: 4000 });
            assert(await page.evaluate(() => [...document.querySelectorAll("textarea")].some(input => input.value === "Acceptance subject")), "Failed delete must retain the active draft");
            failDeletes = false;
            await click("Delete");
            await page.waitForFunction(() => [...document.querySelectorAll("button")].some(node => node.textContent?.includes("Add Email")));
            assert.equal(deletes, 2);
            assert.equal(await page.evaluate(() => localStorage.getItem("emailDraft:browser-draft")), null);
            console.log("PASS: failed deletion keeps the draft; confirmed retry removes it without a late autosave");
            return;
        }
        const inputs = await page.$$("textarea");
        let edited = false;
        for (const input of inputs) {
            if (await input.evaluate(node => node.value) !== subject) continue;
            await input.click({ clickCount: 3 });
            await input.press("Backspace");
            await input.type("Latest edit");
            edited = true;
            break;
        }
        assert(edited, "Subject input must be editable");
        await page.waitForFunction(() => Boolean(localStorage.getItem("emailDraft:browser-draft")));
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => [...document.querySelectorAll("textarea")].some(input => input.value === "Latest edit"));
        console.log("PASS: reload before remote save restores the edited subject");
        await click("Return to Schedule");
        await page.waitForFunction(() => [...document.querySelectorAll("[role=alert]")].some(node => /save|saving/i.test(node.textContent ?? "")), { timeout: 4000 });
        assert(await page.evaluate(() => [...document.querySelectorAll("textarea")].some(input => input.value === "Latest edit")), "Failed navigation save must leave the edited draft open");
        failWrites = false;
        await click("Retry save");
        await page.waitForFunction(() => [...document.querySelectorAll("[role=status]")].some(node => node.textContent === "Saved"));
        await click("Approve Values");
        await page.waitForFunction(() => [...document.querySelectorAll("button")].some(node => node.textContent === "Approve Email"));
        const subjectField = await page.waitForSelector('textarea[placeholder="No Subject"]');
        assert(subjectField);
        await subjectField.click({ clickCount: 3 });
        await subjectField.press("Backspace");
        await click("Approve Email");
        await click("Approve Email");
        assert(await page.evaluate(() => [...document.querySelectorAll("[role=alert]")].some(node => node.textContent?.includes("required values"))), "Repeated approval cannot bypass missing required content");
        assert.equal(remoteState.step, 2, "Missing content must not advance the saved workflow");
        await subjectField.type("Latest edit");
        console.log("PASS: repeated approval cannot bypass a missing subject");
        await click("Return to Schedule");
        await page.waitForFunction(() => [...document.querySelectorAll("button")].some(node => node.textContent?.includes("Add Email")));
        assert.equal(new Values(remoteState.email?.values?.initialValues).getCurrentValue("Subject"), "Latest edit");
        console.log("PASS: failed save blocks navigation; confirmed retry preserves the latest remote content");
    } finally {
        releaseTemplate();
        await browser?.close();
        if (child.exitCode === null) {
            child.kill("SIGTERM");
            await new Promise<void>(done => child.once("exit", () => done()));
        }
        provider.closeAllConnections();
        await new Promise<void>(done => provider.close(() => done()));
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
