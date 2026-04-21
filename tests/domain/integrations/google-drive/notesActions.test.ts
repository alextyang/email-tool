import assert from "node:assert/strict";
import test from "node:test";

import { saveNotesDoc, undoSaveNotesDoc } from "../../../../domain/integrations/google-drive/notesActions";

test("notesActions blocks remote writes in read-only mode", async (t) => {
    process.env.EMAIL_TOOL_REMOTE_READ_ONLY = "true";
    t.after(() => {
        delete process.env.EMAIL_TOOL_REMOTE_READ_ONLY;
    });

    t.mock.method(console, "warn", () => {});

    const saved = await saveNotesDoc("Notes", "https://docs.google.com/document/d/test/edit", ["rec_1"], "Calendar", ["orig_1"]);
    const undone = await undoSaveNotesDoc(["rec_1"], "Calendar", ["orig_1"]);

    assert.equal(saved.success, false);
    assert.match(saved.error ?? "", /REMOTE-READ-ONLY/);
    assert.equal(undone.success, false);
    assert.match(undone.error ?? "", /REMOTE-READ-ONLY/);
});
