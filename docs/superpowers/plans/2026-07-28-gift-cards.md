# Gift Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a cashier sell a physical Gift Card (loading a free-form amount onto a pre-printed code) and later redeem that code as a payment method during billing in `nueva-factura`, with a small admin screen to inspect/adjust/void cards.

**Architecture:** Two new Postgres tables (`GiftCard`, `GiftCardMovement`) plus a handful of `SECURITY DEFINER` RPC functions, following the exact conventions already used by every other table/RPC in this Supabase project (PascalCase quoted identifiers, `snake_case` RPC names, `{data, error}` wrappers in `supabase.service.ts` that `throw error`). On the Angular side, a Gift Card **sale** is modeled as a special line pushed into the existing `items[]` cart array (reusing `calculateTotals()`, the invoice-detail-creation loop, and the printed receipt — with a few guards to skip tax/stock/inventory-movement logic that doesn't apply to it). A Gift Card **redemption** is modeled as a new payment-method block in the existing split-tender payment modal, following the same pattern as `metodoPagoTarjeta`/`montoTarjeta`/`referenceTarjeta`, and recorded via the existing `PaymentSplit` mechanism with `PaymentType = 'Tarjeta de Regalo'` (zero schema changes needed there, same as the existing `'Vale de pago'` precedent).

**Tech Stack:** Angular 19 (standalone components, Tailwind CSS), Supabase (Postgres + `@supabase/supabase-js`), no ORM — all backend logic is `plpgsql` RPC functions called via `supabase.rpc(...)`.

## Global Constraints

- **No automated test suite exists in this repo.** Every `.spec.ts` file is Angular CLI boilerplate (`it('should be created', ...)`, ~16-23 lines) — there is no established pattern of writing real unit/integration tests here, and no test harness that mocks `SupabaseService` or Supabase itself. Per "follow established patterns, don't unilaterally restructure," this plan does **not** introduce a new test-writing convention. Instead, "test" steps in this plan are one of:
  - **SQL tasks:** a `SELECT`/`SELECT * FROM function(...)` verification query the human runs in the Supabase SQL Editor, with the exact expected result.
  - **TypeScript tasks:** `npx tsc --noEmit -p tsconfig.app.json` (fast, catches type errors) run after each change, plus a full `ng build` at the end of the plan.
  - **UI-facing behavior:** a scripted manual walkthrough in the running app (`npm start`), per the project's established practice of manual verification for UI changes.
- **No database migration tooling exists in this repo** (no `supabase/` folder, no CLI link). All SQL in this plan ships as plain `.sql` files under `docs/superpowers/sql/` that a human runs manually in the Supabase SQL Editor (Dashboard → SQL Editor) — they are not auto-applied by any task.
- **Real schema confirmed directly from the live Supabase project** (via `information_schema` and `pg_get_functiondef` queries run by the user) — table names, exact columns, and existing RPC bodies quoted in this plan are the real ones, not guesses. Any new table/column follows the existing naming convention exactly: PascalCase quoted identifiers, `"XxxId_FK"` suffix for foreign keys, `SECURITY DEFINER` `plpgsql` functions with lowercase unquoted params.
- **Multi-company deployment confirmed:** 6 companies exist (`CompanyId` 1–6). Anything that seeds catalog data (the special "Gift Card" item) must be seeded **once per company**, not once globally — `"Item"."ItemId"` is a global (not per-company) identifier, so seeded IDs are namespaced as `'GIFTCARD-' || CompanyId`.
- **No per-row "who did this" tracking exists anywhere else in this schema** (no `CreatedBy`/`UserId_FK` columns on any existing transactional table found during discovery). This plan does not introduce one for Gift Cards either, to stay consistent.
- **Gift Card sale amounts are tax-exempt** (confirmed with the user) — Gift Card cart lines must never participate in the 13% IVA calculation, regardless of the company's `CalculaIVA` setting.
- **Only one Gift Card may be redeemed per invoice in v1** (confirmed with the user) — the redemption UI is a single code/amount field, not a list. Selling multiple different Gift Cards in the same invoice (as separate cart lines) **is** allowed — that restriction only applies to redemption, not to sale.
- **Explicitly out of scope for v1** (do not implement): reverting Gift Card balance when a redeeming invoice is cancelled; auto-voiding a sold Gift Card when its selling invoice is cancelled; redeeming more than one Gift Card per invoice; issuing Gift Cards from the admin panel (only via `nueva-factura` sale); system-generated codes (codes always come from a pre-printed physical card); a background job to auto-expire cards (expiration is checked lazily at redemption time).

---

## Task 1: Database schema — tables, company config, catalog seed

**Files:**
- Create: `docs/superpowers/sql/2026-07-28-01-gift-cards-schema.sql`

**Interfaces:**
- Produces tables `public."GiftCard"` and `public."GiftCardMovement"`, a new `public."Company"."GiftCardExpirationDays"` column, and one `public."Item"` + `public."ItemType"` row per existing company (`ItemId = 'GIFTCARD-' || CompanyId`). Task 2's RPC functions and Task 4's Angular code both depend on these exact names.

- [ ] **Step 1: Write the schema SQL file**

```sql
-- docs/superpowers/sql/2026-07-28-01-gift-cards-schema.sql
-- Gift Cards: tablas, configuración de compañía y catálogo. Ejecutar manualmente
-- en el SQL Editor de Supabase. Idempotente: se puede correr más de una vez.

-- 1) Tabla principal de Gift Cards
create table if not exists public."GiftCard" (
    "GiftCardId" bigint generated always as identity primary key,
    "Code" text not null,
    "InitialAmount" double precision not null,
    "Balance" double precision not null check ("Balance" >= 0),
    "Status" text not null default 'activa' check ("Status" in ('activa', 'anulada', 'agotada')),
    "IssuedAt" timestamp with time zone not null default now(),
    "ExpiresAt" timestamp with time zone,
    "SoldInvoiceId" integer,
    "CompanyId_FK" bigint not null,
    constraint "uq_giftcard_code_company" unique ("Code", "CompanyId_FK")
);

-- 2) Historial de movimientos (kardex) de cada Gift Card
create table if not exists public."GiftCardMovement" (
    "GiftCardMovementId" bigint generated always as identity primary key,
    "GiftCardId_FK" bigint not null references public."GiftCard"("GiftCardId"),
    "MovementType" text not null check ("MovementType" in ('emision', 'redencion', 'ajuste', 'anulacion')),
    "Amount" double precision not null,
    "BalanceAfter" double precision not null,
    "InvoiceId" integer,
    "Reason" text,
    "CompanyId_FK" bigint not null,
    "CreatedDateTime" timestamp with time zone not null default now()
);

create index if not exists "ix_giftcardmovement_giftcardid"
    on public."GiftCardMovement" ("GiftCardId_FK");

-- 3) Días de vencimiento configurables por compañía (mismo patrón que
--    "DiasApartado" ya existente en "Company")
alter table public."Company"
    add column if not exists "GiftCardExpirationDays" integer not null default 365;

-- 4) Tipo de ítem "Gift Card", uno por compañía existente
insert into public."ItemType" ("ItemTypeName", "Active", "CompanyId_FK")
select 'Gift Card', true, c."CompanyId"
from public."Company" c
where not exists (
    select 1 from public."ItemType" it
    where it."CompanyId_FK" = c."CompanyId" and it."ItemTypeName" = 'Gift Card'
);

-- 5) Ítem especial "Gift Card", uno por compañía existente. IsItemForSale = false
--    y sin filas en "Inventory"/"ItemPrice" a propósito: así nunca aparece en el
--    catálogo normal de productos (get_all_item_with_price_and_inventory_by_company
--    exige inner join con Inventory/ItemPrice/Shelf), solo se usa desde el flujo
--    dedicado de venta de Gift Cards.
insert into public."Item" (
    "ItemId", "ItemName", "ItemDescription", "ItemTypeId_FK", "Active",
    "CompanyId_FK", "IsItemManufactured", "IsItemForSale"
)
select
    'GIFTCARD-' || c."CompanyId",
    'Gift Card',
    'Carga de saldo en Gift Card',
    it."ItemTypeId",
    true,
    c."CompanyId",
    false,
    false
from public."Company" c
join public."ItemType" it
    on it."CompanyId_FK" = c."CompanyId" and it."ItemTypeName" = 'Gift Card'
where not exists (
    select 1 from public."Item" i where i."ItemId" = 'GIFTCARD-' || c."CompanyId"
);
```

- [ ] **Step 2: Run it in Supabase and verify**

Run the file's contents in Supabase Dashboard → SQL Editor.

Then run this verification query:

```sql
select c."CompanyId", c."CompanyName", c."GiftCardExpirationDays",
       i."ItemId", i."ItemName", i."IsItemForSale"
from public."Company" c
join public."Item" i on i."ItemId" = 'GIFTCARD-' || c."CompanyId"
order by c."CompanyId";
```

Expected: one row per company (6 rows for `CompanyId` 1–6), each with `GiftCardExpirationDays = 365` and `ItemId` like `GIFTCARD-1`, `GIFTCARD-2`, etc.

```sql
select table_name from information_schema.tables
where table_schema = 'public' and table_name in ('GiftCard', 'GiftCardMovement');
```

Expected: both rows returned.

- [ ] **Step 3: Commit**

```bash
git add docs/superpowers/sql/2026-07-28-01-gift-cards-schema.sql
git commit -m "$(cat <<'EOF'
Add Gift Cards schema SQL (tables, company config, catalog seed)

Manual-apply script for Supabase: GiftCard/GiftCardMovement tables,
Company.GiftCardExpirationDays, and one seed Item per company so Gift
Card sale lines can reference a valid ItemId_FK.
EOF
)"
```

---

## Task 2: Database RPC functions

**Files:**
- Create: `docs/superpowers/sql/2026-07-28-02-gift-cards-functions.sql`

**Interfaces:**
- Consumes: tables from Task 1.
- Produces RPC functions consumed by Task 3's wrapper methods:
  - `create_giftcard_by_company(code text, amount double precision, companyid integer, expiresat timestamptz, invoiceid integer) returns text`
  - `get_giftcard_by_code(code text, companyid integer) returns table(giftcardid bigint, balance double precision, status text, expiresat timestamptz, issuedat timestamptz)`
  - `redeem_giftcard_by_company(code text, amount double precision, invoiceid integer, companyid integer) returns double precision`
  - `adjust_giftcard_by_company(giftcardid bigint, deltaamount double precision, reason text, companyid integer) returns double precision`
  - `void_giftcard_by_company(giftcardid bigint, reason text, companyid integer) returns text`
  - `list_giftcard_movements_by_company(giftcardid bigint, companyid integer) returns table(movementtype text, amount double precision, balanceafter double precision, invoiceid integer, reason text, createddatetime timestamptz)`
  - `get_giftcard_liability_by_company(companyid integer) returns double precision`
  - `get_giftcard_expiration_days_by_company(companyid integer) returns integer`

- [ ] **Step 1: Write the functions SQL file**

```sql
-- docs/superpowers/sql/2026-07-28-02-gift-cards-functions.sql
-- Gift Cards: funciones RPC. Ejecutar manualmente en el SQL Editor de Supabase
-- DESPUÉS de 2026-07-28-01-gift-cards-schema.sql. CREATE OR REPLACE es idempotente.

create or replace function public.create_giftcard_by_company(
    code text,
    amount double precision,
    companyid integer,
    expiresat timestamp with time zone,
    invoiceid integer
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
        "Code", "InitialAmount", "Balance", "Status", "ExpiresAt", "SoldInvoiceId", "CompanyId_FK"
    )
    values (
        code, amount, amount, 'activa', expiresat, invoiceid, companyid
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

create or replace function public.get_giftcard_by_code(code text, companyid integer)
returns table(
    giftcardid bigint,
    balance double precision,
    status text,
    expiresat timestamp with time zone,
    issuedat timestamp with time zone
)
language plpgsql
security definer
as $function$
begin
    return query
    select g."GiftCardId", g."Balance", g."Status", g."ExpiresAt", g."IssuedAt"
    from public."GiftCard" g
    where g."Code" = code and g."CompanyId_FK" = companyid;
end
$function$;

create or replace function public.redeem_giftcard_by_company(
    code text,
    amount double precision,
    invoiceid integer,
    companyid integer
)
returns double precision
language plpgsql
security definer
as $function$
declare
    v_giftcardid bigint;
    v_status text;
    v_expiresat timestamp with time zone;
    v_newbalance double precision;
begin
    select "GiftCardId", "Status", "ExpiresAt"
    into v_giftcardid, v_status, v_expiresat
    from public."GiftCard"
    where "Code" = code and "CompanyId_FK" = companyid
    for update;

    if v_giftcardid is null then
        raise exception 'Gift Card no encontrada';
    end if;

    if v_status <> 'activa' then
        raise exception 'Gift Card no disponible (estado: %)', v_status;
    end if;

    if v_expiresat is not null and v_expiresat < now() then
        raise exception 'Gift Card vencida';
    end if;

    update public."GiftCard"
    set "Balance" = "Balance" - amount,
        "Status" = case when "Balance" - amount <= 0 then 'agotada' else "Status" end
    where "GiftCardId" = v_giftcardid
    and "Balance" >= amount
    returning "Balance" into v_newbalance;

    if v_newbalance is null then
        raise exception 'Saldo insuficiente en la Gift Card';
    end if;

    insert into public."GiftCardMovement" (
        "GiftCardId_FK", "MovementType", "Amount", "BalanceAfter", "InvoiceId", "CompanyId_FK"
    )
    values (
        v_giftcardid, 'redencion', -amount, v_newbalance, invoiceid, companyid
    );

    return v_newbalance;
end
$function$;

create or replace function public.adjust_giftcard_by_company(
    giftcardid bigint,
    deltaamount double precision,
    reason text,
    companyid integer
)
returns double precision
language plpgsql
security definer
as $function$
declare
    v_newbalance double precision;
begin
    update public."GiftCard"
    set "Balance" = "Balance" + deltaamount,
        "Status" = case
            when "Balance" + deltaamount <= 0 then 'agotada'
            when "Status" = 'agotada' and "Balance" + deltaamount > 0 then 'activa'
            else "Status"
        end
    where "GiftCardId" = giftcardid
    and "CompanyId_FK" = companyid
    and "Balance" + deltaamount >= 0
    returning "Balance" into v_newbalance;

    if v_newbalance is null then
        raise exception 'No se pudo ajustar: la Gift Card no existe o el ajuste dejaría el saldo negativo';
    end if;

    insert into public."GiftCardMovement" (
        "GiftCardId_FK", "MovementType", "Amount", "BalanceAfter", "CompanyId_FK", "Reason"
    )
    values (
        giftcardid, 'ajuste', deltaamount, v_newbalance, companyid, reason
    );

    return v_newbalance;
end
$function$;

create or replace function public.void_giftcard_by_company(
    giftcardid bigint,
    reason text,
    companyid integer
)
returns text
language plpgsql
security definer
as $function$
declare
    v_balance double precision;
begin
    select "Balance" into v_balance
    from public."GiftCard"
    where "GiftCardId" = giftcardid and "CompanyId_FK" = companyid;

    if v_balance is null then
        raise exception 'Gift Card no encontrada';
    end if;

    update public."GiftCard"
    set "Status" = 'anulada', "Balance" = 0
    where "GiftCardId" = giftcardid and "CompanyId_FK" = companyid;

    insert into public."GiftCardMovement" (
        "GiftCardId_FK", "MovementType", "Amount", "BalanceAfter", "CompanyId_FK", "Reason"
    )
    values (
        giftcardid, 'anulacion', -v_balance, 0, companyid, reason
    );

    return 'Gift Card anulada correctamente';
end
$function$;

create or replace function public.list_giftcard_movements_by_company(giftcardid bigint, companyid integer)
returns table(
    movementtype text,
    amount double precision,
    balanceafter double precision,
    invoiceid integer,
    reason text,
    createddatetime timestamp with time zone
)
language plpgsql
security definer
as $function$
begin
    return query
    select m."MovementType", m."Amount", m."BalanceAfter", m."InvoiceId", m."Reason", m."CreatedDateTime"
    from public."GiftCardMovement" m
    where m."GiftCardId_FK" = giftcardid and m."CompanyId_FK" = companyid
    order by m."CreatedDateTime" desc;
end
$function$;

create or replace function public.get_giftcard_liability_by_company(companyid integer)
returns double precision
language plpgsql
security definer
as $function$
declare
    v_total double precision;
begin
    select coalesce(sum("Balance"), 0)
    into v_total
    from public."GiftCard"
    where "CompanyId_FK" = companyid and "Status" = 'activa';

    return v_total;
end
$function$;

create or replace function public.get_giftcard_expiration_days_by_company(companyid integer)
returns integer
language plpgsql
security definer
as $function$
declare
    v_days integer;
begin
    select "GiftCardExpirationDays" into v_days
    from public."Company"
    where "CompanyId" = companyid;

    return coalesce(v_days, 365);
end
$function$;
```

- [ ] **Step 2: Run it in Supabase and verify each function**

Run the file's contents in Supabase Dashboard → SQL Editor. Then, using a real `CompanyId` from your `"Company"` table (e.g. `4` for "Ammasth System"), run this end-to-end smoke test:

```sql
-- Debe devolver 'Gift Card creada correctamente'
select create_giftcard_by_company('TEST-0001', 10000, 4, now() + interval '365 days', null);

-- Debe devolver una fila con balance = 10000, status = 'activa'
select * from get_giftcard_by_code('TEST-0001', 4);

-- Debe devolver 4000 (10000 - 6000)
select redeem_giftcard_by_company('TEST-0001', 6000, null, 4);

-- Debe devolver una fila con balance = 4000, status = 'activa'
select * from get_giftcard_by_code('TEST-0001', 4);

-- Debe devolver 2 filas: 'emision' (amount 10000) y 'redencion' (amount -6000)
select * from list_giftcard_movements_by_company(
    (select giftcardid from get_giftcard_by_code('TEST-0001', 4)), 4
);

-- Debe devolver al menos 4000 (puede ser más si hay otras Gift Cards activas)
select get_giftcard_liability_by_company(4);

-- Debe devolver 'Gift Card anulada correctamente'
select void_giftcard_by_company(
    (select giftcardid from get_giftcard_by_code('TEST-0001', 4)), 'prueba de anulación', 4
);

-- Debe devolver 365 (o el valor que hayas configurado)
select get_giftcard_expiration_days_by_company(4);

-- Limpieza: borra los datos de prueba
delete from public."GiftCardMovement" where "GiftCardId_FK" = (select "GiftCardId" from public."GiftCard" where "Code" = 'TEST-0001' and "CompanyId_FK" = 4);
delete from public."GiftCard" where "Code" = 'TEST-0001' and "CompanyId_FK" = 4;
```

Confirm each result matches the comment above it before continuing.

- [ ] **Step 3: Commit**

```bash
git add docs/superpowers/sql/2026-07-28-02-gift-cards-functions.sql
git commit -m "$(cat <<'EOF'
Add Gift Cards RPC functions

create/get/redeem/adjust/void/list-movements/liability/expiration-days,
following the existing SECURITY DEFINER plpgsql convention used by every
other RPC in this project.
EOF
)"
```

---

## Task 3: `supabase.service.ts` wrapper methods

**Files:**
- Modify: `src/app/supabase.service.ts:1970-1971` (insert before the file's final closing `}`)

**Interfaces:**
- Consumes: RPC functions from Task 2.
- Produces (consumed by Tasks 4, 6, 9):
  - `createGiftCardByCompany(code: string, amount: number, companyId: number, expiresAt: string, invoiceId: number): Promise<string>`
  - `getGiftCardByCode(code: string, companyId: number): Promise<any[]>`
  - `redeemGiftCardByCompany(code: string, amount: number, invoiceId: number, companyId: number): Promise<number>`
  - `adjustGiftCardByCompany(giftCardId: number, deltaAmount: number, reason: string, companyId: number): Promise<number>`
  - `voidGiftCardByCompany(giftCardId: number, reason: string, companyId: number): Promise<string>`
  - `listGiftCardMovementsByCompany(giftCardId: number, companyId: number): Promise<any[]>`
  - `getGiftCardLiabilityByCompany(companyId: number): Promise<number>`
  - `getGiftCardExpirationDaysByCompany(companyId: number): Promise<number>`

- [ ] **Step 1: Add the wrapper methods**

Open `src/app/supabase.service.ts`. Find the end of the file:

```typescript
    async cancelInvoiceByCompany(custTransId: number, companyId: number, invoiceId: number, reason: string) {

    const { data, error } = await this.supabase.rpc('cancel_invoice_by_company', 
      {
        custtransid: custTransId,
        companyid: companyId,
        invoiceid: invoiceId,
        reason: reason
      });
    if (error) {
      console.error('Error al anular la factura:', error.message);
      throw error;
    }
    return data;
  }
}
```

Replace it with (adds the new methods right after `cancelInvoiceByCompany`, before the class's closing `}`):

```typescript
    async cancelInvoiceByCompany(custTransId: number, companyId: number, invoiceId: number, reason: string) {

    const { data, error } = await this.supabase.rpc('cancel_invoice_by_company', 
      {
        custtransid: custTransId,
        companyid: companyId,
        invoiceid: invoiceId,
        reason: reason
      });
    if (error) {
      console.error('Error al anular la factura:', error.message);
      throw error;
    }
    return data;
  }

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

  async getGiftCardByCode(code: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_giftcard_by_code',
      {
        code: code,
        companyid: companyId
      });
    if (error) {
      console.error('Error al consultar la Gift Card:', error.message);
      throw error;
    }
    return data;
  }

  async redeemGiftCardByCompany(code: string, amount: number, invoiceId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('redeem_giftcard_by_company',
      {
        code: code,
        amount: amount,
        invoiceid: invoiceId,
        companyid: companyId
      });
    if (error) {
      console.error('Error al redimir la Gift Card:', error.message);
      throw error;
    }
    return data;
  }

  async adjustGiftCardByCompany(giftCardId: number, deltaAmount: number, reason: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('adjust_giftcard_by_company',
      {
        giftcardid: giftCardId,
        deltaamount: deltaAmount,
        reason: reason,
        companyid: companyId
      });
    if (error) {
      console.error('Error al ajustar la Gift Card:', error.message);
      throw error;
    }
    return data;
  }

  async voidGiftCardByCompany(giftCardId: number, reason: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('void_giftcard_by_company',
      {
        giftcardid: giftCardId,
        reason: reason,
        companyid: companyId
      });
    if (error) {
      console.error('Error al anular la Gift Card:', error.message);
      throw error;
    }
    return data;
  }

  async listGiftCardMovementsByCompany(giftCardId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('list_giftcard_movements_by_company',
      {
        giftcardid: giftCardId,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener los movimientos de la Gift Card:', error.message);
      throw error;
    }
    return data;
  }

  async getGiftCardLiabilityByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_giftcard_liability_by_company',
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener el pasivo de Gift Cards:', error.message);
      throw error;
    }
    return data;
  }

  async getGiftCardExpirationDaysByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_giftcard_expiration_days_by_company',
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener los días de vencimiento de Gift Card:', error.message);
      throw error;
    }
    return data;
  }
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/app/supabase.service.ts
git commit -m "$(cat <<'EOF'
Add Gift Card RPC wrapper methods to SupabaseService

Thin wrappers around the new create/get/redeem/adjust/void/list-movements/
liability/expiration-days RPCs, following the file's existing pattern.
EOF
)"
```

---

## Task 4: Gift Card sale — `nueva-factura.component.ts` logic

**Files:**
- Modify: `src/app/facturacion/nueva-factura/nueva-factura.component.ts`

**Interfaces:**
- Consumes: `SupabaseService.getGiftCardByCode`, `createGiftCardByCompany`, `getGiftCardExpirationDaysByCompany` (Task 3).
- Produces: cart items shaped as `{ itemid: string, itemname: string, price: number, stock: null, quantity: 1, discount: 0, isGiftCardSale: true, giftCardCode: string }` pushed into `this.items`, consumed by Task 5's template and by the existing invoice-detail-creation loop.

- [ ] **Step 1: Add new component fields**

Find (around line 130-133):

```typescript
  bankNameList: any[] = [];
  bankName: string = '';
  nombreFactura: string = '';
  calculaiva: boolean = false;
```

Replace with:

```typescript
  bankNameList: any[] = [];
  bankName: string = '';
  nombreFactura: string = '';
  calculaiva: boolean = false;

  giftCardExpirationDays: number = 365;

  // Venta de Gift Card
  showSellGiftCardModal: boolean = false;
  sellGiftCardCode: string = '';
  sellGiftCardAmount: number | null = null;
  sellGiftCardError: string = '';
  isValidatingGiftCardSale: boolean = false;
```

- [ ] **Step 2: Load the company's Gift Card expiration days on init**

Find (around line 146-150):

```typescript
    await this.loadClients();
    await this.loadArticulos();
    await this.loadTipoClientes();
    await this.loadBanks();
    this.calculateTotals();
```

Replace with:

```typescript
    await this.loadClients();
    await this.loadArticulos();
    await this.loadTipoClientes();
    await this.loadBanks();
    this.giftCardExpirationDays = await this.supabase.getGiftCardExpirationDaysByCompany(this.companyId);
    this.calculateTotals();
```

- [ ] **Step 3: Fix `removeItem` for Gift Card sale lines**

Multiple Gift Card sale lines in the same cart share the same `itemid` (`'GIFTCARD-' || companyId`) but represent different physical cards, distinguished by `giftCardCode`. The existing `removeItem` filters by `itemid` alone, so without this fix, removing one Gift Card line would remove *all* Gift Card lines in the cart.

Find:

```typescript
  removeItem(item: any): void {
    this.items = this.items.filter(i => i.itemid !== item.itemid);
    this.calculateTotals();
  }
```

Replace with:

```typescript
  removeItem(item: any): void {
    if (item.isGiftCardSale) {
      this.items = this.items.filter(i => !(i.isGiftCardSale && i.giftCardCode === item.giftCardCode));
    } else {
      this.items = this.items.filter(i => i.itemid !== item.itemid);
    }
    this.calculateTotals();
  }
```

- [ ] **Step 4: Add Gift Card sale modal methods**

Find:

```typescript
  selectProduct(product: any) {
    if (product.stock <= 0) return;

    this.addOrIncrementItem(product);
    this.calculateTotals();

    // Close the modal after selecting a product
    this.closeProductModal();
  }
```

Replace with (adds three new methods right after `selectProduct`):

```typescript
  selectProduct(product: any) {
    if (product.stock <= 0) return;

    this.addOrIncrementItem(product);
    this.calculateTotals();

    // Close the modal after selecting a product
    this.closeProductModal();
  }

  openSellGiftCardModal(): void {
    this.sellGiftCardCode = '';
    this.sellGiftCardAmount = null;
    this.sellGiftCardError = '';
    this.showSellGiftCardModal = true;
  }

  closeSellGiftCardModal(): void {
    this.showSellGiftCardModal = false;
  }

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

- [ ] **Step 5: Exclude Gift Card sale lines from tax and keep them out of the discountable/taxable subtotal**

Find:

```typescript
  // Calculation Methods
  calculateTotals() {
  // Calculate subtotal without tax
  this.subtotalWithoutTax = this.items.reduce((sum, item) => {
    let priceWithoutTax;
    if (this.calculaiva)
      priceWithoutTax = this.getItemPriceWithoutTax(item);
    else
      priceWithoutTax = item.price;
    const discount = item.discount || 0;
    const discountedPrice = priceWithoutTax * (1 - discount/100);
    return sum + (item.quantity * discountedPrice);
  }, 0);
  
  // Apply global discount if any
  const afterGlobalDiscount = this.subtotalWithoutTax * (1 - this.discount / 100);
  this.subtotal = afterGlobalDiscount;
  this.totalTax = afterGlobalDiscount * 0.13;

  if (this.calculaiva) {
    this.total = afterGlobalDiscount + this.totalTax;
  } else {
    this.total = afterGlobalDiscount;
  }
  this.total = Math.round(this.total * 100) / 100;
```

Replace with:

```typescript
  // Calculation Methods
  calculateTotals() {
  // Las líneas de venta de Gift Card están exentas de impuesto y no participan
  // del descuento global: se suman aparte y se agregan al total ya calculado.
  const taxableItems = this.items.filter(item => !item.isGiftCardSale);
  const giftCardSaleItems = this.items.filter(item => item.isGiftCardSale);

  // Calculate subtotal without tax
  this.subtotalWithoutTax = taxableItems.reduce((sum, item) => {
    let priceWithoutTax;
    if (this.calculaiva)
      priceWithoutTax = this.getItemPriceWithoutTax(item);
    else
      priceWithoutTax = item.price;
    const discount = item.discount || 0;
    const discountedPrice = priceWithoutTax * (1 - discount/100);
    return sum + (item.quantity * discountedPrice);
  }, 0);

  const giftCardSaleTotal = giftCardSaleItems.reduce((sum, item) => sum + item.quantity * item.price, 0);

  // Apply global discount if any
  const afterGlobalDiscount = this.subtotalWithoutTax * (1 - this.discount / 100);
  this.totalTax = afterGlobalDiscount * 0.13;

  let totalTaxable;
  if (this.calculaiva) {
    totalTaxable = afterGlobalDiscount + this.totalTax;
  } else {
    totalTaxable = afterGlobalDiscount;
  }

  this.subtotal = afterGlobalDiscount + giftCardSaleTotal;
  this.total = totalTaxable + giftCardSaleTotal;
  this.total = Math.round(this.total * 100) / 100;
```

(The rest of `calculateTotals()` — the `'total' siempre representa...` comment and the `calculateChange()` call — stays unchanged below this point.)

- [ ] **Step 6: Skip the stock check for Gift Card sale lines**

Find:

```typescript
  // Validación previa (mitigación parcial de la falta de transacción): se verifica
  // el stock disponible ANTES de crear la cabecera para reducir el riesgo de quedar
  // con una factura a medio crear. La atomicidad real requiere un RPC transaccional.
  for (const item of this.items) {
    if (item.quantity > item.stock) {
      alert(`Stock insuficiente para "${item.itemname}". Disponible: ${item.stock}.`);
      return;
    }
  }
```

Replace with:

```typescript
  // Validación previa (mitigación parcial de la falta de transacción): se verifica
  // el stock disponible ANTES de crear la cabecera para reducir el riesgo de quedar
  // con una factura a medio crear. La atomicidad real requiere un RPC transaccional.
  // Las líneas de venta de Gift Card no tienen stock real, se excluyen de esta validación.
  for (const item of this.items) {
    if (!item.isGiftCardSale && item.quantity > item.stock) {
      alert(`Stock insuficiente para "${item.itemname}". Disponible: ${item.stock}.`);
      return;
    }
  }
```

- [ ] **Step 7: Skip tax and inventory movement for Gift Card sale lines in the invoice-detail loop, then activate sold Gift Cards**

Find:

```typescript
    for (const item of this.items) {
      const discountLocal = item.discount === null || item.discount === undefined ? 0 : item.discount;
      const cantidadConDescuento = item.quantity * (1 - (discountLocal / 100));
      const lineAmount = item.price * cantidadConDescuento;
      // Si el precio incluye IVA, el impuesto de la línea es la porción contenida en el
      // precio neto; si la empresa no calcula IVA, no se registra impuesto. Esto evita el
      // doble cobro que ocurría al aplicar 13% sobre el precio que ya incluía impuesto.
      const precioNeto = this.calculaiva ? item.price / 1.13 : item.price;
      const taxAmount = this.calculaiva ? (precioNeto * cantidadConDescuento * 0.13) : 0;
      const linea = await this.supabase.createInvoiceDetailByCompany(result, item.price, taxAmount, discountLocal, lineAmount,  item.quantity, item.itemid, this.companyId);
      if (linea !== 'Linea creada correctamente') {
        throw new Error(`Error al guardar el producto: ${item.itemname}`);
      }
      await this.createMovement(item.itemid, item.quantity, docType, formattedId);
    }

    const result2 = await this.supabase.updateSequenceByCompany("Factura", this.companyId);
```

Replace with:

```typescript
    for (const item of this.items) {
      const discountLocal = item.discount === null || item.discount === undefined ? 0 : item.discount;
      const cantidadConDescuento = item.quantity * (1 - (discountLocal / 100));
      const lineAmount = item.price * cantidadConDescuento;
      // Si el precio incluye IVA, el impuesto de la línea es la porción contenida en el
      // precio neto; si la empresa no calcula IVA, no se registra impuesto. Esto evita el
      // doble cobro que ocurría al aplicar 13% sobre el precio que ya incluía impuesto.
      // Las líneas de venta de Gift Card están exentas de impuesto sin importar CalculaIVA.
      const precioNeto = (this.calculaiva && !item.isGiftCardSale) ? item.price / 1.13 : item.price;
      const taxAmount = (this.calculaiva && !item.isGiftCardSale) ? (precioNeto * cantidadConDescuento * 0.13) : 0;
      const linea = await this.supabase.createInvoiceDetailByCompany(result, item.price, taxAmount, discountLocal, lineAmount,  item.quantity, item.itemid, this.companyId);
      if (linea !== 'Linea creada correctamente') {
        throw new Error(`Error al guardar el producto: ${item.itemname}`);
      }
      if (!item.isGiftCardSale) {
        await this.createMovement(item.itemid, item.quantity, docType, formattedId);
      }
    }

    // Activar las Gift Cards vendidas en esta factura, ya con el InvoiceId real.
    const giftCardExpiresAt = this.calculateDueDate(this.giftCardExpirationDays);
    for (const item of this.items.filter(i => i.isGiftCardSale)) {
      await this.supabase.createGiftCardByCompany(item.giftCardCode, item.price, this.companyId, giftCardExpiresAt, result);
    }

    const result2 = await this.supabase.updateSequenceByCompany("Factura", this.companyId);
```

- [ ] **Step 8: Type-check**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: no errors. (Task 5 adds the template controls these fields/methods need — the component will compile even before that, since template bindings aren't checked by `tsc`.)

- [ ] **Step 9: Commit**

```bash
git add src/app/facturacion/nueva-factura/nueva-factura.component.ts
git commit -m "$(cat <<'EOF'
Add Gift Card sale logic to nueva-factura

Sells a Gift Card as a special tax-exempt cart line (reusing the existing
items[]/invoice-detail/receipt pipeline), activating it via
create_giftcard_by_company once the invoice is created.
EOF
)"
```

---

## Task 5: Gift Card sale — `nueva-factura.component.html` UI

**Files:**
- Modify: `src/app/facturacion/nueva-factura/nueva-factura.component.html`

**Interfaces:**
- Consumes: fields/methods from Task 4 (`showSellGiftCardModal`, `sellGiftCardCode`, `sellGiftCardAmount`, `sellGiftCardError`, `isValidatingGiftCardSale`, `openSellGiftCardModal()`, `closeSellGiftCardModal()`, `addGiftCardSale()`, and the `isGiftCardSale` flag on cart items).

- [ ] **Step 1: Add the "Vender Gift Card" button next to "Buscar Producto"**

Find:

```html
              <button 
                (click)="openProductModal()" 
                [disabled]="esDevolucion"
                class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center transition-all duration-200 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                Buscar Producto
              </button>
            </div>
          </div>
```

Replace with:

```html
              <button 
                (click)="openProductModal()" 
                [disabled]="esDevolucion"
                class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center transition-all duration-200 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                Buscar Producto
              </button>
              <button 
                (click)="openSellGiftCardModal()" 
                [disabled]="esDevolucion"
                class="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center transition-all duration-200 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Vender Gift Card
              </button>
            </div>
          </div>
```

- [ ] **Step 2: Guard the "Disponible" (stock) cell and disable quantity/discount for Gift Card sale rows**

Find:

```html
                  <td class="px-4 py-3">
                    <span class="px-2 py-1 rounded-full text-xs font-medium" [ngClass]="{
                      'bg-green-900 text-green-200': item.stock > 10,
                      'bg-yellow-900 text-yellow-200': item.stock > 0 && item.stock <= 10,
                      'bg-red-900 text-red-200': item.stock <= 0
                    }">{{item.stock}}</span>
                  </td>
                  <td class="px-4 py-3">
                    <div class="flex items-center space-x-2">
                      <input 
                        type="number" 
                        [(ngModel)]="item.quantity" 
                        (keydown.enter)="focusNextRow(i)"
                        placeholder="Cant."
                        (ngModelChange)="calculateTotals()"
                        class="w-16 bg-gray-700 text-center rounded px-2 py-1 border border-gray-600 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                        min="1"
                        [max]="item.stock">
                    </div>
                  </td>
                  <!-- Discount column -->
                  <td class="px-4 py-3">
                    <input 
                      type="number" 
                      [(ngModel)]="item.discount" 
                      (ngModelChange)="calculateTotals()"
                      placeholder="0%"
                      class="w-16 bg-gray-700 text-center rounded px-2 py-1 border border-gray-600 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                      min="0"
                      max="100">
                  </td>
```

Replace with:

```html
                  <td class="px-4 py-3">
                    <span *ngIf="!item.isGiftCardSale" class="px-2 py-1 rounded-full text-xs font-medium" [ngClass]="{
                      'bg-green-900 text-green-200': item.stock > 10,
                      'bg-yellow-900 text-yellow-200': item.stock > 0 && item.stock <= 10,
                      'bg-red-900 text-red-200': item.stock <= 0
                    }">{{item.stock}}</span>
                    <span *ngIf="item.isGiftCardSale" class="px-2 py-1 rounded-full text-xs font-medium bg-purple-900 text-purple-200">Gift Card</span>
                  </td>
                  <td class="px-4 py-3">
                    <div class="flex items-center space-x-2">
                      <input 
                        type="number" 
                        [(ngModel)]="item.quantity" 
                        (keydown.enter)="focusNextRow(i)"
                        placeholder="Cant."
                        (ngModelChange)="calculateTotals()"
                        [disabled]="item.isGiftCardSale"
                        class="w-16 bg-gray-700 text-center rounded px-2 py-1 border border-gray-600 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                        min="1"
                        [max]="item.stock">
                    </div>
                  </td>
                  <!-- Discount column -->
                  <td class="px-4 py-3">
                    <input 
                      type="number" 
                      [(ngModel)]="item.discount" 
                      (ngModelChange)="calculateTotals()"
                      placeholder="0%"
                      [disabled]="item.isGiftCardSale"
                      class="w-16 bg-gray-700 text-center rounded px-2 py-1 border border-gray-600 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                      min="0"
                      max="100">
                  </td>
```

- [ ] **Step 3: Add the "Vender Gift Card" modal**

Find:

```html
<!-- Payment Modal -->
  <div *ngIf="showPaymentModal" class="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
```

Replace with (adds the new modal right before the Payment Modal):

```html
<!-- Sell Gift Card Modal -->
  <div *ngIf="showSellGiftCardModal" class="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
    <div class="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
      <div class="fixed inset-0 bg-slate-900/50 dark:bg-black/70 backdrop-blur-[1px] transition-opacity" aria-hidden="true" (click)="closeSellGiftCardModal()"></div>
      <div class="inline-block align-bottom bg-slate-100 dark:bg-gray-800 rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-md sm:w-full border border-gray-700 relative z-[9999]">
        <div class="bg-slate-100 dark:bg-gray-800 px-4 pt-5 pb-4 sm:p-6">
          <div class="flex justify-between items-center mb-4">
            <h3 class="text-xl leading-6 font-medium text-sky-600 dark:text-sky-400" id="modal-title">Vender Gift Card</h3>
            <button type="button" class="rounded-full p-1 hover:bg-gray-700 focus:outline-none transition-colors" (click)="closeSellGiftCardModal()">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-slate-600 dark:text-gray-400 hover:text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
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
        </div>
        <div class="bg-slate-100 dark:bg-gray-900 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse border-t border-slate-200 dark:border-gray-800">
          <button type="button"
            [disabled]="isValidatingGiftCardSale"
            class="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-purple-600 text-base font-medium text-white hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50"
            (click)="addGiftCardSale()">
            Agregar a la Factura
          </button>
          <button type="button"
            class="mt-3 w-full inline-flex justify-center rounded-md border border-gray-700 shadow-sm px-4 py-2 bg-slate-100 dark:bg-gray-800 text-base font-medium text-slate-700 dark:text-gray-300 hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
            (click)="closeSellGiftCardModal()">
            Cancelar
          </button>
        </div>
      </div>
    </div>
  </div>

<!-- Payment Modal -->
  <div *ngIf="showPaymentModal" class="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
```

- [ ] **Step 4: Manual verification — sell a Gift Card**

Run: `npm start`, open the app, log in, go to Facturación → Nueva Factura.

1. Select any client.
2. Click "Vender Gift Card". Enter code `MANUAL-TEST-001` and amount `15000`. Click "Agregar a la Factura".
3. Confirm a row appears in the Productos table showing "Gift Card - MANUAL-TEST-001", quantity locked at 1, a purple "Gift Card" badge instead of a stock count, and price ₡15,000.
4. Confirm the "Resumen de Factura" total includes the ₡15,000 and (if the company has `CalculaIVA` on) that the IVA line does **not** increase because of this line.
5. Click "Vender Gift Card" again and try entering `MANUAL-TEST-001` again — confirm it's rejected with "Este código ya fue agregado a esta factura."
6. Remove the Gift Card row via the trash icon — confirm it's removed without affecting any other cart lines.

- [ ] **Step 5: Commit**

```bash
git add src/app/facturacion/nueva-factura/nueva-factura.component.html
git commit -m "$(cat <<'EOF'
Add Gift Card sale UI to nueva-factura

"Vender Gift Card" button + modal, plus cart-row guards so Gift Card
sale lines show a badge instead of stock and lock quantity/discount.
EOF
)"
```

---

## Task 6: Gift Card redemption — `nueva-factura.component.ts` logic

**Files:**
- Modify: `src/app/facturacion/nueva-factura/nueva-factura.component.ts`

**Interfaces:**
- Consumes: `SupabaseService.getGiftCardByCode`, `redeemGiftCardByCompany` (Task 3).
- Produces: fields/methods consumed by Task 7's template: `metodoPagoGiftCard`, `montoGiftCard`, `referenceGiftCard`, `giftCardRedeemBalance`, `giftCardRedeemError`, `isValidatingGiftCardRedeem`, `validarGiftCardRedencion()`.

- [ ] **Step 1: Add redemption fields**

Find (this is right after the fields added in Task 4, Step 1):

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
  sellGiftCardError: string = '';
  isValidatingGiftCardSale: boolean = false;

  // Redención de Gift Card (pago)
  metodoPagoGiftCard: boolean = false;
  montoGiftCard: number = 0;
  referenceGiftCard: string = '';
  giftCardRedeemBalance: number | null = null;
  giftCardRedeemError: string = '';
  isValidatingGiftCardRedeem: boolean = false;
```

- [ ] **Step 2: Reset redemption fields when the payment modal opens/closes**

Find:

```typescript
  async openPaymentModal() {
    if (!this.selectedClient || this.items.length === 0) return;
    this.metodoPagoEfectivo = false;
    this.metodoPagoSinpe = false;
    this.metodoPagoTarjeta = false;
    this.metodoPagoTransferencia = false;
    this.montoEfectivo = 0;
    this.montoSinpe = 0;
    this.montoTarjeta = 0;
    this.montoTransferencia = 0;
    this.referenceSinpe = '';
    this.referenceTarjeta = '';
    this.referenceTransferencia = '';
    await this.loadSaldoAFavor();
    this.showPaymentModal = true;
    this.paymentMethod = '';
    this.cashAmount = 0;
    this.cashChange = 0;
    this.referenceNumber = '';
    this.usarSaldoAFavor = false;
  }
```

Replace with:

```typescript
  async openPaymentModal() {
    if (!this.selectedClient || this.items.length === 0) return;
    this.metodoPagoEfectivo = false;
    this.metodoPagoSinpe = false;
    this.metodoPagoTarjeta = false;
    this.metodoPagoTransferencia = false;
    this.metodoPagoGiftCard = false;
    this.montoEfectivo = 0;
    this.montoSinpe = 0;
    this.montoTarjeta = 0;
    this.montoTransferencia = 0;
    this.montoGiftCard = 0;
    this.referenceSinpe = '';
    this.referenceTarjeta = '';
    this.referenceTransferencia = '';
    this.referenceGiftCard = '';
    this.giftCardRedeemBalance = null;
    this.giftCardRedeemError = '';
    await this.loadSaldoAFavor();
    this.showPaymentModal = true;
    this.paymentMethod = '';
    this.cashAmount = 0;
    this.cashChange = 0;
    this.referenceNumber = '';
    this.usarSaldoAFavor = false;
  }
```

- [ ] **Step 3: Reset redemption fields on close**

Find:

```typescript
  closePaymentModal() {
    this.showPaymentModal = false;
    this.usarSaldoAFavor = false;
    this.transSaldoAFavorList = [];
    this.saldoAFavor = 0;
    this.saldoAplicado = 0;

    this.montoEfectivo = 0;
    this.montoSinpe = 0;
    this.montoTarjeta = 0;
    this.montoTransferencia = 0;
    this.referenceSinpe = '';
    this.referenceTarjeta = '';
    this.referenceTransferencia = '';

    this.metodoPagoEfectivo = false;
    this.metodoPagoSinpe = false;
    this.metodoPagoTarjeta = false;
    this.metodoPagoTransferencia = false;

    this.payAsContado = false;
  }
```

Replace with:

```typescript
  closePaymentModal() {
    this.showPaymentModal = false;
    this.usarSaldoAFavor = false;
    this.transSaldoAFavorList = [];
    this.saldoAFavor = 0;
    this.saldoAplicado = 0;

    this.montoEfectivo = 0;
    this.montoSinpe = 0;
    this.montoTarjeta = 0;
    this.montoTransferencia = 0;
    this.montoGiftCard = 0;
    this.referenceSinpe = '';
    this.referenceTarjeta = '';
    this.referenceTransferencia = '';
    this.referenceGiftCard = '';
    this.giftCardRedeemBalance = null;
    this.giftCardRedeemError = '';

    this.metodoPagoEfectivo = false;
    this.metodoPagoSinpe = false;
    this.metodoPagoTarjeta = false;
    this.metodoPagoTransferencia = false;
    this.metodoPagoGiftCard = false;

    this.payAsContado = false;
  }
```

- [ ] **Step 4: Handle unchecking the Gift Card payment method, and include it in the `paymentMethod` priority chain**

Find:

```typescript
  onPaymentMethodChange(method: string): void {
    // Resetear el monto correspondiente si se desmarca la opción
    if (method === 'efectivo' && !this.metodoPagoEfectivo) {
      this.montoEfectivo = 0;
    } else if (method === 'sinpe' && !this.metodoPagoSinpe) {
      this.montoSinpe = 0;
      this.referenceSinpe = '';
    } else if (method === 'tarjeta' && !this.metodoPagoTarjeta) {
      this.montoTarjeta = 0;
    } else if (method === 'transferencia' && !this.metodoPagoTransferencia) {
      this.montoTransferencia = 0;
      this.referenceTransferencia = '';
    }
```

Replace with:

```typescript
  onPaymentMethodChange(method: string): void {
    // Resetear el monto correspondiente si se desmarca la opción
    if (method === 'efectivo' && !this.metodoPagoEfectivo) {
      this.montoEfectivo = 0;
    } else if (method === 'sinpe' && !this.metodoPagoSinpe) {
      this.montoSinpe = 0;
      this.referenceSinpe = '';
    } else if (method === 'tarjeta' && !this.metodoPagoTarjeta) {
      this.montoTarjeta = 0;
    } else if (method === 'transferencia' && !this.metodoPagoTransferencia) {
      this.montoTransferencia = 0;
      this.referenceTransferencia = '';
    } else if (method === 'giftcard' && !this.metodoPagoGiftCard) {
      this.montoGiftCard = 0;
      this.referenceGiftCard = '';
      this.giftCardRedeemBalance = null;
      this.giftCardRedeemError = '';
    }
```

Find:

```typescript
    // Actualizar el paymentMethod para mantener compatibilidad con la lógica existente
    if (this.metodoPagoEfectivo) {
      this.paymentMethod = 'efectivo';
    } else if (this.metodoPagoSinpe) {
      this.paymentMethod = 'sinpe';
    } else if (this.metodoPagoTarjeta) {
      this.paymentMethod = 'tarjeta';
    } else if (this.metodoPagoTransferencia) {
      this.paymentMethod = 'transferencia';
    } else {
      this.paymentMethod = '';
    }
```

Replace with:

```typescript
    // Actualizar el paymentMethod para mantener compatibilidad con la lógica existente
    if (this.metodoPagoEfectivo) {
      this.paymentMethod = 'efectivo';
    } else if (this.metodoPagoSinpe) {
      this.paymentMethod = 'sinpe';
    } else if (this.metodoPagoTarjeta) {
      this.paymentMethod = 'tarjeta';
    } else if (this.metodoPagoTransferencia) {
      this.paymentMethod = 'transferencia';
    } else if (this.metodoPagoGiftCard) {
      this.paymentMethod = 'giftcard';
    } else {
      this.paymentMethod = '';
    }
```

- [ ] **Step 5: Add the code-validation method**

Find (this is right after the methods added in Task 4, Step 4):

```typescript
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

Replace with (adds `validarGiftCardRedencion` right after `addGiftCardSale`):

```typescript
      this.calculateTotals();
      this.closeSellGiftCardModal();
    } catch (error) {
      console.error('Error al validar la Gift Card:', error);
      this.sellGiftCardError = 'Ocurrió un error al validar el código. Intente de nuevo.';
    } finally {
      this.isValidatingGiftCardSale = false;
    }
  }

  async validarGiftCardRedencion(): Promise<void> {
    this.giftCardRedeemError = '';
    this.giftCardRedeemBalance = null;

    if (!this.referenceGiftCard) {
      this.giftCardRedeemError = 'Ingrese un código.';
      return;
    }

    this.isValidatingGiftCardRedeem = true;
    try {
      const result = await this.supabase.getGiftCardByCode(this.referenceGiftCard, this.companyId);
      if (!result || result.length === 0) {
        this.giftCardRedeemError = 'Gift Card no encontrada.';
        return;
      }

      const giftCard = result[0];
      if (giftCard.status === 'anulada') {
        this.giftCardRedeemError = 'Gift Card anulada.';
        return;
      }
      if (giftCard.status === 'agotada' || giftCard.balance <= 0) {
        this.giftCardRedeemError = 'Esta Gift Card no tiene saldo disponible.';
        return;
      }
      if (giftCard.expiresat && new Date(giftCard.expiresat) < new Date()) {
        this.giftCardRedeemError = 'Gift Card vencida el ' + new Date(giftCard.expiresat).toLocaleDateString('es-CR') + '.';
        return;
      }

      this.giftCardRedeemBalance = giftCard.balance;
      const montoRestante = this.getPayableAmount() - this.cashAmount;
      this.montoGiftCard = Math.min(giftCard.balance, montoRestante > 0 ? montoRestante : this.getPayableAmount());
      this.calcularTotalPagos();
    } catch (error) {
      console.error('Error al validar la Gift Card:', error);
      this.giftCardRedeemError = 'Ocurrió un error al validar el código. Intente de nuevo.';
    } finally {
      this.isValidatingGiftCardRedeem = false;
    }
  }
