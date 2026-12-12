# TypeScript Guide for the POS Project

> Use this file next to [PROJECT_PLAN.md](PROJECT_PLAN.md).
> When a step in the plan needs something new in TypeScript, look it up here.
> Every example comes from **this** project, so you can copy it and change it.

**How to use it**
1. Find the section for what you are building (table below).
2. Read the short "why", then the code.
3. Type the code yourself instead of pasting it. You learn it faster that way.
4. Run `npm run typecheck`. Red errors? Look in **section 11** (common errors).

| I'm building… | Read section |
|---|---|
| Phase 1 setup | 1 |
| Not sure what a TS word means | 2 |
| Money helpers (Phase 2) | 3 |
| `calculateTotals` (Phase 2) | 4 |
| Checking request bodies (every endpoint) | 5 |
| Errors and the error handler | 6 |
| Login, roles, supervisor approval (Phase 3) | 7 |
| Database code, card terminal (Phases 4–9) | 8, and [DATABASE_GUIDE.md](DATABASE_GUIDE.md) |
| React screens (Phase 10) | 9 |
| Tests | 10 |
| A red error I don't understand | 11 |
| Where to learn more | 12 |

---

## 1. Setup

### Do I need a framework?

No. You'll use **Express with TypeScript**. You already know Express, and TypeScript sits on top of it.

There is a TypeScript-first framework called **NestJS**. It is popular in job adverts, but it adds a lot of new ideas at once (decorators, modules, dependency injection). Learn TypeScript with Express first. Try NestJS on a later project if you want.

These libraries do the TypeScript work for you:

| Library | What it gives you |
|---|---|
| **pg** + **@types/pg** | Talks to Postgres with plain SQL. You write the row types yourself ([DATABASE_GUIDE.md](DATABASE_GUIDE.md)) |
| **Zod** | Checks request data **and** gives you its type |
| **tsx** | Runs `.ts` files straight away while you code |
| **Vitest** | Tests written in TypeScript, no extra setup |
| **typescript-eslint** | Lint rules that understand types |

### `backend/tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "resolveJsonModule": true,
    "forceConsistentCasingInFileNames": true,
    "noEmit": true,
    "types": ["node"]
  },
  "include": ["src", "tests"]
}
```

What the important lines do:
- `"strict": true` turns on all the safety checks. **Never turn it off.** It is the reason to use TypeScript at all.
- `"noUncheckedIndexedAccess": true` means `items[0]` might be `undefined`, so TS makes you check. This catches "empty cart" bugs.
- `"moduleResolution": "Bundler"` lets you write `import { kobo } from './money'` with no `.js` at the end. This works because `tsx` (dev) and `tsup` (build) run your code.
- `"noEmit": true` means `tsc` only **checks** types. `tsup` makes the real build.

### Scripts in `backend/package.json`

```json
"scripts": {
  "dev": "tsx watch src/server.ts",
  "typecheck": "tsc --noEmit",
  "test": "vitest",
  "build": "tsup src/server.ts --format esm",
  "start": "node dist/server.js"
}
```

**Habit:** run `npm run typecheck` before every commit. `tsx` does **not** check types. It just runs the code, even if the types are wrong.

### Two rules for this project
1. **Don't use `enum`.** Use a union of strings instead: `type Role = 'CASHIER' | 'SUPERVISOR' | 'ADMIN'`. New Vite projects turn on a setting (`erasableSyntaxOnly`) that blocks `enum`. String unions also work everywhere. (In the database, use `TEXT` with a `CHECK` rule. See DATABASE_GUIDE.md section 3.)
2. **Don't use `any`.** If you don't know the type yet, use `unknown`, then check it (section 2).

---

## 2. TypeScript words you'll meet every day

| Thing | Example | Meaning |
|---|---|---|
| Type annotation | `let total: number = 0` | "this is a number" |
| Object type | `type User = { id: string; name: string }` | the shape of an object |
| `interface` | `interface User { id: string }` | almost the same as `type`. Pick one style (this guide uses `type`) |
| Optional field | `cardLast4?: string` | may be missing (`string \| undefined`) |
| Union | `'CASH' \| 'CARD' \| 'TRANSFER'` | "one of these" |
| Literal type | `status: 'OPEN'` | exactly that string, nothing else |
| `readonly` | `readonly CartLine[]` | the function promises not to change it |
| `unknown` | `const body: unknown = await res.json()` | "I don't know yet". You must check it before using it |
| `any` | — | turns checking off. **Avoid** |
| Narrowing | `if (typeof x === 'string') { … }` | inside the `if`, TS knows `x` is a string |
| Generic | `function first<T>(list: T[]): T \| undefined` | `T` is a placeholder type. It fills in when you call it |
| `as const` | `const METHODS = ['CASH', 'CARD'] as const` | keep exact strings, don't widen to `string` |
| `never` | `function fail(): never` | a value that can't exist. Used for "this should never happen" checks |

### Utility types (ready-made helpers)

```ts
type Product = { id: string; name: string; priceKobo: number; stockQty: number; createdAt: Date };

