# Supermarket Checkout System (POS) — Full Project Plan

> Read this file from top to bottom. Each phase builds on the one before it.
> Tick the boxes `[x]` as you finish things. Never skip a phase.

**The four project files**

| File | Open it when… |
|---|---|
| **PROJECT_PLAN.md** (this file) | you want to know **what** the system does: tables, rules, endpoints, screens, and the checklist |
| [BUILD_GUIDE.md](BUILD_GUIDE.md) | you sit down to code: **how** to build the next step, with the same step numbers as the checklist below |
| [TYPESCRIPT_GUIDE.md](TYPESCRIPT_GUIDE.md) | a step needs a TypeScript idea you don't know yet |
| [DATABASE_GUIDE.md](DATABASE_GUIDE.md) | a step needs a table, a query or a database idea you don't know yet |

---

## 0. What is this thing called?

It is called a **POS system**. POS means **Point of Sale**.

- The machine at the ShopRite till is a **POS terminal** (or "till").
- The person using it is the **cashier**.
- The screen the cashier uses is the **register** or **checkout screen**.
- It is **not** a ticketing system. A ticketing system is for support requests or event tickets.

When you search online, use words like: *"POS system"*, *"point of sale app"*, *"retail checkout system"*.

---

## 1. The big picture (what happens at the till)

This is the whole story, in order. Your app must do every step.

1. Cashier logs in and **opens a shift**. They count the cash already in the drawer (the "float").
2. A customer comes with items.
3. Cashier **scans each barcode** (or types it, or searches by name).
4. The app finds the product and its price, then **adds it to the cart**.
5. The app keeps a **running total** on screen: subtotal, discount, VAT, total.
6. Cashier can **add more of an item**. To **remove an item**, **lower a quantity** or **apply a discount**, a supervisor must approve with their PIN (this stops theft).
7. Customer says how they will pay: **cash**, **card**, **transfer**, or a **mix** (split payment).
8. **If cash:** cashier types the amount given. App shows the **change** to give back.
9. **If card:** app sends the amount to the card machine (we will fake this first). It waits for "approved" or "declined".
10. When fully paid, the app **saves the sale**, **reduces the stock**, and **prints a receipt**.
11. At the end of the day, cashier **closes the shift**. They count the cash. The app shows if money is **missing or extra**.
12. A manager can see **reports**: sales today, best items, cash vs card, which cashier sold what.

If you can build all 12 steps, you have built a real POS.

---

## 2. Words you need to know (glossary)

| Word | Meaning |
|---|---|
| SKU | Stock Keeping Unit. Your own code for a product, e.g. `RICE-5KG`. |
| Barcode | The number under the black lines, e.g. `6151100012345`. A scanner reads it. |
| Cart / Basket | The items in the current sale, not yet paid. |
| Subtotal | Total of items **before** discount and tax. |
| VAT | Value Added Tax. In Nigeria it is **7.5%**. |
| Tender | A way to pay (cash, card, transfer). "Tendered" = amount the customer gave. |
| Change | Money given back. `change = tendered - total` |
| Void | Cancel a sale **before** it is paid, or cancel one line in the cart. |
| Refund / Return | Give money back **after** a sale is finished. |
| Shift | One cashier's working session on one till, from open to close. |
| Float | Cash put in the drawer at the start of a shift, for giving change. |
| Z-Report | End-of-shift / end-of-day summary report. |
| X-Report | Same as Z-Report but taken in the middle of the shift (does not close it). |
| Receipt number | A unique number on every receipt, e.g. `T01-20261212-0042`. |
| Kobo | 1/100 of a Naira. We store all money in kobo. |

---

## 3. Users and what they can do (roles)

| Action | Cashier | Supervisor | Admin |
|---|:-:|:-:|:-:|
| Log in, open/close own shift | ✅ | ✅ | ✅ |
| Scan items, take payment, print receipt | ✅ | ✅ | ✅ |
| Add an item / increase quantity | ✅ | ✅ | ✅ |
| Remove an item or lower its quantity (line void) | ❌ needs approval | ✅ | ✅ |
| Void a whole sale | ❌ needs approval | ✅ | ✅ |
| Give a discount above 5% | ❌ needs approval | ✅ | ✅ |
| Refund a sale | ❌ | ✅ | ✅ |
| Add / edit products and prices | ❌ | ❌ | ✅ |
| Add stock (restock) | ❌ | ✅ | ✅ |
| See reports | own shift only | ✅ | ✅ |
| Create users | ❌ | ❌ | ✅ |

**"Needs approval"** means: a supervisor types their PIN on the cashier's screen to allow it. This is how real tills work.

**Why line voids need approval:** a common till theft is "sweethearting". The cashier scans an item so the customer sees it, then removes it, and the customer (often a friend) walks out with it unpaid. Requiring a supervisor PIN, and keeping a record of every removed line, stops this.

**Lowering a quantity counts as a removal.** Changing Coke from 4 to 2 is the same as removing 2 Cokes, so it needs approval too. Otherwise the rule has a back door.

---

## 4. Tech stack (TypeScript everywhere, close to your Servana setup)

> **New to a TypeScript idea?** Open [TYPESCRIPT_GUIDE.md](TYPESCRIPT_GUIDE.md). It follows the same order as the phases below and teaches each idea when an endpoint first needs it, with the reasons behind it. It doesn't hand you the POS code.

