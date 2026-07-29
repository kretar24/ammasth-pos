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
