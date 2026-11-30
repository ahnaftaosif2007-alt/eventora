import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const script = readFileSync("script.js", "utf8");
const html = readFileSync("index.html", "utf8");

new Script(script, { filename: "script.js" });

assert.match(script, /const ACTIVE_EVENT_ID = "inter-wing-collegiate-debate-championship"/);
assert.match(script, /date: "2026-12-13"/);
assert.match(script, /dateEnd: "2026-12-14"/);
assert.match(script, /eventStatus: "registration_open"/);
assert.match(script, /const PUBLIC_REGISTRATION_ENABLED = true/);
assert.match(script, /function selectedSegments\(\)/);
assert.match(script, /function updateRegistrationFields\(\)/);
assert.match(script, /function updateFeePreview\(\)/);
assert.match(script, /eventora_get_agnibina_pricing/);
assert.match(script, /eventora_ap_slots_remaining/);
assert.match(script, /submit_eventora_registration/);

for (const segment of [
  "Asian Parliamentary Debate",
  "Baroari Debate",
  "General Knowledge Quiz"
]) {
  assert.ok(html.includes(segment), `Missing official segment: ${segment}`);
}
assert.ok(html.includes("13–14 December 2026"));
assert.ok(html.includes("৳1,050/team"));
assert.ok(html.includes("৳100/debater"));
assert.ok(html.includes("৳50/competitor"));
assert.ok(html.includes('id="registerForm"'));
assert.ok(html.includes('name="segments"'));
assert.ok(html.includes('id="fConsent"'));
assert.ok(html.includes("authorised event organisers will use these details"));
assert.ok(html.includes("Registration is open"));
assert.ok(html.includes('script.js?v=agnibina-startup-fix-20261130'));

for (const obsolete of [
  "Mystery Case Challenge",
  "Early Bird",
  "club discount",
  "membership fee applies"
]) {
  assert.ok(!script.includes(obsolete), `Obsolete registration model remains in frontend: ${obsolete}`);
}

for (const sampleEvent of [
  "Design Thinking Workshop",
  "The Future of AI in Education",
  "Junior Science Fair 2027",
  "Community Photo Walk",
  "Autumn Mentoring Session"
]) {
  assert.ok(!script.includes(sampleEvent), `Unexpected fictional event listing: ${sampleEvent}`);
}

assert.ok(!html.includes("hello@example.com"));
assert.ok(!html.includes("Sample Street"));
assert.ok(!html.includes("+00 000 000 000"));
assert.ok(html.includes("Official organiser contact information"));

console.log("Current Agnibina public-site content checks passed.");
