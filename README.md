# Hospital Billing System

A working hospital billing system in the style of the billing module of a Hospital Information System (HIS). I built it as a hands-on portfolio project to learn the full patient billing cycle in a multispecialty hospital, from registration to discharge settlement, insurance claims and day-end cash reconciliation.

**Live demo:** https://lonesoull.github.io/hospital-billing-system/

It opens with sample patients, bills, admissions and claims, so every screen can be tried straight away. Everything runs in the browser; nothing to install and no sign-in.

![Billing desk dashboard with bed board](docs/dashboard.png)

## What it covers

| Area | What you can do |
|---|---|
| Patient registration | UHID generation, duplicate check by name and mobile, ID proof, payer type (self, insurance/TPA, corporate, government scheme), registration fee with receipt |
| OP billing | Consultation fees per doctor, free follow-up within the set period, investigations and procedures, discounts with reasons and limits |
| Emergency billing | Triage (red / yellow / green), medico-legal case (MLC) marking, moving an unpaid ER bill into an IP account on admission |
| Diagnostics billing | Laboratory and radiology billing with referring doctor |
| Pharmacy billing | GST tax invoice at MRP with CGST/SGST split, HSN codes, batch and expiry, expired-batch blocking, stock control, medicine returns with refund, issue to in-patients |
| In-patient billing | Admission to bed, daily bed / nursing / duty-doctor charges, ward-class rates, bed transfers, package days, charge posting by department, advances, interim bill, final bill, refund of excess advance, billing clearance |
| Charge capture & discharge | Department clearance checklist (ward, pharmacy, lab, radiology, OT) that must be complete before the final bill; discharge turnaround time tracked from initiation to clearance against targets |
| TPA / insurance | Pre-authorization, queries, enhancement, final approval, settlement with TDS and disallowance; room-rent capping, proportionate deduction, non-payable items and co-pay applied automatically |
| Government schemes | CMCHIS / PM-JAY beneficiary verification, package-based pre-auth and claim, zero collection from beneficiary, hospital write-off above package |
| Corporate credit | Agreed corporate discount, credit billing, authorization letter and limit for admissions, monthly invoices, payment matching with TDS, overdue tracking |
| Payments | Cash, card, UPI, cheque and online transfer, split payments, reference numbers enforced for non-cash modes |
| Cashier day-end | Cash shifts with opening float, expected collection by mode, denomination count, variance with remarks, cash report to Accounts (PDF) |
| Reports & MIS | Daily collection, department revenue, census (admissions, discharges, average length of stay, bed occupancy), discharge turnaround, discounts, refunds and cancellations, outstanding dues and deposit coverage, corporate receivables, TPA and scheme receivable ageing, pharmacy stock and expiry; download as CSV for Excel |
| Controls & audit | Billing Executive, Cashier and Billing Supervisor roles; supervisor approval for large discounts, refunds, cancellations, charge reversals and rate changes; full audit log |
| Documents | PDF download of OP / ER / diagnostics / pharmacy bills, interim and final IP bills, corporate invoices and cash reports |

![In-patient account with running bill, insurer share and charge sheet](docs/ip-account.png)

![TPA claim with room-rent capping and proportionate deduction](docs/tpa-claim.png)

## A two-minute walkthrough

1. **Dashboard:** see today's collection, the bed board and alerts.
2. **TPA & schemes:** open the claim for *Revathi Selvam* (status "Final bill sent"), record the final approval.
3. **In-patients:** open Revathi's account, confirm the pending department clearances, generate the final bill, collect the 10% co-pay balance and issue the billing clearance. The discharge clock shows the turnaround time.
4. **OP billing:** bill *Ramesh Babu* (corporate patient) and see the corporate discount and credit applied.
5. **Cashier:** count the cash drawer by denomination and close the shift, then download the cash report.

Switch the role at the top to **Billing Supervisor** to approve refunds, cancellations and large discounts.

## Excel workbook (filled from the system)

**Reports & MIS → Download Excel workbook** exports the live data into an Excel workbook built on [`excel/template.xlsx`](excel/template.xlsx):

- **Daily Collection:** every receipt and refund
- **Bill Register:** every bill with gross, discount, returns and net, cancelled bills marked
- **Day-End Reconciliation:** expected collection by payment mode for today, the cash count from the closed shift, and yellow cells for card / UPI / cheque / online settlement figures
- **TPA Claims Tracker:** every insurance and scheme claim with receivable and ageing
- **MIS Summary:** collection by mode, billed vs collected by department and payer, claims receivable, daily trend and charts

The export writes values only; every total is an Excel formula (SUMIFS, COUNTIFS, EOMONTH), so the workbook can be checked and extended in Excel. If the data is ever larger than the template's capacity (2,000 receipts, 2,000 bills, 200 claims), the export stops instead of leaving rows out. [`excel/Hospital-Billing-Workbook-sample.xlsx`](excel/Hospital-Billing-Workbook-sample.xlsx) is an export of the sample data. `excel/build_template.py` rebuilds the template.

## Notes

- All patients, doctors, rates, package amounts and numbers are **fictional sample data** for practice.
- GST rates and HSN codes are editable per item and should be checked against the current GST notification.
- Data is stored in the visitor's own browser (localStorage). Use *Masters → Settings & backup* to copy or restore it, or reset to sample data.
- Built with plain HTML, CSS and JavaScript. PDFs are generated in the browser with [jsPDF](https://github.com/parallax/jsPDF) and [jsPDF-AutoTable](https://github.com/simonbengtsson/jsPDF-AutoTable), loaded on first use.

## Project layout

```
index.html      page shell
style.css       styles (light and dark)
app.js          built script loaded by the page
src/p1.js       data model, billing, IP, claim and corporate logic, sample data
src/p2.js       screens
src/p3.js       actions, forms, PDF export, routing
build.sh        joins src/*.js into app.js
docs/           screenshots
excel/          Excel template, its build script and a sample export
```

After editing anything in `src/`, run `./build.sh`.