| Part | Tool | Why |
|---|---|---|
| Language | **TypeScript** (backend and frontend) | Catches money and status mistakes before you run the code |
| Backend | Node.js + **Express 5** + `@types/express` | You already know Express. Express 5 also passes errors from `async` routes to your error handler for you |
| Run TS in dev | **tsx** (`tsx watch src/server.ts`) | Runs `.ts` files straight away, no build step while coding |
| Type check | **tsc --noEmit** | Finds type errors. Run it before every commit |
| Build for production | **tsup** | Turns your TS into one JS file to deploy |
| Database | **PostgreSQL**, hosted on **Neon** (free plan) | Money needs a reliable database. Neon runs Postgres in the cloud, so you don't need Docker. Its "branches" give you separate `dev` and `test` databases |
| Database access | **pg** (node-postgres) with **plain SQL**. No ORM | You write every query yourself, so you learn what really happens in the database. How-to: [DATABASE_GUIDE.md](DATABASE_GUIDE.md) |
| Migrations | Numbered `.sql` files + a small script you write (`npm run migrate`) | No extra tool. About 30 lines of code |
| Validation | **Zod** (instead of Joi) | Works like Joi, but also gives you the TypeScript type for free with `z.infer` |
| Auth | **JWT** + **bcrypt** | Login for staff; PIN for quick approval |
| Logging | **pino** | You already use it |
| Tests | **Vitest** + **supertest** | Like Jest (same `describe` / `it` / `expect`), but runs TypeScript with no extra setup. Money logic **must** be tested |
| Frontend | **React + Vite + TypeScript** | Same as Servana frontend |
| Receipt | Browser print with an 80mm CSS page (first), PDF later | Easy start |
| Card payment | **Fake card terminal** first, then **Paystack test mode** | Learn the flow safely |

---

## 5. THE MOST IMPORTANT RULE: how to handle money

Read this twice. Most beginner POS bugs come from here.

1. **Never use decimals for money.** `0.1 + 0.2` in JavaScript is `0.30000000000000004`.
2. **Store every amount as a whole number in kobo.**
   - ₦1,500.50 → store `150050`
   - Database column type: `Int` (or `BigInt` if totals get huge).
3. Only turn kobo into Naira **when showing it on screen or receipt**.
   - `formatNaira(150050)` → `"₦1,500.50"`
4. **The backend calculates the total. Never trust the total sent by the frontend.**
   The frontend can show a total, but the server re-adds everything itself.
5. **Copy the price into the sale line when you sell.** If the price of rice changes tomorrow, old receipts must still show the old price.
6. **Rounding:** when you calculate VAT or a % discount, round once, at the end, with `Math.round()`. Write down your rule and stick to it.

### The total formula (put this in one function, test it a lot)

```
line_total     = unit_price × quantity − line_discount
subtotal       = sum of all line_total
order_discount = (if any) fixed amount or % of subtotal
taxable        = subtotal − order_discount
vat            = round(taxable × 7.5 / 100)        ← if prices do NOT already include VAT
total          = taxable + vat
```

> **Decide now:** are your shelf prices VAT-inclusive (like most Nigerian shops) or not?
> Recommended: **VAT-inclusive**. Then `vat = round(total × 7.5 / 107.5)`, and you only *show* VAT on the receipt; it does not change the total.

### Cash change

```
change = amount_tendered − total
if change < 0  → "Not enough money. ₦X still needed."
```

---

## 6. The database (tables)

Each group of tables becomes one numbered SQL migration file (`001_users.sql`, `002_products.sql`, …). You write the SQL yourself: [DATABASE_GUIDE.md](DATABASE_GUIDE.md) teaches it chapter by chapter, in phase order. Add the files **one at a time**, in the phase that needs them.

The tables below describe each field in plain words. How they turn into SQL:

| Below it says | In SQL it is |
|---|---|
| `uuid` / `String (uuid)` | `UUID PRIMARY KEY DEFAULT gen_random_uuid()` |
| `String` | `TEXT` |
| `Int` | `INTEGER` |
| `Boolean` | `BOOLEAN` |
| `DateTime` | `TIMESTAMPTZ` (a time with a time zone) |
| `enum A / B / C` | `TEXT` with a `CHECK (x IN ('A','B','C'))` rule |
| `→ Category` | a foreign key: `category_id UUID REFERENCES categories(id)` |
| `optional` | the column allows `NULL` |

**Names:** the database uses `snake_case` (`price_kobo`, `created_at`). TypeScript uses `camelCase` (`priceKobo`). A small "mapper" function turns one into the other (TYPESCRIPT_GUIDE.md Chapter 6).

### All the tables at a glance

The system needs **15 tables**, plus one that your migration script makes for itself. "Why it exists" says which of these questions the table answers:
- **Thing**: something that must be remembered after the request ends
- **Many-of**: many of something that belong to one thing
- **History**: someone will later ask "who did this, and why?"
- **Rule**: a rule needs the system to remember something
- **Owner**: the shop owner changes it without a programmer

| # | Table (SQL name) | What it holds | Why it exists | Created in | First used at step |
|---|---|---|---|---|---|
| 1 | `users` | Staff: cashiers, supervisors, admins, with password and PIN hashes | Thing | `001_users.sql` | 3.3 login |
| 2 | `audit_logs` | One row for each sensitive action: price change, void, discount, refund | History | `001_users.sql` | 3.8b audit helper |
| 3 | `approval_token_uses` | The id of each supervisor approval that has been used | Rule: "an approval works only once" | `001_users.sql` | 3.8 / 6.4 approvals |
| 4 | `settings` | Shop name, address, VAT rate, receipt footer, discount limit… | Owner | `001_users.sql` | 7.8b receipt |
| 5 | `categories` | Product groups: Drinks, Grains… | Thing | `002_products.sql` | 4.2b |
| 6 | `products` | What the shop sells: barcode, price, stock count | Thing | `002_products.sql` | 4.3 |
| 7 | `stock_movements` | Every stock change: +24 restock, −2 sold, −1 damaged | History | `002_products.sql` | 4.6 restock |
| 8 | `registers` | The physical tills: T01, T02 | Thing | `003_registers_shifts.sql` | 5.1b |
| 9 | `shifts` | One cashier's session on one till, from opening to closing, with the cash count | Thing | `003_registers_shifts.sql` | 5.2 |
| 10 | `cash_movements` | Money into or out of the drawer that isn't a sale: pay-in, pay-out, drop | History | `003_registers_shifts.sql` | 5.4 |
| 11 | `sales` | One customer's purchase: status, totals, receipt number | Thing | `004_sales.sql` | 6.2 |
| 12 | `sale_items` | The lines of a sale (copies of name and price at the time of sale) | Many-of (sales) | `004_sales.sql` | 6.3 |
| 13 | `payments` | Each payment towards a sale: cash, card or transfer | Many-of (sales): one sale can be split | `005_payments.sql` | 7.2 |
| 14 | `refunds` | Money given back for a finished sale | Thing | `006_refunds.sql` | 9.3 |
| 15 | `refund_items` | Which lines, and how many, a refund covered | Many-of (refunds) | `006_refunds.sql` | 9.3 |
| — | `schema_migrations` | Which migration files have already run | Made by your `migrate.ts`, not by a migration | `migrate.ts` | 1.9 |