type NewProduct     = Omit<Product, 'id' | 'createdAt'>;   // everything except id and createdAt
type ProductPatch   = Partial<NewProduct>;                  // every field optional (for PATCH)
type PriceTag       = Pick<Product, 'name' | 'priceKobo'>;  // only these two fields
type StockByProduct = Record<string, number>;               // { [productId]: qty }
```

---

## 3. A safe money type: `Kobo` (Phase 2)

**Problem:** `priceKobo` and `quantity` are both `number`. TypeScript won't stop you passing a quantity where a price should go, or Naira where kobo should go.

**Fix:** a **branded type**. At runtime it's still a plain number, but TypeScript treats `Kobo` as its own type. The only way to make one is through `kobo()`, which checks it is a whole number.

`src/lib/money.ts`

```ts
export type Kobo = number & { readonly __brand: 'Kobo' };

export function kobo(value: number): Kobo {
  if (!Number.isInteger(value)) {
    throw new Error(`Kobo must be a whole number, got ${value}`);
  }
  return value as Kobo;
}

/** "1,500.50" or "₦1500.5" → 150050 */
export function nairaToKobo(input: string): Kobo {
  const clean = input.replace(/[₦,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) {
    throw new Error(`Not a valid amount: "${input}"`);
  }
  const [whole = '0', fraction = ''] = clean.split('.');
  return kobo(Number(whole) * 100 + Number(fraction.padEnd(2, '0')));
}

const nairaFormat = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' });

/** 150050 → "₦1,500.50" */
export function formatNaira(amount: Kobo): string {
  return nairaFormat.format(amount / 100);
}

/** Cash change. Returns a negative number if the customer has not given enough. */
export function calculateChange(total: Kobo, tendered: Kobo): number {
  return tendered - total;
}
```

Note: `nairaToKobo` never multiplies a decimal like `1500.5 * 100`. It splits the text at the dot instead, so there are no floating-point mistakes.

Using it:

```ts
const price = kobo(150050);
formatNaira(price);   // ✅ "₦1,500.50"
formatNaira(1500.5);  // ❌ red error: number is not Kobo. Good, it stopped a bug.
```

**The database returns plain `number`.** Wrap it in your row mapper: `kobo(row.price_kobo)` (DATABASE_GUIDE.md section 5).

---

## 4. `calculateTotals` with a discriminated union (Phase 2)

**New idea: discriminated union.** A union where each option has a shared "tag" field (here `type`). When you check the tag, TS knows which fields exist.

`src/lib/totals.ts`

```ts
import { kobo, type Kobo } from './money';

export type CartLine = {
  unitPriceKobo: Kobo;
  quantity: number;
  discountKobo: Kobo;
  taxable: boolean;
  status: 'ACTIVE' | 'VOIDED';
};

export type OrderDiscount =
  | { type: 'NONE' }
  | { type: 'FIXED'; amountKobo: Kobo }
  | { type: 'PERCENT'; percent: number };

export type Totals = {
  subtotalKobo: Kobo;
  discountKobo: Kobo;
  vatKobo: Kobo;     // VAT already inside the price (VAT-inclusive)
  totalKobo: Kobo;
};

/** If you ever add a new discount type and forget to handle it, this gives a red error. */
export function assertNever(value: never): never {
  throw new Error(`Unhandled case: ${JSON.stringify(value)}`);
}

function lineTotal(line: CartLine): number {
  return line.unitPriceKobo * line.quantity - line.discountKobo;
}

function orderDiscountAmount(subtotal: number, discount: OrderDiscount): number {
  switch (discount.type) {
    case 'NONE':
      return 0;
    case 'FIXED':
      return Math.min(discount.amountKobo, subtotal); // TS knows amountKobo exists here
    case 'PERCENT':
      return Math.round((subtotal * discount.percent) / 100); // and percent exists here
    default:
      return assertNever(discount);
  }
}

export function calculateTotals(
  lines: readonly CartLine[],
  discount: OrderDiscount,
  vatRatePercent: number,
): Totals {
  const active = lines.filter((line) => line.status === 'ACTIVE');

  const subtotal = active.reduce((sum, line) => sum + lineTotal(line), 0);
  const taxableGross = active
    .filter((line) => line.taxable)
    .reduce((sum, line) => sum + lineTotal(line), 0);

  const discountAmount = orderDiscountAmount(subtotal, discount);
  const total = subtotal - discountAmount;

  // The order discount lowers the taxable part by the same share.
  const taxableAfterDiscount = subtotal === 0 ? 0 : Math.round((taxableGross * total) / subtotal);
  const vat = Math.round((taxableAfterDiscount * vatRatePercent) / (100 + vatRatePercent));

  return {
    subtotalKobo: kobo(subtotal),
    discountKobo: kobo(discountAmount),
    vatKobo: kobo(vat),
    totalKobo: kobo(total),
  };
}
```

**Try this:** add `| { type: 'BUY_X_GET_Y'; … }` to `OrderDiscount`, then run `npm run typecheck`. TS points at the `default:` line until you add the new `case`. That's the point of `assertNever`.

---

## 5. Checking request data with Zod (every endpoint)

**Problem:** `req.body` comes from the internet. It could be anything. TypeScript can't know its type.

**Fix:** describe it once with Zod. Zod checks it at runtime, **and** `z.infer` gives you the TypeScript type. You don't write the type twice.

`src/modules/payments/payments.schemas.ts`

```ts
import { z } from 'zod';

const koboAmount = z.number().int().positive();

export const addPaymentSchema = z.discriminatedUnion('method', [
  z.object({ method: z.literal('CASH'), tenderedKobo: koboAmount }),
  z.object({ method: z.literal('CARD'), amountKobo: koboAmount }),
  z.object({ method: z.literal('TRANSFER'), amountKobo: koboAmount, reference: z.string().min(4) }),
]);

export type AddPaymentInput = z.infer<typeof addPaymentSchema>;
// TS works this out for you:
// | { method: 'CASH'; tenderedKobo: number }
// | { method: 'CARD'; amountKobo: number }
// | { method: 'TRANSFER'; amountKobo: number; reference: string }
```

In the controller:

```ts
import type { Request, Response } from 'express';
import { addPaymentSchema } from './payments.schemas';
import { AppError } from '../../lib/AppError';
import * as paymentsService from './payments.service';

export async function addPayment(req: Request, res: Response) {
  const input = addPaymentSchema.parse(req.body);   // throws ZodError if bad → error handler sends 400
  const saleId = req.params.id;
  if (!saleId) throw new AppError(400, 'MISSING_ID', 'Sale id is missing');
  const payment = await paymentsService.addPayment(saleId, input, req.user!.id);
  res.status(201).json(payment);
}
```

(`req.user!` uses `!` to say "I'm sure this exists" because `requireAuth` ran before this route. Use `!` rarely: only when you really know.)

More Zod examples for this project:

```ts
export const addItemSchema = z
  .object({
    productId: z.string().uuid().optional(),
    barcode: z.string().min(4).optional(),
    quantity: z.number().int().min(1).default(1),
  })
  .refine((body) => body.productId || body.barcode, { message: 'Send productId or barcode' });

export const voidLineSchema = z.object({
  approvalToken: z.string(),
  reason: z.enum(['CUSTOMER_CHANGED_MIND', 'SCANNED_TWICE', 'WRONG_ITEM', 'PRICE_DISPUTE']),
});

export const openShiftSchema = z.object({
  registerId: z.string().uuid(),
  openingFloatKobo: z.number().int().min(0),
});
```

---

## 6. Errors and the error handler

One error class for "expected" problems (not found, not allowed, not paid). Everything else becomes a 500.

`src/lib/AppError.ts`

```ts
export class AppError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
```

`src/middleware/errorHandler.ts`

```ts
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/AppError';
import { logger } from '../lib/logger';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  if (err instanceof ZodError) {
    const message = err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ');
    res.status(400).json({ error: { code: 'INVALID_INPUT', message } });
    return;
  }
  logger.error(err);
  res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong' } });
};
```

`instanceof` is narrowing again: inside the first `if`, TS knows `err` has `.status` and `.code`.

**Express 5 bonus:** if an `async` route throws, Express 5 sends the error to this handler for you. You don't need `try/catch` in every controller.

In a `catch` block, the error is `unknown`. Check it first:

```ts
try {
  await something();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  logger.warn(message);
}
```

---

## 7. Login, roles and supervisor approval (Phase 3)

### One list of roles

`src/types/roles.ts`

```ts
export const roles = ['CASHIER', 'SUPERVISOR', 'ADMIN'] as const;
export type Role = (typeof roles)[number]; // 'CASHIER' | 'SUPERVISOR' | 'ADMIN'
```

The same three words are in the `CHECK` rule on `users.role` in the database.

### Teach Express about `req.user`

Express's `Request` type has no `user` field. You add it once with a `.d.ts` file. This is called **declaration merging**.

`src/types/express.d.ts`

```ts
import type { Role } from './roles';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: Role };
    }
  }
}

