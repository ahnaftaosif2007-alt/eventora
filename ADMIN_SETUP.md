# EVENTORA — Production organizer guide

This guide describes the current Agnibina production setup. The public website is a static HTML/CSS/JavaScript frontend. Supabase provides Auth, PostgreSQL, Row Level Security (RLS), and the server-side registration/payment functions.

## Live event configuration

**AGNIBINA – INTER-WING DEBATE COMPETITION 2026**  
**Dates:** 13–14 December 2026  
**Venue:** Mohammadpur Preparatory School & College, Boys’ Wing campus. The exact hall/room and session timetable must be confirmed by the organisers.

Official segments:

- **Asian Parliamentary Debate:** College students in Class 11–12 only; maximum 8 teams; ৳1,050/team; three preliminary rounds and a final; constructive 5 minutes, reply 3 minutes.
- **Baroari Debate:** Class 5–12; ৳100/debater; one round; 3-minute speech.
- **General Knowledge Quiz:** Class 5–12; ৳50/competitor; school students participate online, college students in Class 11–12 participate offline; 20 MCQs, one round.

A participant may select multiple segments in one registration. Fees are combined. There are no membership fees, club discounts, or early-bird discounts.

## Public links

- Public portal: https://ahnaftaosif2007-alt.github.io/eventora/
- Organizer dashboard: https://ahnaftaosif2007-alt.github.io/eventora/admin.html
- Password recovery: https://ahnaftaosif2007-alt.github.io/eventora/reset-password.html

The current GitHub Pages deployment is technically automated. Before promoting fee-based registration, review the hosting provider's acceptable-use policy. GitHub Pages states it is not intended or allowed as free hosting for sites primarily facilitating commercial transactions. A static host such as Cloudflare Pages can provide a `pages.dev` address without purchasing a custom domain. Any hosting account and operational responsibility should be held by an authorised adult organiser.

## Browser configuration and secrets

`config.js` contains only the Supabase project URL and publishable key. These are public browser configuration values; they are not admin credentials.

Never put a Supabase secret/service-role key, database password, Resend API key, OAuth client secret, or other private credential in browser code or the public GitHub repository. Server-only credentials belong in Supabase Edge Function secrets.

## Organizer access

1. Open the organizer dashboard and sign in with the Main Admin account.
2. Only users with an active role in `eventora_user_roles` can access the dashboard.
3. New staff can create an account, verify their email, and submit an access request from the dashboard.
4. Main Admin approves up to two active General Staff accounts. Together with the Main Admin, this is the three-person organiser workflow.
5. Keep both additional accounts on the General Staff role for the planned setup. Main Admin retains registration approval/rejection, payment verification, pricing, staff access, Trash restoration and permanent deletion.
6. The live database enforces a maximum of two active non-admin staff accounts in total. The Main Admin account is separate. Do not create extra staff accounts for routine operations.

Do not share the Main Admin password. Use individual accounts and disable access when a staff member no longer needs it.

## Registration and payment workflow

- The public form sends registrations only through `submit_eventora_registration(jsonb)`.
- The database validates required fields, consent, eligibility, fixed prices, and the 8-team AP capacity. Client-side checks are supplementary; the database is authoritative.
- Multiple selected segments are stored in one registration and charged at their combined official fees.
- Participants check status using their registration reference and registered email. The public status response is deliberately limited to the decision and relevant participant ID.
- Payment claims are submitted separately. Organisers manually compare transaction details with their actual bKash, Nagad, bank, or cash records before verifying a claim. The website does not automatically collect or verify money.
- Email notifications are currently deferred. Organisers should communicate decisions through their approved contact channel.
- Test records are marked and excluded from live participant lists. Do not delete historical test/audit records unless the Main Admin has explicitly approved a retention decision.

## Public discussion and Google sign-in

The public discussion allows visitors to read comments. Posting requires a Google-authenticated session. The Edge Function independently validates the bearer token and checks the Google identity before accepting a public comment. Only authorised staff can reply as the EVENTORA team.

If the website hostname changes, update all related settings together:

1. Supabase Authentication → URL Configuration: Site URL and exact Redirect URLs.
2. Google OAuth provider settings: authorised redirect URI remains the Supabase Auth callback URL; verify the configured client is still valid.
3. The `eventora-send-email` Edge Function CORS allow-origin value.
4. Any public links and cache-busting references in the frontend.

Do not use broad wildcard redirect URLs for production.

## Before public promotion

- Confirm the exact venue/room, session times, registration deadline, and official organiser contact details.
- Verify Supabase Auth email confirmation and password recovery settings.
- Confirm the Google OAuth provider and exact redirect allowlist.
- Review Supabase Security Advisor findings and keep RLS enabled on every exposed table.
- Enable leaked-password protection if the Supabase plan supports it; Supabase currently documents this feature as available on Pro and above.
- Test registration, combined fees, AP capacity, public status lookup, payment claim submission, staff permissions, Trash restore, and permanent deletion using clearly marked test records in a controlled test process.
- Test the complete flow on a phone as well as a desktop browser.
- Keep participant contact data and payment references accessible only to authorised organisers. Collect only information needed for the event, and obtain the appropriate participant/guardian consent before processing student information.

## Important operational boundaries

EVENTORA records registration and payment claims; it is not a payment gateway. No card number, PIN, OTP, wallet password, or banking password should ever be requested from a participant. An adult event organiser should own the hosting, Supabase project, payment accounts, and participant-data responsibilities.
