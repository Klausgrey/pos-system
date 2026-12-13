# Learning TypeScript by Building the POS

This guide does **not** give you the POS code. You write that.

It teaches you the TypeScript ideas you need, at the moment you need them, in the order you build the endpoints in [PROJECT_PLAN.md](PROJECT_PLAN.md). For each idea you get:

- **Picture it**: the questions to answer about the endpoint before you write any code
- **The idea**: what the TypeScript feature is, and **why** it exists
- **A small example** from something that is *not* a till (a library, a bus, a pizza shop). You can't paste it into your project, so you have to understand it to use it
- **Your turn**: what to build, in your own code
- **Check yourself**: how to tell your code is right, and how to try breaking it on purpose
- **Stuck?**: hints, hidden in a fold. Open one only after you've tried for a while

The SQL side is in [DATABASE_GUIDE.md](DATABASE_GUIDE.md).

---

## The four big ideas

Almost everything in this guide is one of these four ideas. When something confuses you, ask which one it is.

1. **Types disappear when the code runs.** TypeScript checks your code *before* it runs, then deletes all the types. So it can't check data that arrives *while* the code runs (a request body, a database row, a token). Anything from outside must be checked by real code at the "edge" of your app.
2. **Make wrong data impossible to write.** Shape your types so a mistake (a card payment with no amount, a sale that is both open and finished) can't even be typed. Then the compiler finds the bug, not your customer.
3. **Say it once.** If a list (roles, payment methods) or a shape (a request body) is written in two places, one day they'll disagree. Write it once and *derive* the rest from it.
4. **Let the compiler find what you forgot.** Strict settings and a few tricks make TypeScript point at the exact line where you forgot a case, a `null` or a check.

---

## Chapter 0: The habit that makes TypeScript easy

You already build by picturing an endpoint first. Keep doing that, but **write the picture down** as six answers. Each answer turns into a piece of TypeScript:

```
Endpoint: POST /something

1. Who can call it?                    → which middleware runs first
2. What comes in? (params, body)       → a Zod schema, and its type
3. What must be true first?            → checks that throw errors
4. What changes in the database?       → repo functions, maybe a transaction
5. What goes out when it works?        → the function's return type
6. What can go wrong?                  → one error code + HTTP status for each
```

**Why this helps with TypeScript:** a type is just a written-down answer to "what shape is this?". Answers 2, 5 and 6 *are* your types. Write them first, with the function bodies empty, and run `npm run typecheck`. The compiler then guides you while you fill in the bodies.

Keep a file `notes/endpoints.md` and fill in the six answers for each endpoint before you code it. It takes two minutes, and it's also great to show in an interview.

---

## Chapter 1: Setup (Phase 1)

### Why TypeScript at all, for a till?

A till handles money. The bugs that matter most here are the quiet ones: a price in Naira where kobo was expected, a `null` product nobody checked, a payment status spelled `"APROVED"`. Plain JavaScript runs all of those happily. TypeScript refuses before you even start the server.

### The settings that matter (`tsconfig.json`)

The config file is set-up, not learning, so copy it from the Vite or `tsx` docs, or ask Claude for one. What you *should* understand is these settings:

| Setting | What it does | Why you want it |
|---|---|---|
| `"strict": true` | Turns on every safety check | Without it, TypeScript lets most bugs through. It's the whole point. **Never turn it off.** |
| `"noUncheckedIndexedAccess": true` | `list[0]` is treated as "maybe `undefined`" | An empty cart, or a query that found no rows, is the most common crash in apps like this one |
| `"moduleResolution": "Bundler"` | Lets you write `import { x } from './money'` with no `.js` at the end | `tsx` and `tsup` find the file for you |
| `"noEmit": true` | `tsc` only checks; it creates no files | `tsup` makes the build. `tsc` is your checker |

### `tsx` runs, `tsc` checks

These two are easy to confuse:

- `tsx watch src/server.ts` **runs** your code. To be fast, it simply deletes the types and runs what's left. **It never checks them.** Your server can start with 20 type errors.
- `tsc --noEmit` **checks** the types and runs nothing.

So build the habit: `npm run typecheck` before every commit. Better still, keep it running in a second terminal tab with `tsc --noEmit --watch`.

### Two house rules, and why

- **No `any`.** `any` switches checking off for that value *and for everything it touches*. One `any` can spread through ten files. If you don't know a type yet, use `unknown` (Chapter 3 explains it).
- **No `enum`.** TypeScript's `enum` is one of the few features that leaves real code behind after the types are deleted, and new Vite projects block it. A union of strings (`'CASH' | 'CARD'`) does the same job and works everywhere (Chapter 4).