export {};
```

### `requireAuth` and `requireRole`

```ts
import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { roles, type Role } from '../types/roles';
import { AppError } from '../lib/AppError';
import { env } from '../config/env';

const accessTokenSchema = z.object({
  sub: z.string(),
  role: z.enum(roles),
});

export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new AppError(401, 'NO_TOKEN', 'Please log in');

  let decoded: unknown;
  try {
    decoded = jwt.verify(header.slice('Bearer '.length), env.JWT_SECRET);
  } catch {
    throw new AppError(401, 'BAD_TOKEN', 'Your login has expired. Please log in again');
  }

  const parsed = accessTokenSchema.safeParse(decoded);
  if (!parsed.success) throw new AppError(401, 'BAD_TOKEN', 'Please log in again');

  req.user = { id: parsed.data.sub, role: parsed.data.role };
  next();
};

// A function that RETURNS middleware. `...roles` takes any number of roles.
export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) throw new AppError(401, 'NO_TOKEN', 'Please log in');
    if (!roles.includes(req.user.role)) throw new AppError(403, 'FORBIDDEN', 'You are not allowed to do this');
    next();
  };
```

Using them:

```ts
router.post('/products', requireAuth, requireRole('ADMIN'), productsController.create);
router.post('/products/:id/restock', requireAuth, requireRole('SUPERVISOR', 'ADMIN'), productsController.restock);
```

### Typed env variables

Don't scatter `process.env.X` around (its type is `string | undefined`). Check them once at startup:

`src/config/env.ts`

```ts
import 'dotenv/config';
import { z } from 'zod';

