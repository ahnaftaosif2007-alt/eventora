# EVENTORA

EVENTORA is a public event information and registration portal built with HTML, CSS, vanilla JavaScript, Supabase, and GitHub Pages (temporary deployment).

## Live website

- Public event portal: https://ahnaftaosif2007-alt.github.io/eventora/
- Organizer dashboard: https://ahnaftaosif2007-alt.github.io/eventora/admin.html
- Password reset: https://ahnaftaosif2007-alt.github.io/eventora/reset-password.html

## Current public event

**Agnibina – Inter-Wing Debate Competition 2026**  
**Dates:** 14–15 December 2026  
**Venue:** Mohammadpur Preparatory School & College, Boys’ Wing campus (specific hall/room to be confirmed).

### Official segments and fees

- **Asian Parliamentary Debate:** College students in Class 11–12 only; 8 team slots; ৳1,050 per team. Three preliminary rounds and a final; constructive speech 5 minutes, reply speech 3 minutes.
- **Baroari Debate:** Class 5–12; ৳100 per debater. One round; 3-minute speech.
- **General Knowledge Quiz:** Eligible School and College participants; ৳50 per competitor. The exam is online for both School and College participants, with 20 MCQs in one round.

There is no club membership fee, club discount, or early-bird discount for this event. Participants may select multiple segments in one registration; the fixed fees are added together. AP team details are required whenever AP Debate is selected.

## Registration and payment workflow

The public form validates eligibility and fixed segment fees in both the browser and a Supabase server-side database function. AP team capacity is enforced in the database at 8 teams, with a public remaining-slot count. Registration records appear in the restricted organizer dashboard for manual review. Participants can check their decision privately using their registration reference and registered email. Payment claims are submitted separately and verified manually by authorised organisers. EVENTORA does not automatically receive or verify bKash, Nagad, bank or cash payments. Email notifications are deferred; organisers contact participants manually.

## Project structure

- `index.html`, `style.css`, `script.js` — public event portal.
- `admin.html`, `admin.css`, `admin.js` — authenticated organizer dashboard.
- `reset-password.html`, `reset-password.js` — account recovery page.
- `community-auth.js` — Google-authenticated public discussion.
- `config.js` — public Supabase project URL and publishable key only.
- `supabase/` — database schema and migrations.
- `tests/` — regression and contract checks, where present.

## Hosting

The current GitHub Pages deployment is technically automated, but GitHub Pages is not intended for sites primarily facilitating commercial transactions. Before promoting fee-based registration as a commercial service, move the static frontend to an appropriate host. Cloudflare Pages Free is one possible option to evaluate; it can provide a `pages.dev` address without purchasing a custom domain. Hosting-account ownership and payment arrangements should be managed by an authorised adult event organiser.

## Security notes

- Never put a Supabase secret key, legacy `service_role` key, database password, or private credential in browser code or GitHub.
- The browser configuration must contain only the project URL and publishable key.
- Registration and payment endpoints perform server-side validation; exposed tables remain protected by row-level security and explicit grants.
- The four historical practice registrations and their associated payment record are preserved and marked as test data. They are excluded from the live participant dashboard, public status lookup, and payment queue. No historical records were deleted.
- Use only genuine participant information with the participant's permission. Restrict access to the organiser dashboard and payment information.
