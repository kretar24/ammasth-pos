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
