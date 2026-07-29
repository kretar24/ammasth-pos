-- docs/superpowers/sql/2026-07-29-03-gift-cards-v2.sql
-- Gift Cards v2: campo Detail, fecha de vencimiento elegible (sin cambio de esquema,
-- ya se guardaba en ExpiresAt), y listado completo de tarjetas para el panel admin.
-- Ejecutar manualmente en el SQL Editor de Supabase, DESPUÉS de los dos scripts del v1
-- (2026-07-28-01 y 2026-07-28-02). Idempotente: se puede correr más de una vez.
--
-- IMPORTANTE: crear list_giftcards_by_company y agregar la columna "Detail" es
-- inofensivo en cualquier momento. create_giftcard_by_company también es seguro
-- para un frontend desactualizado en transición: el nuevo parámetro "detail" tiene
-- default null, así que una llamada vieja con 5 argumentos sigue resolviendo
-- correctamente contra la firma v2. get_giftcard_by_code tampoco rompe nada: su
-- lista de parámetros no cambió, solo gana una columna en el resultado, que un
-- frontend viejo que lee campos por nombre simplemente ignora. Ya no hay un
-- requisito estricto de desplegar el frontend en el mismo instante que este script,
-- aunque sigue siendo buena práctica correr ambos con poca separación entre sí.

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
    detail text default null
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

-- Fuerza a PostgREST a recargar su caché de esquema inmediatamente después de
-- los cambios de arriba (normalmente ocurre automático, esto es solo respaldo).
notify pgrst, 'reload schema';