**Check yourself:** write `const x: number = "hello"` in a file. `npm run dev` still starts. `npm run typecheck` shows the error. Now you've seen the difference with your own eyes. Delete the line.

---

## Chapter 2: `GET /health`, your first typed route (Phase 1.7)

### Picture it

Anyone can call it. Nothing comes in. Nothing changes. It returns `{ ok: true }`. Nothing can go wrong.

### The idea: annotations and inference

An **annotation** is you telling TypeScript a type: `let count: number = 0`.
**Inference** is TypeScript working it out alone: `let count = 0` (it knows it's a number).

**Rule of thumb:** let TypeScript infer the values *inside* a function, and annotate the **edges**: the parameters, and the return type when the function matters.

```ts
// A library example
function lateFee(daysLate: number): number {   // edges annotated
  const perDay = 50;                            // inferred: number
  return daysLate * perDay;
}
```

**Why annotate the edges?** The edges are the promise your function makes to the rest of the code. If you change the body by mistake (say, return a string), TypeScript points at the function, not at some far-away line that used the result.

### Where do Express's types come from?

Express is written in JavaScript, so it has no types of its own. Volunteers write them separately in the `@types/express` package. That's why you install `@types/...` for many libraries. Once it's installed, `Request`, `Response` and `RequestHandler` exist.

### Your turn

Write the health route. Then **hover** your mouse over `req` and `res` in VS Code.

**Check yourself:** hovering `res` shows `Response<...>`. Type `res.` and look at the suggestions list: that list *is* the type. You'll use this hover trick a hundred times in this project.

---

## Chapter 3: `POST /auth/login`, data from outside (Phase 3)

### Picture it

Fill in the six answers yourself first. Then compare:
<details><summary>Compare your answers</summary>

1. Anyone. 2. Email and password in the body. 3. The user exists, is active, and the password matches. 4. Nothing (maybe a failed-login counter later). 5. A token and some user details. 6. Bad body (400), wrong email or password (401: say "wrong email or password", never which one), inactive user (403).
</details>

### Idea 1: types disappear at runtime (big idea 1)

You might write:

```ts
type LoginBody = { email: string; password: string };
const body = req.body as LoginBody;
```

That compiles. But someone can send `{ "email": 42 }`, and your code will still believe it's a string. `as` doesn't check anything. It's you telling TypeScript "trust me". At runtime the type is gone and there's nothing left to check.

So data from outside needs a **runtime check**: real code that looks at the value. That's what **Zod** does. And Zod gives you the TypeScript type from the same description, so you only write the shape once (big idea 3).

```ts
// A library: signing up for a library card
import { z } from 'zod';

const cardSignupSchema = z.object({
  fullName: z.string().min(2),
  age: z.number().int().min(5),
  email: z.string().email().optional(),
});

type CardSignup = z.infer<typeof cardSignupSchema>;
// TypeScript now knows: { fullName: string; age: number; email?: string }

const signup = cardSignupSchema.parse(req.body);  // throws if the body is wrong
signup.age;                                        // a real, checked number
```

`parse` throws an error if the data is wrong. `safeParse` returns `{ success: true, data }` or `{ success: false, error }` instead. Use `parse` in your routes and let your error handler turn a `ZodError` into a 400. That keeps every controller short.

### Idea 2: `unknown` instead of `any`

`unknown` means "this could be anything, so you must check it before you use it". TypeScript won't let you touch its fields until you've narrowed it down. `any` means "stop checking". Data from outside should be treated as `unknown` until Zod has checked it.

### Idea 3: narrowing, and "possibly undefined"

When you look up the user by email, you might find nobody. The type of the result is "a user **or** nothing". TypeScript won't let you read `user.passwordHash` until you've handled "nothing":

```ts
const book = findBook(isbn);      // type: Book | null
book.title;                       // ❌ 'book' is possibly 'null'
if (!book) throw new Error('No such book');
book.title;                       // ✅ after the check, TypeScript knows it's a Book
```

This is called **narrowing**: after an `if`, TypeScript knows more than before. The red error was not TypeScript being annoying. It was the "no such user" case you hadn't handled yet.

### Idea 4: an error class

Your services will need to say "stop, this is a 401" without knowing anything about Express. The usual answer is your own error class that carries an HTTP status and a short code.

Think about it before you write it:
- What does the error handler need to know to build a response? (status, a code like `WRONG_PASSWORD`, a message)
- How will the error handler tell *your* errors apart from real crashes?

That second question is why it should be a **class**: `err instanceof AppError` is a check that works at runtime, *and* it narrows the type, so inside the `if` TypeScript knows `err.status` exists.

<details><summary>Stuck? Hint</summary>

`class AppError extends Error`, with two `readonly` fields set in the constructor. Call `super(message)` first. Avoid the shortcut `constructor(public status: number)`: new Vite projects block it, so use the long form everywhere for consistency.

The error handler is a function with **four** parameters `(err, req, res, next)`. That's how Express knows it's an error handler. Its type is `ErrorRequestHandler`. Express 5 sends errors from `async` routes to it automatically, so you don't need `try/catch` in each controller.
</details>

### Idea 5: environment variables

`process.env.JWT_SECRET` has the type `string | undefined`, because the variable might not be set. Passing it to `jwt.sign` gives a red error. That error is right: if the secret is missing, you don't want the app to start.

**Why check them all at startup:** if you check each variable at the place it's used, a missing one crashes the app hours later in the middle of a sale. Check them once at startup with a Zod schema over `process.env`, and export the checked result. A missing variable then stops the server straight away with a clear message.

Note: every value in `process.env` is text. For `PORT` you'll want `z.coerce.number()`, which turns `"4000"` into `4000`.

### Your turn

Build login, using the six answers. Make `env.ts`, `AppError`, and the error handler.

### Check yourself
- Send `{ "email": 42 }`. You get a 400 with a readable message, and the server doesn't crash.
- Remove `JWT_SECRET` from `.env`. The server refuses to start and says why.
- Search your code for `any` and `as `. Every `as` should have a reason you could explain out loud.

---

## Chapter 4: `requireAuth` and `requireRole` (Phase 3)

### Picture it

`requireAuth` reads the token, checks it, and puts the user on `req` for later code. `requireRole('ADMIN')` stops anyone whose role isn't on the list.

### Idea 1: adding `user` to Express's `Request`

Express's `Request` type has no `user` field, so `req.user = …` is a red error. TypeScript lets you **add fields** to an existing interface from your own file. This is called "declaration merging".

This is one of the few pieces that's pure boilerplate, so here it is, with every line explained:

```ts
// src/types/express.d.ts
import type { Role } from './roles';   // your own Role type (Idea 2 below)

declare global {               // "I'm changing a type that lives everywhere, not just in this file"
  namespace Express {          // Express keeps its types in a namespace called Express
    interface Request {        // reopen Express's existing Request interface...
      user?: { id: string; role: Role };   // ...and add one field. Optional: before requireAuth runs, there's no user
    }
  }
}

export {};                     // makes this file a "module". Without it, `declare global` is not allowed
```

### Idea 2: a union type from a list (big idea 3)

Roles appear in three places: the TypeScript type, the Zod check of the token, and the SQL `CHECK` rule. Write the list **once** in TypeScript and derive the other two from it:

```ts
// A pizza shop
const sizes = ['SMALL', 'MEDIUM', 'LARGE'] as const;
type Size = (typeof sizes)[number];          // 'SMALL' | 'MEDIUM' | 'LARGE'

const orderSchema = z.object({ size: z.enum(sizes) });   // Zod uses the same list
```

How it works:
- Without `as const`, TypeScript sees the list as `string[]`, and the exact words are lost.
- With `as const`, it remembers the exact words, in a list that can't change.
- `(typeof sizes)[number]` means "the type of any item in this list".

The SQL `CHECK` can't import from TypeScript, so that's the one copy you must keep in step by hand. Put a comment next to both.

### Idea 3: a function that returns a function

`requireRole('ADMIN', 'SUPERVISOR')` has to *give back* a middleware. Here's the shape on a smaller example:

```ts
function makeGreeter(greeting: string) {
  return (name: string) => `${greeting}, ${name}!`;
}
const sayHi = makeGreeter('Hi');
sayHi('Ada'); // "Hi, Ada!"
```

The inner function "remembers" `greeting`. In your middleware, it will remember the list of roles. To accept any number of roles, use a **rest parameter**: `(...roles: Role[])` collects all the arguments into one array.

### Idea 4: don't trust the token's contents blindly

`jwt.verify()` returns `string | JwtPayload`, and the `JwtPayload` type knows nothing about *your* fields (`role`, for example). You did sign the token yourself. But a token from an older version of your app might have a different shape. It's data from outside again (big idea 1): check it with a small Zod schema before you put it on `req.user`.

### Your turn

Write `roles.ts`, `express.d.ts`, `requireAuth` and `requireRole`.

### Check yourself
- `req.user` is no longer red in your controllers.
- Try `requireRole('BOSS')`. It's red, because `'BOSS'` isn't a `Role`.
- Change a token's role to `"BOSS"` by hand (jwt.io) and send it. You get a 401, not a crash.

<details><summary>Stuck? Hint</summary>

`requireAuth`: check the header starts with `Bearer `. Call `jwt.verify` inside a `try`, because it *throws* on a bad or expired token. Then `safeParse` the result. Only then set `req.user`, and call `next()`.

If `req.user` is still red, check that `tsconfig.json`'s `include` covers the folder where `express.d.ts` lives.
</details>

---

## Chapter 5: `POST /products`, money arrives (Phase 4)

### Picture it

An admin types a name, a barcode and a price like **₦1,500.50**. Fill in the six answers. Then think about **question 2** carefully: *in what form does the price arrive?*

### The money problem

Type this into the browser console: `0.1 + 0.2`. You get `0.30000000000000004`. Computers store decimals in binary, and most decimals can't be stored exactly. One kobo off on each sale becomes real missing money over a year of sales.

The fix is in plan section 5: **store and calculate money as whole numbers of kobo**. ₦1,500.50 is `150050`. Whole numbers are always exact.

### A decision for you: who converts Naira to kobo?

Think about it before reading the answer.
<details><summary>One good answer</summary>

The **frontend** converts what the admin typed into kobo, and the API only ever accepts whole kobo numbers. The backend checks with `z.number().int().min(0)`. This way the backend never handles text like `"1,500.50"`, and every endpoint speaks one money language. You'll still need a "format kobo as ₦" function in two places: on the receipt, and on the frontend.
</details>

### The idea: a "branded" type (big idea 2)

Kobo, quantities, percentages and stock counts are all `number`. TypeScript will happily let you pass a quantity where a price should go. This kind of bug is old and famous: in 1999 NASA lost its Mars Climate Orbiter because one team's software used American units and another's used metric. Both were "just numbers".

A **branded type** gives a number a label that only TypeScript can see:

```ts
// Temperatures: two kinds of number that must never be mixed
type Celsius    = number & { readonly __brand: 'Celsius' };
type Fahrenheit = number & { readonly __brand: 'Fahrenheit' };

function celsius(value: number): Celsius {
  if (value < -273.15) throw new Error('Colder than possible');
  return value as Celsius;                     // the ONE place `as` is allowed for this type
}

function boilingWarning(t: Celsius): boolean {
  return t >= 100;
}

boilingWarning(celsius(101));    // ✅
boilingWarning(212);             // ❌ number is not Celsius
```

How it works:
- `number & { __brand: 'Celsius' }` means "a number that also has a `__brand` field". No real number has that field, so the only way to get a `Celsius` is through `celsius()`, with its one `as`.
- At runtime it's still a plain number. The brand costs nothing and doesn't exist after the types are deleted.
- `celsius()` is the **gatekeeper**: it's the only place a plain number becomes a `Celsius`, so it's the right place for the check.

### Your turn: design your `Kobo` type

Questions to answer in your code:
- What should the gatekeeper function check? (Think: what numbers are *never* valid kobo?)
- When you add two `Kobo` values, the result is a plain `number`. Where do you turn it back into `Kobo`?
- A price arrives from the request (already checked by Zod) or from the database. Where does each one become `Kobo`?

### Idea 2: derive related types instead of rewriting them (big idea 3)

You'll need a "product" type, a "new product" type (no `id` yet) and a "product changes" type for `PATCH` (every field optional). Don't write three types by hand. Derive them:

```ts
type Book = { id: string; title: string; author: string; copies: number; addedAt: Date };

type NewBook    = Omit<Book, 'id' | 'addedAt'>;   // everything except what the database makes
type BookChange = Partial<NewBook>;              // every field optional, for PATCH
type BookLabel  = Pick<Book, 'title' | 'author'>; // only these two
```

**Why:** add a field to `Book` and the other three update by themselves. Zod has the same tools (`.omit()`, `.partial()`, `.pick()`), so your request schemas can be derived the same way.

### Check yourself
- Try sending `"priceKobo": 1500.5`. You get a 400.
- Try passing a quantity variable to your format-as-₦ function. It's red.
- Your `PATCH` route accepts a body with only `priceKobo` in it.

---

## Chapter 6: Talking to the database (Phase 4)

### Idea 1: generics

A **generic** is a type with a blank to fill in. You've already used one: `Array<string>`. You can write your own:

```ts
function firstOrNull<T>(items: T[]): T | null {
  return items[0] ?? null;
}

firstOrNull(['Ada', 'Bisi']);   // TypeScript fills T = string → returns string | null
firstOrNull([3, 1, 2]);         // T = number → returns number | null
```

`T` is filled in each time you call the function. **Why:** one function works for any type, and the type still flows through to the result. Without the generic you'd have to return `unknown` (useless) or `any` (dangerous).

### Idea 2: `pool.query<Row>()` is a promise you make

`pg` lets you write `pool.query<ProductRow>(sql)`. It looks like a check, but it isn't one. You're *telling* TypeScript what the rows look like, and it believes you. If your SQL selects `price` but your type says `price_kobo`, TypeScript stays quiet and you get `undefined` at runtime.

That's big idea 1 again: the database is outside your code. So:
- keep the SQL and its row type next to each other, in the same `*.repo.ts` file
- test each repo function at least once against the real (test) database

### Idea 3: why a row type **and** an app type?

The database row looks like `{ price_kobo: 150050, password_hash: '...' }`. Your app wants `{ priceKobo: Kobo }`. A small **mapper** function turns one into the other. It's worth the extra lines because the mapper is where you decide:
- names: `snake_case` → `camelCase`
- money: `number` → `Kobo` (through your gatekeeper)
- **what never leaves the database layer**, like `password_hash`. If the app type has no `passwordHash` field, you can't send it to the frontend by accident.

### Idea 4: `null`, not `undefined`

An empty SQL column comes back as `null`. So a column that allows empty values has the type `string | null`, not `barcode?: string`. Getting this wrong means your `if (x === undefined)` checks never fire.

### Your turn

Write `products.repo.ts` (the SQL side is in DATABASE_GUIDE.md Chapter 3). Write the row type by looking at your `CREATE TABLE`, column by column.

### Check yourself
- Hover over the result of your `findByBarcode`. It should say `Product | null`, not `any`.
- Your `Product` type has no password-like or internal-only fields.

---

## Chapter 7: `POST /shifts/open`, catching errors safely (Phase 5)

### Picture it

Fill in the six answers. Pay attention to question 6: what if the till already has an open shift? DATABASE_GUIDE.md Chapter 4 makes the **database** refuse that with a partial unique index. Your code needs to turn the database's refusal into a friendly 409.

### The idea: the error in `catch` is `unknown`

```ts
try {
  await reserveSeat(busId, seat);
} catch (err) {
  err.message;   // ❌ 'err' is of type 'unknown'
}
```

**Why `unknown`?** In JavaScript you can `throw` anything: a string, a number, an object. TypeScript can't promise it's an `Error`. So you narrow it, the same way as in Chapter 3:

```ts
} catch (err) {
  if (err instanceof SeatTakenError) {
    return { ok: false, reason: 'Seat already taken' };
  }
  throw err;   // not the error we expected: let it go on to the error handler
}
```

**Why `throw err` at the end?** If you only handle the errors you expected and swallow the rest, real bugs disappear silently. Always throw again what you didn't plan for.

### Your turn

Catch the database error from the second open shift and throw your own `AppError` (409, "This till already has an open shift"). DATABASE_GUIDE.md Chapter 4 tells you which error class and code `pg` uses, and how to find the index name.

### Check yourself

Open a shift on `T01` twice. The second request gets a 409 with your message, not a 500.

---

## Chapter 8: `POST /sales/:id/items`, the totals (Phase 6)

This is where you finally need the money maths. Read plan section 5 (the formula) first.

### Picture it

Fill in the six answers. Notice question 5: after adding an item, the response must include the new **subtotal, discount, VAT and total**. That calculation will also be needed when quantities change, when lines are voided and when discounts are added. So it's worth making it a separate function.

### Idea 1: a "pure" function

A pure function takes values in and gives a value back. No database, no `req`, no clock, no `Math.random()`. Same input, same output, every time.

**Why make `calculateTotals` pure:**
- You can test it in milliseconds, with no server and no database
- You could use the same file in the frontend to show totals instantly
- When a total looks wrong, you know exactly where to look

So the endpoint does the impure work (load lines from the database, save the result), and in the middle it calls one pure function.

### Idea 2: a discriminated union (big idea 2)

An order discount can be *none*, *a fixed amount*, or *a percentage*. Here's the same kind of problem with shapes:

```ts
// ❌ Loose: every field optional
type ShapeLoose = { kind: 'circle' | 'rect'; radius?: number; width?: number; height?: number };
// A circle with a width? A rect with no height? All allowed. The compiler can't help you.

// ✅ Tight: one option per kind
type Shape =
  | { kind: 'circle'; radius: number }
  | { kind: 'rect'; width: number; height: number };

function area(s: Shape): number {
  switch (s.kind) {
    case 'circle':
      return Math.PI * s.radius ** 2;   // here TypeScript knows s has radius
    case 'rect':
      return s.width * s.height;        // here it knows width and height
  }
}
```

The shared field (`kind`) is called the **tag**. Check the tag, and TypeScript knows exactly which fields exist. Wrong combinations can't be written at all.

### Idea 3: make the compiler tell you about a missing case (big idea 4)

Six months from now you add `{ kind: 'triangle' }`, and forget to update `area`. Add this:

```ts
function assertNever(value: never): never {
  throw new Error(`Unhandled case: ${JSON.stringify(value)}`);
}

// inside the switch:
    default:
      return assertNever(s);
```

How it works: after every `case` is handled, nothing is left, and TypeScript gives `s` the type `never` ("this can't happen"). If you add `triangle` and forget a `case`, `s` is a triangle at that line. A triangle isn't `never`, so you get a red error on exactly the right line.

### Idea 4: `readonly`

If the parameter is `lines: readonly CartLine[]`, the function *can't* change the list it was given. It's a promise to whoever calls it. In a pure function that's the whole point.

### Your turn: tests first, then the function

1. Write the **types** first: a cart line, the order discount (as a discriminated union), the totals result. Use your `Kobo` type. Ask yourself: what does a line need for the maths? (Look at the formula. Don't forget voided lines and the taxable flag.)
2. Write an **empty** function with the right parameter types and return type. Run the type check.
3. In `totals.test.ts`, write the test **names** first, as a list of cases: an empty cart, one item with quantity 3, a voided line, a fixed discount, a percent discount, an untaxed item, and a rounding case.
4. Fill in each test with numbers you've worked out **by hand** on paper.
5. Now write the function body until every test passes.

**Why tests first for money:** if you write the function first, you'll write tests that match whatever the function does, bugs included. Working out the numbers on paper first is what actually checks the maths.

### Check yourself
- All your tests pass.
- Add a fake fourth discount type to the union. Your `assertNever` line goes red. Remove it again.
- Try to `.push()` onto `lines` inside the function. It's red.

<details><summary>Stuck? Hints</summary>

- Filter out voided lines first, then work only with active ones.
- Prices already include VAT (plan section 5). So VAT doesn't change the total. You work out *how much of the total is VAT*: `vat = round(taxable part × 7.5 / 107.5)`.
- If there's an order discount, the taxable part shrinks by the same share as the whole total.
- Round **once**, at the end of each calculation, with `Math.round`.
- `Math.min(discount, subtotal)` stops a discount being bigger than the sale.
</details>

---

## Chapter 9: Removing a line with supervisor approval (Phase 6)

### Picture it

The cashier presses Remove. A supervisor types their PIN on `POST /auth/verify-pin`, which returns an **approval token**. The cashier's screen then calls the void endpoint with that token. Fill in the six answers for **both** endpoints.

### Ideas you already have, used together
- **A union from a list** (Chapter 4): the actions that need approval (`LINE_VOID`, `LOWER_QTY`, `SALE_VOID`, `DISCOUNT`, `REFUND`).
- **Checking a token's contents** (Chapter 4): the approval token is a JWT too, so check its contents with Zod.
- **Catching an expected database error** (Chapter 7): for "this approval was already used".

### Questions to design it
- A token approved for `LINE_VOID` must not work for `REFUND`. Where is the action stored, and where do you compare it?
- A token must work **once**. How can the database guarantee that, even if two requests arrive at the same time? (Hint: DATABASE_GUIDE.md, the `approval_token_uses` table.)
- Plan rule 12: a supervisor can't approve their own till. Which two ids do you compare?

### Check yourself
Use the same approval token twice. The second time you get a 409.

---

## Chapter 10: `POST /sales/:id/payments` (Phase 7)

### Picture it

Fill in the six answers. Then think about question 2 for each payment method separately. What does cash need that card doesn't? What does a transfer need that cash doesn't?

### The idea: make wrong data impossible, in your request body (big idea 2)

```ts
// A pizza shop order
// ❌ Loose
type OrderLoose = { method: 'DELIVERY' | 'PICKUP'; address?: string; pickupTime?: string };
// A delivery with no address passes. Every bit of code must check "is the address there?"

// ✅ Tight
type Order =
  | { method: 'DELIVERY'; address: string }
  | { method: 'PICKUP'; pickupTime: string };
```

This is the same discriminated union as Chapter 8, but now for data **from outside**. Zod has a matching tool, so the runtime check and the type come from one place:

```ts
const orderSchema = z.discriminatedUnion('method', [
  z.object({ method: z.literal('DELIVERY'), address: z.string().min(5) }),
  z.object({ method: z.literal('PICKUP'), pickupTime: z.string() }),
]);
```

### Your turn

Write the payments body schema for `CASH`, `CARD` and `TRANSFER`. Then write the service, with a `switch` on `method` and `assertNever` in the `default`.

### Check yourself
- `{ "method": "CASH" }` with no amount gets a 400.
- `{ "method": "CARD", "tenderedKobo": 500000 }` gets a 400 (a card has no "tendered").
- Inside your `case 'CASH':`, hovering the input shows only the cash fields.

---

## Chapter 11: The fake card terminal (Phase 7)

### Picture it

You send an amount. About 3 seconds later you get *approved* (with a reference and the last 4 digits) or *declined* (with a reason).

### Idea 1: `async` functions return a `Promise`

An `async` function always returns a `Promise`. Its return type is written `Promise<WhatYouGetWhenItFinishes>`. A small "wait" helper:

```ts
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
```

`Promise<void>` means "finishes later, with no value". **Forgetting `await`** is a classic bug. TypeScript often catches it, because a `Promise<Product>` doesn't have a `.name` field.

### Idea 2: throw, or return the result?

A **declined card is a normal outcome**, not a crash. It happens many times a day. A terminal that doesn't respond at all **is** a crash.

A good rule:
- **Expected outcomes** → **return** a discriminated union. TypeScript then forces the code that calls it to handle both cases.
- **Things that shouldn't happen** → **throw**.

```ts
// A bus ticket scanner
type TicketCheck =
  | { valid: true; seat: string }
  | { valid: false; reason: 'EXPIRED' | 'WRONG_ROUTE' | 'ALREADY_USED' };

async function checkTicket(code: string): Promise<TicketCheck> { /* … */ }

const result = await checkTicket(code);
if (result.valid) {
  console.log(result.seat);      // only exists when valid is true
} else {
  console.log(result.reason);    // only exists when valid is false
}
```

If `checkTicket` *threw* for an expired ticket instead, nothing would remind the caller to handle it.

### Your turn

Write `chargeCard(amount)` so it returns a union like this, approved or declined, and declines when the amount ends in 13 kobo (plan section 11).

### Check yourself
In the code that calls it, try reading `result.reference` *before* checking the status. It's red.

---

## Chapter 12: `POST /sales/:id/complete`, transactions (Phase 7)

### Picture it

This is the biggest endpoint. Fill in the six answers carefully. Question 4 lists **several** database changes (stock, stock movements, receipt number, status). They must **all happen, or none of them**. That's what a transaction is (DATABASE_GUIDE.md Chapters 3 and 6).

### The idea: a generic helper that wraps your work

You'll want one helper that does "start the transaction, run your work, commit; if anything fails, undo it all". The work changes every time, so the helper takes the work as a **function**. And so you get the work's result back *with its real type*, the helper is **generic** (Chapter 6).

The same shape, with something simpler:

```ts
// Times any piece of async work and gives back its result
async function timed<T>(label: string, work: () => Promise<T>): Promise<T> {
  const start = Date.now();
  try {
    return await work();
  } finally {
    console.log(`${label} took ${Date.now() - start}ms`);
  }
}

const book = await timed('load book', () => findBook('978-0'));
// `book` has whatever type findBook returns. The generic T carried it through.
```

`finally` runs whether the work succeeded or threw. Your transaction helper has the same shape. Inside it you'll need `BEGIN`, then `COMMIT` on success, `ROLLBACK` on failure, and in `finally` you give the connection back. DATABASE_GUIDE.md Chapter 3 explains each of those steps.

### A trap TypeScript can't catch

Inside a transaction, every query must go through the **transaction's own connection**, not the shared pool. TypeScript can't tell the two apart. The best protection is design: make every repo function take the connection as its **first parameter** (`db`). Then you must decide on each call which one to pass.

### Check yourself
- Hover over the value your helper returns. It's the type of the work, not `unknown`.
- Make the stock update throw on purpose (misspell a column). Check in Neon that the sale is still `OPEN` and the stock hasn't changed.

---

## Chapter 13: Reports (Phase 8)

### The idea: `Record`, for "one value per key"

The daily report needs "total per payment method". You could use `{ [key: string]: number }`, but then a typo like `totals['CSAH']` is allowed. `Record` with a union of keys is stricter:

```ts
type Day = 'MON' | 'TUE' | 'WED';
const visitors: Record<Day, number> = { MON: 120, TUE: 95, WED: 130 };
// Leave one day out → red. Add 'THU' → red.
```

**Why it helps:** start the report with every payment method set to 0, then add up the rows from the database. A method that had no payments today still shows `0` instead of disappearing from the report.

### Watch out
`COUNT` and `SUM` come back from Postgres as text unless you set up `pg` to convert them (DATABASE_GUIDE.md Chapter 10). Your row type says `number`, and TypeScript believes it (Chapter 6). Test each report query once and look at the real values.

---

## Chapter 14: The frontend (Phase 10)

React with TypeScript uses all the same ideas. Here's where each one shows up.

### Props are a type

A component's props are just an object type. Write it first, so the component's "promise" is clear:

```ts
type BookCardProps = {
  title: string;
  copiesLeft: number;
  onBorrow: (bookId: string) => void;   // a function prop: what it receives, and that it returns nothing
};
```

### State: one union, not several booleans (big idea 2)

The checkout screen has popups: cash, card, supervisor PIN. Four `true/false` values (`showCash`, `showCard`…) let two popups be open at once, which should be impossible. Make it **one** state value that's a discriminated union: `{ kind: 'none' }`, `{ kind: 'cash' }`, `{ kind: 'card'; paymentId: string }`, and so on. Now only one can be open, and the card popup always has its `paymentId`.

### Event types: use the hover trick

You don't need to remember `React.KeyboardEvent<HTMLInputElement>`. Write the handler inline first, `onKeyDown={(e) => …}`, hover `e`, and VS Code shows you the type. Copy it if you move the handler out into its own function.

### Your API helper and `as T` (big idea 1, one last time)

You'll write one `api<T>(path)` helper that calls `fetch` and returns `Promise<T>`. Inside it, `return body as T` is a promise *you* make: the server's answer has this shape. TypeScript can't check it. It's the same trust boundary as `pool.query<Row>()`. If the backend changes the shape of a response, the frontend won't know until it breaks. Later, you can check responses with the same Zod schemas, in a shared folder both sides use.

### Two settings in the Vite project
Keep `"strict": true`. New Vite projects also turn on `erasableSyntaxOnly`, which is why this guide avoids `enum` and `constructor(public x)`.

---

## Chapter 15: Reading TypeScript errors

TypeScript errors look scary because they're long. How to read them:

1. **Read the last line of the message first.** It's usually the most specific part.
2. **"Type A is not assignable to type B"** means: you gave A where B was expected. Ask: which one is wrong, the value or the type?
3. **Hover the variable.** Most confusion ends when you see what TypeScript thinks the type is.
4. **Fix the first error first.** One mistake often causes several more errors further down.

| Error says… | What it usually means |
|---|---|
| `Object is possibly 'undefined'` / `'null'` | A case you haven't handled yet: an empty list, a row not found, a missing param. Add the check |
| `Type 'string' is not assignable to type '"CASH" \| "CARD"'` | TypeScript widened your text to any `string`. Give the variable the union type, or use `as const` |
| `Argument of type 'number' is not assignable to parameter of type 'Kobo'` | Your brand is working: this number hasn't been through the gatekeeper |
| `Property 'user' does not exist on type 'Request'` | TypeScript can't see your `express.d.ts`. Check `include` in `tsconfig.json` |
| `Could not find a declaration file for module 'x'` | The library has no types. Install `@types/x` |
| `'err' is of type 'unknown'` | In `catch`. Narrow it with `instanceof` (Chapter 7) |
| `Type 'X' is not assignable to type 'never'` | Your `assertNever` caught a missing `case` (Chapter 8) |
| `Not all code paths return a value` | A branch of an `if` or `switch` forgets to `return` or `throw` |
| A count or total shows as `"42"` (text) | Not a TypeScript error: Postgres `BIGINT` came back as a string (DATABASE_GUIDE.md Chapter 10) |

---

## Chapter 16: Learning more, and asking for help

**Read alongside this guide (free)**
- **TypeScript Handbook**: read "Everyday Types" and "Narrowing". Those two pages cover most of this guide. https://www.typescriptlang.org/docs/handbook/intro.html
- **TypeScript Playground**: try any small example from this guide in the browser, and hover to see the types. https://www.typescriptlang.org/play
- **Total TypeScript, Beginner's tutorial**: short exercises you solve in your editor. https://www.totaltypescript.com/tutorials/beginners-typescript
- **React TypeScript Cheatsheet**, for Chapter 14. https://react-typescript-cheatsheet.netlify.app/
- **Zod docs**: https://zod.dev

**Later**
- **Type Challenges**: puzzles. Do the "easy" ones only. https://github.com/type-challenges/type-challenges
- **Effective TypeScript** (book by Dan Vanderkam)

### Asking Claude for help without being handed the answer
Say how much help you want. For example:
- *"Phase 6, `POST /sales/:id/items`. Here are my six answers and my types. Don't write the code. Tell me what's missing from my types."*
- *"Here's my function and the TypeScript error. Explain what the error means. Give me a hint, not the fix."*
- *"I've finished Chapter 8. Review my `calculateTotals` and tests, and ask me questions about any case I missed."*
