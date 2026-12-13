# Build Guide: Phase by Phase, Endpoint by Endpoint

This is the file to open when you sit down to code and think **"what do I do next?"**

The step numbers here are the **same** as the checklist in PROJECT_PLAN.md section 13. Find the first unticked box there, then read the matching step here.

- [PROJECT_PLAN.md](PROJECT_PLAN.md) says **what** the system does (tables, rules, endpoints, screens).
- This file says **how to build it**, one endpoint at a time, in order.
- [TYPESCRIPT_GUIDE.md](TYPESCRIPT_GUIDE.md) and [DATABASE_GUIDE.md](DATABASE_GUIDE.md) teach the ideas. Each endpoint below points to the chapters you need. (In this file, "TS Ch. 5" means TYPESCRIPT_GUIDE.md Chapter 5, and "DB Ch. 3" means DATABASE_GUIDE.md Chapter 3.)

Code snippets here are small, and only for parts that aren't obvious, like how files connect. The real code is yours to write.

---

## Part A: How every endpoint is built (plan Phase 2)

### A1. The layers

Each feature (auth, products, sales…) gets a folder in `src/modules/`, with up to five files:

| File | Its one job | Knows about |
|---|---|---|
| `x.routes.ts` | Which URL + method goes to which controller, and which middleware runs first | Express |
| `x.controller.ts` | Read the request, check it with Zod, call the service, send the response | Express, Zod |
| `x.service.ts` | The business rules ("must have an open shift", "must be fully paid") | Nothing about Express |
| `x.repo.ts` | The SQL. Nothing else | The database |
| `x.schemas.ts` | Zod schemas for request bodies and query strings | Zod |

**Why split it like this?**
- When something breaks, you know which file to open: a wrong rule is in the service, a wrong query is in the repo.
- Services don't know about `req` and `res`, so you can test them by calling them directly.
- All the SQL is in `*.repo.ts` files, so it's easy to find and to keep matched with its row types.

How the files connect (this is the only "glue" you need to know):

```ts
// x.routes.ts
export const productsRouter = Router();
productsRouter.get('/barcode/:code', requireAuth, productsController.findByBarcode);

// app.ts
app.use('/api/v1/products', productsRouter);
```

A thin controller has only three steps. Here's the shape, with no real logic in it:

```ts
export async function create(req: Request, res: Response) {
  const input = createThingSchema.parse(req.body);              // 1. check what came in
  const thing = await thingsService.create(input, req.user!.id); // 2. do the work
  res.status(201).json(thing);                                   // 3. send the result
}
```

### A2. The order to build one endpoint

Do it in this order every time. Each step is small enough to check before moving on.

1. **Write the six answers** in `notes/endpoints.md` (TS Ch. 0): who can call it, what comes in, what must be true, what changes in the database, what goes out, what can go wrong.
2. **Table needed?** Write the migration, run `npm run migrate`, and try the "must refuse" inserts in Neon's SQL Editor.
3. **Repo:** the SQL functions this endpoint needs. Try each query in the SQL Editor first.
4. **Service:** the rules, using the repo functions. Throw `AppError` for each "what can go wrong".
5. **Schema + controller + route.**
6. **Try it by hand** with Thunder Client (a VS Code extension), Postman or `curl`. Try the "Done when" list for that endpoint.
7. **Test** anything with money or rules in it.
8. `npm run typecheck`, `npm test`, then **commit**.

### A3. House rules for responses

Decide these once, so every endpoint behaves the same:

| Situation | Status | Example |
|---|---|---|
| Read worked | `200` | `GET /products/123` |
| Something was created | `201` | `POST /sales` |
| Bad input (Zod failed, broken `CHECK`) | `400` | price is `-5` |
| Not logged in, or the token is bad | `401` | no `Authorization` header |
| Logged in, but not allowed | `403` | a cashier calling `POST /products` |
| Doesn't exist | `404` | unknown barcode |
| Clashes with the current state | `409` | sale already completed, till already has an open shift |