```

- [ ] **Step 6: Include Gift Card in the total-paid calculation**

Find:

```typescript
calcularTotalPagos(): void {
  this.cashAmount = this.montoEfectivo + this.montoSinpe + this.montoTarjeta + this.montoTransferencia;
  this.calculateChange();
}
```

Replace with:

```typescript
calcularTotalPagos(): void {
  this.cashAmount = this.montoEfectivo + this.montoSinpe + this.montoTarjeta + this.montoTransferencia + this.montoGiftCard;
  this.calculateChange();
}
```

- [ ] **Step 7: Include Gift Card in payment validation**

Find:

```typescript
  const hayMetodoPago = this.metodoPagoEfectivo || this.metodoPagoSinpe || this.metodoPagoTarjeta || this.metodoPagoTransferencia;

  if (!this.usarSaldoAFavor) {
    if (this.selectedClient && this.selectedClient.customertype.toLowerCase() === 'crédito' && !this.payAsContado) {
      return true;
    }
    
    // Verificar que el monto total cubra el pago requerido
    if (hayMetodoPago) {
      // Verificar que cada método de pago tenga su referencia si es necesario
      if (this.metodoPagoSinpe && !this.referenceSinpe) return false;
      if (this.metodoPagoTarjeta && !this.referenceTarjeta) return false;
      if (this.metodoPagoTransferencia && !this.referenceTransferencia) return false;
```

Replace with:

```typescript
  const hayMetodoPago = this.metodoPagoEfectivo || this.metodoPagoSinpe || this.metodoPagoTarjeta || this.metodoPagoTransferencia || this.metodoPagoGiftCard;

  if (!this.usarSaldoAFavor) {
    if (this.selectedClient && this.selectedClient.customertype.toLowerCase() === 'crédito' && !this.payAsContado) {
      return true;
    }
    
    // Verificar que el monto total cubra el pago requerido
    if (hayMetodoPago) {
      // Verificar que cada método de pago tenga su referencia si es necesario
      if (this.metodoPagoSinpe && !this.referenceSinpe) return false;
      if (this.metodoPagoTarjeta && !this.referenceTarjeta) return false;
      if (this.metodoPagoTransferencia && !this.referenceTransferencia) return false;
      if (this.metodoPagoGiftCard && (!this.referenceGiftCard || this.giftCardRedeemBalance === null || this.giftCardRedeemError)) return false;
```

- [ ] **Step 8: Redeem the Gift Card and record the payment split, in both `createPayment` branches**

Find (first occurrence, inside the `usarSaldoAFavor` branch):

```typescript
      if (this.montoTransferencia > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Transferencia', this.montoTransferencia, this.companyId, '');
        if (this.paymentMethod === '')
          this.paymentMethod = 'Transferencia';
        else
          this.paymentMethod += ', Transferencia';
      }
    }

    const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Vale de pago', this.saldoAplicado, this.companyId, '');
```

Replace with:

```typescript
      if (this.montoTransferencia > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Transferencia', this.montoTransferencia, this.companyId, '');
        if (this.paymentMethod === '')
          this.paymentMethod = 'Transferencia';
        else
          this.paymentMethod += ', Transferencia';
      }
      if (this.montoGiftCard > 0) {
        await this.supabase.redeemGiftCardByCompany(this.referenceGiftCard, this.montoGiftCard, invoiceid, this.companyId);
        await this.supabase.createPaymentSplitByCompany(result, 'Tarjeta de Regalo', this.montoGiftCard, this.companyId, this.referenceGiftCard);
        if (this.paymentMethod === '')
          this.paymentMethod = 'Tarjeta de Regalo';
        else
          this.paymentMethod += ', Tarjeta de Regalo';
      }
    }

    const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Vale de pago', this.saldoAplicado, this.companyId, '');
```

Find (second occurrence, inside the `else` / non-`usarSaldoAFavor` branch):

```typescript
      if (this.montoTransferencia > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Transferencia', this.montoTransferencia, this.companyId, '');
        if (this.paymentMethod === '')
          this.paymentMethod = 'Transferencia';
        else
          this.paymentMethod += ', Transferencia';
      }
    }
  }
}
```

Replace with:

```typescript
      if (this.montoTransferencia > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Transferencia', this.montoTransferencia, this.companyId, '');
        if (this.paymentMethod === '')
          this.paymentMethod = 'Transferencia';
        else
          this.paymentMethod += ', Transferencia';
      }
      if (this.montoGiftCard > 0) {
        await this.supabase.redeemGiftCardByCompany(this.referenceGiftCard, this.montoGiftCard, invoiceid, this.companyId);
        await this.supabase.createPaymentSplitByCompany(result, 'Tarjeta de Regalo', this.montoGiftCard, this.companyId, this.referenceGiftCard);
        if (this.paymentMethod === '')
          this.paymentMethod = 'Tarjeta de Regalo';
        else
          this.paymentMethod += ', Tarjeta de Regalo';
      }
    }
  }
}
```

> Note: this mirrors the pre-existing "no real DB transaction" limitation already acknowledged in this file's own comments (Task 4, Step 6). If `redeemGiftCardByCompany` throws (e.g. the card was redeemed elsewhere a second earlier), `completePayment()`'s existing outer `try/catch` shows the generic error alert — same behavior as any other payment-split failure today. This is not a new gap introduced by this plan.

- [ ] **Step 9: Type-check**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: no errors.

- [ ] **Step 10: Commit**

```bash
git add src/app/facturacion/nueva-factura/nueva-factura.component.ts
git commit -m "$(cat <<'EOF'
Add Gift Card redemption logic to nueva-factura

