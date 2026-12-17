# PharmaLedger | Week 1 Project

## The problem

Independent Ontario pharmacies need to see how much they expect to receive under manufacturer agreements, which payments have arrived, and which balances need follow-up. Patients also benefit from knowing what to expect at pickup.

## What I built

- **Commercial ledger** records manufacturer agreements and effective dates, applies product-specific or manufacturer-wide rates, and tracks confirmed payments and outstanding balances.
- **Dashboard and company views** show purchasing trends, allowances by manufacturer, and reconciliation details. Company brief brings together representative contacts, commitments, and decisions.
- **Coverage Check** demonstrates a pre-pickup workflow. A fictional patient submits coverage details, the pharmacy reviews the request, and the patient sees an estimated pickup cost and next step.

The app uses Next.js, React, TypeScript, and Recharts. The demo uses fictional data and a simulated pharmacy coverage response.

## How I built it with Codex

1. **Plan the workflow.** I broke the Ontario pharmacy use case into invoice capture, an allowance calculation, and payment reconciliation.
2. **Build the ledger and dashboard.** I added rate rules, purchase and payment imports, and views that distinguish expected allowances from confirmed payments.
3. **Refine the interface.** I grouped financial analysis under Purchases & payments and gave manufacturer relationships their own Company brief.
4. **Add Coverage Check.** I built patient and pharmacy views and tested a fictional request from submission through to a visible estimate.
5. **Verify the results.** I checked the arithmetic with sample CSV files and exercised the patient workflow in the browser.

## Sample data

| File | What it demonstrates |
| --- | --- |
| [Rates](samples/rates.csv) | Two fictional product-level rates |
| [Invoice](samples/invoice.csv) | Two purchase lines totaling $3,000 before $25 in fees |
| [Statement](samples/statement.csv) | A $200 payment to reconcile |

The sample rates produce **$500 in expected allowances**. Confirming the **$200 receipt** leaves **$300 outstanding**. In the Coverage Check walkthrough, the simulated pharmacy review gives the fictional patient a **$12.50 pickup estimate**.

## What I learned

A clear expected result makes AI-assisted changes easier to verify. The invoice and payment example gave me a simple way to check that the ledger’s figures matched across screens. The coverage demo let me test the patient experience before connecting to a live claims system.

## Run the demo

Use Node.js 24, then run `npm ci` and `npm run dev`. Open [the local app](http://127.0.0.1:3000). The [README](README.md) includes more setup and sample data instructions.
