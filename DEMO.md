# PharmaLedger walkthrough

Allow about three minutes for the recording. Use the fictional demo throughout.

## 0:00–0:30 · Problem

Open the overview. “PharmaLedger helps an Ontario pharmacy track expected manufacturer allowances and see what has actually been paid. Patients can also request a coverage check before they arrive.”

## 0:30–1:20 · Pharmacy finances

Open Purchases & payments. Point to expected PA, received, and outstanding. Select a manufacturer to open its purchase rows. Show Commercial terms and point to a rate and its effective date. Open Reconciliation to show how receipts and discrepancies are tracked.

## 1:20–2:30 · Patient coverage

Open Coverage Check in the sidebar. If a previous fictional request is present, click Reset fictional request. Leave the sample fields, check the authorization box, and submit. Switch to Pharmacy review. Click Load sample estimate and Save patient update. Switch back to Patient view to show the $12.50 estimate and the next step.

## 2:30–3:10 · Building with Codex

“I used Plan mode to refine the product first. I then used Codex to implement the ledger and dashboard, tested the arithmetic with sample invoices and statements, and changed the navigation based on what a pharmacist needs to find. I used Codex to add the Ontario coverage workflow and verified it in the browser. This recording uses fictional data, with insurer responses simulated.”

## Run locally

Use Node.js 24. Run `npm ci` once, then `npm run dev`. Open http://127.0.0.1:3000. If Codex has the submission preview running on port 3016, you can record that preview immediately.
