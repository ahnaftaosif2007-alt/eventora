import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { Script } from "node:vm";

const app = readFileSync("script.js", "utf8");
const html = readFileSync("index.html", "utf8");
const admin = readFileSync("admin.js", "utf8");
const paymentSql = readFileSync("supabase/payment_verification_v1.sql", "utf8");

new Script(app, { filename: "script.js" });

const checks = [
  ["Public registration is intentionally enabled for the approved live event", /const PUBLIC_REGISTRATION_ENABLED = true/.test(app)],
  ["Registration submit handler prevents native page reload", /form\.addEventListener\("submit", async event => \{\s*event\.preventDefault\(\)/.test(app)],
  ["Segment and institution changes recalculate eligibility and fees", /form\.addEventListener\("change", event => \{[\s\S]{0,260}?updateRegistrationFields\(\)/.test(app)],
  ["Live pricing is loaded from the Agnibina pricing RPC", /eventora_get_agnibina_pricing/.test(app)],
  ["AP capacity is loaded from the server", /eventora_ap_slots_remaining/.test(app)],
  ["AP eligibility is restricted to college Class 11–12", /institutionType === "COLLEGE" && \["11","12"\]\.includes\(classValue\)/.test(app)],
  ["Server registration RPC receives selected segments and consent", /submit_eventora_registration/.test(app) && /segments,\s*team,\s*consent: \$\("#fConsent"\)\.checked/.test(app)],
  ["Client does not submit a browser-calculated fee as authoritative total", !/total_payable\s*:\s*total/.test(app)],
  ["Payment claim form uses the live payment-claim RPC", /eventora_submit_payment_claim/.test(app)],
  ["Payment claim is matched with registration reference and email", /p_reference: \$\("#paymentReference"\)\.value\.trim\(\)/.test(app) && /p_email: \$\("#paymentEmail"\)\.value\.trim\(\)/.test(app)],
  ["Private status lookup uses the public status RPC", /eventora_get_public_registration_status/.test(app)],
  ["Organizer dashboard calls the protected payment-review RPC", /eventora_review_payment/.test(admin)],
  ["Payment review UI requires a rejection note", /decision === "rejected" && !note/.test(admin)],
  ["Payment review SQL checks the authorised verifier role", /eventora_can_verify_payments\(\)/.test(paymentSql)],
  ["Payment review SQL only updates pending submissions", /and status = 'submitted'/.test(paymentSql)],
  ["Payment review SQL records reviewer identity and audit history", /reviewed_by = \(select auth\.uid\(\)\)/.test(paymentSql) && /insert into public\.eventora_payment_audit/.test(paymentSql)],
  ["Public registration form displays consent before submission", /id="fConsent"[\s\S]*?required/.test(html)]
];

for (const [label, passed] of checks) {
  console.log(`${passed ? "PASS" : "FAIL"}  ${label}`);
}
assert.ok(checks.every(([, passed]) => passed), "One or more current registration/payment contract checks failed.");
console.log(`\\n${checks.length}/${checks.length} current registration/payment contract checks passed.`);

// Static source checks only. Never use production credentials or production records for end-to-end tests.
