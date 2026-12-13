# Learning PostgreSQL by Building the POS (no ORM)

This guide does **not** give you the POS tables or queries. You write those.

It teaches the SQL and database ideas you need, at the moment an endpoint first needs them, in the same order as the phases in [PROJECT_PLAN.md](PROJECT_PLAN.md). Each chapter has the same parts as [TYPESCRIPT_GUIDE.md](TYPESCRIPT_GUIDE.md):

- **Picture it**: what the endpoint needs from the database
- **The idea**: the SQL feature, and **why** it exists
- **A small example** from a library database, not a till
- **Your turn**: what to write in your own project
- **Check yourself**: how to prove it works, often by trying to put **bad** data in and watching the database refuse
- **Stuck?**: hints in folds. Try first

Plan section 6 already lists every table and its fields in plain words. Your job is to turn those into SQL, one chapter at a time.

---

## The four big ideas

1. **The database is the last line of defence.** Your code will have bugs, and sometimes two requests arrive at the same moment. Rules written *into the database* (`NOT NULL`, `UNIQUE`, `CHECK`, foreign keys) still hold when your code fails. Put every rule you can in both places: in your code for a friendly message, and in the database as the guarantee.
2. **Data never goes inside the SQL text.** Values travel separately, as `$1, $2…`. That one habit stops SQL injection completely.
3. **All or nothing.** When one action changes several rows (sell → stock down, record the movement, mark the sale finished), either every change happens or none does. That's a **transaction**.
4. **Let the database do maths on shared values.** Two tills can touch the same product at the same moment. "Read the stock, subtract in JavaScript, write it back" loses sales. `stock_qty = stock_qty - 1` inside the database doesn't.

---

## Chapter 1: Neon, the connection, and migrations (Phase 1)

### Set up Neon

This part is set-up, not learning, so just follow the steps.

