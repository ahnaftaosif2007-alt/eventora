import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const app = readFileSync("script.js", "utf8");
const html = readFileSync("index.html", "utf8");
const migration = readFileSync("supabase/test_mode_hardening_v1.sql", "utf8");

const checks = [
  ["No public test-mode page is deployed", !existsSync("test.html") && !existsSync("test.js")],
  ["The public site does not link to a test-mode page", !/test\.html|test\.js|PUBLIC TEST MODE/i.test(html)],
  ["The live frontend does not call test registration or payment RPCs", !/eventora_public_test_register|eventora_public_test_payment|eventora_test_checkin/.test(app)],
  ["Historical test registrations use a separate test table", /insert into public\.eventora_test_registrations/.test(migration)],
  ["Test registration migration does not insert into live registrations", !/insert into public\.registrations\s*\(/i.test(migration)],
  ["Test registration RPC is isolated from the live registration RPC", /eventora_public_test_register/.test(migration) && /eventora_test_registrations/.test(migration)]
];

for (const [label, passed] of checks) console.log(`${passed ? "PASS" : "FAIL"}  ${label}`);
assert.ok(checks.every(([, passed]) => passed), "The public test-mode isolation checks failed.");
console.log(`\\n${checks.length}/${checks.length} public test-mode isolation checks passed.`);
