# Gift Cards v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On top of the already-shipped Gift Cards v1 (in production, SQL applied), add: an assisted 10-digit random code generator button, a cashier-chosen expiration date per card, an optional free-text detail/note field, a full "load all cards" admin list, and a visual card-grid redesign of the admin panel.

**Architecture:** One incremental SQL migration (`Detail` column + two function signature/return-type changes that require `DROP FUNCTION` first, since Postgres won't let `CREATE OR REPLACE` change a return type or add a parameter in place + one brand-new listing function), a `supabase.service.ts` wrapper update, and Angular changes confined to the same two files v1 already touched (`nueva-factura` sale flow) plus a full rewrite of the small `gift-cards` admin module (it's small enough, and enough of it changes, that a full rewrite is cleaner than a pile of Find/Replace edits).

**Tech Stack:** Same as v1 — Angular 19 standalone components, Tailwind CSS, Supabase Postgres RPC via `@supabase/supabase-js`.

## Global Constraints

- **The v1 SQL has already been applied to the live production database.** This plan's SQL is an incremental migration (`docs/superpowers/sql/2026-07-29-03-gift-cards-v2.sql`), not a rewrite of the v1 files. Like v1, it ships as a plain `.sql` file the human runs manually in the Supabase SQL Editor — no task in this plan executes it.
- **`CREATE OR REPLACE FUNCTION` cannot change a function's parameter list or return type in place** — Postgres treats a different parameter list as a distinct overloaded function (leaving the old one callable and orphaned) and outright rejects a return-type change with an error. Both `create_giftcard_by_company` (gaining a `detail` parameter) and `get_giftcard_by_code` (gaining a `detail` column in its return table) must be `DROP FUNCTION`'d with their exact v1 signature before being recreated. Get this wrong and the SQL script errors or leaves a stale duplicate function in the database.
- **No automated test suite exists in this repo** (confirmed throughout v1's development — every `.spec.ts` is Angular CLI boilerplate). Verification per task type: SQL tasks get a manual-run verification query; TypeScript tasks get `npx tsc --noEmit -p tsconfig.app.json`; HTML/template tasks get `npx ng build` (validates template-to-component bindings); UI-facing behavior gets a scripted manual browser walkthrough deferred to the human, same as v1.
- **This repo has `dist/` and `.angular/cache/` checked into git** (unusual, pre-existing). Any task that runs `ng build` for verification must run `git checkout -- dist .angular && git clean -fd dist` before committing, so the commit contains only the intended source change.
- **The v1 code/patterns are the baseline to extend, not to redesign wholesale.** Where v1 already established a pattern (e.g. `SupabaseService` wrapper method shape, the `isGiftCardSale`/`giftCardCode` cart-item tagging approach, the existing Ajustar Saldo/Anular modal behavior), this plan extends it rather than replacing it. The admin panel's list/grid view and detail view are the two exceptions that get a real rewrite, per the approved design.
- **Deployment-ordering note for the human:** dropping and recreating `create_giftcard_by_company`/`get_giftcard_by_code` with new signatures is a breaking change for whatever frontend build is live at the moment the SQL runs (the old 5-parameter/old-return-shape calls will stop resolving once dropped). Run this SQL only when ready to also deploy the updated frontend from this plan, not as a standalone step days apart.
- **Out of scope for v2** (unchanged from v1's already-documented out-of-scope list, plus): no "no expiration" option (a date is always required per the approved design); no printing of the detail field on receipts; no server-side code generation endpoint (the random-code button is pure client-side logic reusing the existing uniqueness-check RPC).

---

## Task 1: Database — incremental SQL migration

**Files:**
- Create: `docs/superpowers/sql/2026-07-29-03-gift-cards-v2.sql`

**Interfaces:**
- Produces: `public."GiftCard"."Detail"` column; `create_giftcard_by_company(code text, amount double precision, companyid integer, expiresat timestamp with time zone, invoiceid integer, detail text) returns text`; `get_giftcard_by_code(code text, companyid integer) returns table(giftcardid bigint, balance double precision, status text, expiresat timestamptz, issuedat timestamptz, detail text)`; `list_giftcards_by_company(companyid integer) returns table(giftcardid bigint, code text, balance double precision, status text, expiresat timestamptz, issuedat timestamptz, detail text)`. Consumed by Task 2's wrapper methods.

- [ ] **Step 1: Write the migration SQL file**

```sql
-- docs/superpowers/sql/2026-07-29-03-gift-cards-v2.sql
-- Gift Cards v2: campo Detail, fecha de vencimiento elegible (sin cambio de esquema,
-- ya se guardaba en ExpiresAt), y listado completo de tarjetas para el panel admin.
-- Ejecutar manualmente en el SQL Editor de Supabase, DESPUÉS de los dos scripts del v1
-- (2026-07-28-01 y 2026-07-28-02). Idempotente: se puede correr más de una vez.
--
-- IMPORTANTE: coordinar con el despliegue del frontend actualizado — este script
-- elimina las firmas v1 de create_giftcard_by_company y get_giftcard_by_code antes
-- de recrearlas con nuevos parámetros/columnas, lo cual rompe un frontend que siga
-- llamándolas con la firma vieja.

-- 1) Columna nueva para la nota/detalle libre
alter table public."GiftCard"
    add column if not exists "Detail" text;

-- 2) create_giftcard_by_company gana el parámetro "detail" — hay que eliminar la
--    firma v1 (5 parámetros) antes de crear la v2 (6 parámetros), porque Postgres
--    trata un parámetro nuevo como una función distinta (sobrecarga), no un reemplazo.
drop function if exists public.create_giftcard_by_company(text, double precision, integer, timestamp with time zone, integer);

create or replace function public.create_giftcard_by_company(
    code text,
    amount double precision,
    companyid integer,
    expiresat timestamp with time zone,
    invoiceid integer,
    detail text
)
returns text
language plpgsql
security definer
as $function$
declare
    v_giftcardid bigint;
begin
    if exists (
        select 1 from public."GiftCard"
        where "Code" = code and "CompanyId_FK" = companyid
    ) then
        raise exception 'Ya existe una Gift Card con este código';
    end if;

    insert into public."GiftCard" (
        "Code", "InitialAmount", "Balance", "Status", "ExpiresAt", "SoldInvoiceId", "CompanyId_FK", "Detail"
    )
    values (
        code, amount, amount, 'activa', expiresat, invoiceid, companyid, detail
    )
    returning "GiftCardId" into v_giftcardid;

    insert into public."GiftCardMovement" (
        "GiftCardId_FK", "MovementType", "Amount", "BalanceAfter", "InvoiceId", "CompanyId_FK"
    )
    values (
        v_giftcardid, 'emision', amount, amount, invoiceid, companyid
    );

    return 'Gift Card creada correctamente';
end
$function$;

-- 3) get_giftcard_by_code gana la columna "detail" en su resultado — hay que
--    eliminar la firma v1 antes de recrearla, porque Postgres no permite cambiar
--    el tipo de retorno de una función existente con CREATE OR REPLACE.
drop function if exists public.get_giftcard_by_code(text, integer);

create or replace function public.get_giftcard_by_code(code text, companyid integer)
returns table(
    giftcardid bigint,
    balance double precision,
    status text,
    expiresat timestamp with time zone,
    issuedat timestamp with time zone,
    detail text
)
language plpgsql
security definer
as $function$
begin
    return query
    select g."GiftCardId", g."Balance", g."Status", g."ExpiresAt", g."IssuedAt", g."Detail"
    from public."GiftCard" g
    where g."Code" = code and g."CompanyId_FK" = companyid;
end
$function$;

-- 4) Listado completo de Gift Cards de una compañía, para la cuadrícula del panel admin.
create or replace function public.list_giftcards_by_company(companyid integer)
returns table(
    giftcardid bigint,
    code text,
    balance double precision,
    status text,
    expiresat timestamp with time zone,
    issuedat timestamp with time zone,
    detail text
)
language plpgsql
security definer
as $function$
begin
    return query
    select g."GiftCardId", g."Code", g."Balance", g."Status", g."ExpiresAt", g."IssuedAt", g."Detail"
    from public."GiftCard" g
    where g."CompanyId_FK" = companyid
    order by g."IssuedAt" desc;
end
$function$;
```

- [ ] **Step 2: Run it in Supabase and verify**

Run the file's contents in Supabase Dashboard → SQL Editor. Then run this verification (using a real `CompanyId` from your `"Company"` table, e.g. `4`):

```sql
-- Debe devolver 'Gift Card creada correctamente' (con detalle esta vez)
select create_giftcard_by_company('V2TEST-0001', 5000, 4, now() + interval '30 days', null, 'Prueba de detalle');

-- Debe devolver una fila con detail = 'Prueba de detalle'
select * from get_giftcard_by_code('V2TEST-0001', 4);

-- Debe devolver al menos la tarjeta recién creada, ordenada por más reciente primero
select * from list_giftcards_by_company(4) limit 5;

-- Limpieza
delete from public."GiftCardMovement" where "GiftCardId_FK" = (select "GiftCardId" from public."GiftCard" where "Code" = 'V2TEST-0001' and "CompanyId_FK" = 4);
delete from public."GiftCard" where "Code" = 'V2TEST-0001' and "CompanyId_FK" = 4;
```

Confirm each result matches the comment above it before continuing.

- [ ] **Step 3: Commit**

```bash
git add docs/superpowers/sql/2026-07-29-03-gift-cards-v2.sql
git commit -m "$(cat <<'EOF'
Add Gift Cards v2 SQL migration (detail field + full listing)

Adds GiftCard.Detail, extends create_giftcard_by_company and
get_giftcard_by_code (drop-then-recreate, since Postgres can't change a
signature/return type in place), and adds list_giftcards_by_company for
the admin panel's new card-grid view.
EOF
)"
```

---

## Task 2: `supabase.service.ts` wrapper updates

**Files:**
- Modify: `src/app/supabase.service.ts:1972-1986` (the `createGiftCardByCompany` method)
- Modify: `src/app/supabase.service.ts` (add `listGiftCardsByCompany` near the other Gift Card methods)

**Interfaces:**
- Consumes: RPC functions from Task 1.
- Produces (consumed by Tasks 3 and 5): `createGiftCardByCompany(code: string, amount: number, companyId: number, expiresAt: string, invoiceId: number, detail: string | null): Promise<string>` (signature change — gains `detail`); `listGiftCardsByCompany(companyId: number): Promise<any[]>` (new). Note: `getGiftCardByCode`'s wrapper needs **no code change** — it already returns whatever the RPC gives back, so the new `detail` field flows through automatically once Task 1's SQL is applied.

- [ ] **Step 1: Update `createGiftCardByCompany` and add `listGiftCardsByCompany`**

Find:

```typescript
  async createGiftCardByCompany(code: string, amount: number, companyId: number, expiresAt: string, invoiceId: number) {
    const { data, error } = await this.supabase.rpc('create_giftcard_by_company',
      {
        code: code,
        amount: amount,
        companyid: companyId,
        expiresat: expiresAt,
        invoiceid: invoiceId
      });
    if (error) {
      console.error('Error al crear la Gift Card:', error.message);
      throw error;
    }
    return data;
  }
```

Replace with:

```typescript
  async createGiftCardByCompany(code: string, amount: number, companyId: number, expiresAt: string, invoiceId: number, detail: string | null) {
    const { data, error } = await this.supabase.rpc('create_giftcard_by_company',
      {
        code: code,
        amount: amount,
        companyid: companyId,
        expiresat: expiresAt,
        invoiceid: invoiceId,
        detail: detail
      });
    if (error) {
      console.error('Error al crear la Gift Card:', error.message);
      throw error;
    }
    return data;
  }

  async listGiftCardsByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('list_giftcards_by_company',
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al listar las Gift Cards:', error.message);
      throw error;
    }
    return data;
  }
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit -p tsconfig.app.json`

This is expected to **fail** at this point, with an error at the `createGiftCardByCompany` call site in `nueva-factura.component.ts` (missing the new required `detail` argument) — that call site is fixed in Task 3, which depends on this task. Confirm the *only* error is that missing-argument error at that one call site, then proceed; do not attempt to fix `nueva-factura.component.ts` in this task.

- [ ] **Step 3: Commit**

```bash
git add src/app/supabase.service.ts
git commit -m "$(cat <<'EOF'
Update Gift Card wrappers for v2 (detail field, full listing)

createGiftCardByCompany gains a detail parameter; listGiftCardsByCompany
wraps the new list_giftcards_by_company RPC for the admin panel's
card-grid view. getGiftCardByCode needs no change — it already passes
through whatever the RPC returns, including the new detail column.
EOF
)"
```

---

## Task 3: `nueva-factura.component.ts` — sale flow v2

**Files:**
- Modify: `src/app/facturacion/nueva-factura/nueva-factura.component.ts`

**Interfaces:**
- Consumes: `SupabaseService.createGiftCardByCompany` (new signature, Task 2), `SupabaseService.getGiftCardByCode` (unchanged signature, Task 2).
- Produces: cart items now also carry `giftCardExpiresAt: string` (full ISO datetime) and `giftCardDetail: string | null`, consumed by the `completePayment()` activation loop in this same task, and by Task 4's template (`generateGiftCardCode()`, `sellGiftCardExpiresAt`, `sellGiftCardDetail`, `isGeneratingGiftCardCode`).

- [ ] **Step 1: Add new fields for expiration date, detail, and code generation**

Find:

```typescript
  // Venta de Gift Card
  showSellGiftCardModal: boolean = false;
  sellGiftCardCode: string = '';
  sellGiftCardAmount: number | null = null;
  sellGiftCardError: string = '';
  isValidatingGiftCardSale: boolean = false;
```

Replace with:

```typescript
  // Venta de Gift Card
  showSellGiftCardModal: boolean = false;
  sellGiftCardCode: string = '';
  sellGiftCardAmount: number | null = null;
  sellGiftCardExpiresAt: string = '';
  sellGiftCardDetail: string = '';
  sellGiftCardError: string = '';
  isValidatingGiftCardSale: boolean = false;
  isGeneratingGiftCardCode: boolean = false;
```

- [ ] **Step 2: Prefill the suggested expiration date on modal open, and add the code-generator method**

Find:

```typescript
  openSellGiftCardModal(): void {
    this.sellGiftCardCode = '';
    this.sellGiftCardAmount = null;
    this.sellGiftCardError = '';
    this.showSellGiftCardModal = true;
  }
```

Replace with:

```typescript
  openSellGiftCardModal(): void {
    this.sellGiftCardCode = '';
    this.sellGiftCardAmount = null;
    this.sellGiftCardExpiresAt = this.calculateDueDate(this.giftCardExpirationDays).split('T')[0];
    this.sellGiftCardDetail = '';
    this.sellGiftCardError = '';
    this.showSellGiftCardModal = true;
  }

  async generateGiftCardCode(): Promise<void> {
    this.sellGiftCardError = '';
    this.isGeneratingGiftCardCode = true;
    try {
      for (let intento = 0; intento < 10; intento++) {
        const candidato = Math.floor(1000000000 + Math.random() * 9000000000).toString();
        const existing = await this.supabase.getGiftCardByCode(candidato, this.companyId);
        if (!existing || existing.length === 0) {
          this.sellGiftCardCode = candidato;
          return;
        }
      }
      this.sellGiftCardError = 'No se pudo generar un código único, intente de nuevo.';
    } catch (error) {
      console.error('Error al generar el código de la Gift Card:', error);
      this.sellGiftCardError = 'Ocurrió un error al generar el código. Intente de nuevo.';
    } finally {
      this.isGeneratingGiftCardCode = false;
    }
  }
```

(`Math.floor(1000000000 + Math.random() * 9000000000)` always yields an integer in `[1000000000, 9999999999]` — exactly 10 digits, never leading-zero-truncated since it's built as a number then stringified. Well within `Number.MAX_SAFE_INTEGER`, no precision loss.)

- [ ] **Step 3: Require the expiration date, and store it + the detail on the cart item**

Find:

```typescript
  async addGiftCardSale(): Promise<void> {
    this.sellGiftCardError = '';

    if (!this.sellGiftCardCode || !this.sellGiftCardAmount || this.sellGiftCardAmount <= 0) {
      this.sellGiftCardError = 'Ingrese un código y un monto válido.';
      return;
    }

    const yaEnFactura = this.items.some(item => item.isGiftCardSale && item.giftCardCode === this.sellGiftCardCode);
    if (yaEnFactura) {
      this.sellGiftCardError = 'Este código ya fue agregado a esta factura.';
      return;
    }

    this.isValidatingGiftCardSale = true;
    try {
      const existing = await this.supabase.getGiftCardByCode(this.sellGiftCardCode, this.companyId);
      if (existing && existing.length > 0) {
        this.sellGiftCardError = 'Este código ya está activo, use otro.';
        return;
      }

      this.items.push({
        itemid: 'GIFTCARD-' + this.companyId,
        itemname: 'Gift Card - ' + this.sellGiftCardCode,
        price: this.sellGiftCardAmount,
        stock: null,
        quantity: 1,
        discount: 0,
        isGiftCardSale: true,
        giftCardCode: this.sellGiftCardCode
      });

      this.calculateTotals();
      this.closeSellGiftCardModal();
    } catch (error) {
      console.error('Error al validar la Gift Card:', error);
      this.sellGiftCardError = 'Ocurrió un error al validar el código. Intente de nuevo.';
    } finally {
      this.isValidatingGiftCardSale = false;
    }
  }
```

Replace with:

```typescript
  async addGiftCardSale(): Promise<void> {
    this.sellGiftCardError = '';

    if (!this.sellGiftCardCode || !this.sellGiftCardAmount || this.sellGiftCardAmount <= 0 || !this.sellGiftCardExpiresAt) {
      this.sellGiftCardError = 'Ingrese un código, un monto válido y una fecha de vencimiento.';
      return;
    }

    const yaEnFactura = this.items.some(item => item.isGiftCardSale && item.giftCardCode === this.sellGiftCardCode);
    if (yaEnFactura) {
      this.sellGiftCardError = 'Este código ya fue agregado a esta factura.';
      return;
    }

    this.isValidatingGiftCardSale = true;
    try {
      const existing = await this.supabase.getGiftCardByCode(this.sellGiftCardCode, this.companyId);
      if (existing && existing.length > 0) {
        this.sellGiftCardError = 'Este código ya está activo, use otro.';
        return;
      }

      this.items.push({
        itemid: 'GIFTCARD-' + this.companyId,
        itemname: 'Gift Card - ' + this.sellGiftCardCode,
        price: this.sellGiftCardAmount,
        stock: null,
        quantity: 1,
        discount: 0,
        isGiftCardSale: true,
        giftCardCode: this.sellGiftCardCode,
        giftCardExpiresAt: new Date(this.sellGiftCardExpiresAt + 'T23:59:59').toISOString(),
        giftCardDetail: this.sellGiftCardDetail || null
      });

      this.calculateTotals();
      this.closeSellGiftCardModal();
    } catch (error) {
      console.error('Error al validar la Gift Card:', error);
      this.sellGiftCardError = 'Ocurrió un error al validar el código. Intente de nuevo.';
    } finally {
      this.isValidatingGiftCardSale = false;
    }
  }
```

- [ ] **Step 4: Use each item's own chosen expiration date and detail when activating sold Gift Cards**

Find:

```typescript
    // Activar las Gift Cards vendidas en esta factura, ya con el InvoiceId real.
    const giftCardExpiresAt = this.calculateDueDate(this.giftCardExpirationDays);
    for (const item of this.items.filter(i => i.isGiftCardSale)) {
      await this.supabase.createGiftCardByCompany(item.giftCardCode, item.price, this.companyId, giftCardExpiresAt, result);
    }
```

Replace with:

```typescript
    // Activar las Gift Cards vendidas en esta factura, ya con el InvoiceId real.
    // Cada línea guarda su propia fecha de vencimiento y detalle, elegidos por el
    // cajero al venderla (en vez de recalcular una fecha compartida aquí).
    for (const item of this.items.filter(i => i.isGiftCardSale)) {
      await this.supabase.createGiftCardByCompany(item.giftCardCode, item.price, this.companyId, item.giftCardExpiresAt, result, item.giftCardDetail);
    }
```

`giftCardExpirationDays` (fetched in `ngOnInit`, per v1) is still used — now only to compute `openSellGiftCardModal()`'s suggested default date, not to compute the activation date directly. No change needed to the `ngOnInit` fetch.

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: no errors (this fixes the missing-argument error left pending from Task 2).

- [ ] **Step 6: Commit**

```bash
git add src/app/facturacion/nueva-factura/nueva-factura.component.ts
git commit -m "$(cat <<'EOF'
Add v2 Gift Card sale fields: generated code, chosen expiry, detail

Cashier can now generate a random 10-digit code (checked for uniqueness
client-side before use), pick/edit the expiration date per card instead
of it being computed silently at payment time, and add an optional note.
EOF
)"
```

---

## Task 4: `nueva-factura.component.html` — sale modal v2 UI

**Files:**
- Modify: `src/app/facturacion/nueva-factura/nueva-factura.component.html`

**Interfaces:**
- Consumes: fields/methods from Task 3 (`sellGiftCardExpiresAt`, `sellGiftCardDetail`, `isGeneratingGiftCardCode`, `generateGiftCardCode()`).

- [ ] **Step 1: Add the "Generar" button, expiration date picker, and detail field to the Sell Gift Card modal**

Find:

```html
          <div class="space-y-3">
            <div>
              <label for="sellGiftCardCode" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Código de la tarjeta física</label>
              <input
                type="text"
                id="sellGiftCardCode"
                [(ngModel)]="sellGiftCardCode"
                class="w-full bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 px-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Escanear o digitar código">
            </div>
            <div>
              <label for="sellGiftCardAmount" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Monto a cargar</label>
              <div class="relative">
                <div class="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                  <span class="text-slate-600 dark:text-gray-400">₡</span>
                </div>
                <input
                  type="number"
                  id="sellGiftCardAmount"
                  [(ngModel)]="sellGiftCardAmount"
                  class="w-full bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 pl-8 pr-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  min="1"
                  step="100">
              </div>
            </div>
            <p *ngIf="sellGiftCardError" class="text-xs text-red-400">{{ sellGiftCardError }}</p>
          </div>
```

Replace with:

```html
          <div class="space-y-3">
            <div>
              <label for="sellGiftCardCode" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Código</label>
              <div class="flex space-x-2">
                <input
                  type="text"
                  id="sellGiftCardCode"
                  [(ngModel)]="sellGiftCardCode"
                  class="flex-1 bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 px-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Escanear, digitar o generar">
                <button
                  type="button"
                  (click)="generateGiftCardCode()"
                  [disabled]="isGeneratingGiftCardCode"
                  class="px-4 py-2 bg-slate-600 text-white rounded-lg hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap">
                  Generar
                </button>
              </div>
            </div>
            <div>
              <label for="sellGiftCardAmount" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Monto a cargar</label>
              <div class="relative">
                <div class="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                  <span class="text-slate-600 dark:text-gray-400">₡</span>
                </div>
                <input
                  type="number"
                  id="sellGiftCardAmount"
                  [(ngModel)]="sellGiftCardAmount"
                  class="w-full bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 pl-8 pr-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  min="1"
                  step="100">
              </div>
            </div>
            <div>
              <label for="sellGiftCardExpiresAt" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Fecha de vencimiento</label>
              <input
                type="date"
                id="sellGiftCardExpiresAt"
                [(ngModel)]="sellGiftCardExpiresAt"
                class="w-full bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 px-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent">
            </div>
            <div>
              <label for="sellGiftCardDetail" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Detalle (opcional)</label>
              <textarea
                id="sellGiftCardDetail"
                [(ngModel)]="sellGiftCardDetail"
                rows="2"
                class="w-full bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 px-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Ej: Para María, cumpleaños"></textarea>
            </div>
            <p *ngIf="sellGiftCardError" class="text-xs text-red-400">{{ sellGiftCardError }}</p>
          </div>
```

- [ ] **Step 2: Build verification**

Run: `npx ng build` — expect success (only pre-existing unrelated Sass/CommonJS warnings).

Then, since this repo has `dist/`/`.angular/cache/` checked into git: run `git checkout -- dist .angular && git clean -fd dist` and confirm with `git status` that only the `.html` file changed before committing.

- [ ] **Step 3: Commit**

```bash
git add src/app/facturacion/nueva-factura/nueva-factura.component.html
git commit -m "$(cat <<'EOF'
Add v2 UI to Sell Gift Card modal: generate button, date picker, detail

Mirrors the existing modal's field styling. The date input is required
(no way to submit without a value) and pre-filled by the component with
the company's suggested expiration when the modal opens.
EOF
)"
```

---

## Task 5: Gift Cards admin panel v2 — full rewrite (card grid + filters + load-all)

**Files:**
- Modify (full rewrite): `src/app/gift-cards/gift-cards.component.ts`
- Modify (full rewrite): `src/app/gift-cards/gift-cards.component.html`

**Interfaces:**
- Consumes: `SupabaseService.listGiftCardsByCompany` (Task 2), `SupabaseService.getGiftCardLiabilityByCompany`, `listGiftCardMovementsByCompany`, `adjustGiftCardByCompany`, `voidGiftCardByCompany` (all v1, unchanged).
- This task replaces the v1 "search by code" entry point with "load all, then click a card." The `getGiftCardByCode`-based search is removed from this component — searching for one code is no longer how you reach a card's detail; filtering the grid by typing part of the code is the v2 equivalent.

- [ ] **Step 1: Rewrite the component**

```typescript
// src/app/gift-cards/gift-cards.component.ts
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { SupabaseService } from '../supabase.service';
import { StorageService } from '../storage.service';

@Component({
  selector: 'app-gift-cards',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './gift-cards.component.html',
  styleUrl: './gift-cards.component.scss'
})
export class GiftCardsComponent {
  companyId: number = 0;
  liability: number = 0;
  isLoading: boolean = false;

  giftCards: any[] = [];
  filteredGiftCards: any[] = [];
  filterCode: string = '';
  filterStatus: string = 'todas';

  selectedGiftCard: any = null;
  movements: any[] = [];
  isLoadingDetail: boolean = false;
  detailError: string = '';

  showAdjustModal: boolean = false;
  adjustDelta: number | null = null;
  adjustReason: string = '';
  adjustError: string = '';

  showVoidModal: boolean = false;
  voidReason: string = '';
  voidError: string = '';

  constructor(private supabase: SupabaseService, private storage: StorageService) {}

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    await this.loadLiability();
    await this.loadGiftCards();
  }

  async loadLiability(): Promise<void> {
    this.liability = await this.supabase.getGiftCardLiabilityByCompany(this.companyId);
  }

  async loadGiftCards(): Promise<void> {
    this.isLoading = true;
    try {
      this.giftCards = await this.supabase.listGiftCardsByCompany(this.companyId);
      this.applyFilters();
    } catch (error) {
      console.error('Error al cargar las Gift Cards:', error);
    } finally {
      this.isLoading = false;
    }
  }

  applyFilters(): void {
    const term = this.filterCode.trim().toLowerCase();
    this.filteredGiftCards = this.giftCards.filter(gc => {
      const matchesCode = !term || gc.code.toLowerCase().includes(term);
      const matchesStatus = this.filterStatus === 'todas' || gc.status === this.filterStatus;
      return matchesCode && matchesStatus;
    });
  }

  setStatusFilter(status: string): void {
    this.filterStatus = status;
    this.applyFilters();
  }

  async selectGiftCard(giftCard: any): Promise<void> {
    this.detailError = '';
    this.selectedGiftCard = giftCard;
    this.movements = [];
    this.isLoadingDetail = true;
    try {
      this.movements = await this.supabase.listGiftCardMovementsByCompany(giftCard.giftcardid, this.companyId);
    } catch (error) {
      console.error('Error al cargar los movimientos:', error);
      this.detailError = 'Ocurrió un error al cargar el historial de esta Gift Card.';
    } finally {
      this.isLoadingDetail = false;
    }
  }

  closeDetail(): void {
    this.selectedGiftCard = null;
    this.movements = [];
  }

  private async refreshSelectedGiftCard(): Promise<void> {
    const giftCardId = this.selectedGiftCard?.giftcardid;
    await this.loadGiftCards();
    await this.loadLiability();
    const refreshed = this.giftCards.find(gc => gc.giftcardid === giftCardId);
    if (refreshed) {
      await this.selectGiftCard(refreshed);
    }
  }

  openAdjustModal(): void {
    this.adjustDelta = null;
    this.adjustReason = '';
    this.adjustError = '';
    this.showAdjustModal = true;
  }

  closeAdjustModal(): void {
    this.showAdjustModal = false;
  }

  async confirmAdjust(): Promise<void> {
    this.adjustError = '';
    if (!this.adjustDelta || !this.adjustReason) {
      this.adjustError = 'Ingrese un monto y un motivo.';
      return;
    }

    try {
      await this.supabase.adjustGiftCardByCompany(this.selectedGiftCard.giftcardid, this.adjustDelta, this.adjustReason, this.companyId);
      this.closeAdjustModal();
      await this.refreshSelectedGiftCard();
    } catch (error: any) {
      console.error('Error al ajustar la Gift Card:', error);
      this.adjustError = error?.message || 'Ocurrió un error al ajustar la Gift Card.';
    }
  }

  openVoidModal(): void {
    this.voidReason = '';
    this.voidError = '';
    this.showVoidModal = true;
  }

  closeVoidModal(): void {
    this.showVoidModal = false;
  }

  async confirmVoid(): Promise<void> {
    this.voidError = '';
    if (!this.voidReason) {
      this.voidError = 'Ingrese un motivo.';
      return;
    }

    try {
      await this.supabase.voidGiftCardByCompany(this.selectedGiftCard.giftcardid, this.voidReason, this.companyId);
      this.closeVoidModal();
      await this.refreshSelectedGiftCard();
    } catch (error: any) {
      console.error('Error al anular la Gift Card:', error);
      this.voidError = error?.message || 'Ocurrió un error al anular la Gift Card.';
    }
  }
}
```

- [ ] **Step 2: Rewrite the template**

```html
<!-- src/app/gift-cards/gift-cards.component.html -->
<div class="app-shell p-6">
  <div class="max-w-6xl mx-auto">
    <div class="flex justify-between items-center mb-6">
      <h1 class="text-3xl font-bold text-sky-600 dark:text-sky-400">Gift Cards</h1>
      <button [routerLink]="['/dashboard']" class="app-nav-btn">Volver al Panel</button>
    </div>

    <div class="app-card p-4 mb-6 border-l-4 border-purple-500">
      <p class="text-slate-600 dark:text-gray-400 text-sm">Saldo total pendiente en Gift Cards activas</p>
      <p class="text-2xl font-bold text-purple-500">₡{{ liability | number }}</p>
    </div>

    <div class="app-card p-4 mb-6">
      <div class="flex flex-col sm:flex-row gap-3 sm:items-center">
        <input
          type="text"
          [(ngModel)]="filterCode"
          (ngModelChange)="applyFilters()"
          placeholder="Filtrar por código..."
          class="flex-1 bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 px-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500">
        <div class="flex flex-wrap gap-2">
          <button type="button" (click)="setStatusFilter('todas')" class="px-3 py-1.5 rounded-full text-xs font-medium transition-colors" [ngClass]="filterStatus === 'todas' ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-gray-700 text-slate-700 dark:text-gray-300'">Todas</button>
          <button type="button" (click)="setStatusFilter('activa')" class="px-3 py-1.5 rounded-full text-xs font-medium transition-colors" [ngClass]="filterStatus === 'activa' ? 'bg-green-600 text-white' : 'bg-slate-200 dark:bg-gray-700 text-slate-700 dark:text-gray-300'">Activas</button>
          <button type="button" (click)="setStatusFilter('agotada')" class="px-3 py-1.5 rounded-full text-xs font-medium transition-colors" [ngClass]="filterStatus === 'agotada' ? 'bg-amber-600 text-white' : 'bg-slate-200 dark:bg-gray-700 text-slate-700 dark:text-gray-300'">Agotadas</button>
          <button type="button" (click)="setStatusFilter('anulada')" class="px-3 py-1.5 rounded-full text-xs font-medium transition-colors" [ngClass]="filterStatus === 'anulada' ? 'bg-gray-600 text-white' : 'bg-slate-200 dark:bg-gray-700 text-slate-700 dark:text-gray-300'">Anuladas</button>
        </div>
      </div>
    </div>

    <div *ngIf="isLoading" class="text-center text-slate-600 dark:text-gray-400 py-8">Cargando Gift Cards...</div>

    <div *ngIf="!isLoading && filteredGiftCards.length === 0" class="text-center text-slate-600 dark:text-gray-400 py-8">
      No hay Gift Cards que coincidan con el filtro.
    </div>

    <div *ngIf="!isLoading && filteredGiftCards.length > 0" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
      <div
        *ngFor="let gc of filteredGiftCards"
        (click)="selectGiftCard(gc)"
        class="relative rounded-xl p-5 cursor-pointer shadow-lg hover:scale-[1.02] transition-transform text-white overflow-hidden"
        [ngClass]="{
          'bg-gradient-to-br from-purple-600 to-indigo-700': gc.status === 'activa',
          'bg-gradient-to-br from-slate-500 to-slate-700 opacity-70': gc.status === 'anulada',
          'bg-gradient-to-br from-amber-600 to-orange-700': gc.status === 'agotada'
        }">
        <span class="absolute top-3 right-3 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-black/25">{{ gc.status }}</span>
        <p class="font-mono text-lg tracking-widest mb-4">{{ gc.code }}</p>
        <p class="text-2xl font-bold mb-1">₡{{ gc.balance | number }}</p>
        <p class="text-xs text-white/80 truncate" *ngIf="gc.detail">{{ gc.detail }}</p>
        <p class="text-xs text-white/70 mt-2" *ngIf="gc.expiresat">Vence: {{ gc.expiresat | date:'dd/MM/yyyy' }}</p>
      </div>
    </div>

    <div *ngIf="selectedGiftCard" class="app-card p-6 mb-6">
      <div class="flex justify-between items-start mb-4">
        <div>
          <p class="text-xl font-medium text-white font-mono">{{ selectedGiftCard.code }}</p>
          <p class="text-sm text-slate-600 dark:text-gray-400">Estado: {{ selectedGiftCard.status }}</p>
          <p class="text-sm text-slate-600 dark:text-gray-400" *ngIf="selectedGiftCard.expiresat">
            Vence: {{ selectedGiftCard.expiresat | date:'dd/MM/yyyy' }}
          </p>
          <p class="text-sm text-slate-600 dark:text-gray-400" *ngIf="selectedGiftCard.detail">
            Detalle: {{ selectedGiftCard.detail }}
          </p>
        </div>
        <div class="text-right">
          <p class="text-2xl font-bold text-green-400">₡{{ selectedGiftCard.balance | number }}</p>
          <button type="button" (click)="closeDetail()" class="text-xs text-slate-600 dark:text-gray-400 hover:text-white mt-1">Cerrar</button>
        </div>
      </div>

      <p *ngIf="detailError" class="text-xs text-red-400 mb-3">{{ detailError }}</p>

      <div class="flex space-x-2 mb-6">
        <button
          type="button"
          (click)="openAdjustModal()"
          [disabled]="selectedGiftCard.status === 'anulada'"
          class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
          Ajustar Saldo
        </button>
        <button
          type="button"
          (click)="openVoidModal()"
          [disabled]="selectedGiftCard.status === 'anulada'"
          class="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
          Anular
        </button>
      </div>

      <h3 class="text-sm font-medium text-sky-600 dark:text-sky-400 mb-2">Historial de Movimientos</h3>
      <div *ngIf="isLoadingDetail" class="text-sm text-slate-600 dark:text-gray-400">Cargando historial...</div>
      <div *ngIf="!isLoadingDetail" class="overflow-x-auto">
        <table class="w-full text-sm text-slate-700 dark:text-gray-300">
          <thead class="text-xs uppercase bg-slate-100 dark:bg-gray-900 text-sky-700 dark:text-sky-400">
            <tr>
              <th class="px-3 py-2 text-left">Fecha</th>
              <th class="px-3 py-2 text-left">Tipo</th>
              <th class="px-3 py-2 text-right">Monto</th>
              <th class="px-3 py-2 text-right">Saldo</th>
              <th class="px-3 py-2 text-left">Motivo</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let mov of movements" class="border-b border-gray-700">
              <td class="px-3 py-2">{{ mov.createddatetime | date:'dd/MM/yyyy HH:mm' }}</td>
              <td class="px-3 py-2">{{ mov.movementtype }}</td>
              <td class="px-3 py-2 text-right">₡{{ mov.amount | number }}</td>
              <td class="px-3 py-2 text-right">₡{{ mov.balanceafter | number }}</td>
              <td class="px-3 py-2">{{ mov.reason || '-' }}</td>
            </tr>
            <tr *ngIf="movements.length === 0">
              <td colspan="5" class="px-3 py-4 text-center text-slate-600 dark:text-gray-400">Sin movimientos</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <!-- Adjust Modal -->
  <div *ngIf="showAdjustModal" class="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true">
    <div class="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
      <div class="fixed inset-0 bg-slate-900/50 dark:bg-black/70 backdrop-blur-[1px]" (click)="closeAdjustModal()"></div>
      <div class="inline-block align-bottom bg-slate-100 dark:bg-gray-800 rounded-lg text-left overflow-hidden shadow-xl sm:my-8 sm:align-middle sm:max-w-md sm:w-full border border-gray-700 relative z-[9999]">
        <div class="p-6">
          <h3 class="text-xl font-medium text-sky-600 dark:text-sky-400 mb-4">Ajustar Saldo</h3>
          <label for="adjustDelta" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">
            Monto (positivo para sumar, negativo para restar)
          </label>
          <input
            type="number"
            id="adjustDelta"
            [(ngModel)]="adjustDelta"
            class="w-full bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 px-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 mb-3"
            step="100">
          <label for="adjustReason" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Motivo</label>
          <input
            type="text"
            id="adjustReason"
            [(ngModel)]="adjustReason"
            class="w-full bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 px-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Ej: reclamo de cliente">
          <p *ngIf="adjustError" class="text-xs mt-2 text-red-400">{{ adjustError }}</p>
        </div>
        <div class="bg-slate-100 dark:bg-gray-900 px-4 py-3 sm:flex sm:flex-row-reverse border-t border-slate-200 dark:border-gray-800">
          <button type="button" class="w-full sm:w-auto sm:ml-3 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700" (click)="confirmAdjust()">Confirmar</button>
          <button type="button" class="mt-3 sm:mt-0 w-full sm:w-auto px-4 py-2 bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 rounded-md border border-gray-700 hover:bg-gray-700" (click)="closeAdjustModal()">Cancelar</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Void Modal -->
  <div *ngIf="showVoidModal" class="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true">
    <div class="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
      <div class="fixed inset-0 bg-slate-900/50 dark:bg-black/70 backdrop-blur-[1px]" (click)="closeVoidModal()"></div>
      <div class="inline-block align-bottom bg-slate-100 dark:bg-gray-800 rounded-lg text-left overflow-hidden shadow-xl sm:my-8 sm:align-middle sm:max-w-md sm:w-full border border-gray-700 relative z-[9999]">
        <div class="p-6">
          <h3 class="text-xl font-medium text-sky-600 dark:text-sky-400 mb-4">Anular Gift Card</h3>
          <p class="text-sm text-slate-600 dark:text-gray-400 mb-3">
            Esta acción deja el saldo en ₡0 y la Gift Card ya no podrá redimirse.
          </p>
          <label for="voidReason" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Motivo</label>
          <input
            type="text"
            id="voidReason"
            [(ngModel)]="voidReason"
            class="w-full bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 px-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Ej: código comprometido">
          <p *ngIf="voidError" class="text-xs mt-2 text-red-400">{{ voidError }}</p>
        </div>
        <div class="bg-slate-100 dark:bg-gray-900 px-4 py-3 sm:flex sm:flex-row-reverse border-t border-slate-200 dark:border-gray-800">
          <button type="button" class="w-full sm:w-auto sm:ml-3 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700" (click)="confirmVoid()">Anular</button>
          <button type="button" class="mt-3 sm:mt-0 w-full sm:w-auto px-4 py-2 bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 rounded-md border border-gray-700 hover:bg-gray-700" (click)="closeVoidModal()">Cancelar</button>
        </div>
      </div>
    </div>
  </div>
</div>
```

- [ ] **Step 3: Build verification**

Run: `npx tsc --noEmit -p tsconfig.app.json` then `npx ng build` — expect both to succeed.

Then run `git checkout -- dist .angular && git clean -fd dist` and confirm with `git status` that only the two `gift-cards.component.*` files changed before committing.

- [ ] **Step 4: Commit**

```bash
git add src/app/gift-cards/gift-cards.component.ts src/app/gift-cards/gift-cards.component.html
git commit -m "$(cat <<'EOF'
Redesign Gift Cards admin panel as a visual card grid (v2)

Replaces the search-by-code-only entry point with loading all Gift
Cards up front into a filterable (by code substring and status) grid
of card-styled tiles; clicking a card opens the same
history/adjust/void detail view v1 already had. Balance/status refresh
after adjust or void now re-selects the card from the reloaded list
instead of re-running a code search.
EOF
)"
```

---

## Task 6: End-to-end verification

**Files:** none (verification only).

- [ ] **Step 1: Full production build**

Run: `ng build`
Expected: succeeds with no errors (pre-existing warnings unrelated to this change are not a blocker).

Clean up any `dist`/`.angular` churn per the Global Constraints note if this step is run by an agent rather than the human directly.

- [ ] **Step 2: End-to-end manual walkthrough** (human, after running Task 1's SQL)

With `npm start` running:

1. **Generated code**: open "Vender Gift Card", click "Generar" — confirm a 10-digit numeric code appears in the code field. Confirm the expiration date field is pre-filled with today + the company's configured days, and is editable.
2. **Manual code still works**: clear the generated code and type your own (e.g. from a physical pre-printed card) — confirm it's still accepted.
3. **Required expiration date**: clear the expiration date field and try "Agregar a la Factura" — confirm it's rejected with a validation message.
4. **Detail field**: fill code, amount, expiration, and a detail note (e.g. "Prueba v2"), add to cart, complete the sale.
5. **Admin panel — grid loads all**: go to `/gift-cards` — confirm the card just sold appears in the grid (purple/indigo gradient, code, balance, the detail note, expiration date), without having to search for it.
6. **Filter**: type part of the code into the filter box — confirm the grid narrows to matching cards. Click the "Activas"/"Agotadas"/"Anuladas" status buttons — confirm the grid filters accordingly.
7. **Detail + adjust/void**: click the card — confirm the same history/adjust/void panel from v1 opens below the grid, showing the detail note. Adjust the balance — confirm the grid tile's balance updates after closing the modal (reload confirms it, or observe the re-selected detail panel's new balance).
8. **Redemption still works**: in `nueva-factura`, redeem the Gift Card sold in step 4 as a payment method — confirm this v1 flow is unaffected by the v2 changes (the `get_giftcard_by_code`/`redeem_giftcard_by_company` contract the redemption code depends on is unchanged aside from the new `detail` field being ignored there).

- [ ] **Step 3: Clean up test data**

```sql
-- Ejecutar en Supabase SQL Editor
delete from public."GiftCardMovement" where "GiftCardId_FK" in (
    select "GiftCardId" from public."GiftCard" where "Code" in ('V2TEST-0001')
);
delete from public."GiftCard" where "Code" in ('V2TEST-0001');
-- Nota: el código generado/probado en el Paso 2 del walkthrough es aleatorio;
-- bórralo manualmente por su código real si quieres limpiar ese dato también.
```
