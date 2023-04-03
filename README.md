# PaySlipGen

An exact-decimal payroll studio: progressive illustrative tax bands, employee/employer pension lines, pay-date-selected rule versions and immutable finalized payslips.

## Domain guarantees

- A run pins the **latest rule version effective on its pay date**, never the current date or the newest future version.
- Rule versions are append-only. Published versions cannot be edited or deleted.
- Decimal.js performs all payroll arithmetic at 40-digit precision, with half-even integer-RWF rounding. API amounts are decimal strings, not binary floating-point money.
- Every payslip stores the employee identity, original rules and itemized results plus a canonical-key-order SHA-256 snapshot digest.
- Finalized periods and payslips are database-locked. Later salary changes or new rule versions cannot rewrite their history.
- Run creation is idempotent by payload hash and protected against duplicate-period races. Only ADMIN can finalize; PAYROLL can prepare drafts.
- An independent Python Decimal oracle agrees on **524 salary/rule combinations**, including thresholds, zero, rounding and a 999,999,999,999-RWF salary.

**Tax and pension brackets are illustrative training inputs, not current Rwanda tax law or advice.** Printed payslips are not legally certified. Browser Print / Save as PDF produces the selected itemized statement; no binary PDF library is embedded.

## Demo walkthrough

Sign in as Sam Divin (`sam`, ADMIN) or Inès Keza (`ines`, PAYROLL) using `demo-progress2023`. Create April 2023, inspect each employee's snapshot, then finalize as ADMIN. Create July 2023 to see the different effective version. Tax-version publication and salary maintenance are ADMIN API operations rather than hidden UI forms.

## Run locally

Requires Node 20.19+. PaySlipGen oracle tests require Python 3; TicketDesk also requires GNU Make and a C++20 compiler.

```sh
npm ci
npm run build
npm start