1. Sign up at **neon.tech** (the free plan is enough).
2. Create a project called `pos-system`, with the newest Postgres version and a **Europe** region (there's no Africa region yet).
3. Under **Branches**, create `dev` and `test` from `main`:

| Branch | Used for |
|---|---|
| `main` | the deployed app, later |
| `dev` | coding on your laptop: `npm run dev`, `migrate`, `seed` |
| `test` | automated tests, which empty the tables before each test |

4. Open `dev` → **Connect**, turn on **Connection pooling**, and copy the string into `backend/.env` as `DATABASE_URL`.

**Why each part:**
- **Why branches?** Each branch is a full, separate copy of the database. You can break `dev` as often as you like, and `main` never notices. Tests on `test` can delete every row safely.
- **Why "pooled"?** (the host has `-pooler` in its name.) Opening a database connection is slow, and Neon limits how many you can have open. The pooler shares a few real connections between many users.
- **Why `sslmode=require` in the string?** It encrypts the connection. Your password and your sales data travel over the internet.
- **The string contains your password.** Keep it only in `.env`, and check `.env` is in `.gitignore`.

Two messages you might see:
- *"SECURITY WARNING: The SSL modes 'prefer', 'require'…"*: just a warning from newer `pg` versions. Change `sslmode=require` to `sslmode=verify-full` and it goes away.
- If the string ends in `&channel_binding=require` and connecting fails, remove that part.

### The idea: a connection pool

Your server will handle many requests at once. Each query needs a connection. A **pool** keeps a few connections open and lends one to each query, then takes it back. **You create one pool for the whole app**, in one file, and import it everywhere. If you create a pool per request, you'll quickly run out of connections.

Your `pool.ts` needs three things. This is set-up, so here it is, with the reasons:

```ts
import pg from 'pg';
import { env } from '../config/env';

// 1. COUNT() and SUM() return the BIGINT type. pg gives BIGINT back as TEXT ("42"),
//    because JavaScript numbers can't hold every possible BIGINT. Our sums are far
//    smaller than that limit, so we ask pg to give us normal numbers.
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => Number(value));

// 2. One pool for the whole app.
export const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 10 });

// 3. Neon's free plan sleeps when nobody uses it, and closes idle connections.
//    A closed idle connection raises an 'error' event. With no listener, Node
//    treats that as a crash and stops your whole server.
pool.on('error', (err) => {
  console.error('Idle database connection closed:', err.message);
});
```

### The idea: migrations

Your tables will change as you build: new tables in Phase 4, more in Phase 6. And the same changes must happen on `dev`, `test` and later `main`, in the same order.

A **migration** is one numbered `.sql` file with one step of changes, like a git commit for your database: `001_users.sql`, `002_products.sql`… A small script runs any file that hasn't run yet.

**Why not just edit one big `schema.sql`?** Because `main` will have real sales in it one day. You can't drop and recreate it. You can only add steps (`ALTER TABLE …`) on top of what's there.

### Your turn: write your own migration runner

Design it before you code it. It needs to:
1. Make sure a small table exists that remembers which files have already run.
2. Read the list of `.sql` files in `db/migrations/`, sorted by name.
3. For each file that isn't in that table yet: run the file, then record its name.
4. Run each file and its "record the name" step **together, all or nothing** (big idea 3). You'll learn transactions properly in Chapter 3. For now: send `BEGIN`, run both, send `COMMIT`, and if anything throws, send `ROLLBACK`. All of them must go through **one** connection, taken from the pool with `pool.connect()` and given back with `.release()`.
5. Close the pool at the end (`pool.end()`), or the script never exits.

**Two rules you'll follow from now on:**
- **Never edit a migration that has already run.** To change something, write a new file.
- While you're still learning and have no real data, a reset is fine: Neon → the `dev` branch → **Reset from parent**, then migrate and seed again.

### Check yourself
- Put a file `000_hello.sql` containing `CREATE TABLE hello (id INTEGER);` in the folder. Run `npm run migrate` twice. The first run says it ran the file. The second run does nothing.
- Put a typo in a second file. The run fails, and that file's name is **not** recorded. Fix the typo and run again.
- Delete both test files and reset the branch.

<details><summary>Stuck? Hints</summary>

- `CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, run_at TIMESTAMPTZ NOT NULL DEFAULT now())`
- `readdir` from `node:fs/promises` lists the files. `.filter(f => f.endsWith('.sql')).sort()`.
- A whole `.sql` file with several statements can be sent in one `client.query(text)`, as long as you pass **no** `$1` values.
- Put the names that already ran into a `Set`. `set.has(name)` is a quick check.
</details>

---

## Chapter 2: The first tables, and safe queries (Phase 3)

### Picture it

Login needs to find a user by email and read their password hash, role and "is active" flag. Plan section 6.1 lists the fields. Phase 3 also needs the `audit_logs`, `approval_token_uses` and `settings` tables (plan 6.12, 6.13 and TYPESCRIPT_GUIDE.md Chapter 9).

### The idea: picking column types

| For | Use | Why |
|---|---|---|
| ids | `UUID PRIMARY KEY DEFAULT gen_random_uuid()` | Postgres makes the id. UUIDs can't be guessed (`/sales/1`, `/sales/2`… would let anyone try every sale) |
| text | `TEXT` | In Postgres, `TEXT` is as fast as `VARCHAR(n)`. Add a `CHECK` if you need a length limit |
| true/false | `BOOLEAN` | |
| whole numbers, money in kobo | `INTEGER` | Exact. Chapter 3 explains why never decimals |
| a moment in time | `TIMESTAMPTZ` | Stores the exact moment. Plain `TIMESTAMP` forgets which time zone it was in, and that causes bugs when the server and the shop are in different zones |
| a flexible bag of details | `JSONB` | For audit log details, where every action has different extra info |

### The idea: rules in the table (big idea 1)

```sql
-- A library's members table
CREATE TABLE members (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name  TEXT NOT NULL,
  card_no    TEXT NOT NULL UNIQUE,
  status     TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'LEFT')),
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

- **`NOT NULL` on almost everything.** Leave it off only when "empty" really means something (like "not locked" for `locked_until`). Every column that can be `NULL` is a case your code must handle.
- **`UNIQUE`**: two members can't share a card number, even if two sign-ups arrive in the same millisecond.
- **`CHECK (status IN (…))`** instead of Postgres's own `ENUM` type. **Why:** adding a value to an `ENUM` later is awkward, while changing a `CHECK` is one `ALTER TABLE`. And the database still refuses a typo like `'SUSPNDED'`.
- **`DEFAULT`**: the database fills it in when you leave it out.

The list in the `CHECK` must match the TypeScript list (TYPESCRIPT_GUIDE.md Chapter 4). SQL can't import from TypeScript, so put a comment next to both.

### Your turn

Write `001_users.sql` with the four tables. Some questions to answer as you go:
- `email` is `UNIQUE`, but `Ada@x.com` and `ada@x.com` are different text. How will you stop the same person registering twice? (In code, in SQL, or both?)
- Which `users` columns may be `NULL`? (Think about the PIN lock-out from the plan's testing checklist.)
- `approval_token_uses` exists only so a token id can't be used twice. What's the simplest table that guarantees that?

### Check yourself: the database must refuse these

Run each in Neon's **SQL Editor** on `dev`. Every one should fail:
- a user with role `'BOSS'`
- two users with the same email
- a user with no `password_hash`
- the same token id inserted twice into `approval_token_uses`

If one is accepted, a rule is missing.

### The idea: placeholders, never pasting (big idea 2)

Here's the mistake everyone is tempted to make:

```ts
// ❌ NEVER
const sql = `SELECT * FROM members WHERE card_no = '${cardNo}'`;
```

If someone types `' OR '1'='1` as the card number, the SQL becomes `… WHERE card_no = '' OR '1'='1'`, which is true for every row. They now see every member. That's **SQL injection**, and it's one of the most common ways real systems get broken into.

The fix:

```ts
// ✅ ALWAYS
const { rows } = await pool.query('SELECT * FROM members WHERE card_no = $1', [cardNo]);
```

The SQL text and the values travel **separately**. Postgres treats `$1` as a value, always. No input can ever change what the query does.

**Rule: if you ever type `${` inside SQL, stop.** The only exceptions are things you control completely, never anything from a request.

### The idea: seed data

You'll want test users, tills and products every time you reset a branch. A seed script inserts them. Make it safe to run twice with `ON CONFLICT (some_unique_column) DO NOTHING`, which means "if this row already exists, skip it". Hash the passwords and PINs with `bcrypt` **before** inserting. Never store them as plain text, even test ones.

### Your turn
- Write the login query with `$1`.
- Write `seed.ts`: an admin, a supervisor and two cashiers.

### Check yourself
- Run the seed twice. No errors, and still only four users.
- Try logging in with the email `' OR '1'='1`. You get "wrong email or password", not someone's account.

---

## Chapter 3: Products, stock and your first transaction (Phase 4)

### Picture it

Admins create products with a price. Supervisors restock. Every stock change must be recorded with a reason (plan rule: "never change stock without writing a stock movement").

### The idea: money columns

Use `INTEGER` for kobo (TYPESCRIPT_GUIDE.md Chapter 5 explains the floating-point problem). Not:
- `REAL` / `DOUBLE PRECISION`: the same rounding errors as JavaScript decimals
- `MONEY`: its behaviour depends on server settings
- `NUMERIC`: exact, but `pg` returns it as text, and you'd be converting everywhere

Add `CHECK (price_kobo >= 0)`. A negative price is always a bug.

### The idea: foreign keys

A product belongs to a category. `category_id UUID REFERENCES categories(id)` means the database refuses a `category_id` that doesn't exist, and refuses to delete a category that products still use. **Why:** without it, a typo in an id leaves a product pointing at nothing, and the bug shows up weeks later in a report.

```sql
-- Library: every loan must point to a real book and a real member
CREATE TABLE loans (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id   UUID NOT NULL REFERENCES books(id),
  member_id UUID NOT NULL REFERENCES members(id),
  due_on    DATE NOT NULL
);
```

### The idea: indexes

An index is like the index at the back of a book. Without one, Postgres reads every row to find a barcode. With one, it jumps straight there. The scanner looks up a barcode on every beep, so that lookup must be fast.

- `UNIQUE` already creates an index, so a unique `barcode` is fast for free.
- Searching by name usually means `lower(name) LIKE …`. A normal index on `name` doesn't help with `lower(name)`, but an index **on the expression** does: `CREATE INDEX … ON products (lower(name))`.
- **Don't index everything.** Each index slows down every insert a little. Index the columns you search or join on often.

### The idea: keep the history, not just the number

`products.stock_qty` tells you how many there are *now*. `stock_movements` tells you *why*: +24 restock on Monday, −2 sold at 10:14, −1 damaged. It's like a bank statement next to your balance. When the shelf count doesn't match the system, the history is how a manager finds out what happened.

### The idea: race-free updates (big idea 4)

Two cashiers sell the last loaf of bread at the same moment:

```
Till 1 reads stock = 1          Till 2 reads stock = 1
Till 1 writes 1 - 1 = 0         Till 2 writes 1 - 1 = 0
```

Two loaves sold, stock says 0, and one sale has vanished from the count. Let the database do the subtraction instead:

```sql
UPDATE books SET copies_available = copies_available - 1 WHERE id = $1;
```

Postgres handles the two updates one after the other, so the result is correct: −1.

### The idea: transactions (big idea 3)

Restocking is **two** writes: update `stock_qty`, and insert a `stock_movements` row. If the server crashes between them, you have stock with no history, or history with no stock.

A **transaction** groups them:

```sql
BEGIN;
UPDATE books SET copies_total = copies_total + 3 WHERE id = '…';
INSERT INTO book_events (book_id, change, reason) VALUES ('…', 3, 'DONATION');
COMMIT;      -- both changes become real together
-- or ROLLBACK; -- both are thrown away
```

Try that in Neon's SQL Editor with your own tables, ending with `ROLLBACK` instead of `COMMIT`, and check that nothing changed.

**The rule that catches everyone:** every statement in a transaction must go through the **same connection**. A pool lends a different connection to each `pool.query()`, so `pool.query('BEGIN')` followed by `pool.query('UPDATE …')` does **not** work. You need to borrow one connection (`pool.connect()`), use it for everything, then give it back (`release()`).

### Your turn

1. Write `002_products.sql` (categories, products, stock_movements).
2. Write a `withTransaction` helper. TYPESCRIPT_GUIDE.md Chapter 12 teaches the TypeScript shape (a generic function that takes your work as a function). The steps inside: borrow a connection, `BEGIN`, run the work, `COMMIT`. If anything throws: `ROLLBACK` and throw again. **Always** release the connection, even after an error.
3. Write `products.repo.ts`: find by barcode, search by name with paging, create, and change stock. Make every function take the connection (`db`) as its first parameter, so it can run inside a transaction or on its own.
4. Use it all for restock: both writes in one transaction.

### Check yourself
- These must fail: a negative price, a duplicate barcode, a `category_id` that doesn't exist, a stock movement with `change = 0`.
- Two products **without** a barcode are allowed. (Why? Look up "NULL in a UNIQUE column" and check you understand it. Chapter 5 uses this too.)
- Make the movement insert fail on purpose (misspell a column). After restock fails, `stock_qty` hasn't changed.

<details><summary>Stuck? Hints</summary>

- Search: `WHERE lower(name) LIKE '%' || lower($1) || '%'`. The `%` signs are added **in SQL** with `||`, so the user's text still travels as a value.
- Paging: `LIMIT $2 OFFSET $3`.
- `INSERT … RETURNING *` gives you the new row back, with its `id` and defaults, without a second query.
- `stock_movements.sale_id` will point to `sales`, but that table doesn't exist yet. Leave the column there without `REFERENCES` for now, and add the link in Chapter 5.
- Give the helper's connection parameter the `PoolClient` type from `pg`.
</details>

---

## Chapter 4: Shifts, and rules about groups of rows (Phase 5)

### Picture it

Plan rules: one till can have only **one open** shift, and one cashier can have only **one open** shift. Closed shifts can pile up forever.

### The idea: a partial unique index

A normal `UNIQUE` on `register_id` would allow only one shift per till, *ever*. You need "unique, but only among the open ones":

```sql
-- Library: a member can have only one ACTIVE reservation for the same book
CREATE UNIQUE INDEX one_active_reservation
  ON reservations (member_id, book_id)
  WHERE status = 'ACTIVE';
```

The `WHERE` makes the index cover only the matching rows. Cancelled and finished reservations are ignored.

**Why in the database, and not just "check in code first"?** Picture a cashier with two browser tabs, pressing "Open shift" in both. Both requests check "is there an open shift?", both see "no", and both insert. Only the database sees every insert in order, so only the database can refuse the second one.

### The idea: a rule across two columns

A closed shift must have a `closed_at` time, and an open one must not. A `CHECK` can compare columns:

```sql
CHECK ((status = 'RETURNED') = (returned_at IS NOT NULL))
```

Read it as: "is it returned?" must give the same answer as "does it have a return time?".

### The idea: name your constraints and indexes

When the database refuses something, the error says **which** rule failed, by name. `shifts_one_open_per_register` tells you (and your code) exactly what happened. An automatic name like `shifts_register_id_idx1` doesn't.

### The idea: turning database refusals into good messages

When Postgres refuses, `pg` throws a `pg.DatabaseError` with:
- `err.code`: what kind of rule. The ones you'll meet:

| Code | Meaning |
|---|---|
| `23505` | unique rule broken (duplicate) |
| `23503` | foreign key broken (that id doesn't exist) |
| `23514` | `CHECK` rule broken |
| `23502` | a `NOT NULL` column was left empty |

- `err.constraint`: the **name** of the rule.

So your code can say: if the code is `23505` and the constraint is `shifts_one_open_per_register`, throw a 409 "This till already has an open shift". TYPESCRIPT_GUIDE.md Chapter 7 covers the TypeScript side (narrowing the `unknown` error in `catch`). Also add a general case to your error handler: any other `23505` becomes a 409, and `23503`, `23514` or `23502` become a 400. Then a database refusal never shows up as a scary 500.

### Your turn
Write `003_registers_shifts.sql` (registers, shifts, cash_movements), then the open-shift endpoint.

### Check yourself
- Open a shift on `T01`. Try a second one on `T01` with another cashier: refused. Try a second one for the same cashier on `T02`: refused.
- Close the first shift (set `status` **and** `closed_at`). Now a new shift on `T01` works.
- `UPDATE shifts SET status = 'CLOSED'` without `closed_at` is refused.
- The API returns a 409 with your message, not a 500.

---

## Chapter 5: Sales and sale items (Phase 6)

### Picture it

A sale starts empty and `OPEN`. Lines are added, changed and voided. It becomes `COMPLETED` only at the end, and only then gets a receipt number.

### The idea: snapshot columns

If the price of rice goes up tomorrow, yesterday's receipt must still show yesterday's price. So a sale line **copies** what it needs from the product at the moment of sale: name, unit price, and the taxable flag (needed for VAT). This breaks the usual "don't store the same thing twice" rule on purpose. A receipt is a record of what *happened*, not a view of how things are *now*.

### The idea: a `UNIQUE` column that can be empty

`receipt_no` must be unique, but open sales don't have one yet. In SQL, `NULL` means "unknown", and two unknowns are never treated as equal. So any number of rows can have `NULL` in a `UNIQUE` column. (You saw this with barcodes in Chapter 3.) Add a `CHECK` so a finished sale **must** have a number.

### The idea: never delete, change the status

Voided lines and voided sales stay in the database with `status = 'VOIDED'`, plus who approved it and why. **Why:** the "voids per cashier" report (anti-theft) needs them, and a deleted row can't tell you anything. Plan rule 16 says the same.

### The idea: connecting tables that were created out of order

`stock_movements` (Chapter 3) has a `sale_id` column, but `sales` didn't exist then. Now it does, so this migration can add the link:

```sql
ALTER TABLE loans ADD CONSTRAINT loans_book_fk FOREIGN KEY (book_id) REFERENCES books(id);
```

That's a normal thing for migrations to do: later steps improve earlier tables.

### The idea: reading related rows with `JOIN`

To show a sale you need the sale **and** its lines. Two simple ways:
- two queries: the sale, then `SELECT … FROM sale_items WHERE sale_id = $1`
- one query with a `JOIN`, which gives one row per line with the sale's columns repeated on each

```sql
-- Library: a member's current loans, with each book's title
SELECT l.id, l.due_on, b.title
FROM loans l
JOIN books b ON b.id = l.book_id
WHERE l.member_id = $1 AND l.returned_at IS NULL
ORDER BY l.due_on;
```

For "a sale and its lines", **two queries** is simpler and perfectly fine. Use `JOIN` when you need columns from two tables in each row: reports, or "which till is this sale on?".

### Your turn
1. Write `004_sales.sql` (sales, sale_items, and the `ALTER TABLE` for `stock_movements`).
2. Write the add-item endpoint. A question to design it: *"if the same product is already in the cart, increase the quantity instead of adding a line."* How do you find "the same product, still active, in this sale" with one query? And what should happen if that product's line was voided earlier?

### Check yourself
- Two open sales on the same till are fine (both `receipt_no` are `NULL`).
- Setting a sale to `COMPLETED` without a receipt number is refused.
- A line with `quantity = 0` is refused. A line with `refunded_qty` bigger than `quantity` is refused.
- A stock movement with a `sale_id` that doesn't exist is refused (the new link works).

<details><summary>Stuck? Hints</summary>

- The "finished sales need a receipt" rule: `CHECK (status IN ('OPEN', 'VOIDED') OR receipt_no IS NOT NULL)`.
- For a line where the quantity was lowered: keep `quantity` as the amount in the cart **now**, and add the removed amount to a `voided_qty` column. Then the record shows both.
- Same product already in the cart: `SELECT id FROM sale_items WHERE sale_id = $1 AND product_id = $2 AND status = 'ACTIVE'`. Found one → `UPDATE` it. Found none → `INSERT`.
</details>

---

## Chapter 6: Payments and completing a sale (Phase 7)

### Picture it

TYPESCRIPT_GUIDE.md Chapter 12 has you list the database changes for completing a sale. They are: check it's fully paid, reduce stock for each line, record each movement, make a receipt number, mark the sale `COMPLETED`. All in one transaction (Chapter 3). This chapter adds the two missing ideas.

### Payments table: one thing to decide

For cash, the customer hands over ₦5,000 for ₦4,250. Store **both**: what was handed over (`tendered_kobo`), and how much of the sale it pays (`amount_kobo`). The change is the difference. Then the `SUM(amount_kobo)` of approved payments is always exactly what the shop received for the sale. A `CHECK` can enforce "for cash, tendered ≥ amount".

### The idea: locking a row (the double-click problem)

The cashier double-clicks "Complete". Two requests start the transaction at the same moment. Both see `status = 'OPEN'`, and both reduce the stock. Every item is now taken out of stock twice.

A transaction alone doesn't stop this. It makes each request all-or-nothing, but both requests still succeed. You also need a **lock**:

```sql
-- Library: two staff try to lend the last copy at once
BEGIN;
SELECT copies_available FROM books WHERE id = $1 FOR UPDATE;
-- the second request WAITS here until the first one finishes
-- …check copies_available > 0, create the loan, subtract 1…
COMMIT;
```

`FOR UPDATE` locks that row until the transaction ends. The second request waits, then reads the **new** value (0 copies, or in your case `COMPLETED`) and stops.

When your query joins several tables, `FOR UPDATE OF s` locks only the rows of the table with the alias `s`.

### The idea: adding things up

```sql
SELECT COALESCE(SUM(fine_kobo), 0) AS total_fines FROM fines WHERE member_id = $1 AND paid = false;
```

- `SUM` adds up the matching rows.
- If there are **no** matching rows, `SUM` gives `NULL`, not 0. (SQL's logic is "the sum of nothing is unknown".) `COALESCE(x, 0)` means "use x, or 0 if x is `NULL`".

### The idea: dates in the shop's time zone

Receipt numbers contain the date (`T01-20261212-0042`). Neon's clock runs on UTC, and Lagos is one hour ahead. At 00:30 in Lagos it's still yesterday in UTC. Ask Postgres for the Lagos date: `now() AT TIME ZONE 'Africa/Lagos'`, then format it with `to_char(…, 'YYYYMMDD')`.

### Your turn
1. Write `005_payments.sql`.
2. Write the payment endpoints (TYPESCRIPT_GUIDE.md Chapters 10–11).
3. Write complete-sale. Work out the order of the steps yourself, and for each step write down what it protects against. Then compare:

<details><summary>Compare your order</summary>

1. Lock the sale row and check it's `OPEN` (protects against the double-click).
2. Add up the approved payments and compare with the total (protects against unpaid sales).
3. For each active line: reduce stock in SQL, and insert a stock movement (big idea 4; plan rule about history).
4. Make the receipt number (count today's receipts for this till, plus one).
5. Update the sale: status, receipt number, completed time, paid, change.
6. Commit. If any step threw, the helper rolls everything back.

Why is step 4 safe without a lock of its own? Only one shift can be open per till (Chapter 4), and one cashier completes one sale at a time. As a last safety net, `receipt_no` is `UNIQUE`.
</details>

### Check yourself
- Complete a sale. Stock went down by the right amounts, there's one movement per line, and the receipt number has today's Lagos date.
- **Double-click test:** send the same complete request twice at once (two `curl` commands joined with `&` in one terminal line). One succeeds, the other gets "already finished", and the stock went down only **once**.
- Make step 3 fail on purpose. The sale is still `OPEN` and no stock changed.

---

## Chapter 7: Reports and filters (Phase 8)

### The idea: `GROUP BY`

`GROUP BY` puts rows into groups and gives one result row per group:

```sql
-- Library: loans per day, last 7 days
SELECT (lent_at AT TIME ZONE 'Africa/Lagos')::date AS day,
       COUNT(*)                                     AS loans
FROM loans
WHERE lent_at >= now() - interval '7 days'
GROUP BY day
ORDER BY day;
```

Every column in the `SELECT` must either be in the `GROUP BY`, or be inside an "aggregate" like `COUNT`, `SUM`, `AVG`, `MIN` or `MAX`.

### The idea: date ranges as "from, up to but not including"

For "everything on 12 December", write:

```sql
WHERE lent_at >= $1 AND lent_at < $2    -- $1 = 12 Dec 00:00, $2 = 13 Dec 00:00
```

**Why not `BETWEEN` or "until 23:59:59"?** A loan at 23:59:59.5 falls through the gap. And this form lets Postgres use an index on the date column.

### The idea: building a filter safely

`GET /sales?from=&to=&cashierId=&status=` has optional filters, so the `WHERE` part changes. The technique: keep a list of conditions and a list of values. Each time you add a value, its placeholder number is the list's new length:

```ts
// Library: search books by optional author and year
const where: string[] = [];
const values: unknown[] = [];

if (author) {
  values.push(author);
  where.push(`author = $${values.length}`);     // becomes "author = $1"
}
if (year) {
  values.push(year);
  where.push(`year = $${values.length}`);       // "year = $2" (or $1, if there was no author)
}

const sql = `SELECT * FROM books ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`;
await pool.query(sql, values);
```

Yes, `${` appears in the SQL here. But only **placeholder names** (`$1`) that *your* code wrote go into the text. The values still travel separately. That's what makes it safe.

**Sorting by a column the user picks** (`?sort=total`)? Placeholders can't be used for column names. Use an **allow-list**: a small object that maps the allowed words to real column names. Anything not in it gets a 400.

### Your turn
Write the report queries from plan section 7: daily summary, takings by payment method, top products, cashier voids, profit. Then the sales list with filters.

### Check yourself
- Each report gives the right numbers for a day you set up by hand (two cash sales and one card sale, say).
- A day with no sales gives zeros, not `null` and not missing rows (see `COALESCE`, and TYPESCRIPT_GUIDE.md Chapter 13).
- `?status=COMPLETED' OR '1'='1` returns nothing (or a 400), not every sale.

<details><summary>Stuck? Hints</summary>

- Only count finished sales: `status IN ('COMPLETED', 'PARTIALLY_REFUNDED')`.
- Average basket: `AVG` returns a decimal type, which `pg` gives back as **text**. Use `ROUND(AVG(total_kobo))::bigint`.
- Top products: `GROUP BY` the product id and name snapshot, `ORDER BY` units sold `DESC`, `LIMIT 10`.
- Voids per cashier: count `sale_items` with `status = 'VOIDED'`, joined to `sales` for the cashier id.
</details>

---

## Chapter 8: Refunds (Phase 9)

No new SQL ideas. This chapter puts the earlier ones together. Questions to design it:
- Which rows change in a refund? (refund, refund items, sale items, stock, stock movements, the sale's status.) → They all go in **one transaction** (Chapter 3).
- Two supervisors refund the same line at the same time. What stops a double refund? → A **lock** on the sale (Chapter 6), **and** the `CHECK (refunded_qty <= quantity)` as the last line of defence (big idea 1).
- Closing a shift must subtract cash refunds. How does a refund know which shift paid the money back? → Plan 6.9: store `shift_id` on the refund.

**Check yourself:** refund 1 of 4 Cokes, then try to refund 4 more. The second attempt is refused, and stock went up by exactly 1.

---

## Chapter 9: Tests with a real database

Pure functions like `calculateTotals` need no database, so test them without one. They run in milliseconds. Your **repo functions and endpoints** do need a database, because TypeScript can't check your SQL (TYPESCRIPT_GUIDE.md Chapter 6). Test each one at least once.

Set-up:
1. `.env.test` with the **`test` branch's** connection string. Double-check it says `test`: the next step deletes every row.
2. Before the tests run, run your migrations on that branch (Vitest's `globalSetup` option runs a file once before all tests).
3. Before **each** test, empty the tables with `TRUNCATE table1, table2, … CASCADE`. **Why:** every test then starts from a known, empty state. Tests that depend on leftovers from other tests fail at random.
4. After all tests, `pool.end()`. Otherwise Vitest waits forever for the open connections.

Tests over the internet to Neon are a little slow. That's another reason to keep logic in pure functions where you can.

---

## Chapter 10: Surprises that catch everyone

| Surprise | Why | Fix |
|---|---|---|
| `COUNT(*)` gives `"3"` (text) | `COUNT` and `SUM` return `BIGINT`, which `pg` sends as text by default | The `setTypeParser` line in `pool.ts` (Chapter 1) |
| `AVG` or a `NUMERIC` column gives text | Decimal types come back as strings to stay exact | Use whole kobo; for `AVG`, `ROUND(AVG(x))::bigint` |
| `SUM` gives `null` | The sum of no rows is `NULL` | `COALESCE(SUM(x), 0)` |
| A column is `null`, not `undefined` | SQL `NULL` becomes JS `null` | Type it `string \| null` |
| `WHERE x = NULL` never matches | `NULL` is "unknown", and nothing equals unknown | `WHERE x IS NULL` |
| Dates are off by an hour | Neon runs on UTC; Lagos is UTC+1 | `TIMESTAMPTZ` columns, and `AT TIME ZONE 'Africa/Lagos'` when grouping by day |
| A change inside a transaction wasn't undone | That query used `pool` instead of the transaction's connection | Inside the transaction, use only the borrowed connection |
| "too many clients already" | Connections borrowed and never released, or a pool per request | One pool for the app; always `release()` in `finally` |
| Tests hang and never finish | The pool is still open | `pool.end()` after all tests |
| The first request after a break takes a second or two | Neon's free plan sleeps when idle, and wakes on the next query | Normal, not a bug |
| `Connection terminated unexpectedly` after idle time | Neon closed a sleeping connection | The `pool.on('error')` listener (Chapter 1). The pool makes a new connection next time |
| A typo in a column name, but TypeScript is happy | TypeScript can't read SQL | Test every repo function at least once |

---

## Chapter 11: Learning more

**Learn SQL (free)**
- **SQLBolt**: short interactive lessons, start here. https://sqlbolt.com
- **PostgreSQL Exercises**: practice queries on a sample database (great for `JOIN` and `GROUP BY`). https://pgexercises.com
- **PostgreSQL Tutorial**: a page per topic, with examples. https://www.postgresqltutorial.com

**Reference**
- **Neon docs**: branches, pooling, connecting from Node. https://neon.com/docs
- **node-postgres** (`pg`): pools, transactions, types. https://node-postgres.com
- **PostgreSQL docs**: look up "Constraints", "Partial Indexes" and "Explicit Locking" after the matching chapter here. https://www.postgresql.org/docs/current/

### How to write a hard query
1. Write it in Neon's **SQL Editor** on `dev`, with real values instead of `$1`.
2. Look at the rows. Are they right? Change it until they are.
3. Copy it into your repo file, and swap the real values for `$1, $2…`.
4. Write the row type to match the columns it returns.
5. Slow? Put `EXPLAIN ANALYZE` in front of it, and ask Claude to explain the output to you, not to fix it.

### Asking Claude without being handed the answer
- *"Here's my `003_registers_shifts.sql`. Don't rewrite it. Which rule from the plan can the database still not enforce?"*
- *"My complete-sale steps are in this order. Is there a race condition? Ask me questions instead of telling me."*