How they connect:

```
users ──< shifts >── registers
            │
            ├──< cash_movements
            └──< sales ──< sale_items >── products >── categories
                   │                            │
                   ├──< payments                └──< stock_movements
                   └──< refunds ──< refund_items >── sale_items
```

`A ──< B` means "one A has many B". For example, one sale has many sale items, and each sale item points back to its sale. Most tables also point to `users` (who did it, who approved it); those lines are left out to keep the picture readable.

The sections below list every field of every table.

### 6.1 `User`
| Field | Type | Notes |
|---|---|---|
| id | String (uuid) | |
| name | String | |
| email | String, unique | for admin login |
| passwordHash | String | bcrypt |
| pinHash | String | 4–6 digit PIN, bcrypt, for fast till login and approvals |
| role | enum `CASHIER` / `SUPERVISOR` / `ADMIN` | |
| isActive | Boolean | turn off instead of deleting |
| failedPinAttempts | Int | default 0. Wrong PINs in a row; reset to 0 on success |
| lockedUntil | DateTime, optional | set after 5 wrong PINs. Empty = not locked |
| createdAt | DateTime | |

### 6.2 `Category`
| id | name (e.g. "Drinks", "Grains") |

### 6.3 `Product`
| Field | Type | Notes |
|---|---|---|
| id | uuid | |
| sku | String, unique | `RICE-5KG` |
| barcode | String, unique, optional | what the scanner reads |
| name | String | |
| categoryId | → Category | |
| priceKobo | Int | selling price |
| costKobo | Int | what the shop paid (for profit reports) |
| taxable | Boolean | some items have no VAT |
| stockQty | Int | how many in the shop |
| lowStockAt | Int | warn when stock goes below this |
| soldByWeight | Boolean | stretch goal: tomatoes per kg (add it later, in its own migration) |
| isActive | Boolean | |
| createdAt / updatedAt | DateTime | |

### 6.4 `Register` (the physical till)
| id | name (e.g. "Till 01") | code (e.g. `T01`) | isActive |

### 6.5 `Shift`
| Field | Type | Notes |
|---|---|---|
| id | uuid | |
| registerId | → Register | |
| userId | → User | the cashier |
| openedAt | DateTime | |
| closedAt | DateTime, optional | null = still open |
| openingFloatKobo | Int | cash at start |
| expectedCashKobo | Int, optional | worked out by the app at close |
| countedCashKobo | Int, optional | what cashier actually counted |
| differenceKobo | Int, optional | counted − expected (negative = missing money) |
| status | enum `OPEN` / `CLOSED` | |

**Rule:** one register can only have **one OPEN shift** at a time. One cashier can only have one OPEN shift.

### 6.6 `Sale`
| Field | Type | Notes |
|---|---|---|
| id | uuid | |
| receiptNo | String, unique, optional | `T01-20261212-0042`. Empty while the sale is open; set when it's completed |
| shiftId | → Shift | |
| cashierId | → User | |
| status | enum `OPEN` / `COMPLETED` / `VOIDED` / `REFUNDED` / `PARTIALLY_REFUNDED` | |
| orderDiscountType | enum `NONE` / `FIXED` / `PERCENT` | the discount **rule**, so totals can be worked out again when items change |
| orderDiscountValue | Int | kobo for `FIXED`, whole percent (1–100) for `PERCENT`, 0 for `NONE` |
| subtotalKobo | Int | |
| discountKobo | Int | |
| vatKobo | Int | |
| totalKobo | Int | |
| paidKobo | Int | sum of payments |
| changeKobo | Int | |
| createdAt / completedAt | DateTime | |
| voidedById / voidReason | optional | who voided and why |

### 6.7 `SaleItem` (one line on the receipt)
| Field | Type | Notes |
|---|---|---|
| id | uuid | |
| saleId | → Sale | |
| productId | → Product | |
| nameSnapshot | String | copy of product name at sale time |
| unitPriceKobo | Int | **copy** of price at sale time |
| taxable | Boolean | **copy** of the product's taxable flag, needed to work out VAT |
| quantity | Int | |
| discountKobo | Int | line discount |
| lineTotalKobo | Int | |
| refundedQty | Int | default 0 |
| status | enum `ACTIVE` / `VOIDED` | removed lines are **marked VOIDED, never deleted** |
| voidedQty | Int | default 0. How many were taken off (for "lower quantity") |
| voidedById | → User, optional | the supervisor who approved |
| voidReason | String, optional | e.g. "customer changed mind", "scanned twice" |

**Why keep voided lines?** So reports can show **how many line voids each cashier makes**. A cashier with far more voids than everyone else is a warning sign.

### 6.8 `Payment`
| Field | Type | Notes |
|---|---|---|
| id | uuid | |
| saleId | → Sale | |
| method | enum `CASH` / `CARD` / `TRANSFER` | |
| amountKobo | Int | |
| tenderedKobo | Int, optional | cash only: what customer handed over |
| status | enum `PENDING` / `APPROVED` / `DECLINED` | |
| reference | String, optional | card/transfer reference from the provider |
| cardLast4 | String, optional | **only last 4 digits. Never store full card numbers.** |
| createdAt | DateTime | |

### 6.9 `Refund` and `RefundItem`
- `Refund`: id, saleId, shiftId (the shift that paid the money back, so close-shift can count it), approvedById, reason, totalKobo, method (cash back / card reversal), createdAt
- `RefundItem`: id, refundId, saleItemId, quantity, amountKobo

### 6.10 `StockMovement` (history of every stock change)
| id | productId | change (+10 / −2) | reason enum `SALE` / `REFUND` / `RESTOCK` / `ADJUSTMENT` / `DAMAGE` | saleId (optional) | userId | note (optional, e.g. why an adjustment was made) | createdAt |

