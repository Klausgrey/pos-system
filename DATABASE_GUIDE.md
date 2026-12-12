# Database Guide: PostgreSQL with Plain SQL (no ORM)

> Use this file next to [PROJECT_PLAN.md](PROJECT_PLAN.md) and [TYPESCRIPT_GUIDE.md](TYPESCRIPT_GUIDE.md).
> It shows how to talk to Postgres from TypeScript with the `pg` library and SQL you write yourself.

| I'm building… | Read section |
|---|---|
| Why no ORM, and what that means | 1 |
| Phase 1: connection, transactions, migration script | 2 |
| The SQL for every table (Phases 3–9) | 3 |
| Seed data | 4 |
| Writing queries in TypeScript | 5 |
| Transactions and locking (completing a sale) | 6 |
| Search and filter endpoints (reports, sales list) | 7 |
| Database errors | 8 |
| Tests with a real database | 9 |
| Surprises that catch everyone | 10 |
| Where to learn SQL | 11 |

---

## 1. No ORM: what changes

An ORM (like Prisma) writes the SQL for you. Without one:

| With an ORM | Without (this project) |
|---|---|
| `schema.prisma` | `.sql` migration files you write |
| `prisma migrate` | a small `migrate.ts` script you write (section 2) |
| Generated TypeScript types | Row types you write by hand (section 5) |
| `prisma.product.findUnique(...)` | `SELECT ... FROM products WHERE id = $1` |
| `prisma.$transaction(...)` | `BEGIN` / `COMMIT` / `ROLLBACK` in a helper (section 2) |

**What you gain:** you learn real SQL, which works in every job and every language. You can see exactly what runs. And you can use Postgres features directly (partial unique indexes, `FOR UPDATE` locks, `CHECK` rules).

**What you must be careful about:**
1. **Always use `$1, $2…` placeholders.** Never put user input into SQL with `${}`. That is how SQL injection happens.
2. TypeScript **trusts** the row types you write. If you rename a column and forget the type, TS won't notice. Keep each table's SQL and its row type in one `*.repo.ts` file, so they're easy to keep in step.
3. Put **all** SQL in `*.repo.ts` files. Controllers and services never write SQL. Then you only need to look in one place.

> **Later, if you want help without an ORM:** **Kysely** is a "query builder". You still think in SQL, but it adds TypeScript checks. It's not an ORM. Try it only after you are comfortable with plain SQL.

---

## 2. Phase 1: connection, transactions and migrations

### Set up Neon

Neon is normal PostgreSQL that runs in the cloud. Everything in this guide (SQL, `pg`, transactions, locks) works the same as on a local Postgres.

1. Go to **neon.tech** and sign up (the free plan is enough).
2. Create a project: name `pos-system`, the newest Postgres version, and the region closest to you. There's no Africa region yet, so pick a **Europe** one.
3. Neon makes a branch called **`main`**. Create two more from it under **Branches**:

| Branch | Used for | Who uses it |
|---|---|---|
| `main` | the deployed app (later) | the live server |
| `dev` | coding on your laptop | `npm run dev`, `npm run migrate`, `npm run seed` |
| `test` | automated tests | `npm test` (its tables get emptied before each test) |

A branch is a full, separate copy of the database. Breaking `dev` never touches `main`.

4. Open the `dev` branch → **Connect**. Turn on **Connection pooling**. Copy the connection string.

`backend/.env`:

```
DATABASE_URL=postgresql://USER:PASSWORD@ep-xxxx-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require
```

- The `-pooler` in the host name means you're using Neon's **pooled** connection. Use it for the app. It can handle many more connections.
- `sslmode=require` makes the connection encrypted. Neon refuses connections without it.
- **This string contains your password.** Keep it only in `.env`, which must be in `.gitignore`. Put a fake one in `.env.example`.

Two connection messages you might see:
- *"SECURITY WARNING: The SSL modes 'prefer', 'require', and 'verify-ca' are treated as aliases for 'verify-full'"*: this is only a warning from newer `pg` versions. Change `sslmode=require` to `sslmode=verify-full` to remove it. It works with Neon.
- If the string Neon gives you ends in `&channel_binding=require` and connecting fails, remove that part and try again.

### `src/db/pool.ts`: one shared connection pool

