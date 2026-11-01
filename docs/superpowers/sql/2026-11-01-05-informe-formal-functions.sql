-- docs/superpowers/sql/2026-11-01-05-informe-formal-functions.sql
-- Funciones de respaldo para el "Informe Financiero Formal" (módulo de Reportes).
-- A diferencia de las funciones que ya usa el dashboard de reportes (que no filtran
-- ventas anuladas), estas 3 funciones excluyen ventas/apartados anulados
-- (Invoice.AnnulmentDate is not null) y todo lo derivado de ellos, porque este
-- informe está pensado para entregarse a bancos/proveedores.
--
-- Ejecutar manualmente en el SQL Editor de Supabase (proyecto AMMASTH).
-- Idempotente: usa CREATE OR REPLACE, se puede correr más de una vez.
-- No modifica ninguna función existente — es 100% aditivo:
--   get_total_sales_for_report_by_company, get_total_by_payment_by_company,
--   get_transactions_by_date_by_type_by_company y get_total_payments_by_document_by_company
--   siguen intactas y el dashboard actual sigue funcionando exactamente igual que hoy.
--
-- Reglas de exclusión de anulados (ver docs/superpowers/specs/2026-11-01-reporte-financiero-formal-design.md):
--   - Listado de facturas: se excluye la factura/apartado si Invoice.AnnulmentDate no es null.
--   - Resumen por método de pago: un pago se excluye solo si TODOS los documentos a los que
--     se aplicó (vía su(s) fila(s) "Recibo" en CustTrans) están anulados. Si no se puede
--     resolver el documento de un Recibo, o el pago no tiene ninguna fila Recibo asociada,
--     se incluye (no hay evidencia de que esté anulado).
--   - Listado de recibos de abono: se excluye el recibo si el documento de crédito/apartado
--     al que abona está anulado.

-- ---------------------------------------------------------------------------
-- 1) Listado de facturas del periodo (sin líneas de producto), excluyendo anuladas.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_invoices_for_formal_report_by_company(companyid integer, datefrom timestamp with time zone, dateto timestamp with time zone, doctype text)
 RETURNS TABLE(cedula text, nombre_cliente text, documento text, fecha timestamp without time zone, monto double precision)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    RETURN QUERY
    select  t2."Cedula",
            t2."CustomerName",
            t3."InvoiceConsecutive",
            t1."CreatedDateTime" AT TIME ZONE 'America/Guatemala',
            t1."Amount"
    from    public."CustTrans" t1
    join    public."Customer" t2
    on      t2."CustomerId" = t1."CustomerId_FK"
    and     t2."CompanyId_FK" = companyid
    join    public."Invoice" t3
    on      t3."InvoiceId" = t1."OrigDocument"
    and     t3."CompanyId_FK" = companyid
    where  (t1."CreatedDateTime" AT TIME ZONE 'America/Guatemala')::date  <= (dateto AT TIME ZONE 'America/Guatemala')::date
    and     (t1."CreatedDateTime" AT TIME ZONE 'America/Guatemala')::date  >= (datefrom AT TIME ZONE 'America/Guatemala')::date
    and     t1."CompanyId_FK" = companyid
    and     t1."DocType" = doctype
    and     t3."AnnulmentDate" is null;
END
$function$;

-- ---------------------------------------------------------------------------
-- 2) Resumen por método de pago del periodo, excluyendo pagos cuyos documentos
--    estén todos anulados (ver regla de "pago aplicado a varios documentos" arriba).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_payments_for_formal_report_by_company(companyid integer, datefrom timestamp with time zone, dateto timestamp with time zone)
 RETURNS TABLE(amount double precision, doctype text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    RETURN QUERY
    select  sum(t1."Amount"), t1."PaymentType"
    from    public."PaymentSplit" t1
    join    public."Payment" t2
    on      t2."PaymentId" = t1."PaymentId_FK"
    where  (t1."CreatedDateTime" AT TIME ZONE 'America/Guatemala')::date  <= (dateto AT TIME ZONE 'America/Guatemala')::date
    and     (t1."CreatedDateTime" AT TIME ZONE 'America/Guatemala')::date  >= (datefrom AT TIME ZONE 'America/Guatemala')::date
    and     t1."CompanyId_FK" = companyid
    and     not (
                exists (
                    select 1 from public."CustTrans" r
                    where r."DocType" = 'Recibo' and r."OrigDocument" = t2."PaymentId"
                )
                and not exists (
                    select 1
                    from    public."CustTrans" r
                    left join public."Invoice" inv
                    on      inv."InvoiceId" = (case when r."DocuRef" ~ '^[0-9]+$' then r."DocuRef"::bigint else null end)
                    where   r."DocType" = 'Recibo'
                    and     r."OrigDocument" = t2."PaymentId"
                    and     (inv."InvoiceId" is null or inv."AnnulmentDate" is null)
                )
            )
    group by t1."PaymentType";
END
$function$;

-- ---------------------------------------------------------------------------
-- 3) Listado de recibos de abono (crédito/apartado) del periodo, excluyendo los
--    que abonan a un documento anulado.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_receipts_for_formal_report_by_company(companyid integer, datefrom timestamp with time zone, dateto timestamp with time zone, doctype text)
 RETURNS TABLE(cedula text, nombre_cliente text, numero_recibo text, documento_referencia text, fecha timestamp without time zone, monto double precision)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    RETURN QUERY
    select  t2."Cedula",
            t2."CustomerName",
            pay."PaymentConsecutive",
            inv."InvoiceConsecutive",
            t1."CreatedDateTime" AT TIME ZONE 'America/Guatemala',
            t1."Amount"
    from    public."CustTrans" t1
    join    public."Customer" t2
    on      t2."CustomerId" = t1."CustomerId_FK"
    and     t2."CompanyId_FK" = companyid
    join    public."Payment" pay
    on      pay."PaymentId" = t1."OrigDocument"
    join    public."CustTrans" orig
    on      CAST(orig."OrigDocument" as text) = t1."DocuRef"
    and     orig."DocType" = doctype
    and     orig."CompanyId_FK" = companyid
    join    public."Invoice" inv
    on      inv."InvoiceId" = orig."OrigDocument"
    and     inv."CompanyId_FK" = companyid
    where   t1."DocType" = 'Recibo'
    and     t1."CompanyId_FK" = companyid
    and     (t1."CreatedDateTime" AT TIME ZONE 'America/Guatemala')::date  <= (dateto AT TIME ZONE 'America/Guatemala')::date
    and     (t1."CreatedDateTime" AT TIME ZONE 'America/Guatemala')::date  >= (datefrom AT TIME ZONE 'America/Guatemala')::date
    and     inv."AnnulmentDate" is null;
END
$function$;

-- ---------------------------------------------------------------------------
-- 4) Verificación opcional con datos reales (Compañía 3, apartado anulado
--    FAC-000003395 / InvoiceId 6416, creado 2026-07-27, anulado 2026-10-05).
--    Después de correr lo de arriba, estas dos consultas deben devolver vacío
--    (la venta y su pago inicial de ₡6,900 quedan excluidos):
-- ---------------------------------------------------------------------------
-- select * from get_invoices_for_formal_report_by_company(3, '2026-07-27T00:00:00-06'::timestamptz, '2026-07-27T23:59:59-06'::timestamptz, 'Apartado');
-- select * from get_payments_for_formal_report_by_company(3, '2026-07-27T00:00:00-06'::timestamptz, '2026-07-27T23:59:59-06'::timestamptz);