**Rule:** never change `Product.stockQty` without also writing a `StockMovement`. Do both in **one transaction**.

### 6.11 `CashMovement` (money in/out of the drawer that is not a sale)
| id | shiftId | type `PAY_IN` / `PAY_OUT` / `DROP` | amountKobo | reason | userId | createdAt |

Example: supervisor takes ₦50,000 out of a full drawer to the safe = `DROP`.

### 6.12 `AuditLog`
| id | userId | action (e.g. `LINE_VOIDED`, `SALE_VOIDED`, `PRICE_CHANGED`, `DISCOUNT_APPROVED`) | entity | entityId | details (JSON) | createdAt |

### 6.13 `Setting` (things the owner can change without a programmer)
| key | value |
|---|---|

One row per setting. Every value is stored as text; your code turns it into a number where needed, and checks it with Zod.

| key | example value | used by |
|---|---|---|
| `shop_name` | `FreshMart Supermarket` | receipt |
| `shop_address` | `12 Allen Avenue, Ikeja, Lagos` | receipt |
| `shop_phone` | `0800 000 0000` | receipt |
| `receipt_footer` | `Thank you for shopping with us!` | receipt |
| `vat_rate_percent` | `7.5` | totals |
| `discount_limit_percent` | `5` | discounts above this need approval |
| `allow_negative_stock` | `true` | plan rule 4 |

### 6.14 `ApprovalTokenUse` (each supervisor approval works once)
| Field | Type | Notes |
|---|---|---|
| jti | String, **primary key** | the unique id inside the approval token. Primary key = the database refuses the same id twice |
| usedAt | DateTime | |

### 6.15 `schema_migrations` (made by your migration script)
| name | runAt |

You don't write a migration for this one. `migrate.ts` creates it on its first run (DATABASE_GUIDE.md Chapter 1).

---

## 7. Backend API (every endpoint)

All routes start with `/api/v1`. All need a valid JWT except login.

### Auth
| Method | Path | Who | What it does |
|---|---|---|---|
| POST | `/auth/login` | anyone | email + password → token |
| POST | `/auth/pin-login` | anyone | register code + PIN → token (fast till login) |
| POST | `/auth/verify-pin` | logged in | supervisor PIN check for approvals → short approval token |
| GET | `/auth/me` | logged in | who am I |

### Users (Admin)
| GET `/users` | POST `/users` | PATCH `/users/:id` | PATCH `/users/:id/deactivate` |

### Categories & Products
| Method | Path | Who | What |
|---|---|---|---|
| GET | `/categories` | all | list |
| POST | `/categories` | admin | create |
| GET | `/products?search=&category=&page=` | all | list / search by name |
| GET | `/products/barcode/:code` | all | **find by barcode (used on every scan, must be fast)** |
| GET | `/products/:id` | all | one product |
| POST | `/products` | admin | create |
| PATCH | `/products/:id` | admin | edit (price change → audit log) |
| POST | `/products/:id/restock` | supervisor | add stock |
| POST | `/products/:id/adjust` | supervisor | fix stock count (damage, theft) |
| GET | `/products/low-stock` | supervisor | items below `lowStockAt` |

### Registers & Shifts
| Method | Path | What |
|---|---|---|
| GET | `/registers` | list tills |
| POST | `/shifts/open` | body: `registerId`, `openingFloatKobo` |
| GET | `/shifts/current` | my open shift |
| POST | `/shifts/:id/cash-movements` | pay in / pay out / drop |
| GET | `/shifts/:id/x-report` | mid-shift summary |
| POST | `/shifts/:id/close` | body: `countedCashKobo` → returns Z-report |

### Sales (the heart of the app)
| Method | Path | What |
|---|---|---|
| POST | `/sales` | start a new empty sale (status `OPEN`) |
| GET | `/sales/:id` | sale with items, payments, totals |
| POST | `/sales/:id/items` | body: `productId` or `barcode`, `quantity` → adds line, returns new totals |
| PATCH | `/sales/:id/items/:itemId` | change quantity or line discount. **Raising** quantity: no approval. **Lowering** quantity or adding a discount: needs approval token + reason |
| POST | `/sales/:id/items/:itemId/void` | remove a line: needs approval token + reason. Marks it `VOIDED` (not a real delete) |
| POST | `/sales/:id/discount` | order discount (needs approval token if above limit) |
| POST | `/sales/:id/payments` | add a payment (cash / card / transfer) |
| POST | `/sales/:id/complete` | finish sale: check fully paid, reduce stock, set receipt no. |
| POST | `/sales/:id/void` | cancel (needs approval token + reason) |
| POST | `/sales/:id/hold` | stretch: park sale, serve next customer |
| GET | `/sales?from=&to=&cashier=&status=` | list (supervisor) |
| GET | `/sales/receipt/:receiptNo` | find a sale by receipt number |
| GET | `/sales/:id/receipt` | receipt data (or PDF later) |

### Refunds
| POST `/sales/:id/refunds` | body: items + quantities + reason + approval token |
| GET `/refunds?from=&to=` | list |

### Card payment (fake first)
| POST | `/payments/card/initiate` | sends amount to "terminal", returns `PENDING` + reference |
| GET | `/payments/:id/status` | frontend checks every 2 seconds until `APPROVED` / `DECLINED` |
| POST | `/payments/webhook` | later, for Paystack: provider tells you the result |

### Reports (supervisor/admin)
| GET `/reports/daily?date=` | total sales, count, average basket, cash vs card vs transfer |
| GET `/reports/top-products?from=&to=` | best sellers |
| GET `/reports/cashiers?from=&to=` | sales per cashier, **line voids and sale voids per cashier**, and who approved them |
| GET `/reports/profit?from=&to=` | revenue − cost |
| GET `/reports/shifts?from=&to=` | all Z-reports, cash differences |

### Settings & Audit
| GET/PATCH `/settings` (admin) | GET `/audit-logs?from=&to=&action=` (admin) |

---

## 8. Business rules (the app must enforce these)

Write each one as a test.