export const env = z
  .object({
    DATABASE_URL: z.string().url(),
    JWT_SECRET: z.string().min(32),
    PORT: z.coerce.number().default(4000),
    VAT_RATE_PERCENT: z.coerce.number().default(7.5),
  })
  .parse(process.env);
// env.PORT is a number, env.JWT_SECRET is a string. The app won't start if one is missing.
```

### Supervisor approval token (single use)

```ts
export const approvalActions = ['LINE_VOID', 'LOWER_QTY', 'SALE_VOID', 'DISCOUNT', 'REFUND'] as const;
export type ApprovalAction = (typeof approvalActions)[number];
// = 'LINE_VOID' | 'LOWER_QTY' | 'SALE_VOID' | 'DISCOUNT' | 'REFUND'

const approvalTokenSchema = z.object({
  kind: z.literal('approval'),
  supervisorId: z.string(),
  action: z.enum(approvalActions),
  jti: z.string(),          // unique id for this token
});

export type ApprovalToken = z.infer<typeof approvalTokenSchema>;
```

To make it **single use**, the `approval_token_uses` table (DATABASE_GUIDE.md section 3) has `jti` as its primary key. Insert the `jti` inside the same transaction as the void. If it was used before, Postgres refuses with error code `23505` (unique clash):

```ts
import pg from 'pg';
import type { PoolClient } from 'pg';

