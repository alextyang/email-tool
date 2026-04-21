import assert from "node:assert/strict";
import test from "node:test";

import { saveFileAction } from "../../../../domain/integrations/ftp/fileActions";

test("saveFileAction blocks uploads in read-only mode", async (t) => {
    process.env.EMAIL_TOOL_REMOTE_READ_ONLY = "true";
    t.after(() => {
        delete process.env.EMAIL_TOOL_REMOTE_READ_ONLY;
    });

    t.mock.method(console, "warn", () => {});

    const file = new File(["hello"], "test.txt", { type: "text/plain" });

    await assert.rejects(
        saveFileAction(file),
        /REMOTE-READ-ONLY/,
    );
});