1. You cannot start a sale without an **open shift**.
2. You cannot add an item that is **inactive**.
3. Quantity must be **1 or more**.
4. If stock would go below 0: **warn but allow** (real shops sell items not yet counted). Make this a setting.
5. You cannot **complete** a sale if `paidKobo < totalKobo`.
6. **Only cash** can be more than what's owed (that gives change). Card amount must be ≤ amount still owed.
7. You cannot edit items **after** a sale is `COMPLETED`. Use a refund instead.
8. Completing a sale must happen in **one database transaction**: set status, write receipt number, reduce stock, write stock movements. If any step fails, **nothing** is saved.
9. Receipt numbers must be **unique and in order** per register per day.
10. A refund cannot be more than what was paid, and cannot refund the same item twice.
11. Removing a line, lowering a quantity, voiding a sale, a big discount, and a refund all need a **supervisor approval token** and a reason. Write an audit log each time (`LINE_VOIDED`, `SALE_VOIDED`, ...).
12. A supervisor cannot approve their **own** till actions; another supervisor must approve. (Stops the boss stealing too.)
13. An approval token works for **one action only**. After it is used, it is dead.
14. Closing a shift: `expectedCash = float + cash sales − cash refunds + pay-ins − pay-outs − drops`.
15. A cashier cannot see or change another cashier's open sale.
16. Never delete sales, sale lines, payments or users. Change their **status** instead.

---

## 9. Frontend screens

### 9.1 Login screen
- Email + password **or** choose till + type PIN (big number pad).

### 9.2 Open shift screen
- Pick register, type opening float, button "Open Shift".

### 9.3 Checkout screen (the main one, spend the most time here)
Layout idea:

```
┌─────────────────────────────────────┬──────────────────────┐
│ [ Scan or type barcode ........ ]   │  Subtotal  ₦12,400.00│
│                                     │  Discount     −₦0.00 │
│  Item            Qty  Price  Total  │  VAT (incl.) ₦865.12 │
│  Golden Penny Rice 5kg               │  ──────────────────  │
│                   1  ₦9,500 ₦9,500  │  TOTAL   ₦12,400.00  │
│  Coca-Cola 50cl   4  ₦  725 ₦2,900  │                      │
│                                     │ [ CASH ] [ CARD ]    │
│                                     │ [ TRANSFER ] [SPLIT] │
│                                     │                      │
│ [−] [+] [Remove] [Discount] [Void]  │ [ Hold ] [ Search ]  │
└─────────────────────────────────────┴──────────────────────┘
```

Rules for this screen:
- The barcode box must **always have focus**, so the scanner can type into it any time.
- Big buttons. Big total. Cashiers work fast.
- **Keyboard shortcuts**: `F2` search, `F4` cash, `F5` card, `Del` remove line (opens the supervisor PIN popup), `Esc` cancel.
- Show an error sound/flash when a barcode is not found.

### 9.4 Cash payment modal
- Shows total due.
- Quick buttons: exact, ₦1,000, ₦2,000, ₦5,000, ₦10,000.
- Number pad to type amount.
- Shows **change** in big letters. "Complete" button.

### 9.5 Card payment modal
- Shows "Waiting for card…" spinner.
- Then "Approved ✓" or "Declined ✗ — try again / choose another method".

### 9.6 Split payment modal
- List of payments added so far, amount still owed, add another payment.

### 9.7 Receipt screen
- Preview + "Print" + "New Sale" button.

### 9.8 Close shift screen
- Type counted cash (optional: count by note: ₦1000 × 12, ₦500 × 7 … app adds it up).
- Shows expected vs counted vs difference. Prints Z-report.

### 9.9 Admin / back-office screens
- Products list + add/edit form + restock
- Categories
- Users
- Registers
- Sales history + search by receipt number + refund button
- Reports dashboard (charts)
- Settings (shop name, address, VAT, receipt footer)
- Audit log

---

## 10. What the receipt looks like

```
        FRESHMART SUPERMARKET
     12 Allen Avenue, Ikeja, Lagos
          Tel: 0800 000 0000
----------------------------------------
Receipt: T01-20261212-0042
Date:    12/12/2026  14:32
Cashier: Ada        Till: T01
----------------------------------------
Golden Penny Rice 5kg
   1 x 9,500.00              9,500.00
Coca-Cola 50cl
   4 x 725.00                2,900.00
----------------------------------------
Subtotal                    12,400.00
Discount                         0.00
TOTAL                    ₦  12,400.00
VAT 7.5% (included)            865.12
----------------------------------------
Cash                        15,000.00
Change                       2,600.00
----------------------------------------
Items: 5
   Thank you for shopping with us!
   Goods sold are not returnable
     after 7 days with receipt.
        [ QR code of receipt no. ]
```

How to print it:
1. **First:** a React page sized 80mm wide with `@media print` CSS, then `window.print()`.
2. **Later:** generate a PDF on the server.
3. **Stretch:** send ESC/POS commands to a real thermal printer.

---

## 11. Card payment — how it really works, and how we fake it

**Real life:** the till does **not** read the card. A separate card machine (from a bank or Moniepoint/Opay/Paystack) does. The till sends the amount, the machine talks to the bank, then answers "approved" or "declined".

**Our plan:**
1. **Fake terminal (Phase 6).** A small service in your backend. When you call "initiate", it waits 3 seconds then returns approved (or declined if amount ends in `13` kobo, so you can test failures).
2. **Paystack test mode (Phase 11, stretch).** Use their test keys only. Customer pays with a test card on a payment page. Paystack calls your `/payments/webhook`. You **verify the webhook signature** before trusting it.

Safety rules:
- **Never** store full card numbers, CVV or PIN. Only `last4` and the provider's reference.
- Keep secret keys in `.env`, never in Git.
- A payment is only real when the **server** confirms it, never because the frontend says so.

---

## 12. Folder structure

