# EVENTORA — Production Source Checks

These checks validate the current Agnibina live-site source and the payment-review safeguards. They do not connect to Supabase, submit participant data, create payment claims, or modify production records.

## Run the source checks

From the repository root with Node.js 20 or later:

```bash
node tests/payment-review-source-checks.mjs
node tests/payment-review-sql-contract-checks.mjs
node tests/registration-payment-integration-contracts.mjs
node tests/public-site-content-checks.mjs
node tests/public-test-mode-checks.mjs
```

The registration and public-content checks are aligned with the current live event:
- Agnibina, 13–14 December 2026
- Asian Parliamentary Debate, Baroari Debate, and General Knowledge Quiz
- Combined segment selection and server-calculated fees
- Private status lookup and manual payment-claim submission

## Test boundary

Passing these checks is not an end-to-end launch certification. Do not run synthetic registration/payment tests against the production Supabase project. Any end-to-end test must use an isolated staging project and synthetic data only.

Before promoting the registration link widely, the authorised event organisers and institution should confirm the participant-data notice, public contact channel, payment instructions, staff permissions, and operational readiness. Keep payment verification manual; the website does not automatically receive or verify money transfers.
