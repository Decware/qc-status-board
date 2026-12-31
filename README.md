# QC Status Timers

Shop-floor board for Decware. It shows orders sitting in **Testing** and **Quality Control**, with a live clock for how long each order has been in its current status.

Each card shows only the customer short name (first name + last initial), model, order number, status, and timer.

Orders that move to **Packing & Shipping Dept.**, **Packed**, or **Shipped** leave the board. A small dim group still lists **Passed Quality Control** and **In final finishing** while those remain before packing.

## Color

- Green until 2 business days (Monday–Friday, America/Chicago)
- Then a gradual fade through yellow and orange to full red at 7 calendar days
- Flashing red at 14 calendar days or more

## Data

The backend polls Decware's build sheets at `https://orders.decware.com` every 4 minutes and keeps its own status history. A clock resets only when an order's status actually changes. The first time an order is seen, the clock starts from **Last Modified Time** (server time is US Eastern; the board displays America/Chicago).

Live polling needs two server-side environment variables:

- `DECWARE_WAITLIST_ADMIN_USERNAME`
- `DECWARE_WAITLIST_ADMIN_PASSWORD`

Those values stay on the server and are never sent to the browser. Until both are set, the board runs on fictional sample orders.

The poller is read-only: it logs in, reads the admin lists, never submits order forms, and refuses any URL with a `del` query parameter.

## Local

```bash
npm install
npm test
npm run dev
```

Open `http://127.0.0.1:3000`.