```
pos-system/
├── PROJECT_PLAN.md          ← this file
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── .env.example
│   ├── db/
│   │   └── migrations/      ← 001_users.sql, 002_products.sql, … (plain SQL)
│   ├── src/
│   │   ├── server.ts        ← starts the app (listen on a port)
│   │   ├── app.ts           ← builds the Express app (tests import this)
│   │   ├── types/
│   │   │   └── express.d.ts ← adds `req.user` to Express's Request type
│   │   ├── config/
│   │   ├── db/
│   │   │   ├── pool.ts          ← one shared connection pool
│   │   │   ├── transaction.ts   ← withTransaction() helper
│   │   │   ├── migrate.ts       ← runs new .sql files in order
│   │   │   └── seed.ts          ← sample products, users, tills
│   │   ├── middleware/      ← auth, role check, error handler, validate
│   │   ├── lib/
│   │   │   ├── money.ts     ← Kobo type, kobo helpers, formatNaira
│   │   │   └── totals.ts    ← calculateTotals() — the formula from section 5
│   │   ├── modules/
│   │   │   ├── auth/        ← auth.routes.ts, auth.controller.ts, auth.service.ts, auth.schemas.ts (Zod)
│   │   │   ├── products/    ← …plus products.repo.ts: the SQL queries live in *.repo.ts files only
│   │   │   ├── users/
│   │   │   ├── shifts/
│   │   │   ├── sales/
│   │   │   ├── payments/
│   │   │   ├── refunds/
│   │   │   ├── reports/
│   │   │   └── settings/
│   │   └── services/
│   │       └── fakeCardTerminal.ts
│   └── tests/
│       ├── unit/            ← money.test.ts, totals.test.ts
│       └── integration/     ← full checkout flow with supertest
└── frontend/
    ├── package.json
    └── src/
        ├── api/             ← fetch functions
        ├── lib/money.ts     ← formatNaira
        ├── contexts/        ← AuthContext, ShiftContext
        ├── pages/
        │   ├── Login.tsx
        │   ├── OpenShift.tsx
        │   ├── Checkout.tsx
        │   ├── Receipt.tsx
        │   ├── CloseShift.tsx
        │   └── admin/...
        └── components/
            ├── CartTable.tsx
            ├── TotalsPanel.tsx
            ├── NumPad.tsx
            ├── CashModal.tsx
            ├── CardModal.tsx
            └── ApprovalPinModal.tsx
```

---

## 13. Build order — step by step

Each step is small. Finish it, test it, commit it, then move on.
**For how to build each step, open [BUILD_GUIDE.md](BUILD_GUIDE.md) at the same step number.**
Commit message idea: `phase-4: add products table and seed`.

### Phase 1 — Set up (½ day)
- [ ] 1.1 Make folder `pos-system`, run `git init`.
- [ ] 1.2 Make `backend/` and run `npm init -y`. Set `"type": "module"`.
- [ ] 1.3 Install: `express cors dotenv zod jsonwebtoken bcrypt pino pino-http pg`
- [ ] 1.4 Install dev: `typescript tsx tsup vitest supertest eslint typescript-eslint prettier`
- [ ] 1.4b Install types: `@types/node @types/express @types/cors @types/jsonwebtoken @types/bcrypt @types/supertest @types/pg`
- [ ] 1.4c Make `tsconfig.json` with `"strict": true`. TYPESCRIPT_GUIDE.md Chapter 1 explains the settings that matter and why.
- [ ] 1.4d Add scripts to `package.json`: `"dev": "tsx watch src/server.ts"`, `"typecheck": "tsc --noEmit"`, `"test": "vitest"`, `"build": "tsup src/server.ts --format esm"`, `"start": "node dist/server.js"`, `"migrate": "tsx src/db/migrate.ts"`, `"seed": "tsx src/db/seed.ts"`.
- [ ] 1.5 Sign up at **neon.tech** and create a project called `pos-system`, with `dev` and `test` branches (DATABASE_GUIDE.md Chapter 1 walks you through it). Pick a Europe region; it's the closest to Nigeria.
- [ ] 1.6 Make `.env` with `DATABASE_URL` (the **pooled** string of the `dev` branch), `JWT_SECRET` (a long random string) and `PORT=4000`. Make `.env.example` with fake values. Check `.env` is in `.gitignore`.
- [ ] 1.7 Write `src/config/env.ts`, `src/app.ts` and `src/server.ts`, with one route: `GET /api/v1/health` → `{ ok: true }`.
- [ ] 1.8 Add the error handler (returns JSON `{ error: { code, message } }`) and a JSON 404 for unknown URLs.
- [ ] 1.9 Write `src/db/pool.ts` and `src/db/migrate.ts` (DATABASE_GUIDE.md Chapter 1), and an empty `db/migrations/` folder. To see your tables, use Neon's **Tables** page and **SQL Editor**. (The transaction helper comes in Phase 4, when restocking first needs it.)
- [ ] 1.10 Run `npm run dev`. Open `http://localhost:4000/api/v1/health`. Run `npm run typecheck`: no errors. ✅ Commit.

### Phase 2 — How to build every endpoint from here on (read once)
There's no separate "money phase". You build each helper **when the first endpoint needs it**:
- the money type and "format as ₦" arrive with `POST /products` (step 4.5)
- `calculateTotals()` and its tests arrive with `POST /sales/:id/items` (step 6.3)
- cash change arrives with `POST /sales/:id/payments` (step 7.2)

For every endpoint from Phase 3 on:
- [ ] 2.1 Before coding, write its six answers in `notes/endpoints.md` (TYPESCRIPT_GUIDE.md, Chapter 0): who calls it, what comes in, what must be true, what changes in the database, what goes out, what can go wrong.
- [ ] 2.2 Write the types and empty functions first. Run `npm run typecheck`.
- [ ] 2.3 Fill in the bodies. Write tests for anything with money or rules in it.

### Phase 3 — Users and login (1 day)
- [ ] 3.1 Write `db/migrations/001_users.sql` (users, audit_logs, approval_token_uses, settings). Run `npm run migrate`. Open Neon's **Tables** page (on the `dev` branch) and check the tables are there.
- [ ] 3.2 In `src/db/seed.ts`, add one admin, one supervisor, two cashiers (with PINs). Run `npm run seed`.
- [ ] 3.3 `POST /auth/login` (email + password → JWT with `id` and `role`).
- [ ] 3.4 `requireAuth` middleware (checks JWT).
- [ ] 3.5 `requireRole('ADMIN')` middleware.
- [ ] 3.6 `GET /auth/me`.
- [ ] 3.7 `POST /auth/pin-login`.
- [ ] 3.8 `POST /auth/verify-pin` → returns a **5-minute approval token** that says "supervisor X approved".
- [ ] 3.8b An audit-log helper (`writeAudit`) that later steps reuse.
- [ ] 3.9 Users CRUD for admin.
- [ ] 3.10 Add rate limit on login (stop PIN guessing). ✅ Tests + commit.