Validates a scanned/typed code against the live balance, applies it as
a capped split-tender payment method, and redeems it atomically via
redeem_giftcard_by_company when the invoice is completed.
EOF
)"
```

---

## Task 7: Gift Card redemption — `nueva-factura.component.html` UI

**Files:**
- Modify: `src/app/facturacion/nueva-factura/nueva-factura.component.html`

**Interfaces:**
- Consumes: fields/methods from Task 6 (`metodoPagoGiftCard`, `montoGiftCard`, `referenceGiftCard`, `giftCardRedeemBalance`, `giftCardRedeemError`, `isValidatingGiftCardRedeem`, `validarGiftCardRedencion()`).

- [ ] **Step 1: Add the "Gift Card" payment-method card**

Find:

```html
              <label class="relative flex items-center justify-center cursor-pointer">
                <input 
                  type="checkbox" 
                  [(ngModel)]="metodoPagoTransferencia" 
                  class="sr-only peer"
                  (change)="onPaymentMethodChange('transferencia')">
                <div class="w-full py-3 bg-slate-100 dark:bg-gray-800 border-2 border-gray-700 rounded-lg peer-checked:border-blue-500 peer-checked:bg-blue-900 flex flex-col items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-slate-600 dark:text-gray-400 peer-checked:text-blue-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                  </svg>
                  <span class="mt-1 text-sm text-slate-700 dark:text-gray-300">Transferencia Bancaria</span>
                </div>
              </label>
            </div>
          </div>
