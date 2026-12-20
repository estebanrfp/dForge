# dForge — roadmap

dForge is advanced in its architecture and has the functional scope of a
demonstration. This file lists what a real workshop would still need, and the
limits that come from having no server. Nothing here is scheduled: it is the
map of what comes next, if anything does.

## Functional scope

### Sales and money

- **Invoicing** — invoices from shipped orders, numbered without gaps, with
  credit notes for returns. A gapless sequence across offline devices needs one
  peer to assign numbers (see *An always-on peer* below).
- **Accounting** — journal entries derived from receipts, issues, shipments and
  invoices; a chart of accounts; export to the accountant's software.
- **Taxes** — VAT rates per item and per customer, tax on invoices and purchase
  orders, the periodic tax summary.
- **Multiple currencies** — suppliers and customers in other currencies, the
  exchange rate fixed on each document.
- **Payments** — what each customer owes and each supplier is owed, and when.

### Operations

- **Approval workflows** — a purchase order above an amount waits for the
  owner's signature before it can be received; the same for discounts on sales.
- **Several warehouses** — stock per location, transfers between them, a lot
  that knows where it is.
- **Lot tracking by expiry and serial number** — first-expired-first-out where
  it matters, and the trace from a serial number back to the lots it consumed.
- **Work orders and routings** — operations, work centres and their times, in
  place of one labour figure per item; capacity planning on top of MRP.
- **Scrap and rework** — what a build loses, recorded as issues of their own.

### Reports and data

- **Reports** — sales by customer and product, margin over time, stock
  turnover, supplier lead times measured from real receipts.
- **Exports** — CSV and PDF for orders, invoices, stock valuation and the audit
  trail of who signed what.
- **Audit export** — every signed fact with its author and signature, so a
  third party can verify the books without trusting the workshop.

## Limits that come from having no server

- **The last unit can be sold twice.** Two devices with no connection between
  them can both ship the last actuator. When they sync, the books agree and show
  the shortfall, but nothing prevented it. Possible answers: reservations
  confirmed by an always-on peer, or a warning when stock is low and a device is
  offline.
- **Nobody syncs when everyone is closed.** The data stays on every device, but
  a new one has nobody to learn from.
- **Promotions need the owner's window.** Governance runs where the owner is
  signed in, so a newcomer waits until the owner opens the app.
- **A revoked person's offline work is refused.** Anything signed offline that
  arrives after the revoke is refused everywhere; the owner's seals cover only
  what the owner's replica already held.
- **Every device holds everything.** Right for a workshop; a much larger dataset
  would be divided into parts with `db.scope`.

### An always-on peer

Most of the limits above are eased by one peer that never closes: GenosDB's
fallback server, `genossrv`, run on a small machine with its own data. It adds
availability, not authority — it signs nothing the constitution does not let it
sign. Given the owner's key, it could also run the governance engine, so
promotions would not wait for the owner's window.

## Before a real workshop uses it

- **Its own owner.** The demo identities are public. A workshop sets its own
  address as `SUPERADMIN` in the file before publishing it.
- **Its own room name**, long and unguessable, since anyone with the name can
  read the replicated graph. Confidential fields — costs, customer details —
  would be encrypted with the Security Manager rather than relying on the name.
- **Passkeys for everyone**, so a session survives a reload without the phrase.

## Not yet checked

- **Firefox and Safari without WebGPU.** The CSS tree that replaces the 3D view
  has only been tested by forcing it in Chromium (`?gpu=0`).
- **Phones and tablets.** The layout has not been tested on small screens or
  touch.
- **Large workshops.** The suite uses 24 items; thousands of items and years of
  lots have not been measured.