### Phase 4 — Products and stock (1–2 days)
- [ ] 4.1 Write `002_products.sql` (categories, products, stock_movements). Run `npm run migrate`.
- [ ] 4.1b Write `products.repo.ts`: row type, `toProduct()` mapper, and the queries (DATABASE_GUIDE.md Chapter 3, TYPESCRIPT_GUIDE.md Chapter 6).
- [ ] 4.2 Seed ~30 real-looking products with barcodes (rice, Indomie, Peak milk, Coke, bread, eggs…).
- [ ] 4.2b `GET /categories` and `POST /categories`.
- [ ] 4.3 `GET /products` with search + pagination.
- [ ] 4.4 `GET /products/barcode/:code` (the `UNIQUE` on `barcode` already makes it fast).
- [ ] 4.5 Create / edit product (admin). Price change → write a row to `audit_logs`.
  - This is the first endpoint with money. Read plan section 5, then TYPESCRIPT_GUIDE.md Chapter 5.
  - Build `src/lib/money.ts` here: a `Kobo` type, its checking function, and "format kobo as ₦". Test them.
  - Decide: does the API accept kobo (whole numbers) or Naira text? (Chapter 5 helps you decide.)
- [ ] 4.6 `POST /products/:id/restock` → updates stock **and** writes `StockMovement` in one transaction. **Build `src/db/transaction.ts` here** (DATABASE_GUIDE.md Chapter 3).
- [ ] 4.7 `POST /products/:id/adjust` (same idea, reason required).
- [ ] 4.8 `GET /products/low-stock`. ✅ Tests + commit.

### Phase 5 — Registers and shifts (1 day)
- [ ] 5.1 Write `003_registers_shifts.sql` (registers, shifts, cash_movements). Migrate. Seed `T01`, `T02`.
- [ ] 5.1b `GET /registers` (for the "Open shift" screen).
- [ ] 5.2 `POST /shifts/open` (check rules: one open shift per till and per cashier).
- [ ] 5.3 `GET /shifts/current`.
- [ ] 5.4 `POST /shifts/:id/cash-movements`.
- [ ] 5.5 Leave close + reports for Phase 8 (need sales first). ✅ Tests + commit.

### Phase 6 — Sales: the cart (2 days) ⭐ the core
- [ ] 6.1 Write `004_sales.sql` (sales, sale_items). Migrate.
- [ ] 6.2 `POST /sales` (needs open shift).
- [ ] 6.3 `POST /sales/:id/items`:
  - find product by barcode or id
  - if same product already in cart → increase quantity instead of new line
  - copy name + price into the line
  - recalculate totals and save them on the sale
  - **This is where you build `src/lib/totals.ts`** (TYPESCRIPT_GUIDE.md Chapter 8). Write its tests first, with numbers worked out by hand:
    - [ ] empty cart → all zero
    - [ ] one item, qty 3
    - [ ] voided line is ignored
    - [ ] line discount
    - [ ] order discount (fixed and %)
    - [ ] item that is not taxable
    - [ ] rounding cases (e.g. ₦333.33 × 3)
- [ ] 6.4 `PATCH` item: raising quantity is free; lowering quantity needs an approval token + reason.
- [ ] 6.4b `POST /sales/:id/items/:itemId/void`: approval token + reason, mark line `VOIDED`, audit log. Recalculate totals every time (voided lines count as 0).
- [ ] 6.4c Make approval tokens **single-use** (save each used token id).
- [ ] 6.5 `GET /sales/:id` returns full sale (voided lines shown greyed out, not counted).
- [ ] 6.6 `POST /sales/:id/discount` (check approval token if above 5%).
- [ ] 6.7 `POST /sales/:id/void` (approval token + reason + audit log). ✅ Tests + commit.

### Phase 7 — Payments and completing a sale (2 days)
- [ ] 7.1 Write `005_payments.sql`. Migrate.
- [ ] 7.2 `POST /sales/:id/payments` for **CASH**: save `tenderedKobo`, work out change. Write the change calculation as a small pure function with tests (exact amount, more, not enough). See TYPESCRIPT_GUIDE.md Chapter 10.
- [ ] 7.3 Write `fakeCardTerminal.ts` (TYPESCRIPT_GUIDE.md Chapter 11).
- [ ] 7.4 **CARD**: create payment as `PENDING`, call fake terminal, update to `APPROVED`/`DECLINED`.
- [ ] 7.5 `GET /payments/:id/status`.
- [ ] 7.6 **TRANSFER**: cashier types the bank reference, payment saved as `APPROVED` (manual check).
- [ ] 7.7 Split payment: allow many payments until `paidKobo >= totalKobo`.
- [ ] 7.8 `POST /sales/:id/complete` in **one transaction**:
  - [ ] check fully paid (only approved payments count)
  - [ ] make receipt number
  - [ ] reduce stock + write `StockMovement` for each line
  - [ ] status → `COMPLETED`, set `completedAt`
- [ ] 7.8b `GET /sales/:id/receipt`: everything the printed receipt needs, in one response.
- [ ] 7.9 Integration test: open shift → new sale → scan 3 items → pay cash → complete → stock went down. ✅ Commit.

### Phase 8 — Close shift and reports (1–2 days)
- [ ] 8.1 `GET /shifts/:id/x-report`.
- [ ] 8.2 `POST /shifts/:id/close` (formula from rule 14, save difference).
- [ ] 8.3 `GET /reports/daily`.
- [ ] 8.4 `GET /reports/top-products`.
- [ ] 8.5 `GET /reports/cashiers`.
- [ ] 8.6 `GET /reports/profit` and `GET /reports/shifts`.
- [ ] 8.7 `GET`/`PATCH /settings` and `GET /audit-logs` (admin).
- [ ] 8.8 `GET /sales` with filters (sales history). ✅ Tests + commit.

