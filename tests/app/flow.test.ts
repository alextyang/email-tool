import assert from "node:assert/strict";
import test from "node:test";

import { APP_FLOW_STEPS, getAppFlowStep } from "../../app/flow";

test("APP_FLOW_STEPS preserve the top-level editor flow order", () => {
    assert.deepEqual(APP_FLOW_STEPS, ["select", "review", "fill", "publish"]);
});

test("getAppFlowStep returns the expected top-level step and rejects invalid indexes", () => {
    assert.equal(getAppFlowStep(0), "select");
    assert.equal(getAppFlowStep(1), "review");
    assert.equal(getAppFlowStep(2), "fill");
    assert.equal(getAppFlowStep(3), "publish");
    assert.equal(getAppFlowStep(4), "publish");
    assert.equal(getAppFlowStep(-1), undefined);
    assert.equal(getAppFlowStep(99), undefined);
});
