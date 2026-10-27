import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import test from "node:test";

test("one eligible final reviewer can be reused without freezing publication", () => {
    const result = spawnSync(process.execPath, [resolve("node_modules/tsx/dist/cli.mjs"), "-e", 'import {getNextFinalReviewer} from "./domain/integrations/slack/reviews"; console.log(JSON.stringify(getNextFinalReviewer(0)));'], { encoding: "utf8", timeout: 2500 });
    assert.equal(result.status, 0, `Reviewer selection must terminate: ${result.error?.message ?? result.stderr}`);
    assert.equal(result.stdout.trim(), "0");
});

test("no eligible final reviewer returns an explicit empty selection", () => {
    const result = spawnSync(process.execPath, [resolve("node_modules/tsx/dist/cli.mjs"), "-e", 'import {getNextFinalReviewer} from "./domain/integrations/slack/reviews"; import {FINAL_REVIEWER_IDS,USER_IDS} from "./config/integration-settings"; FINAL_REVIEWER_IDS[0]=USER_IDS[0]; console.log(JSON.stringify(getNextFinalReviewer(0)));'], { encoding: "utf8", timeout: 2500 });
    assert.equal(result.status, 0, `Reviewer selection must terminate: ${result.error?.message ?? result.stderr}`);
    assert.equal(result.stdout.trim(), "null");
});