### Phase 9 — Refunds (1 day)
- [ ] 9.1 Write `006_refunds.sql` (refunds, refund_items). Migrate.
- [ ] 9.2 `GET /sales/receipt/:receiptNo` to find the old sale.
- [ ] 9.3 `POST /sales/:id/refunds` in one transaction: check quantities, put stock back, update `refundedQty`, set sale status, audit log.
- [ ] 9.4 Make sure close-shift counts cash refunds.
- [ ] 9.5 `GET /refunds` with a date filter. ✅ Tests + commit.

**🎉 Backend done. You can now run a whole sale with Postman/Thunder Client.**

### Phase 10 — Frontend (5–7 days)
- [ ] 10.1 `npm create vite@latest frontend -- --template react-ts`. Add React Router. Keep `"strict": true` in its tsconfig.
- [ ] 10.2 `src/api/client.ts` (adds the JWT to every request, handles 401 → logout). Write one generic `api<T>()` helper (TYPESCRIPT_GUIDE.md Chapter 14).
- [ ] 10.3 `lib/money.ts` with `formatNaira`.
- [ ] 10.4 Login page (email/password + PIN pad).
- [ ] 10.5 AuthContext + protected routes by role.
- [ ] 10.6 Open shift page.
- [ ] 10.7 Checkout page — part 1: barcode box with autofocus, add item, cart table.
- [ ] 10.8 Checkout page — part 2: totals panel, `+` button, and `−` / Remove buttons that open the supervisor PIN popup.
- [ ] 10.9 Product search popup (F2).
- [ ] 10.10 Cash modal with number pad and change.
- [ ] 10.11 Card modal that checks status every 2 seconds.
- [ ] 10.12 Split payment.
- [ ] 10.13 Supervisor PIN approval popup (for line void, lower quantity, sale void, discount). Asks for a reason from a short list.
- [ ] 10.14 Receipt page with 80mm print CSS.
- [ ] 10.15 Keyboard shortcuts.
- [ ] 10.16 Close shift page with cash count by note.
- [ ] 10.17 Admin: products, categories, users, registers.
- [ ] 10.18 Admin: sales history + refund flow.
- [ ] 10.19 Admin: reports dashboard with charts.
- [ ] 10.20 Admin: settings + audit log. ✅ Commit after each page.

### Phase 11 — Stretch goals (pick any, after everything above works)
- [ ] Real **barcode scanner**: a USB scanner acts like a keyboard; it types the number + Enter. Your autofocused box already supports it. 🎉
- [ ] Use your **phone camera** as a scanner (library: `html5-qrcode` or `zxing`).
- [ ] **Paystack test mode** + signed webhook.
- [ ] **Hold / recall** a sale.
- [ ] Items **sold by weight** (price per kg).
- [ ] **Promotions**: "buy 2 get 1 free", happy-hour prices.
- [ ] **Customer loyalty** points by phone number.
- [ ] **Customer display**: second screen showing items and total.
- [ ] **Offline mode**: keep selling when internet is down, sync later (hard — save for last).
- [ ] Print to a real **thermal printer** (ESC/POS).
- [ ] **Email/SMS receipt**.
- [ ] **Multiple branches**.
- [ ] Deploy: backend on Render/Railway, database on Neon (`main` branch), frontend on Vercel.

---

## 14. Testing checklist (do these by hand before calling it "done")

- [ ] Scan the same item twice → quantity becomes 2, not two lines.
- [ ] Scan a barcode that does not exist → clear error, cart unchanged.
- [ ] Pay ₦5,000 cash for a ₦4,250 sale → change ₦750.
- [ ] Pay ₦4,000 cash for a ₦4,250 sale → cannot complete, shows ₦250 owed.
- [ ] Split: ₦2,000 cash + ₦2,250 card → completes, receipt shows both.
- [ ] Card declined → sale stays open, can try another method.
- [ ] Cashier tries void without PIN → blocked. With supervisor PIN → works, audit log written.
- [ ] Price of an item changes → old receipt still shows old price.
- [ ] Refund 1 of 4 Cokes → stock +1, sale `PARTIALLY_REFUNDED`. Try to refund 4 more → blocked.
- [ ] Close shift: float ₦20,000 + cash sales ₦50,000 − refund ₦1,000, counted ₦68,500 → difference −₦500.
- [ ] Two tabs try to open a shift on the same till → second one fails.
- [ ] Turn off the database in the middle of "complete" → nothing half-saved.
- [ ] Wrong PIN 5 times → locked out for a while.
- [ ] Cashier presses Remove on a line → PIN popup appears. Cancel → line stays.
- [ ] Supervisor PIN + reason → line shows as voided, total goes down, audit log has `LINE_VOIDED`.
- [ ] Cashier lowers Coke from 4 to 2 without PIN → blocked.
- [ ] Reuse the same approval token for a second removal → blocked.
- [ ] Cashiers report shows the line void against the right cashier and supervisor.

---

## 15. Rough timeline (part-time, ~2 hrs a day)

| Week | Goal |
|---|---|
| 1 | Phases 1–4 (setup, login, products; money arrives with products) |
| 2 | Phases 5–7 (shifts, cart, payments) |
| 3 | Phases 8–9 (reports, refunds) + Postman collection |
| 4–5 | Phase 10 (frontend) |
| 6 | Testing checklist, README, deploy, demo video |

---

## 16. For your portfolio / CV

When you finish, your README should show:
- A short demo GIF of a full sale, from scan to receipt.
- The database diagram. DBeaver and pgAdmin can draw one from your database, or draw it at dbdiagram.io.
- What you learned: **integer money**, **writing SQL by hand (no ORM)**, **database transactions and row locking**, **role-based access with supervisor override**, **audit logging**, **payment status flow**.

These are exactly the things interviewers for fintech and retail jobs ask about.

---

## 17. When you are stuck

1. Go back to **section 1** (the big picture). Which step are you on?
2. Go to **section 8** (rules). Is a rule being broken?
3. Write a small test for the thing that is not working.
4. Ask Claude: *"I'm on Phase X step Y of my POS plan, here is my code and the error."*
