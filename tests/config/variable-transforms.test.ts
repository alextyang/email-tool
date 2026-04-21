import assert from "node:assert/strict";
import test from "node:test";

import { resolveTransforms } from "../../config/variable-transforms";
import { Values } from "../../domain/values/valueCollection";

test("resolveTransforms renders markdown through the config adapter", () => {
    const values = new Values();
    values.setValue("Font", { value: "Arial", source: "user" });
    values.setValue("Link Color", { value: "#ff0000", source: "user" });

    const rendered = resolveTransforms(["MD to HTML"], "**Hello** [world](https://example.com)", values);

    assert.equal(typeof rendered, "string");
    const renderedHtml = rendered as string;
    assert.match(renderedHtml, /<strong[^>]*>Hello<\/strong>/);
    assert.match(renderedHtml, /href="https:\/\/example\.com"/);
    assert.match(renderedHtml, /color:#ff0000|color: #ff0000/);
});