export async function useApproval(client: PoolClient, token: ApprovalToken): Promise<void> {
  try {
    await client.query('INSERT INTO approval_token_uses (jti) VALUES ($1)', [token.jti]);
  } catch (err) {
    if (err instanceof pg.DatabaseError && err.code === '23505') {
      throw new AppError(409, 'APPROVAL_USED', 'This approval was already used. Ask the supervisor again');
    }
    throw err;
  }
}
```

---

## 8. Database code and the fake card terminal (Phases 4–9)

There's no ORM in this project. All database code, with TypeScript examples, is in **[DATABASE_GUIDE.md](DATABASE_GUIDE.md)**:
- typed row types and mapper functions (section 5)
- a generic `withTransaction<T>()` helper (section 2)
- completing a sale with a transaction and a row lock (section 6)
- safe filters for search endpoints (section 7)

The TypeScript ideas used there are all from this guide: `Pick` (section 2), generics (section 2), `null` checks (section 11) and `instanceof` narrowing (section 6).

### The fake card terminal (Phase 7.3)

The result is a discriminated union, so callers **must** handle both outcomes.

`src/services/fakeCardTerminal.ts`

```ts
import { randomUUID } from 'node:crypto';
import type { Kobo } from '../lib/money';

export type TerminalResult =
  | { status: 'APPROVED'; reference: string; cardLast4: string }
  | { status: 'DECLINED'; reason: string };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function chargeCard(amount: Kobo, delayMs = 3000): Promise<TerminalResult> {
  await sleep(delayMs);
  if (amount % 100 === 13) {
    return { status: 'DECLINED', reason: 'Insufficient funds (test decline)' };
  }
  return { status: 'APPROVED', reference: `FAKE-${randomUUID()}`, cardLast4: '4242' };
}
```

Using it:

```ts
const result = await chargeCard(kobo(payment.amountKobo));
if (result.status === 'APPROVED') {
  // result.reference and result.cardLast4 exist here
} else {
  // only result.reason exists here
}
```

---

## 9. React screens with TypeScript (Phase 10)

### A generic API client

`<T>` lets every call say what it expects back.

`frontend/src/api/client.ts`

```ts
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type ErrorBody = { error?: { code?: string; message?: string } };

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('token');
  const res = await fetch(`${import.meta.env.VITE_API_URL}/api/v1${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (res.status === 401) {
    localStorage.removeItem('token');
    window.location.href = '/login';
  }

  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (body ?? {}) as ErrorBody;
    throw new ApiError(res.status, err.error?.code ?? 'UNKNOWN', err.error?.message ?? 'Request failed');
  }
  return body as T;
}
```

Using it:

```ts
const sale = await api<Sale>(`/sales/${saleId}/items`, {
  method: 'POST',
  body: JSON.stringify({ barcode, quantity: 1 }),
});
```

Keep the shared types (`Sale`, `SaleLine`, `Payment`, `Product`) in `frontend/src/types.ts`. Copy their shapes from the backend.
*Stretch:* later, move the Zod schemas into a `shared/` package that both backend and frontend import (npm workspaces). Then the two sides can never drift apart.

### Component props

```tsx
type CartTableProps = {
  lines: SaleLine[];
  onIncrease: (itemId: string) => void;
  onRemove: (itemId: string) => void;   // opens the supervisor PIN popup
};

export function CartTable({ lines, onIncrease, onRemove }: CartTableProps) {
  return (
    <table>
      <tbody>
        {lines.map((line) => (
          <tr key={line.id} className={line.status === 'VOIDED' ? 'voided' : undefined}>
            <td>{line.nameSnapshot}</td>
            <td>{line.quantity}</td>
            <td>{formatNaira(kobo(line.lineTotalKobo))}</td>
            <td>
              <button onClick={() => onIncrease(line.id)}>+</button>
              <button onClick={() => onRemove(line.id)}>Remove</button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
```

### Which popup is open? Use a union, not 4 booleans

Bad: `showCash`, `showCard`, `showApproval`, `showSplit`. Two could be `true` at once.
Good: one state value that can only be one thing:

```tsx
type Modal =
  | { kind: 'none' }
  | { kind: 'cash' }
  | { kind: 'card'; paymentId: string }
  | { kind: 'approval'; action: ApprovalAction; itemId?: string };

const [modal, setModal] = useState<Modal>({ kind: 'none' });

// later
{modal.kind === 'card' && <CardModal paymentId={modal.paymentId} onClose={() => setModal({ kind: 'none' })} />}
```

### Typing events (barcode box)

```tsx
function BarcodeInput({ onScan }: { onScan: (code: string) => void }) {
  const [code, setCode] = useState('');

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && code.trim()) {
      onScan(code.trim());
      setCode('');
    }
  }

  return (
    <input
      autoFocus
      value={code}
      onChange={(e) => setCode(e.target.value)}
      onKeyDown={handleKeyDown}
      placeholder="Scan or type barcode"
    />
  );
}
```

### Checking card status every 2 seconds

```tsx
function useCardPaymentStatus(paymentId: string, onDone: (p: Payment) => void) {
  useEffect(() => {
    const timer = setInterval(async () => {
      const payment = await api<Payment>(`/payments/${paymentId}/status`);
      if (payment.status !== 'PENDING') {
        clearInterval(timer);
        onDone(payment);
      }
    }, 2000);
    return () => clearInterval(timer); // stop when the popup closes
  }, [paymentId, onDone]);
}
```

(Wrap the `onDone` you pass in `useCallback`. Otherwise the timer restarts on every render.)

---

## 10. Tests with Vitest

`backend/tests/unit/totals.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import { calculateTotals, type CartLine } from '../../src/lib/totals';
import { kobo } from '../../src/lib/money';

// Small helper: makes a line, and lets each test change only what it needs.
const line = (priceKobo: number, quantity: number, extra: Partial<CartLine> = {}): CartLine => ({
  unitPriceKobo: kobo(priceKobo),
  quantity,
  discountKobo: kobo(0),
  taxable: true,
  status: 'ACTIVE',
  ...extra,
});

describe('calculateTotals', () => {
  it('returns zero for an empty cart', () => {
    expect(calculateTotals([], { type: 'NONE' }, 7.5)).toEqual({
      subtotalKobo: 0, discountKobo: 0, vatKobo: 0, totalKobo: 0,
    });
  });

  it('works out VAT inside the price', () => {
    const totals = calculateTotals([line(107_500, 1)], { type: 'NONE' }, 7.5);
    expect(totals.totalKobo).toBe(107_500);
    expect(totals.vatKobo).toBe(7_500);
  });

  it('ignores voided lines', () => {
    const totals = calculateTotals([line(1_000, 2), line(5_000, 1, { status: 'VOIDED' })], { type: 'NONE' }, 7.5);
    expect(totals.totalKobo).toBe(2_000);
  });

  it('applies a percent discount', () => {
    const totals = calculateTotals([line(10_000, 1)], { type: 'PERCENT', percent: 10 }, 7.5);
    expect(totals.discountKobo).toBe(1_000);
    expect(totals.totalKobo).toBe(9_000);
  });
});
```

`107_500` is the same as `107500`. The `_` just makes big numbers easier to read.

For API tests, export the Express `app` from `src/app.ts` (without `listen`), then:

```ts
import request from 'supertest';
import { app } from '../../src/app';

it('health check works', async () => {
  const res = await request(app).get('/api/v1/health');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ ok: true });
});
```

---

## 11. Common red errors and what to do

| Error says… | What it means | Fix |
|---|---|---|
| `Object is possibly 'undefined'` | The value might be missing (e.g. `items[0]`, `req.params.id`, `find()` result) | Check first: `if (!item) throw …`, or use `item?.name` |
| `Type 'string' is not assignable to type '"CASH" \| "CARD" \| "TRANSFER"'` | TS widened your text to any `string` | Give the variable the union type, or use `as const` |
| `Argument of type 'number' is not assignable to parameter of type 'Kobo'` | You passed a plain number to a money function | Wrap it: `kobo(value)` |
| `Property 'user' does not exist on type 'Request'` | TS can't see `express.d.ts` | Make sure the file is inside `src/` and `tsconfig` `include` has `"src"` |
| A count or total shows as `"42"` (text) | Postgres `BIGINT` / `NUMERIC` comes back as a string | See DATABASE_GUIDE.md section 10 |
| `Could not find a declaration file for module 'x'` | The library has no types | `npm i -D @types/x` |
| `'err' is of type 'unknown'` | In `catch`, errors are unknown | `if (err instanceof Error) { err.message }` |
| `Element implicitly has an 'any' type because expression of type 'string' can't be used to index` | Indexing an object with any string | Type the object as `Record<string, X>` or the key as a union |
| `Not all code paths return a value` | Some `if` branch forgets to `return` | Add the missing `return` or `throw` |
| `Type 'X' is not assignable to type 'never'` | Your `switch` misses a case (section 4) | Add the missing `case` |
| `This expression is not callable` / `has no call signatures` | You're calling something that isn't a function (often a wrong import) | Check the import name and whether it is a default or named export |

**General tip:** hover over a variable in VS Code. It shows the type TS thinks it has. Most errors make sense once you see that.

---

## 12. Where to learn more

**Start here (free)**
- **TypeScript Handbook**: the official guide. Read "The Basics", "Everyday Types" and "Narrowing" first. https://www.typescriptlang.org/docs/handbook/intro.html
- **TypeScript Playground**: try small bits of code in the browser and see the types. https://www.typescriptlang.org/play
- **Total TypeScript, Beginner's tutorial** (Matt Pocock): short exercises in your editor. https://www.totaltypescript.com/tutorials/beginners-typescript
- **React TypeScript Cheatsheet**: props, hooks, events, forms. https://react-typescript-cheatsheet.netlify.app/

**Library docs you'll use for this project**
- Zod: https://zod.dev
- node-postgres (`pg`): https://node-postgres.com
- SQL and Postgres resources: see [DATABASE_GUIDE.md](DATABASE_GUIDE.md) section 11
- Vitest: https://vitest.dev
- tsx: https://tsx.is

**When you want to go deeper**
- **Type Challenges**: puzzles, from easy to very hard. Do the "easy" ones only at first. https://github.com/type-challenges/type-challenges
- **Effective TypeScript** (book by Dan Vanderkam): short, practical rules.

### How to work out a hard function

1. **Write the types first.** Inputs, output, and every "state" as a union. Leave the body empty.
2. Write one test for the simplest case.
3. Fill in the body until the test passes and `npm run typecheck` is clean.
4. Add the next test (an edge case).
5. Stuck? Ask Claude: *"Phase X step Y of my POS plan. Here are my types, my function, and the TS error."* Pasting the **types** helps the most.