```ts
import pg from 'pg';
import { env } from '../config/env';

// COUNT(*) and SUM() return BIGINT. By default pg gives BIGINT back as a string ("42").
// This line makes it a normal number. Safe for money in kobo up to about 90 trillion Naira.
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => Number(value));

export const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 10 });

// Neon closes connections that sit unused (for example, when the free database sleeps).
// Without this line, a closed idle connection would crash your whole server.
pool.on('error', (err) => {
  console.error('Idle database connection closed:', err.message);
});

/** Anything you can run a query on: the pool, or one client inside a transaction. */
export type Db = Pick<pg.PoolClient, 'query'>;
```

Every repo function takes a `db: Db` as its first argument. Then the same function works on its own (pass `pool`) **or** inside a transaction (pass the transaction's client).

### `src/db/transaction.ts`: the `withTransaction` helper

```ts
import type { PoolClient } from 'pg';
import { pool } from './pool';

export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK'); // undo everything since BEGIN
    throw err;
  } finally {
    client.release(); // give the connection back to the pool. Never forget this.
  }
}
```

Using it:

```ts
const sale = await withTransaction(async (client) => {
  // every query in here uses `client`, NOT `pool`
  await productsRepo.decreaseStock(client, productId, 2);
  await stockRepo.addMovement(client, { productId, change: -2, reason: 'SALE', saleId, userId });
  return salesRepo.markCompleted(client, saleId, receiptNo);
});
```

If you use `pool` by mistake inside a transaction, that query runs **outside** the transaction and won't be undone. Always use `client` in there.

### `src/db/migrate.ts`: your own migration runner

How it works: it keeps a table of file names it has already run. Each time, it runs only the new files, in name order, each inside a transaction.

```ts
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pool } from './pool';
import { withTransaction } from './transaction';

const MIGRATIONS_DIR = path.resolve('db/migrations'); // run from the backend/ folder

async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name   TEXT PRIMARY KEY,
      run_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  const { rows } = await pool.query<{ name: string }>('SELECT name FROM schema_migrations');
  const alreadyRun = new Set(rows.map((r) => r.name));

  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    if (alreadyRun.has(file)) continue;
    const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
    await withTransaction(async (client) => {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
    });
    console.log(`✔ ran ${file}`);
  }
  console.log('Database is up to date');
}

migrate()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
```

**Migration rules**
- Name files with 3-digit numbers: `001_…`, `002_…`. Then they sort in the right order.
- **Never edit a migration that has already run.** To change a table, write a new file: `007_add_loyalty_points.sql` with `ALTER TABLE …`.
- While you are still learning and have no real data, a full reset is fine. In Neon, open the `dev` branch and use **Reset from parent** (it becomes an empty copy of `main` again). Then run `npm run migrate` and `npm run seed`.

---

## 3. The SQL for every table

Create each file in `backend/db/migrations/` during the phase shown. Run `npm run migrate` after each one.

**Patterns used everywhere:**
- `UUID PRIMARY KEY DEFAULT gen_random_uuid()`: Postgres makes the id for you.
- Money columns end in `_kobo` and are `INTEGER`. Never `NUMERIC`, `REAL` or `MONEY`.
- Statuses are `TEXT` with a `CHECK` rule. The database itself refuses a typo like `'COMPELTED'`.
- `TIMESTAMPTZ NOT NULL DEFAULT now()` for "when did this happen".

### `001_users.sql` (Phase 3)

```sql
CREATE TABLE users (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                TEXT NOT NULL,
  email               TEXT NOT NULL UNIQUE,         -- save it in lowercase
  password_hash       TEXT NOT NULL,
  pin_hash            TEXT NOT NULL,
  role                TEXT NOT NULL CHECK (role IN ('CASHIER', 'SUPERVISOR', 'ADMIN')),
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  failed_pin_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until        TIMESTAMPTZ,                  -- NULL = not locked
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES users(id),
  action     TEXT NOT NULL,                         -- e.g. 'LINE_VOIDED', 'PRICE_CHANGED'
  entity     TEXT NOT NULL,                         -- e.g. 'sale', 'product'
  entity_id  TEXT,
  details    JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_created_at_idx ON audit_logs (created_at);

-- Each supervisor approval can be used once (see TYPESCRIPT_GUIDE.md section 7)
CREATE TABLE approval_token_uses (
  jti     TEXT PRIMARY KEY,
  used_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

### `002_products.sql` (Phase 4)

```sql
CREATE TABLE categories (
  id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE products (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku          TEXT NOT NULL UNIQUE,
  barcode      TEXT UNIQUE,                         -- UNIQUE also makes barcode lookups fast
  name         TEXT NOT NULL,
  category_id  UUID REFERENCES categories(id),
  price_kobo   INTEGER NOT NULL CHECK (price_kobo >= 0),
  cost_kobo    INTEGER NOT NULL DEFAULT 0 CHECK (cost_kobo >= 0),
  taxable      BOOLEAN NOT NULL DEFAULT TRUE,
  stock_qty    INTEGER NOT NULL DEFAULT 0,          -- may go below 0 (rule 4 in the plan)
  low_stock_at INTEGER NOT NULL DEFAULT 5,
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX products_lower_name_idx ON products (lower(name));  -- fast name search

CREATE TABLE stock_movements (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id),
  change     INTEGER NOT NULL CHECK (change <> 0),  -- +10 restock, -2 sale
  reason     TEXT NOT NULL CHECK (reason IN ('SALE', 'REFUND', 'RESTOCK', 'ADJUSTMENT', 'DAMAGE')),
  sale_id    UUID,                                  -- link to sales is added in 004
  user_id    UUID NOT NULL REFERENCES users(id),
  note       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_product_idx ON stock_movements (product_id, created_at);
```

### `003_registers_shifts.sql` (Phase 5)

```sql
CREATE TABLE registers (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code      TEXT NOT NULL UNIQUE,                   -- 'T01'
  name      TEXT NOT NULL,                          -- 'Till 01'
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE shifts (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  register_id        UUID NOT NULL REFERENCES registers(id),
  user_id            UUID NOT NULL REFERENCES users(id),
  status             TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  opened_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at          TIMESTAMPTZ,
  opening_float_kobo INTEGER NOT NULL CHECK (opening_float_kobo >= 0),
  expected_cash_kobo INTEGER,
  counted_cash_kobo  INTEGER,
  difference_kobo    INTEGER,
  CHECK ((status = 'OPEN') = (closed_at IS NULL))   -- open shifts have no close time, closed ones do
);

-- "Partial unique index": only ONE open shift per till, and ONE per cashier.
-- The database itself enforces the rule, even if two requests arrive at the same moment.
CREATE UNIQUE INDEX shifts_one_open_per_register ON shifts (register_id) WHERE status = 'OPEN';
CREATE UNIQUE INDEX shifts_one_open_per_user     ON shifts (user_id)     WHERE status = 'OPEN';

CREATE TABLE cash_movements (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id    UUID NOT NULL REFERENCES shifts(id),
  type        TEXT NOT NULL CHECK (type IN ('PAY_IN', 'PAY_OUT', 'DROP')),
  amount_kobo INTEGER NOT NULL CHECK (amount_kobo > 0),
  reason      TEXT NOT NULL,
  user_id     UUID NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### `004_sales.sql` (Phase 6)

```sql
CREATE TABLE sales (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_no            TEXT UNIQUE,                -- NULL until the sale is completed
  shift_id              UUID NOT NULL REFERENCES shifts(id),
  cashier_id            UUID NOT NULL REFERENCES users(id),
  status                TEXT NOT NULL DEFAULT 'OPEN'
                        CHECK (status IN ('OPEN', 'COMPLETED', 'VOIDED', 'REFUNDED', 'PARTIALLY_REFUNDED')),
  order_discount_type   TEXT NOT NULL DEFAULT 'NONE' CHECK (order_discount_type IN ('NONE', 'FIXED', 'PERCENT')),
  order_discount_value  INTEGER NOT NULL DEFAULT 0, -- kobo for FIXED, whole percent (1-100) for PERCENT
  subtotal_kobo         INTEGER NOT NULL DEFAULT 0,
  discount_kobo         INTEGER NOT NULL DEFAULT 0,
  vat_kobo              INTEGER NOT NULL DEFAULT 0,
  total_kobo            INTEGER NOT NULL DEFAULT 0,
  paid_kobo             INTEGER NOT NULL DEFAULT 0,
  change_kobo           INTEGER NOT NULL DEFAULT 0,
  voided_by_id          UUID REFERENCES users(id),
  void_reason           TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at          TIMESTAMPTZ,
  CHECK (status IN ('OPEN', 'VOIDED') OR receipt_no IS NOT NULL)  -- finished sales must have a receipt number
);
CREATE INDEX sales_shift_idx        ON sales (shift_id);
CREATE INDEX sales_completed_at_idx ON sales (completed_at);

CREATE TABLE sale_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id         UUID NOT NULL REFERENCES sales(id),
  product_id      UUID NOT NULL REFERENCES products(id),
  name_snapshot   TEXT NOT NULL,                    -- copied from products at the time of sale
  unit_price_kobo INTEGER NOT NULL CHECK (unit_price_kobo >= 0),
  taxable         BOOLEAN NOT NULL,                 -- copied too
  quantity        INTEGER NOT NULL CHECK (quantity >= 1),
  discount_kobo   INTEGER NOT NULL DEFAULT 0 CHECK (discount_kobo >= 0),
  line_total_kobo INTEGER NOT NULL,
  status          TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'VOIDED')),
  voided_qty      INTEGER NOT NULL DEFAULT 0 CHECK (voided_qty >= 0),
  voided_by_id    UUID REFERENCES users(id),
  void_reason     TEXT,
  refunded_qty    INTEGER NOT NULL DEFAULT 0 CHECK (refunded_qty >= 0 AND refunded_qty <= quantity),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sale_items_sale_idx ON sale_items (sale_id);

-- Now that sales exists, link stock movements to it
ALTER TABLE stock_movements
  ADD CONSTRAINT stock_movements_sale_fk FOREIGN KEY (sale_id) REFERENCES sales(id);
```

How `quantity` and `voided_qty` work together:
- `quantity` is how many are **in the cart now**.
- Lowering 4 Cokes to 2: `quantity = 2`, `voided_qty = voided_qty + 2`.
- Removing the whole line: `status = 'VOIDED'`. `quantity` stays as it was, so the record shows what was removed.

### `005_payments.sql` (Phase 7)

```sql
CREATE TABLE payments (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id       UUID NOT NULL REFERENCES sales(id),
  method        TEXT NOT NULL CHECK (method IN ('CASH', 'CARD', 'TRANSFER')),
  amount_kobo   INTEGER NOT NULL CHECK (amount_kobo > 0),  -- how much of the sale this pays
  tendered_kobo INTEGER,                                   -- cash only: what the customer handed over
  status        TEXT NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'DECLINED')),
  reference     TEXT,
  card_last4    CHAR(4),                                   -- never the full card number
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (method <> 'CASH' OR tendered_kobo >= amount_kobo)
);
CREATE INDEX payments_sale_idx ON payments (sale_id);
```

For cash: a customer gives ₦5,000 for ₦4,250 still owed. Save `tendered_kobo = 500000`, `amount_kobo = 425000`. The ₦750 change is the difference.

### `006_refunds.sql` (Phase 9)

```sql
CREATE TABLE refunds (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id        UUID NOT NULL REFERENCES sales(id),
  shift_id       UUID NOT NULL REFERENCES shifts(id),  -- the shift that paid the money back
  approved_by_id UUID NOT NULL REFERENCES users(id),
  reason         TEXT NOT NULL,
  method         TEXT NOT NULL CHECK (method IN ('CASH', 'CARD', 'TRANSFER')),
  total_kobo     INTEGER NOT NULL CHECK (total_kobo > 0),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE refund_items (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  refund_id    UUID NOT NULL REFERENCES refunds(id),
  sale_item_id UUID NOT NULL REFERENCES sale_items(id),
  quantity     INTEGER NOT NULL CHECK (quantity > 0),
  amount_kobo  INTEGER NOT NULL CHECK (amount_kobo >= 0)
);
```

---

## 4. Seed data

`src/db/seed.ts`. Run with `npm run seed`. It's safe to run twice because of `ON CONFLICT … DO NOTHING`.

```ts
import bcrypt from 'bcrypt';
import { pool } from './pool';

async function seed() {
  const password = await bcrypt.hash('Password123!', 10);
  const pin = await bcrypt.hash('1234', 10);

  const users = [
    ['Ada Admin', 'admin@pos.test', 'ADMIN'],
    ['Sam Supervisor', 'super@pos.test', 'SUPERVISOR'],
    ['Chidi Cashier', 'chidi@pos.test', 'CASHIER'],
    ['Bisi Cashier', 'bisi@pos.test', 'CASHIER'],
  ] as const;

  for (const [name, email, role] of users) {
    await pool.query(
      `INSERT INTO users (name, email, password_hash, pin_hash, role)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO NOTHING`,
      [name, email, password, pin, role],
    );
  }

  await pool.query(
    `INSERT INTO registers (code, name) VALUES ('T01', 'Till 01'), ('T02', 'Till 02')
     ON CONFLICT (code) DO NOTHING`,
  );

  const products: [sku: string, barcode: string, name: string, priceKobo: number][] = [
    ['RICE-5KG', '6151100000011', 'Golden Penny Rice 5kg', 950000],
    ['COKE-50CL', '5449000000996', 'Coca-Cola 50cl', 72500],
    ['INDOMIE-70G', '6154000000020', 'Indomie Chicken 70g', 25000],
    // …add about 30
  ];
  for (const [sku, barcode, name, priceKobo] of products) {
    await pool.query(
      `INSERT INTO products (sku, barcode, name, price_kobo, stock_qty)
       VALUES ($1, $2, $3, $4, 50)
       ON CONFLICT (sku) DO NOTHING`,
      [sku, barcode, name, priceKobo],
    );
  }
  console.log('Seed done');
}

seed()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
```

(The barcodes above are made up for testing. Use whatever your test products have.)

---

## 5. Writing queries in TypeScript

Each table gets a `*.repo.ts` file with three parts:
1. a **row type** that matches the SQL columns exactly (snake_case)
2. a **mapper** that turns a row into the app's type (camelCase, `Kobo`)
3. the **query functions**

`src/modules/products/products.repo.ts`

```ts
import type { Db } from '../../db/pool';
import { kobo, type Kobo } from '../../lib/money';

// 1. Exactly what Postgres sends back
type ProductRow = {
  id: string;
  sku: string;
  barcode: string | null;     // NULL in SQL → null in JS (not undefined)
  name: string;
  category_id: string | null;
  price_kobo: number;
  cost_kobo: number;
  taxable: boolean;
  stock_qty: number;
  low_stock_at: number;
  is_active: boolean;
  created_at: Date;           // TIMESTAMPTZ → JS Date
  updated_at: Date;
};

// 2. What the rest of the app uses
export type Product = {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  categoryId: string | null;
  priceKobo: Kobo;
  costKobo: Kobo;
  taxable: boolean;
  stockQty: number;
  lowStockAt: number;
  isActive: boolean;
};

function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    categoryId: row.category_id,
    priceKobo: kobo(row.price_kobo),
    costKobo: kobo(row.cost_kobo),
    taxable: row.taxable,
    stockQty: row.stock_qty,
    lowStockAt: row.low_stock_at,
    isActive: row.is_active,
  };
}

// 3. Queries. Always $1, $2… Never ${userInput}.
export async function findByBarcode(db: Db, barcode: string): Promise<Product | null> {
  const { rows } = await db.query<ProductRow>('SELECT * FROM products WHERE barcode = $1', [barcode]);
  const row = rows[0];
  return row ? toProduct(row) : null;
}

export async function search(db: Db, text: string, limit: number, offset: number): Promise<Product[]> {
  const { rows } = await db.query<ProductRow>(
    `SELECT * FROM products
     WHERE is_active AND lower(name) LIKE '%' || lower($1) || '%'
     ORDER BY name
     LIMIT $2 OFFSET $3`,
    [text, limit, offset],
  );
  return rows.map(toProduct);
}

export type NewProduct = Pick<Product, 'sku' | 'barcode' | 'name' | 'categoryId' | 'priceKobo' | 'costKobo' | 'taxable'>;

export async function create(db: Db, p: NewProduct): Promise<Product> {
  const { rows } = await db.query<ProductRow>(
    `INSERT INTO products (sku, barcode, name, category_id, price_kobo, cost_kobo, taxable)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,                       // RETURNING gives you the new row back
    [p.sku, p.barcode, p.name, p.categoryId, p.priceKobo, p.costKobo, p.taxable],
  );
  return toProduct(rows[0]!);            // INSERT … RETURNING always gives one row
}

export async function changeStock(db: Db, productId: string, change: number): Promise<void> {
  // Do the maths IN SQL (stock_qty + $1), not "read, add in JS, write back".
  // Two tills selling at the same moment would otherwise overwrite each other.
  await db.query('UPDATE products SET stock_qty = stock_qty + $1, updated_at = now() WHERE id = $2', [
    change,
    productId,
  ]);
}
```

**Why `SELECT *` here?** It's fine while the row type lists every column. In reports, list the columns you need instead.

**Extra safety (optional):** TypeScript can't check that the row really matches `ProductRow`. If you want a runtime check, parse rows with a Zod schema instead of a plain type. It's slower to write, so most people do it only for tricky queries.

---

## 6. Transactions and locking: completing a sale (Phase 7.8)

Two dangers when completing a sale:
1. Something fails halfway (stock reduced but sale not marked complete). **Fix: a transaction.**
2. The cashier double-clicks "Complete" and two requests run at once. **Fix: lock the sale row with `FOR UPDATE`.** The second request waits, then sees the sale is already `COMPLETED`.

`src/modules/sales/sales.service.ts`

```ts
import type { PoolClient } from 'pg';
import { withTransaction } from '../../db/transaction';
import { AppError } from '../../lib/AppError';
import { formatNaira, kobo } from '../../lib/money';

type SaleForCompleteRow = {
  id: string;
  status: string;
  total_kobo: number;
  register_code: string;
};

export async function completeSale(saleId: string, userId: string) {
  return withTransaction(async (client) => {
    // 1. Lock the sale row until COMMIT
    const { rows } = await client.query<SaleForCompleteRow>(
      `SELECT s.id, s.status, s.total_kobo, r.code AS register_code
       FROM sales s
       JOIN shifts sh   ON sh.id = s.shift_id
       JOIN registers r ON r.id = sh.register_id
       WHERE s.id = $1
       FOR UPDATE OF s`,
      [saleId],
    );
    const sale = rows[0];
    if (!sale) throw new AppError(404, 'SALE_NOT_FOUND', 'Sale not found');
    if (sale.status !== 'OPEN') throw new AppError(409, 'SALE_NOT_OPEN', 'This sale is already finished');

    // 2. Check it is fully paid (only APPROVED payments count)
    const paidResult = await client.query<{ paid: number }>(
      `SELECT COALESCE(SUM(amount_kobo), 0) AS paid
       FROM payments WHERE sale_id = $1 AND status = 'APPROVED'`,
      [saleId],
    );
    const paid = paidResult.rows[0]?.paid ?? 0;
    if (paid < sale.total_kobo) {
      throw new AppError(400, 'NOT_FULLY_PAID', `Still owed: ${formatNaira(kobo(sale.total_kobo - paid))}`);
    }

    // 3. Reduce stock and record each movement
    const items = await client.query<{ product_id: string; quantity: number }>(
      `SELECT product_id, quantity FROM sale_items WHERE sale_id = $1 AND status = 'ACTIVE'`,
      [saleId],
    );
    for (const item of items.rows) {
      await client.query('UPDATE products SET stock_qty = stock_qty - $1 WHERE id = $2', [item.quantity, item.product_id]);
      await client.query(
        `INSERT INTO stock_movements (product_id, change, reason, sale_id, user_id)
         VALUES ($1, $2, 'SALE', $3, $4)`,
        [item.product_id, -item.quantity, saleId, userId],
      );
    }

    // 4. Receipt number and status
    const receiptNo = await nextReceiptNo(client, sale.register_code);
    const updated = await client.query(
      `UPDATE sales
       SET status = 'COMPLETED', receipt_no = $1, completed_at = now(), paid_kobo = $2, change_kobo = $3
       WHERE id = $4
       RETURNING *`,
      [receiptNo, paid, paid - sale.total_kobo, saleId],
    );
    return updated.rows[0];
  });
}

async function nextReceiptNo(client: PoolClient, registerCode: string): Promise<string> {
  // The date part uses Lagos time, so a sale at 00:30 gets today's date, not yesterday's.
  const { rows } = await client.query<{ prefix: string; count_today: number }>(
    `SELECT $1 || '-' || to_char(now() AT TIME ZONE 'Africa/Lagos', 'YYYYMMDD') || '-' AS prefix,
            (SELECT COUNT(*) FROM sales
             WHERE receipt_no LIKE $1 || '-' || to_char(now() AT TIME ZONE 'Africa/Lagos', 'YYYYMMDD') || '-%'
            ) AS count_today`,
    [registerCode],
  );
  const { prefix, count_today } = rows[0]!;
  return `${prefix}${String(count_today + 1).padStart(4, '0')}`; // T01-20261212-0042
}
```

Notes:
- Only one shift can be open on a till (the partial unique index from `003`), so two sales on the same till never complete at the same moment. Receipt numbers stay unique and in order. The `UNIQUE` on `receipt_no` is a last safety net.
- `COALESCE(SUM(...), 0)`: `SUM` of no rows is `NULL`, not 0. `COALESCE` turns it into 0.

---

## 7. Search and filter endpoints (safe dynamic SQL)

For `GET /sales?from=&to=&cashierId=&status=` the `WHERE` part changes with the filters. Build it **with placeholders**, never by pasting values in:

```ts
type SalesFilter = { from?: Date; to?: Date; cashierId?: string; status?: string; limit: number; offset: number };

export async function listSales(db: Db, f: SalesFilter) {
  const where: string[] = [];
  const values: unknown[] = [];

  // Adds a value and returns its placeholder: $1, $2, …
  const param = (value: unknown) => {
    values.push(value);
    return `$${values.length}`;
  };

  if (f.from) where.push(`created_at >= ${param(f.from)}`);
  if (f.to) where.push(`created_at < ${param(f.to)}`);
  if (f.cashierId) where.push(`cashier_id = ${param(f.cashierId)}`);
  if (f.status) where.push(`status = ${param(f.status)}`);

  const sql = `
    SELECT id, receipt_no, status, total_kobo, created_at
    FROM sales
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY created_at DESC
    LIMIT ${param(f.limit)} OFFSET ${param(f.offset)}`;

  const { rows } = await db.query(sql, values);
  return rows;
}
```

Only the **placeholder names** (`$1`) go into the SQL text. The real values travel separately in `values`, so they can never change the SQL.

**Sorting by a column the user picks?** You can't use a placeholder for a column name. Use an allow-list:

```ts
const sortColumns = { date: 'created_at', total: 'total_kobo' } as const;
type SortKey = keyof typeof sortColumns;          // 'date' | 'total'
const orderBy = sortColumns[sortKey];             // only ever one of the two safe names
```

### Report example: daily summary

```sql
SELECT
  COUNT(*)                                        AS sale_count,
  COALESCE(SUM(s.total_kobo), 0)                  AS total_kobo,
  COALESCE(ROUND(AVG(s.total_kobo)), 0)::bigint   AS average_basket_kobo
FROM sales s
WHERE s.status IN ('COMPLETED', 'PARTIALLY_REFUNDED')
  AND (s.completed_at AT TIME ZONE 'Africa/Lagos')::date = $1::date;
```

```sql
-- Takings by payment method for one day
SELECT p.method, COALESCE(SUM(p.amount_kobo), 0) AS total_kobo
FROM payments p
JOIN sales s ON s.id = p.sale_id
WHERE p.status = 'APPROVED'
  AND s.status IN ('COMPLETED', 'PARTIALLY_REFUNDED')
  AND (s.completed_at AT TIME ZONE 'Africa/Lagos')::date = $1::date
GROUP BY p.method;
```

```sql
-- Top 10 products
SELECT si.product_id, si.name_snapshot AS name,
       SUM(si.quantity - si.refunded_qty)        AS units,
       SUM(si.line_total_kobo)                   AS revenue_kobo
FROM sale_items si
JOIN sales s ON s.id = si.sale_id
WHERE si.status = 'ACTIVE'
  AND s.status IN ('COMPLETED', 'PARTIALLY_REFUNDED')
  AND s.completed_at >= $1 AND s.completed_at < $2
GROUP BY si.product_id, si.name_snapshot
ORDER BY units DESC
LIMIT 10;
```

`AVG` returns a decimal type, which `pg` gives back as a string. `ROUND(...)::bigint` makes it a whole number first.

---

## 8. Database errors

Postgres sends an error **code** with each error. The useful ones:

| Code | Name | When you'll see it | Send to the user |
|---|---|---|---|
| `23505` | unique_violation | barcode or SKU already exists; second open shift on a till; approval token reused | 409 Conflict |
| `23503` | foreign_key_violation | an id that doesn't exist (wrong `categoryId`) | 400 |
| `23514` | check_violation | a value breaks a `CHECK` rule (negative price) | 400 |
| `23502` | not_null_violation | a required column is missing | 400 |

Add this to your error handler (from TYPESCRIPT_GUIDE.md section 6):

```ts
import pg from 'pg';

if (err instanceof pg.DatabaseError) {
  if (err.code === '23505') {
    res.status(409).json({ error: { code: 'ALREADY_EXISTS', message: 'That already exists', detail: err.constraint } });
    return;
  }
  if (err.code === '23503' || err.code === '23514' || err.code === '23502') {
    res.status(400).json({ error: { code: 'INVALID_DATA', message: 'Some data is not valid', detail: err.constraint } });
    return;
  }
}
```

For a nicer message, check `err.constraint` (the name of the rule that failed):

```ts
if (err.constraint === 'shifts_one_open_per_register') {
  throw new AppError(409, 'TILL_IN_USE', 'This till already has an open shift');
}
```

That's why the indexes in section 3 have clear names.

---

## 9. Tests with a real database

Use the Neon **`test`** branch just for tests, so tests never touch your dev data.

1. Copy the pooled connection string of the `test` branch.
2. Add `.env.test` with `DATABASE_URL=` that string. **Double-check it says the test branch**, because the next step deletes all rows.
3. Before tests run, migrate it: `vitest.config.ts` → `globalSetup` that runs your migrations.
4. Before each test, empty the tables:

```ts
import { beforeEach } from 'vitest';
import { pool } from '../src/db/pool';

beforeEach(async () => {
  await pool.query(`
    TRUNCATE refund_items, refunds, payments, sale_items, sales, cash_movements, shifts,
             stock_movements, products, categories, registers, approval_token_uses,
             audit_logs, settings, users
    CASCADE
  `);
});
```

Pure maths tests (`totals.test.ts`) don't need the database at all. Keep as much logic as you can in plain functions like that.

---

## 10. Surprises that catch everyone

| Surprise | Why | Fix |
|---|---|---|
| `COUNT(*)` gives `"3"` (text) | `COUNT` and `SUM` return `BIGINT`, which `pg` sends as text by default | The `setTypeParser` line in `pool.ts` (section 2) |
| `AVG`, `ROUND(x, 2)`, `NUMERIC` give text | Decimal types come back as strings to keep them exact | Avoid `NUMERIC` for money (we use kobo integers). For `AVG`, use `ROUND(AVG(x))::bigint` |
| `SUM` gives `null` when there are no rows | SQL rule | `COALESCE(SUM(x), 0)` |
| A column is `null`, not `undefined` | SQL `NULL` becomes JS `null` | Type it `string \| null` |
| `WHERE x = NULL` never matches | `NULL` is "unknown", not a value | `WHERE x IS NULL` |
| Dates are off by one hour | The server shows UTC; Lagos is UTC+1 | Store `TIMESTAMPTZ`. Use `AT TIME ZONE 'Africa/Lagos'` when grouping by day |
| A query inside a transaction wasn't undone | It used `pool` instead of `client` | Inside `withTransaction`, use only `client` |
| "too many clients already" | Connections not given back | Always `client.release()` (the helper does it). Create **one** pool for the whole app |
| Tests hang and never finish | The pool is still open | Call `pool.end()` after all tests |
| The first request after a break takes a second or two | Neon's free plan puts the database to sleep after a few idle minutes, and it wakes on the next query | Normal. Not a bug in your code |
| `Connection terminated unexpectedly` in the logs after idle time | Neon closed a sleeping connection | The `pool.on('error')` line in `pool.ts` handles it. The pool opens a new connection next time |
| Connection times out or is refused | Wrong string, or SSL missing | Copy the string again from Neon → **Connect**. Make sure it has `sslmode=` |
| Tests are slower than you expect | Every query goes over the internet to Neon | Fine for this project. Keep pure logic in plain functions with no database (like `totals.test.ts`) |
| Column name typo, but TS is happy | TS can't read your SQL | Test every repo function at least once against the test database |

---

## 11. Where to learn SQL

- **SQLBolt**: short interactive lessons, start here. https://sqlbolt.com
- **PostgreSQL Exercises**: practice queries on a sample database. https://pgexercises.com
- **PostgreSQL Tutorial**: covers every topic, with examples. https://www.postgresqltutorial.com
- **Neon docs**: branches, connection pooling, connecting from Node. https://neon.com/docs
- **node-postgres docs** (the `pg` library): pools, transactions, types. https://node-postgres.com
- **PostgreSQL official docs**: for exact details. Look up "Indexes → Partial Indexes", "Explicit Locking", "Constraints". https://www.postgresql.org/docs/current/

### When a query is hard
1. Write it in Neon's **SQL Editor** (on the `dev` branch) first, with real values instead of `$1`.
2. When it gives the right rows, copy it into the repo file and swap the values for `$1, $2…`.
3. Write the row type to match the columns it returns.
4. Slow? Put `EXPLAIN ANALYZE` in front of it and ask Claude what the output means.
