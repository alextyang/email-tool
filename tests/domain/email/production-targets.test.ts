import assert from "node:assert/strict";
import test from "node:test";
import { createManualEmailValues, createVariationEmail, getRetainedManualValues, updateManualEmailValues } from "../../../domain/email/manual";
import { createProgramForm } from "../../../domain/email/identifiers/parsePrograms";
import { Email } from "../../../domain/schema";
import { getTemplateMissingKeys } from "../../../domain/email/templates/fill";
import { Values } from "../../../domain/values/valueCollection";
import { Variables } from "../../../domain/variables/variableCollection";

test("a manual branch change cannot retain an invisible recipient audience", () => {
    const changed = { Program: "Research", "Email Type": "Today's Session", "Send To": "Maven", Audience: "Maven, BL", Cohort: "Cohort 1", Topic: "Topic 1" };
    const retained = getRetainedManualValues(changed, createProgramForm(changed));
    const email = new Email(createManualEmailValues(retained));
    assert.equal(email.values?.getCurrentValue("Audience"), undefined);
    assert.equal(email.values?.getCurrentValue("Send To"), undefined);
});

test("approval rejects unresolved required text and malformed required links", () => {
    const values = new Values();
    values.addDict({ Subject: "Reminder: {Session Title*}", "Send Date": "2030-08-12T16:00:00Z", "Join Link": "not-a-url" }, "user");
    const variables = new Variables("{Subject}<a href='{Join Link*}'>Join</a>");
    assert.ok(getTemplateMissingKeys(values, variables).includes("subject"));
    assert.ok(getTemplateMissingKeys(values, variables).includes("joinlink"));
});

test("a variation targets the selected recipients, not a retained base user override", () => {
    const values = createManualEmailValues({ Program: "AI", "Email Type": "Content", "Send To": "LoA", Audience: "LoA, Maven" });
    values.setValue("Send To", { value: "LoA", source: "user" });
    const base = new Email(values);
    base.uuid = "base-email";
    base.airtableId = "rec_base";
    const variation = createVariationEmail(base, "Send To", "Maven", "Maven variation");
    assert.equal(variation.values?.resolveValue("Send To", true), "Maven");
    assert.equal(variation.values?.resolveValue("Audience", true), "Maven");
    assert.equal(variation.values?.resolveValue("Maven Segment ID", true), "1669");
    assert.notEqual(variation.uuid, base.uuid);
    assert.equal(variation.airtableId, undefined);
});

test("manual target changes use the new form and preserve the visible multi-selection", () => {
    const selected = updateManualEmailValues({ Program: "AI", "Email Type": "Content" }, "Send To", "LoA, Maven");
    assert.equal(selected["Send To"], "LoA");
    assert.equal(selected.Audience, "LoA, Maven");
    const changed = updateManualEmailValues(selected, "Email Type", "Lightning Talk");
    assert.equal(changed.Audience, undefined);
    assert.equal(changed["Send To"], undefined);
});

test("optional blank content remains allowed with a complete subject and send date", () => {
    const values = new Values();
    values.addDict({ Subject: "Reminder", "Send Date": "2030-08-12T16:00:00Z" }, "user");
    assert.deepEqual(getTemplateMissingKeys(values, new Variables("<p>{Optional Note}</p>")), []);
});

test("a program change removes recipient options that no longer exist", () => {
    const changed = updateManualEmailValues({ Program: "AI", "Email Type": "Content", "Send To": "Maven", Audience: "Maven, BL" }, "Program", "Research");
    const email = new Email(createManualEmailValues(changed));
    assert.equal(email.values?.resolveValue("Send To", true), "BL");
    assert.equal(email.values?.resolveValue("Audience", true), "BL");
});

test("retrying a pending variation retains its UUID and recovered content", () => {
    const base = new Email(createManualEmailValues({ Program: "AI", "Email Type": "Content", "Send To": "LoA", Audience: "LoA, Maven" }));
    const pending = createVariationEmail(base, "Send To", "Maven", "Maven variation");
    pending.HTML = "Recovered content";
    const recovered = new Email(undefined, JSON.parse(JSON.stringify(pending)));
    const retry = createVariationEmail(base, "Send To", "Maven", "Maven variation", undefined, recovered);
    assert.equal(retry.uuid, pending.uuid);
    assert.equal(retry.HTML, "Recovered content");
});