```

Replace with:

```html
              <label class="relative flex items-center justify-center cursor-pointer">
                <input 
                  type="checkbox" 
                  [(ngModel)]="metodoPagoTransferencia" 
                  class="sr-only peer"
                  (change)="onPaymentMethodChange('transferencia')">
                <div class="w-full py-3 bg-slate-100 dark:bg-gray-800 border-2 border-gray-700 rounded-lg peer-checked:border-blue-500 peer-checked:bg-blue-900 flex flex-col items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-slate-600 dark:text-gray-400 peer-checked:text-blue-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                  </svg>
                  <span class="mt-1 text-sm text-slate-700 dark:text-gray-300">Transferencia Bancaria</span>
                </div>
              </label>

              <label class="relative flex items-center justify-center cursor-pointer">
                <input 
                  type="checkbox" 
                  [(ngModel)]="metodoPagoGiftCard" 
                  class="sr-only peer"
                  (change)="onPaymentMethodChange('giftcard')">
                <div class="w-full py-3 bg-slate-100 dark:bg-gray-800 border-2 border-gray-700 rounded-lg peer-checked:border-blue-500 peer-checked:bg-blue-900 flex flex-col items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-slate-600 dark:text-gray-400 peer-checked:text-blue-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <span class="mt-1 text-sm text-slate-700 dark:text-gray-300">Gift Card</span>
                </div>
              </label>
            </div>
          </div>