Errors always look like `{ "error": { "code": "SALE_NOT_OPEN", "message": "This sale is already finished" } }`. The `code` is for your frontend to check. The `message` is for people to read.

**Money in every request and response is in kobo** (whole numbers). Only the frontend and the receipt turn it into ₦.

### A4. Testing by hand

Save every request in a Thunder Client (or Postman) **collection**, one folder per phase. You'll re-run them often, and at the end the collection is a ready demo of your whole API.

---

## Phase 1: The skeleton

### Steps 1.1–1.7: Project, env, and `GET /api/v1/health`
**What:** a server that starts, with one route that answers `{ ok: true }`.

**Steps**
1. Set up `backend/` with the installs and scripts (plan 1.1–1.4d).
2. Set up Neon and your `.env` (plan 1.5–1.6, DB Ch. 1).
3. Write `src/config/env.ts`: check `process.env` with Zod at startup (TS Ch. 3, Idea 5).
4. Make `src/app.ts`, which **builds** the Express app and exports it, and `src/server.ts`, which **starts** it.
5. Add `express.json()` so `req.body` works, then the health route.

**Why two files?** Tests import `app` and send it requests without starting a real server on a port:

```ts
// server.ts: the only file that calls listen()
import { app } from './app';
import { env } from './config/env';
app.listen(env.PORT, () => console.log(`Listening on ${env.PORT}`));
```

**Done when:** `npm run dev` starts, the browser shows `{ "ok": true }` at `/api/v1/health`, and `npm run typecheck` is clean.
**Learn:** TS Ch. 1, 2, 3

### Step 1.8: Errors and 404s
**What:** one error handler for the whole app, and a JSON 404 for unknown URLs.

**Steps**
1. `src/lib/AppError.ts`.
2. `src/middleware/errorHandler.ts`. Register it **last**, after all routes.
3. A "not found" middleware just before the error handler, for URLs no route matched.

**Done when:** `GET /api/v1/nope` returns a JSON 404, not Express's HTML page. Removing `DATABASE_URL` from `.env` stops the server at startup with a clear message.
**Learn:** TS Ch. 3

### Steps 1.9–1.10: Database connection and migrations
**What:** `pool.ts` and your own `migrate.ts`.

