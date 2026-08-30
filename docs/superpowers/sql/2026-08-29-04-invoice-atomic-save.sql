-- docs/superpowers/sql/2026-08-29-04-invoice-atomic-save.sql
-- Guardado atómico de factura: cabecera + CustTrans + líneas en una sola transacción,
-- con el consecutivo generado DENTRO del RPC (bloqueo de fila sobre SysSequence) para
-- que dos terminales no puedan tomar el mismo número. Además se agrega un UNIQUE
-- (CompanyId_FK, InvoiceConsecutive) como red de seguridad.
--
-- Ejecutar manualmente en el SQL Editor de Supabase. Idempotente: se puede correr más
-- de una vez. Desplegar junto con el frontend que llama create_invoice_with_details_by_company.
--
-- Las funciones viejas (create_invoice_by_company, create_invoice_detail_by_company) se
-- dejan intactas a propósito: este script es aditivo y de menor riesgo.

-- ---------------------------------------------------------------------------
-- 1) DIAGNÓSTICO: consecutivos duplicados por compañía que YA existen.
--    Si esta consulta devuelve filas, hay que limpiarlas ANTES de continuar
--    (el bloque DO de abajo aborta el script mientras existan).
-- ---------------------------------------------------------------------------
select
    "CompanyId_FK",
    "InvoiceConsecutive",
    count(*)              as veces,
    array_agg("InvoiceId" order by "InvoiceId") as invoice_ids
from public."Invoice"
group by "CompanyId_FK", "InvoiceConsecutive"
having count(*) > 1
order by "CompanyId_FK", "InvoiceConsecutive";

-- ---------------------------------------------------------------------------
-- 2) Guarda: aborta con un mensaje claro si todavía hay duplicados.
-- ---------------------------------------------------------------------------
do $$
declare
    v_dups int;
begin
    select count(*) into v_dups
    from (
        select 1
        from public."Invoice"
        group by "CompanyId_FK", "InvoiceConsecutive"
        having count(*) > 1
    ) d;

    if v_dups > 0 then
        raise exception
            'Hay % combinaciones (CompanyId_FK, InvoiceConsecutive) duplicadas. Limpiar antes de aplicar el UNIQUE (ver consulta de diagnóstico arriba).',
            v_dups;
    end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 3) UNIQUE (CompanyId_FK, InvoiceConsecutive). Postgres no tiene
--    "ADD CONSTRAINT IF NOT EXISTS", así que se chequea el catálogo.
-- ---------------------------------------------------------------------------
do $$
begin
    if not exists (
        select 1
        from pg_constraint
        where conname = 'Invoice_Company_Consecutive_key'
          and conrelid = 'public."Invoice"'::regclass
    ) then
        alter table public."Invoice"
            add constraint "Invoice_Company_Consecutive_key"
            unique ("CompanyId_FK", "InvoiceConsecutive");
    end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 4) RPC: cabecera + CustTrans + líneas en una sola transacción.
--    "lines" es un jsonb array de objetos:
--      { "salesprice": number, "taxamount": number, "discount": number,
--        "lineamount": number, "quantity": number, "itemid": text }
--    Devuelve: { "invoice_id": bigint, "invoice_consecutive": "FAC-000000123" }
-- ---------------------------------------------------------------------------
create or replace function public.create_invoice_with_details_by_company(
    customerid bigint,
    subtotal float,
    discount float,
    tax float,
    total float,
    invoicetype text,
    pendingamount float,
    companyid int,
    paymenttype text,
    doctype text,
    duedate timestamptz,
    lines jsonb,
    sequencename text default 'Factura',
    consecutiveprefix text default 'FAC-'
)
returns json
language plpgsql
security definer
as $function$
declare
    v_next        bigint;
    v_used        bigint;
    v_consecutive text;
    v_invoice_id  bigint;
    v_line        jsonb;
begin
    -- Lee + incrementa la secuencia en ESTA misma transacción. El UPDATE bloquea la
    -- fila de SysSequence, así que dos ventas concurrentes se serializan aquí y no
    -- pueden tomar el mismo número. El número a usar es el valor PREVIO al incremento
    -- (igual semántica que el flujo actual: get_sequence_num_by_company + luego update).
    update public."SysSequence"
    set "Sequence" = "Sequence" + 1
    where "SequenceName" = sequencename
      and "CompanyId_FK" = companyid
    returning "Sequence" into v_next;

    if v_next is null then
        raise exception 'No existe la secuencia "%" para la compañía %', sequencename, companyid;
    end if;

    v_used := v_next - 1;
    v_consecutive := consecutiveprefix || lpad(v_used::text, 9, '0');

    -- Cabecera
    insert into public."Invoice" (
        "Processed",
        "Printed",
        "SalesAmount",
        "DiscoutAmount",
        "TaxAmount",
        "FreightAmount",
        "TotalAmount",
        "CompanyId_FK",
        "CustomerId_FK",
        "InvoiceType",
        "InvoiceConsecutive",
        "PaymentType",
        "DueDate"
    )
    values (
        true,
        true,
        subtotal,
        discount,
        tax,
        0,
        total,
        companyid,
        customerid,
        invoicetype,
        v_consecutive,
        paymenttype,
        duedate
    )
    returning "InvoiceId" into v_invoice_id;

    -- Transacción de cliente
    insert into public."CustTrans" (
        "DocuRef",
        "Amount",
        "PendingAmount",
        "CompanyId_FK",
        "CustomerId_FK",
        "OrigDocument",
        "DocType",
        "DueDate"
    )
    values (
        '',
        total,
        pendingamount,
        companyid,
        customerid,
        v_invoice_id,
        doctype,
        duedate
    );

    -- Líneas
    for v_line in
        select value from jsonb_array_elements(coalesce(lines, '[]'::jsonb))
    loop
        insert into public."InvoiceDetail" (
            "InvoiceId_FK",
            "SalesPrice",
            "TaxAmount",
            "Discount",
            "LineAmount",
            "Quantity",
            "ItemId_FK",
            "ReturnItem",
            "CompanyId_FK"
        )
        values (
            v_invoice_id,
            (v_line->>'salesprice')::float8,
            (v_line->>'taxamount')::float8,
            (v_line->>'discount')::float8,
            (v_line->>'lineamount')::float8,
            (v_line->>'quantity')::bigint,
            (v_line->>'itemid')::text,
            false,
            companyid
        );
    end loop;

    return json_build_object(
        'invoice_id', v_invoice_id,
        'invoice_consecutive', v_consecutive
    );
end
$function$;

-- Fuerza a PostgREST a recargar su caché de esquema.
notify pgrst, 'reload schema';