```

- [ ] **Step 2: Add the code/amount block and its "Resumen de Pagos" line**

Find:

```html
            <div *ngIf="metodoPagoTransferencia" class="mb-3">
              <label for="montoTransferencia" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Monto Transferencia</label>
              <div class="relative">
                <div class="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                  <span class="text-slate-600 dark:text-gray-400">₡</span>
                </div>
                <input 
                  type="number" 
                  id="montoTransferencia" 
                  [(ngModel)]="montoTransferencia"
                  (ngModelChange)="calcularTotalPagos()"
                  class="w-full bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 pl-8 pr-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="0.00"
                  min="0"
                  step="100">
              </div>
              <div class="mt-2">
                <label for="referenceTransferencia" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Número de Transferencia</label>
                <input 
                  type="text" 
                  id="referenceTransferencia" 
                  [(ngModel)]="referenceTransferencia"
                  class="w-full bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 px-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Ej: TR-123456">
              </div>
            </div>
            <div class="mt-4 bg-slate-50 dark:bg-gray-900 p-3 rounded-lg border border-slate-200 dark:border-gray-700">
              <div class="text-sm font-medium text-sky-600 dark:text-sky-400 mb-2">Resumen de Pagos</div>
              <div class="space-y-1">
                <div *ngIf="metodoPagoEfectivo" class="flex justify-between">
                  <span class="text-slate-600 dark:text-gray-400">Efectivo:</span>
                  <span class="text-white">₡{{ montoEfectivo | number }}</span>
                </div>
                <div *ngIf="metodoPagoSinpe" class="flex justify-between">
                  <span class="text-slate-600 dark:text-gray-400">SINPE:</span>
                  <span class="text-white">₡{{ montoSinpe | number }}</span>
                </div>
                <div *ngIf="metodoPagoTarjeta" class="flex justify-between">
                  <span class="text-slate-600 dark:text-gray-400">Tarjeta:</span>
                  <span class="text-white">₡{{ montoTarjeta | number }}</span>
                </div>
                <div *ngIf="metodoPagoTransferencia" class="flex justify-between">
                  <span class="text-slate-600 dark:text-gray-400">Transferencia:</span>
                  <span class="text-white">₡{{ montoTransferencia | number }}</span>
                </div>
                <div class="border-t border-gray-700 my-1 pt-1 flex justify-between font-medium">