**Done when:** the "check yourself" list in DB Ch. 1 passes (run twice, the second run does nothing; a broken file isn't recorded).
**Learn:** DB Ch. 1

---


---

## Phase 3: Users and login

**Before you start (steps 3.1–3.2):** write `001_users.sql` (DB Ch. 2) and the seed script with 4 users.

### Step 3.3: `POST /auth/login`
**What:** email + password in, a token out.

**Steps**
1. Repo: find a user by email (lowercase the email before you search).
2. Service: user not found **or** wrong password → the same 401 "Wrong email or password". Inactive user → 403.
3. Compare passwords with `bcrypt.compare(plain, hash)`. It's `async`, so `await` it.
4. Make the token. Put only what other requests need inside it:

```ts
jwt.sign({ sub: user.id, role: user.role }, env.JWT_SECRET, { expiresIn: '12h' });
```

`sub` ("subject") is the standard name for "who this token is about". 12 hours is about one working day.

5. Respond with the token and a few safe user fields (id, name, role). **Never** the hashes.

**Done when:**
- [ ] Correct details → 200 with a token.
- [ ] Wrong password and unknown email give the **same** message.
- [ ] The response has no `password_hash` or `pin_hash`.

**Learn:** TS Ch. 3, DB Ch. 2

### Steps 3.4–3.6: `requireAuth`, `requireRole`, and `GET /auth/me`
**What:** the middleware every other route will use, plus `GET /auth/me` to test it.

**Steps:** write both middlewares (TS Ch. 4). `GET /auth/me` loads the user from `req.user.id` and returns the safe fields.

**Done when:**
- [ ] No token → 401. A broken or expired token → 401, not 500.
- [ ] `GET /auth/me` with a valid token shows the right user.

**Learn:** TS Ch. 4

### Step 3.7: `POST /auth/pin-login`
**What:** the fast till login: register code + PIN in, token out.

**Think about it:** a PIN alone doesn't say *who* you are (two cashiers could pick `1234`). What else must the request include? Decide, and write it in your six answers.
<details><summary>One way</summary>

The till screen shows a list of cashier names (or the cashier types a short staff number). The request sends `userId` (or the staff number) + PIN + register code. Check the PIN against that one user's `pin_hash`.
</details>

**Lock-out:** a 4-digit PIN has only 10,000 possibilities, so also use the `failed_pin_attempts` and `locked_until` columns. Add 1 on each wrong PIN; at 5, set `locked_until` to 15 minutes from now; reset to 0 on success. Do the adding **in SQL** (DB guide, big idea 4).

**Done when:** right PIN → token; wrong PIN → 401 and the counter goes up; 5 wrong PINs → locked, with "Locked, try again in N minutes" (403).

### Step 3.8: `POST /auth/verify-pin` (supervisor approval)
**What:** a supervisor types their PIN on the cashier's screen. If it's right, they get a short-lived **approval token** for **one** action.

**Steps**
1. The body has the supervisor's id, their PIN, and the `action` being approved.
2. Check the user is a `SUPERVISOR` or `ADMIN`, and the PIN matches.
3. Plan rule 12: a supervisor can't approve their own till. Compare the supervisor's id with the cashier's (`req.user.id`).
4. Make a token with a unique id, so it can be used only once later:

```ts
jwt.sign({ kind: 'approval', supervisorId, action, jti: randomUUID() }, env.JWT_SECRET, { expiresIn: '5m' });
```

`randomUUID` comes from `node:crypto`. The `kind` field stops someone using an approval token as a login token (your `requireAuth` should refuse it).

**Done when:** a cashier's PIN gets 403; a supervisor's PIN gets a token; that token doesn't work as a normal login token.
**Learn:** TS Ch. 9

### Step 3.8b: Audit log helper
**What:** one small repo function, `writeAudit(db, { userId, action, entity, entityId, details })`, that every later endpoint reuses.

**Why now:** from Phase 4 on, price changes, voids, discounts and refunds all write an audit row. Accept `db` as the first parameter, so it can join a transaction.

### Step 3.9: Users (admin): `GET /users`, `POST /users`, `PATCH /users/:id`, `PATCH /users/:id/deactivate`
**Steps:** all four behind `requireAuth, requireRole('ADMIN')`. Hash the password and PIN on create. Deactivate sets `is_active = false`, and never deletes (plan rule 16).

**Done when:**
- [ ] A cashier calling `GET /users` gets 403.
- [ ] A deactivated user can't log in.
- [ ] Creating a user with an email that exists gives 409 (from the `23505` database error, DB Ch. 4).

### Step 3.10: Rate limit on login
**What:** stop someone guessing passwords or PINs by trying thousands of times.

**Steps:** rate limit the auth routes with `express-rate-limit`:

```ts
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20 });
authRouter.use(authLimiter);
```

**Done when:** the 21st login attempt in 15 minutes gets a 429.

---

## Phase 4: Products and stock

**Before you start (steps 4.1–4.2):** write `002_products.sql` and `products.repo.ts` (DB Ch. 3), and seed about 30 products.

### Step 4.2b: Categories: `GET /categories`, `POST /categories`
A good warm-up. Plain list and create, admin-only for create. Duplicate name → 409.

### Step 4.3: `GET /products?search=&category=&page=`
**Steps:** check the query string with Zod. Values in `req.query` are always **text**, so use `z.coerce.number()` for `page`. Work out `LIMIT` and `OFFSET` from `page` and a fixed page size. Return the items plus the page number.

**Done when:** `?search=rice` finds "Golden Penny Rice"; `?page=abc` → 400; `?search=' OR '1'='1` returns nothing odd.

### Step 4.4: `GET /products/barcode/:code` and `GET /products/:id`
**What:** the scanner calls the barcode route on every beep.

**Done when:** a known barcode → 200; an unknown one → 404 with code `PRODUCT_NOT_FOUND` (the till screen will flash red on this code); an inactive product → also 404 (it can't be sold).

### Step 4.5: `POST /products` and `PATCH /products/:id`, where money arrives
**What:** an admin creates or edits a product.

**Steps**
1. Read plan section 5 and TS Ch. 5. Build `src/lib/money.ts` now: the `Kobo` type, its checking function, and "format kobo as ₦". Write tests for them.
2. Schema: `priceKobo` and `costKobo` are whole numbers, 0 or more. For `PATCH`, make every field optional (Zod `.partial()`).
3. Repo: create and update, with `RETURNING *`.
4. If the price changed, write an audit row with the old and new price in `details`. Do the update and the audit row in **one transaction**, so you need the transaction helper (step 4.6). Either build it now, or come back and add the audit row in step 4.6.

**Done when:**
- [ ] `priceKobo: 1500.5` → 400. A duplicate barcode → 409.
- [ ] Changing the price writes one audit row; changing only the name writes none.
- [ ] A cashier gets 403.

**Learn:** TS Ch. 5, 6; DB Ch. 3

### Steps 4.6–4.7: `POST /products/:id/restock` and `POST /products/:id/adjust`
**What:** stock goes up (restock) or is corrected (damage, a recount). Supervisors and admins only.

**Steps**
1. Build `src/db/transaction.ts` now, if you haven't yet (DB Ch. 3).
2. Both endpoints do two writes in one transaction: change `stock_qty` **in SQL**, and insert a `stock_movements` row with the reason.

```ts
await withTransaction(async (client) => {
  await productsRepo.changeStock(client, productId, quantity);
  await stockRepo.addMovement(client, { productId, change: quantity, reason: 'RESTOCK', userId });
});
```

3. `adjust` needs a reason from a fixed list and a note. A change of 0 → 400.

**Done when:**
- [ ] Restock +24 → stock up by 24, one movement row.
- [ ] Break the movement insert on purpose → stock is unchanged (the rollback worked).

**Learn:** DB Ch. 3, TS Ch. 12

### Step 4.8: `GET /products/low-stock`
**Steps:** `WHERE is_active AND stock_qty <= low_stock_at`, ordered by how far below they are.

---

## Phase 5: Tills and shifts

**Before you start (step 5.1):** write `003_registers_shifts.sql` (DB Ch. 4). Seed `T01` and `T02`.

### Step 5.1b: `GET /registers`
A plain list of active tills, for the "Open shift" screen.

### Step 5.2: `POST /shifts/open`
**Steps**
1. Body: `registerId` and `openingFloatKobo`.
2. Just insert. Let the partial unique indexes do the checking, then turn `23505` + the index name into a clear 409 (DB Ch. 4, TS Ch. 7).

**Done when:** the four checks in DB Ch. 4's "Check yourself" all pass through the API.

### Step 5.3: `GET /shifts/current`
The logged-in user's open shift, with its till. No open shift → 404 `NO_OPEN_SHIFT`. The frontend uses this after login to decide: show the "Open shift" screen, or go straight to checkout.

### Step 5.4: `POST /shifts/:id/cash-movements`
**What:** money into or out of the drawer that isn't a sale (pay-in, pay-out, drop to the safe).

**Done when:** a movement on a closed shift → 409; on someone else's shift → 403; an amount of 0 → 400.

---

## Phase 6: The cart

**Before you start (step 6.1):** write `004_sales.sql` (DB Ch. 5).

### Step 6.2: `POST /sales`
**What:** start a new, empty sale on the cashier's open shift.

**Steps:** find the cashier's open shift (none → 409 `NO_OPEN_SHIFT`). Insert a sale with status `OPEN`. Return it.

### Step 6.3: `POST /sales/:id/items`, the heart of the till
**What:** a barcode (or product id) in, the updated sale with new totals out.

**Steps**
1. **Build `src/lib/totals.ts` first**, with its tests (TS Ch. 8). It's a pure function, so it needs nothing else to be finished.
2. Load the sale. Not found → 404. Not yours → 403 (plan rule 15). Not `OPEN` → 409.
3. Find the product (inactive or unknown → 404).
4. Same product already active in this sale → increase its quantity. Otherwise → insert a new line, **copying** the name, price and taxable flag (DB Ch. 5).
5. Load all lines, run `calculateTotals`, save the four totals on the sale.
6. Steps 4 and 5 go in **one transaction**.
7. Return the full sale: totals and lines.

**Done when:**
- [ ] Scanning the same barcode twice → one line with quantity 2.
- [ ] The totals in the response match what you work out by hand.
- [ ] Adding to a completed sale → 409.

**Learn:** TS Ch. 8, DB Ch. 5

### Steps 6.4 and 6.4c: `PATCH /sales/:id/items/:itemId`
**What:** change a line's quantity.
- **Raising** it: no approval.
- **Lowering** it: needs an approval token for `LOWER_QTY` and a reason (plan section 3).

**Steps:** compare the new quantity with the old one to decide which case it is. For lowering: check the token (right `kind`, right `action`, not expired), mark it used (`approval_token_uses`), update `quantity` and `voided_qty`, write an audit row, recalculate totals. All in one transaction.

**Done when:** raising works without a token; lowering without a token → 403; reusing the token → 409.

### Step 6.4b: `POST /sales/:id/items/:itemId/void`
**What:** remove a line (approval for `LINE_VOID` + reason). Mark it `VOIDED` with who approved it. Never delete it.

**Done when:** the plan's testing checklist items for removing items all pass.

### Step 6.5: `GET /sales/:id`
The sale with its lines. Voided lines are included, marked `VOIDED`, so the screen can show them crossed out. They aren't counted in the totals.

### Step 6.6: `POST /sales/:id/discount`
**What:** an order discount (none, fixed, or percent). Up to 5% without approval; above that needs an approval token for `DISCOUNT`.

**Think about it:** a ₦5,000 fixed discount on a ₦6,000 sale is far more than 5%. How do you compare a *fixed* discount against the 5% limit?

### Step 6.7: `POST /sales/:id/void`
**What:** cancel the whole sale before payment (approval for `SALE_VOID` + reason). Status → `VOIDED`. It can't be done once there's an approved card payment. Why not? (The customer's money has already moved.)

---

## Phase 7: Getting paid

**Before you start (step 7.1):** write `005_payments.sql` (DB Ch. 6).

### Step 7.2, part 1: the `POST /sales/:id/payments` body
**Steps:** one Zod discriminated union for `CASH`, `CARD` and `TRANSFER` (TS Ch. 10). In the service, a `switch` on `method` with `assertNever` in the `default`.

### Step 7.2, part 2: Cash
**Steps**
1. Write the change calculation as a small pure function, with tests: exact amount, more than owed, less than owed.
2. Work out what's still owed (the total minus approved payments so far).
3. Save `tendered_kobo` (what was handed over) and `amount_kobo` = whichever is smaller: tendered or still owed (DB Ch. 6).
4. Return the payment, the change, and what's still owed.

**Done when:** ₦5,000 for ₦4,250 owed → change ₦750; ₦4,000 → saved, with ₦250 still owed.

### Steps 7.3–7.5: Card: the fake terminal + `GET /payments/:id/status`
**Steps**
1. Write `chargeCard` (TS Ch. 11).
2. The payment endpoint saves the payment as `PENDING` and returns **straight away**. It doesn't wait 3 seconds.
3. Then it calls `chargeCard` *without* `await`ing it in the request, and when the promise finishes, updates the payment to `APPROVED` or `DECLINED`. Add a `.catch` that logs errors, because nobody is waiting on this promise to report them.
4. `GET /payments/:id/status` returns the current status. The frontend asks every 2 seconds (TS Ch. 14).
5. The card amount can't be more than what's still owed. Only cash can be "too much".

**Why not just `await` the terminal inside the request?** A real terminal can take 30 seconds or more while the customer types their PIN. Holding an HTTP request open that long is fragile. The "start it, then check its status" pattern is how real payment systems work.

**Done when:** a card payment shows `PENDING`, then `APPROVED` after about 3 seconds; an amount ending in 13 kobo ends `DECLINED`, and the sale is still payable another way.

### Step 7.6: Transfer
The cashier types the bank reference shown on the customer's phone. Save it as `APPROVED` with that reference. A reference shorter than 4 characters → 400.

### Step 7.7: Split payments
Nothing new to build, if steps 7.2–7.6 always work out "still owed" from the approved payments. **Check:** ₦2,000 cash, then ₦2,250 card, on a ₦4,250 sale → nothing owed.

### Steps 7.8–7.9: `POST /sales/:id/complete`
**What:** the biggest endpoint. Read DB Ch. 6 and TS Ch. 12 first, and work out the order of the steps yourself before you look at DB Ch. 6's answer.

**Done when:**
- [ ] Stock down by the right amounts, one movement per line, receipt number with today's Lagos date.
- [ ] The **double-click test** in DB Ch. 6 passes. As a command, that's two requests started together:

```bash
curl -X POST "$API/sales/$SALE/complete" -H "Authorization: Bearer $TOKEN" & curl -X POST "$API/sales/$SALE/complete" -H "Authorization: Bearer $TOKEN"
```

- [ ] A sale with ₦250 still owed → 400 "Still owed: ₦250.00".
- [ ] Step 7.9: an automated test does the whole story (open shift → sale → scan 3 items → pay cash → complete → stock went down).

**Learn:** DB Ch. 3, 6; TS Ch. 12

### Step 7.8b: Receipt data: `GET /sales/:id/receipt`
**What:** everything the printed receipt needs in one response: shop details from `settings`, the sale, its active lines, payments, change, the cashier's name and the till code. The frontend only lays it out.

---

## Phase 8: Closing up and reports

### Steps 8.1–8.2: `GET /shifts/:id/x-report` and `POST /shifts/:id/close`
**Steps**
1. One repo function works out the expected cash, using plan rule 14: float + cash sales − cash refunds + pay-ins − pay-outs − drops. That's a few `COALESCE(SUM(...), 0)` queries (DB Ch. 6). The cash refunds part waits for Phase 9, so add it then.
2. **X-report:** the same numbers, and it changes nothing.
3. **Close:** body is `countedCashKobo`. Save expected, counted, the difference, `closed_at`, and status `CLOSED`, all in one `UPDATE`. A shift that's already closed → 409. Should a cashier be able to close a shift with an `OPEN` sale on it? Decide, and write it down.

**Done when:** the plan's example works: float ₦20,000 + cash sales ₦50,000 − refund ₦1,000, counted ₦68,500 → difference −₦500.

### Steps 8.3–8.6: Reports: daily, top products, cashiers, profit, shifts
**Steps:** each is one or two `GROUP BY` queries (DB Ch. 7), behind `requireRole('SUPERVISOR', 'ADMIN')`. Check `from` and `to` with Zod. For "per payment method" results, use `Record` so every method shows, even with 0 (TS Ch. 13).

**Done when:** for a day you set up by hand (2 cash sales, 1 card, 1 voided line), every number matches your paper.

### Step 8.7: Settings and audit log (admin)
- `GET /settings` and `PATCH /settings`: shop name, address, VAT rate, receipt footer. Update with `INSERT … ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, which means "insert, or if the key exists, change its value".
- `GET /audit-logs?from=&to=&action=`: a filtered list, built with the safe filter technique (DB Ch. 7).

### Step 8.8: `GET /sales?from=&to=&cashierId=&status=`
The sales history for supervisors, with optional filters (DB Ch. 7) and paging (like 4.3).

---

## Phase 9: Refunds

**Before you start (step 9.1):** write `006_refunds.sql`.

### Step 9.2: `GET /sales/receipt/:receiptNo`
Find a sale by its receipt number, with its lines and how many of each have already been refunded.

### Steps 9.3–9.4: `POST /sales/:id/refunds`
**What:** lines and quantities in, money back out. Needs a supervisor approval token for `REFUND`.

**Steps:** answer the three design questions in DB Ch. 8 first. Then, in one transaction:
1. Lock the sale.
2. For each line: check `refunded_qty + quantity <= quantity`.
3. Insert the refund and its items, add to `refunded_qty`, put the stock back with `REFUND` movements, and set the sale's status to `REFUNDED` or `PARTIALLY_REFUNDED`.
4. Write an audit row.

Then (step 9.4) go back to your expected-cash function from steps 8.1–8.2 and subtract cash refunds.

**Done when:** the refund items in the plan's testing checklist pass.

### Step 9.5: `GET /refunds?from=&to=`
A plain filtered list.

**🎉 The backend is finished.** Run your whole Thunder Client collection from top to bottom: one full day at the till.

---

## Phase 10: The frontend

Build the screens in this order. Each one only needs endpoints you already have. Keyboard shortcuts (plan 10.15) come last, once the screens work.

| Plan steps | Screen | Uses | The tricky part |
|---|---|---|---|
| 10.1–10.5 | API helper + login | `/auth/login`, `/auth/me` | Keep the token; on a 401, go back to login (TS Ch. 14) |
| 10.6 | Open shift | `/registers`, `/shifts/current`, `/shifts/open` | After login: no shift → this screen, a shift → checkout |
| 10.7 | Checkout: scan and cart | `/sales`, `/sales/:id/items` | The barcode box must **always** have focus (see below) |
| 10.8–10.9 | Checkout: totals, +, product search | `PATCH` item, `/products?search=` | Show the server's totals; don't calculate your own |
| 10.13 | Supervisor PIN popup | `/auth/verify-pin` | One popup used by remove, lower, discount, void and refund |
| 10.10 | Cash popup | payments (cash), complete | Quick-amount buttons; show the change in big numbers |
| 10.11 | Card popup | payments (card), `/payments/:id/status` | Ask every 2 seconds; stop when the popup closes |
| 10.12 | Split payment | payments | List what's paid so far, and what's still owed |
| 10.14 | Receipt | `/sales/:id/receipt` | Print layout (see below) |
| 10.16 | Close shift | x-report, close | Count cash by note: ₦1,000 × 12 … |
| 10.17 | Admin: products, categories, users, tills | Phase 3–5 endpoints | Plain forms and tables |
| 10.18 | Admin: sales history, refunds | Phase 8–9 endpoints | |
| 10.19–10.20 | Admin: reports, settings, audit log | Phase 8 endpoints | Charts |

**Keeping the barcode box focused.** A USB barcode scanner acts like a keyboard: it types the digits, then presses Enter, into whatever has focus. After every action (scan, popup closed, button clicked), put the focus back:

```tsx
const barcodeRef = useRef<HTMLInputElement>(null);
// after each action:
barcodeRef.current?.focus();
```

**Printing an 80 mm receipt.** Receipt printers use paper 80 mm wide. Tell the browser the page size, and hide everything except the receipt when printing:

```css
@media print {
  @page { size: 80mm auto; margin: 0; }
  body * { visibility: hidden; }
  .receipt, .receipt * { visibility: visible; }
  .receipt { position: absolute; top: 0; left: 0; width: 80mm; }
}
```

Then a "Print" button calls `window.print()`.

**Done when:** you can do the plan's section 1 story, all 12 steps, from the screen only, without opening Thunder Client.

---

## When you're stuck

1. Which step of A2 are you on? Go back to the last step that worked.
2. Re-read your six answers. Is the problem a case you didn't write down?
3. Try the query on its own in Neon's SQL Editor.
4. Ask Claude, saying which endpoint and how much help you want: *"BUILD_GUIDE step 6.3. Here are my six answers and my service. Don't fix it. What case am I missing?"*
