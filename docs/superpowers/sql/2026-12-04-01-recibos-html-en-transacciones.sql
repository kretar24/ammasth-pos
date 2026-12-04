-- Reimpresión de recibos: get_all_transactions_by_customer_company ahora devuelve
-- el HTML guardado del recibo (Payment."HTMLReport") en la columna htmltoprint.
--
-- Antes la función no devolvía esa columna, por lo que transaction.htmltoprint llegaba
-- undefined al frontend y la copia salía en blanco.
--
-- Cambia el tipo de retorno (columna nueva al final), por eso se hace DROP + CREATE.
-- Ejecutar completo en el SQL Editor de Supabase (proyecto AMMASTH).

DROP FUNCTION IF EXISTS public.get_all_transactions_by_customer_company(bigint, integer);

CREATE OR REPLACE FUNCTION public.get_all_transactions_by_customer_company(customerid bigint, companyid integer)
 RETURNS TABLE(
    documentnum text,
    documentid bigint,
    annulation text,
    totalamount double precision,
    pendingamount double precision,
    doctype text,
    custtransid bigint,
    docuref text,
    createddatetime timestamp without time zone,
    itemdetails jsonb,
    duedate timestamp without time zone,
    htmltoprint text
 )
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    RETURN QUERY
    SELECT (
    CASE
        WHEN T1."DocType" = 'Factura Contado' THEN (
            SELECT TMP1."InvoiceConsecutive"
            FROM public."Invoice" TMP1
            WHERE TMP1."InvoiceId" = T1."OrigDocument"
        )
        WHEN T1."DocType" = 'Factura Crédito' THEN (
            SELECT TMP2."InvoiceConsecutive"
            FROM public."Invoice" TMP2
            WHERE TMP2."InvoiceId" = T1."OrigDocument"
        )
        WHEN T1."DocType" = 'Apartado' THEN (
            SELECT TMP2."InvoiceConsecutive"
            FROM public."Invoice" TMP2
            WHERE TMP2."InvoiceId" = T1."OrigDocument"
        )
        WHEN T1."DocType" = 'Recibo' THEN (
            SELECT TMP3."PaymentConsecutive"
            FROM public."Payment" TMP3
            WHERE TMP3."PaymentId" = T1."OrigDocument"
        )
        ELSE NULL
    END
    ) AS Document_Consecutive,
    T1."OrigDocument",
    CASE
        WHEN T1."DocType" IN ('Apartado') THEN (
            select  coalesce(tmp10."AnnulmentReason", '')
            from    public."Invoice" tmp10
            where   tmp10."InvoiceId" = T1."OrigDocument"
            and     tmp10."CompanyId_FK" = companyid
        )
        ELSE ''
    END AS Annulation,
    T1."Amount",
    CASE
        WHEN T1."PendingAmount" < 0 THEN 0
        ELSE T1."PendingAmount"
    END AS PendingAmount,
    T1."DocType",
    T1."CustTransId",
    T1."DocuRef",
    T1."CreatedDateTime" AT TIME ZONE 'America/Guatemala',
    CASE
        WHEN T1."DocType" IN ('Factura Contado', 'Factura Crédito', 'Apartado') THEN (
            SELECT jsonb_agg(jsonb_build_object(
                'itemid', id."ItemId_FK",
                'itemname', p."ItemName",
                'quantity', id."Quantity",
                'salesprice', id."SalesPrice",
                'subtotal', id."SalesPrice" * id."Quantity",
                'discount', id."Discount",
                'total', id."LineAmount"
            ))
            FROM    public."InvoiceDetail" id
            LEFT JOIN public."Item" p
            ON      id."ItemId_FK" = p."ItemId"
            WHERE   id."InvoiceId_FK" = T1."OrigDocument"
        )
        ELSE NULL
    END AS itemdetails,
    t1."DueDate" AT TIME ZONE 'America/Guatemala',
    CASE
        WHEN T1."DocType" = 'Recibo' THEN (
            SELECT NULLIF(TMP4."HTMLReport", '')
            FROM public."Payment" TMP4
            WHERE TMP4."PaymentId" = T1."OrigDocument"
        )
        ELSE NULL
    END AS htmltoprint
    FROM public."CustTrans" T1
    WHERE T1."CustomerId_FK" = customerid
    and T1."CompanyId_FK" = companyid
    order by t1."CreatedDateTime" desc;

END
$function$;