```

Replace with:

```html
            <div *ngIf="metodoPagoTransferencia" class="mb-3">
              <label for="montoTransferencia" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Monto Transferencia</label>
              <div class="relative">
                <div class="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                  <span class="text-slate-600 dark:text-gray-400">₡</span>
                </div>
                <input 
                  type="number" 
                  id="montoTransferencia" 
                  [(ngModel)]="montoTransferencia"
                  (ngModelChange)="calcularTotalPagos()"
                  class="w-full bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 pl-8 pr-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="0.00"
                  min="0"
                  step="100">
              </div>
              <div class="mt-2">
                <label for="referenceTransferencia" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Número de Transferencia</label>
                <input 
                  type="text" 
                  id="referenceTransferencia" 
                  [(ngModel)]="referenceTransferencia"
                  class="w-full bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 px-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Ej: TR-123456">
              </div>
            </div>

            <div *ngIf="metodoPagoGiftCard" class="mb-3">
              <label for="referenceGiftCard" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Código de Gift Card</label>
              <div class="flex space-x-2">
                <input 
                  type="text" 
                  id="referenceGiftCard" 
                  [(ngModel)]="referenceGiftCard"
                  (keydown.enter)="validarGiftCardRedencion()"
                  class="flex-1 bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 px-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Escanear o digitar código">
                <button 
                  type="button"
                  (click)="validarGiftCardRedencion()"
                  [disabled]="isValidatingGiftCardRedeem || !referenceGiftCard"
                  class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed">
                  Validar
                </button>
              </div>
              <p *ngIf="giftCardRedeemError" class="text-xs mt-1 text-red-400">{{ giftCardRedeemError }}</p>
              <p *ngIf="giftCardRedeemBalance !== null && !giftCardRedeemError" class="text-xs mt-1 text-green-400">
                Saldo disponible: ₡{{ giftCardRedeemBalance | number }}
              </p>
              <div *ngIf="giftCardRedeemBalance !== null && !giftCardRedeemError" class="mt-2">
                <label for="montoGiftCard" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Monto a Aplicar</label>
                <div class="relative">
                  <div class="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                    <span class="text-slate-600 dark:text-gray-400">₡</span>
                  </div>
                  <input 
                    type="number" 
                    id="montoGiftCard" 
                    [(ngModel)]="montoGiftCard"
                    (ngModelChange)="calcularTotalPagos()"
                    class="w-full bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 pl-8 pr-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    min="0"
                    [max]="giftCardRedeemBalance"
                    step="100">
                </div>
              </div>
            </div>

            <div class="mt-4 bg-slate-50 dark:bg-gray-900 p-3 rounded-lg border border-slate-200 dark:border-gray-700">
              <div class="text-sm font-medium text-sky-600 dark:text-sky-400 mb-2">Resumen de Pagos</div>
              <div class="space-y-1">
                <div *ngIf="metodoPagoEfectivo" class="flex justify-between">
                  <span class="text-slate-600 dark:text-gray-400">Efectivo:</span>
                  <span class="text-white">₡{{ montoEfectivo | number }}</span>
                </div>
                <div *ngIf="metodoPagoSinpe" class="flex justify-between">
                  <span class="text-slate-600 dark:text-gray-400">SINPE:</span>
                  <span class="text-white">₡{{ montoSinpe | number }}</span>
                </div>
                <div *ngIf="metodoPagoTarjeta" class="flex justify-between">
                  <span class="text-slate-600 dark:text-gray-400">Tarjeta:</span>
                  <span class="text-white">₡{{ montoTarjeta | number }}</span>
                </div>
                <div *ngIf="metodoPagoTransferencia" class="flex justify-between">
                  <span class="text-slate-600 dark:text-gray-400">Transferencia:</span>
                  <span class="text-white">₡{{ montoTransferencia | number }}</span>
                </div>
                <div *ngIf="metodoPagoGiftCard" class="flex justify-between">
                  <span class="text-slate-600 dark:text-gray-400">Gift Card:</span>
                  <span class="text-white">₡{{ montoGiftCard | number }}</span>
                </div>
                <div class="border-t border-gray-700 my-1 pt-1 flex justify-between font-medium">
```

- [ ] **Step 3: Manual verification — redeem a Gift Card**

Using the Gift Card sold in Task 5, Step 4 (`MANUAL-TEST-001`, ₡15,000 balance):

1. Start a **new** invoice for any client, add a product whose total is less than ₡15,000 (e.g. ₡5,000).
2. Open "Procesar Pago", check "Gift Card", enter `MANUAL-TEST-001`, click "Validar".
3. Confirm "Saldo disponible: ₡15,000" appears and "Monto a Aplicar" auto-fills with the invoice total (capped at the balance).
4. Click "Completar Pago". Confirm the invoice completes successfully.
5. Re-open payment validation for a new invoice with the same code (`MANUAL-TEST-001`) — confirm the balance now shows ₡15,000 minus what was just redeemed (e.g. ₡10,000).
6. Try validating a nonexistent code (e.g. `DOES-NOT-EXIST`) — confirm "Gift Card no encontrada." appears and the amount field never shows up.

- [ ] **Step 4: Commit**

```bash
git add src/app/facturacion/nueva-factura/nueva-factura.component.html
git commit -m "$(cat <<'EOF'
Add Gift Card redemption UI to nueva-factura

New "Gift Card" payment-method card with code validation and a
balance-capped amount field, mirroring the existing split-tender blocks.
EOF
)"
```

---

## Task 8: Reporting — `reporte-general` breakdown for Gift Card payments

**Files:**
- Modify: `src/app/reportes/reporte-general/reporte-general.component.ts`
- Modify: `src/app/reportes/reporte-general/reporte-general.component.html`

**Interfaces:**
- Consumes: `PaymentSplit` rows with `PaymentType = 'Tarjeta de Regalo'`, already grouped generically by `get_total_by_payment_by_company` (no RPC change needed — confirmed from its body in Task discovery: it does `group by t1."PaymentType"` with no allow-list).

- [ ] **Step 1: Track the Gift Card payment total**

Find:

```typescript
  montoEfectivo: number = 0;
  montoTarjeta: number = 0;
  montoSinpe: number = 0;
  montoTransferencia: number = 0;
```

Replace with:

```typescript
  montoEfectivo: number = 0;
  montoTarjeta: number = 0;
  montoSinpe: number = 0;
  montoTransferencia: number = 0;
  montoGiftCard: number = 0;
```

Find:

```typescript
      this.montoEfectivo = 0;
      this.montoTarjeta = 0;
      this.montoSinpe = 0;
      this.montoTransferencia = 0;
      this.montoNC = 0;
```

Replace with:

```typescript
      this.montoEfectivo = 0;
      this.montoTarjeta = 0;
      this.montoSinpe = 0;
      this.montoTransferencia = 0;
      this.montoGiftCard = 0;
      this.montoNC = 0;
```

Find:

```typescript
        } else if (payment.doctype === 'Transferencia') {
          this.montoTransferencia = payment.amount;
        } else if (payment.doctype === 'Vale de pago') {
          this.montoNC = payment.amount;
        }
```

Replace with:

```typescript
        } else if (payment.doctype === 'Transferencia') {
          this.montoTransferencia = payment.amount;
        } else if (payment.doctype === 'Tarjeta de Regalo') {
          this.montoGiftCard = payment.amount;
        } else if (payment.doctype === 'Vale de pago') {
          this.montoNC = payment.amount;
        }
```

- [ ] **Step 2: Allow the transaction-detail modal to fetch Gift Card payments**

Find:

```typescript
      if (type === 'Efectivo' || type === 'Tarjeta' || type === 'SINPE' || type === 'Transferencia' || type === 'Vale de pago') {
```

Replace with:

```typescript
      if (type === 'Efectivo' || type === 'Tarjeta' || type === 'SINPE' || type === 'Transferencia' || type === 'Tarjeta de Regalo' || type === 'Vale de pago') {
```

- [ ] **Step 3: Show it in the template**

Find:

```html
                <p class="text-sm text-slate-600 dark:text-gray-400 cursor-pointer hover:text-slate-700 dark:text-gray-300" (click)="showTransactions('Vale de pago')">Vales de pago: <span class="text-indigo-200">₡{{montoNC | number }}</span></p>
```

Replace with:

```html
                <p class="text-sm text-slate-600 dark:text-gray-400 cursor-pointer hover:text-slate-700 dark:text-gray-300" (click)="showTransactions('Vale de pago')">Vales de pago: <span class="text-indigo-200">₡{{montoNC | number }}</span></p>
                <p class="text-sm text-slate-600 dark:text-gray-400 cursor-pointer hover:text-slate-700 dark:text-gray-300" (click)="showTransactions('Tarjeta de Regalo')">Gift Cards: <span class="text-indigo-200">₡{{montoGiftCard | number }}</span></p>
```

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: no errors.

- [ ] **Step 5: Manual verification**

Run: `npm start`, go to Reportes → Reporte General for today's date. After completing the Task 7 redemption test, confirm a "Gift Cards: ₡10,000" (or whatever amount was redeemed) line appears under "Ingresos por Método de Pago" (or equivalent section), and clicking it opens the transaction-detail modal listing that payment.

> Note: `cierre-caja.component.ts`'s `loadPayments()` intentionally only branches on `'Efectivo' | 'Tarjeta' | 'SINPE' | 'Transferencia'` and silently drops any other `PaymentType` — this is the **existing** behavior for `'Vale de pago'` too (it's not shown in cierre-caja, only in reporte-general). This plan follows that same precedent and does **not** add `'Tarjeta de Regalo'` to `cierre-caja`, since Gift Card redemptions aren't physical cash/card to reconcile at closing, exactly like the existing customer-credit payments.

- [ ] **Step 6: Commit**

```bash
git add src/app/reportes/reporte-general/reporte-general.component.ts src/app/reportes/reporte-general/reporte-general.component.html
git commit -m "$(cat <<'EOF'
Show Gift Card payments in reporte-general

Adds a "Gift Cards" breakdown line next to "Vales de pago", following
the same doctype-branch pattern already used for the other payment types.
EOF
)"
```

---

## Task 9: Gift Card admin panel

**Files:**
- Create: `src/app/gift-cards/gift-cards.component.ts`
- Create: `src/app/gift-cards/gift-cards.component.html`
- Create: `src/app/gift-cards/gift-cards.component.scss`
- Modify: `src/app/app.routes.ts`
- Modify: `src/app/dashboard/dashboard/dashboard.component.html`

**Interfaces:**
- Consumes: `SupabaseService.getGiftCardByCode`, `listGiftCardMovementsByCompany`, `adjustGiftCardByCompany`, `voidGiftCardByCompany`, `getGiftCardLiabilityByCompany` (Task 3).

- [ ] **Step 1: Create the component (search, movements, adjust, void, liability)**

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

  searchCode: string = '';
  searchError: string = '';
  isSearching: boolean = false;

  selectedGiftCard: any = null;
  movements: any[] = [];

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
  }

  async loadLiability(): Promise<void> {
    this.liability = await this.supabase.getGiftCardLiabilityByCompany(this.companyId);
  }

  async buscarGiftCard(): Promise<void> {
    this.searchError = '';
    this.selectedGiftCard = null;
    this.movements = [];

    if (!this.searchCode) {
      this.searchError = 'Ingrese un código.';
      return;
    }

    this.isSearching = true;
    try {
      const result = await this.supabase.getGiftCardByCode(this.searchCode, this.companyId);
      if (!result || result.length === 0) {
        this.searchError = 'Gift Card no encontrada.';
        return;
      }
      this.selectedGiftCard = { ...result[0], code: this.searchCode };
      this.movements = await this.supabase.listGiftCardMovementsByCompany(this.selectedGiftCard.giftcardid, this.companyId);
    } catch (error) {
      console.error('Error al buscar la Gift Card:', error);
      this.searchError = 'Ocurrió un error al buscar la Gift Card.';
    } finally {
      this.isSearching = false;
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
      await this.buscarGiftCard();
      await this.loadLiability();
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
      await this.buscarGiftCard();
      await this.loadLiability();
    } catch (error: any) {
      console.error('Error al anular la Gift Card:', error);
      this.voidError = error?.message || 'Ocurrió un error al anular la Gift Card.';
    }
  }
}
```

- [ ] **Step 2: Create the template**

```html
<!-- src/app/gift-cards/gift-cards.component.html -->
<div class="app-shell p-6">
  <div class="max-w-4xl mx-auto">
    <div class="flex justify-between items-center mb-6">
      <h1 class="text-3xl font-bold text-sky-600 dark:text-sky-400">Gift Cards</h1>
      <button [routerLink]="['/dashboard']" class="app-nav-btn">Volver al Panel</button>
    </div>

    <div class="app-card p-4 mb-6 border-l-4 border-purple-500">
      <p class="text-slate-600 dark:text-gray-400 text-sm">Saldo total pendiente en Gift Cards activas</p>
      <p class="text-2xl font-bold text-purple-500">₡{{ liability | number }}</p>
    </div>

    <div class="app-card p-6 mb-6">
      <label for="searchCode" class="block text-sm font-medium text-sky-600 dark:text-sky-400 mb-1">Buscar por código</label>
      <div class="flex space-x-2">
        <input
          type="text"
          id="searchCode"
          [(ngModel)]="searchCode"
          (keydown.enter)="buscarGiftCard()"
          class="flex-1 bg-slate-100 dark:bg-gray-800 border border-gray-700 rounded-lg py-2 px-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="Escanear o digitar código">
        <button
          type="button"
          (click)="buscarGiftCard()"
          [disabled]="isSearching"
          class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
          Buscar
        </button>
      </div>
      <p *ngIf="searchError" class="text-xs mt-2 text-red-400">{{ searchError }}</p>
    </div>

    <div *ngIf="selectedGiftCard" class="app-card p-6 mb-6">
      <div class="flex justify-between items-start mb-4">
        <div>
          <p class="text-xl font-medium text-white">{{ selectedGiftCard.code }}</p>
          <p class="text-sm text-slate-600 dark:text-gray-400">Estado: {{ selectedGiftCard.status }}</p>
          <p class="text-sm text-slate-600 dark:text-gray-400" *ngIf="selectedGiftCard.expiresat">
            Vence: {{ selectedGiftCard.expiresat | date:'dd/MM/yyyy' }}
          </p>
        </div>
        <p class="text-2xl font-bold text-green-400">₡{{ selectedGiftCard.balance | number }}</p>
      </div>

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
      <div class="overflow-x-auto">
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

- [ ] **Step 3: Create the (empty) stylesheet**

```scss
// src/app/gift-cards/gift-cards.component.scss
```

- [ ] **Step 4: Register the route**

Find (in `src/app/app.routes.ts`):

```typescript
import { GastosVariosComponent } from './gastos/gastos-varios/gastos-varios.component';
```

Replace with:

```typescript
import { GastosVariosComponent } from './gastos/gastos-varios/gastos-varios.component';
import { GiftCardsComponent } from './gift-cards/gift-cards.component';
```

Find:

```typescript
    {
      path: 'gastos-varios',
      component: GastosVariosComponent,
      canActivate: [AuthGuard]
    },
    {
      path: '**',
      redirectTo: ''
    }
  ];
```

Replace with:

```typescript
    {
      path: 'gastos-varios',
      component: GastosVariosComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'gift-cards',
      component: GiftCardsComponent,
      canActivate: [AuthGuard]
    },
    {
      path: '**',
      redirectTo: ''
    }
  ];
```

- [ ] **Step 5: Add the dashboard tile**

Find (in `src/app/dashboard/dashboard/dashboard.component.html`):

```html
        <div [routerLink]="['/gastos-varios']" class="app-tile">
          <div class="flex items-center justify-between mb-4">
            <div class="app-icon-wrap">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8 text-sky-600 dark:text-sky-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
          <h2 class="text-xl font-semibold text-sky-600 dark:text-sky-400 mb-2">Gastos</h2>
          <p class="text-slate-600 dark:text-gray-400 text-sm">Gestiona los gastos varios del negocio</p>
        </div>
      </div>
    </div>
  </div>
```

Replace with:

```html
        <div [routerLink]="['/gastos-varios']" class="app-tile">
          <div class="flex items-center justify-between mb-4">
            <div class="app-icon-wrap">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8 text-sky-600 dark:text-sky-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
          <h2 class="text-xl font-semibold text-sky-600 dark:text-sky-400 mb-2">Gastos</h2>
          <p class="text-slate-600 dark:text-gray-400 text-sm">Gestiona los gastos varios del negocio</p>
        </div>
        <div [routerLink]="['/gift-cards']" class="app-tile">
          <div class="flex items-center justify-between mb-4">
            <div class="app-icon-wrap">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8 text-sky-600 dark:text-sky-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
          </div>
          <h2 class="text-xl font-semibold text-sky-600 dark:text-sky-400 mb-2">Gift Cards</h2>
          <p class="text-slate-600 dark:text-gray-400 text-sm">Consulta, ajusta o anula Gift Cards</p>
        </div>
      </div>
    </div>
  </div>
```

- [ ] **Step 6: Type-check**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: no errors.

- [ ] **Step 7: Manual verification**

Run: `npm start`. From the Panel de Control, click the new "Gift Cards" tile. Search for `MANUAL-TEST-001` (from Tasks 5/7): confirm balance, status, and movement history (`emision` then `redencion`) display correctly. Click "Ajustar Saldo", add ₡1,000 with a reason, confirm the balance updates and a new `ajuste` row appears. Click "Anular", confirm it, confirm status becomes `anulada` and balance becomes ₡0. Confirm the "Saldo total pendiente" figure at the top decreases accordingly.

- [ ] **Step 8: Commit**

```bash
git add src/app/gift-cards/ src/app/app.routes.ts src/app/dashboard/dashboard/dashboard.component.html
git commit -m "$(cat <<'EOF'
Add Gift Cards admin panel

Search by code, view balance/status/movement history, adjust balance,
void, and see total outstanding Gift Card liability. New dashboard tile
and /gift-cards route.
EOF
)"
```

---

## Task 10: Full end-to-end verification

**Files:** none (verification only).

- [ ] **Step 1: Full production build**

Run: `ng build`
Expected: build succeeds with no errors (warnings about bundle size, if any, are pre-existing and not a blocker).

- [ ] **Step 2: End-to-end manual walkthrough**

With `npm start` running, in a single session:

1. **Sell two Gift Cards in one invoice:** new invoice, select a client, add one real product, click "Vender Gift Card" twice with two different codes (e.g. `E2E-CARD-A` ₡5,000 and `E2E-CARD-B` ₡8,000). Confirm both appear as separate rows and the total reflects product + both cards. Complete the payment with Efectivo. Confirm the printed receipt shows both Gift Card lines.
2. **Redeem across the payable amount:** new invoice, add products totaling ₡3,000, pay with Gift Card `E2E-CARD-A` (balance ₡5,000) — confirm the suggested amount is capped at ₡3,000 (not the full ₡5,000) and the invoice completes with ₡2,000 left on the card (verify via the Gift Cards admin panel).
3. **Insufficient balance:** new invoice, add products totaling more than `E2E-CARD-B`'s remaining balance, try to redeem it, manually raise "Monto a Aplicar" above the shown balance — confirm the input's `max` prevents it, and if bypassed, confirm `redeem_giftcard_by_company` still rejects it server-side (check the browser console / network tab for the thrown error on submit).
4. **Expired card:** in Supabase SQL Editor, run `update public."GiftCard" set "ExpiresAt" = now() - interval '1 day' where "Code" = 'E2E-CARD-A';`, then try to redeem it — confirm "Gift Card vencida" appears.
5. **Voided card:** in the Gift Cards admin panel, void `E2E-CARD-B`, then try to redeem it in a new invoice — confirm "Gift Card anulada" appears.
6. **Reporting:** open Reportes → Reporte General for today, confirm the "Gift Cards" line reflects the total redeemed across steps 1-3, and clicking it lists the matching transactions.

- [ ] **Step 3: Clean up test data**

```sql
-- Ejecutar en Supabase SQL Editor para limpiar los datos de prueba de este plan
delete from public."GiftCardMovement" where "GiftCardId_FK" in (
    select "GiftCardId" from public."GiftCard" where "Code" in ('MANUAL-TEST-001', 'E2E-CARD-A', 'E2E-CARD-B')
);
delete from public."GiftCard" where "Code" in ('MANUAL-TEST-001', 'E2E-CARD-A', 'E2E-CARD-B');
```

(Leave the test invoices/products in place — those follow the same "test data in prod" tradeoff as any other manual QA on this app, which has no separate staging environment per `environment.development.ts` pointing at the same Supabase project.)
