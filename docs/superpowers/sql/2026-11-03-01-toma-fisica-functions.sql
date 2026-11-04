-- docs/superpowers/sql/2026-11-03-01-toma-fisica-functions.sql
-- Esquema y funciones para la "Toma física de inventario" (módulo de Inventario).
-- 100% aditivo: no modifica ninguna tabla ni función existente. Usa el mismo
-- patrón de "ledger" ya usado por move_item_without_origin/move_item_without_destiny
-- (cada diferencia se inserta como una fila nueva en "Inventory", nunca se actualiza
-- una cantidad existente) y el mismo patrón de sesión+detalle que CashSession/
-- CashSessionCount/CashSessionCountDetail (conteo de efectivo en cierre de caja).
--
-- Ejecutar manualmente, de una sola vez, en el SQL Editor de Supabase (proyecto AMMASTH).
-- Las funciones son idempotentes (CREATE OR REPLACE); las tablas y el índice NO lo son
-- (usan IF NOT EXISTS, así que tampoco fallan si se corre más de una vez).
--
-- Ver docs/superpowers/specs/2026-11-03-toma-fisica-design.md para el detalle completo.

-- ---------------------------------------------------------------------------
-- 0) Tablas nuevas.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public."StockCount" (
  "StockCountId" bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "CompanyId_FK" bigint NOT NULL,
  "ItemCategoryId_FK" bigint NOT NULL REFERENCES public."ItemCategory"("ItemCategoryId"),
  "Status" text NOT NULL DEFAULT 'Abierta',
  "OpenedAt" timestamptz NOT NULL DEFAULT now(),
  "OpenedByEmail" text NOT NULL,
  "ClosedAt" timestamptz,
  "ClosedByEmail" text
);

-- Garantiza que no haya dos tomas físicas abiertas para la misma categoría/empresa.
CREATE UNIQUE INDEX IF NOT EXISTS "StockCount_open_category_unique"
  ON public."StockCount" ("CompanyId_FK", "ItemCategoryId_FK")
  WHERE "Status" = 'Abierta';

CREATE TABLE IF NOT EXISTS public."StockCountBatch" (
  "StockCountBatchId" bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "StockCountId_FK" bigint NOT NULL REFERENCES public."StockCount"("StockCountId"),
  "BatchNumber" integer NOT NULL,
  "RequestedQuantity" integer NOT NULL,
  "CreatedAt" timestamptz NOT NULL DEFAULT now(),
  "CreatedByEmail" text NOT NULL,
  "SavedAt" timestamptz
);

-- El PK real de "Item" es compuesto (ItemId, CompanyId_FK) -- un mismo código de
-- artículo puede repetirse entre compañías -- así que la referencia a "Item" debe
-- ser compuesta también, igual que ya hace "Inventory" ("Inventory_ItemId_FK_fkey").
CREATE TABLE IF NOT EXISTS public."StockCountBatchDetail" (
  "StockCountBatchDetailId" bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "StockCountBatchId_FK" bigint NOT NULL REFERENCES public."StockCountBatch"("StockCountBatchId"),
  "ItemId_FK" text NOT NULL,
  "CompanyId_FK" bigint NOT NULL REFERENCES public."Company"("CompanyId"),
  "SystemQuantity" double precision NOT NULL,
  "CountedQuantity" double precision,
  "AdjustmentApplied" boolean NOT NULL DEFAULT false,
  FOREIGN KEY ("ItemId_FK", "CompanyId_FK") REFERENCES public."Item"("ItemId", "CompanyId_FK")
);

-- ---------------------------------------------------------------------------
-- 1) ¿Hay una toma física abierta para esta categoría? (bloquea crear otra / permite "continuar")
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_open_stock_count_by_category(companyid bigint, itemcategoryid bigint)
 RETURNS TABLE(stockcountid bigint, openedat timestamptz, openedbyemail text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN QUERY
  SELECT t1."StockCountId", t1."OpenedAt", t1."OpenedByEmail"
  FROM public."StockCount" t1
  WHERE t1."CompanyId_FK" = companyid
    AND t1."ItemCategoryId_FK" = itemcategoryid
    AND t1."Status" = 'Abierta';
END
$function$;

-- ---------------------------------------------------------------------------
-- 2) Crear una toma física nueva. Si ya hay una abierta para esa categoría,
--    el índice único de "StockCount" hace fallar el INSERT (unique_violation).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_stock_count(companyid bigint, itemcategoryid bigint, openedbyemail text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  newid bigint;
BEGIN
  INSERT INTO public."StockCount" ("CompanyId_FK", "ItemCategoryId_FK", "Status", "OpenedByEmail")
  VALUES (companyid, itemcategoryid, 'Abierta', openedbyemail)
  RETURNING "StockCountId" INTO newid;
  RETURN newid;
END
$function$;

-- ---------------------------------------------------------------------------
-- 3) Historial de tomas físicas de la empresa (para la pantalla de historial).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_stock_counts_by_company(companyid bigint)
 RETURNS TABLE(stockcountid bigint, itemcategoryid bigint, itemcategoryname text,
               status text, openedat timestamptz, openedbyemail text,
               closedat timestamptz, closedbyemail text, totalbatches integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN QUERY
  SELECT t1."StockCountId", t1."ItemCategoryId_FK", t2."ItemCategoryName",
         t1."Status", t1."OpenedAt", t1."OpenedByEmail",
         t1."ClosedAt", t1."ClosedByEmail",
         COALESCE(COUNT(t3."StockCountBatchId"), 0)::integer
  FROM public."StockCount" t1
  JOIN public."ItemCategory" t2 ON t2."ItemCategoryId" = t1."ItemCategoryId_FK"
  LEFT JOIN public."StockCountBatch" t3 ON t3."StockCountId_FK" = t1."StockCountId"
  WHERE t1."CompanyId_FK" = companyid
  GROUP BY t1."StockCountId", t1."ItemCategoryId_FK", t2."ItemCategoryName",
           t1."Status", t1."OpenedAt", t1."OpenedByEmail", t1."ClosedAt", t1."ClosedByEmail"
  ORDER BY t1."OpenedAt" DESC;
END
$function$;

-- ---------------------------------------------------------------------------
-- 4) Artículos candidatos para el siguiente lote: stock > 0 en la dimensión dada
--    (GENERAL/GENERAL/GENERAL en la app), activos, de la categoría, que no se
--    hayan incluido ya en un lote anterior de esta misma toma física (stockcountid
--    puede ser un id que todavía no existe, p.ej. -1, para la verificación previa
--    a crear la toma física: simplemente no excluye nada). Ordenado por código,
--    limitado a maxitems; si quedan menos, devuelve los que haya (puede ser 0 filas).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_items_for_stock_count_batch(
  companyid bigint, itemcategoryid bigint, stockcountid bigint,
  warehousename text, locationname text, shelfname text, maxitems integer
)
 RETURNS TABLE(itemid text, itemname text, systemquantity double precision)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  dimensionid bigint;
BEGIN
  SELECT t1."DimensionId" INTO dimensionid
  FROM public."Dimension" t1
  JOIN public."Warehouse" t2 ON t2."WarehouseId" = t1."WarehouseId_FK" AND t2."WarehouseName" = warehousename
  JOIN public."Location" t3 ON t3."LocationId" = t1."LocationId_FK" AND t3."LocationName" = locationname
  JOIN public."Shelf" t4 ON t4."ShelfId" = t1."ShelfId_FK" AND t4."ShelfName" = shelfname
  WHERE t1."CompanyId_FK" = companyid;

  IF dimensionid IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT i."ItemId", i."ItemName", SUM(inv."Quantity")
  FROM public."Item" i
  JOIN public."Inventory" inv
    ON inv."ItemId_FK" = i."ItemId" AND inv."DimensionId_FK" = dimensionid AND inv."CompanyId_FK" = companyid
  WHERE i."ItemCategoryId_FK" = itemcategoryid
    AND i."Active" = true
    AND i."CompanyId_FK" = companyid
    AND NOT EXISTS (
      SELECT 1 FROM public."StockCountBatchDetail" d
      JOIN public."StockCountBatch" b ON b."StockCountBatchId" = d."StockCountBatchId_FK"
      WHERE b."StockCountId_FK" = stockcountid AND d."ItemId_FK" = i."ItemId"
    )
  GROUP BY i."ItemId", i."ItemName"
  HAVING SUM(inv."Quantity") > 0
  ORDER BY i."ItemId" ASC
  LIMIT maxitems;
END
$function$;

-- ---------------------------------------------------------------------------
-- 5) Crear el lote con la foto de "cantidad en sistema" de cada artículo
--    (devuelta por la función anterior), para poder imprimir el tiquete y
--    mostrar la pantalla de conteo. Bloquea la fila de "StockCount" (FOR UPDATE),
--    valida que esté 'Abierta' y rechaza la creación si ya hay un lote sin
--    guardar, cerrando así la ventana de carrera entre dos solicitudes concurrentes.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_stock_count_batch(
  stockcountid bigint, requestedquantity integer, createdbyemail text,
  itemids text[], systemquantities double precision[]
)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  newbatchid bigint;
  nextbatchnumber integer;
  v_companyid bigint;
  v_status text;
  v_unsaved_count integer;
  i integer;
BEGIN
  SELECT "CompanyId_FK", "Status" INTO v_companyid, v_status
  FROM public."StockCount" WHERE "StockCountId" = stockcountid FOR UPDATE;

  IF v_companyid IS NULL THEN
    RAISE EXCEPTION 'La toma física % no existe', stockcountid;
  END IF;

  IF v_status <> 'Abierta' THEN
    RAISE EXCEPTION 'La toma física % no está abierta', stockcountid;
  END IF;

  SELECT COUNT(*) INTO v_unsaved_count
  FROM public."StockCountBatch" WHERE "StockCountId_FK" = stockcountid AND "SavedAt" IS NULL;

  IF v_unsaved_count > 0 THEN
    RAISE EXCEPTION 'Ya hay un lote sin guardar para esta toma física';
  END IF;

  SELECT COALESCE(MAX("BatchNumber"), 0) + 1 INTO nextbatchnumber
  FROM public."StockCountBatch" WHERE "StockCountId_FK" = stockcountid;

  INSERT INTO public."StockCountBatch" ("StockCountId_FK", "BatchNumber", "RequestedQuantity", "CreatedByEmail")
  VALUES (stockcountid, nextbatchnumber, requestedquantity, createdbyemail)
  RETURNING "StockCountBatchId" INTO newbatchid;

  FOR i IN 1 .. array_length(itemids, 1) LOOP
    INSERT INTO public."StockCountBatchDetail" ("StockCountBatchId_FK", "ItemId_FK", "CompanyId_FK", "SystemQuantity")
    VALUES (newbatchid, itemids[i], v_companyid, systemquantities[i]);
  END LOOP;

  RETURN newbatchid;
END
$function$;

-- Red de seguridad adicional: evita BatchNumber duplicados por toma física
-- incluso si la validación anterior fallara por algún motivo inesperado.
CREATE UNIQUE INDEX IF NOT EXISTS "StockCountBatch_number_unique"
  ON public."StockCountBatch" ("StockCountId_FK", "BatchNumber");

-- ---------------------------------------------------------------------------
-- 6) Lotes de una toma física (para la pantalla de detalle/historial).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_stock_count_batches(stockcountid bigint)
 RETURNS TABLE(stockcountbatchid bigint, batchnumber integer, requestedquantity integer,
               createdat timestamptz, createdbyemail text, savedat timestamptz)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN QUERY
  SELECT "StockCountBatchId", "BatchNumber", "RequestedQuantity", "CreatedAt", "CreatedByEmail", "SavedAt"
  FROM public."StockCountBatch"
  WHERE "StockCountId_FK" = stockcountid
  ORDER BY "BatchNumber" ASC;
END
$function$;

-- ---------------------------------------------------------------------------
-- 7) Guardar el conteo de un lote: exige la cantidad contada de TODOS sus
--    artículos (sin parciales), rechaza un lote ya guardado (no procesa dos
--    veces el mismo ajuste), y por cada artículo cuya cantidad contada sea
--    distinta de la foto de sistema, inserta la diferencia en "Inventory"
--    (misma lógica de dimensión que move_item_without_origin/_destiny), con
--    Notes = 'Ajuste por toma física #<StockCountId> - Lote <BatchNumber>'.
--    Si coincide, no inserta ningún movimiento.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_stock_count_batch(
  stockcountbatchid bigint, warehousename text, locationname text, shelfname text,
  itemids text[], countedquantities double precision[]
)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  dimensionid bigint;
  v_stockcountid bigint;
  v_batchnumber integer;
  v_companyid bigint;
  v_alreadysaved timestamptz;
  v_detailcount integer;
  v_matchcount integer;
  i integer;
  v_systemqty double precision;
  v_diff double precision;
BEGIN
  SELECT b."StockCountId_FK", b."BatchNumber", b."SavedAt", s."CompanyId_FK"
  INTO v_stockcountid, v_batchnumber, v_alreadysaved, v_companyid
  FROM public."StockCountBatch" b
  JOIN public."StockCount" s ON s."StockCountId" = b."StockCountId_FK"
  WHERE b."StockCountBatchId" = stockcountbatchid;

  IF v_stockcountid IS NULL THEN
    RAISE EXCEPTION 'El lote % no existe', stockcountbatchid;
  END IF;

  IF v_alreadysaved IS NOT NULL THEN
    RAISE EXCEPTION 'Este lote ya fue guardado';
  END IF;

  SELECT COUNT(*) INTO v_detailcount
  FROM public."StockCountBatchDetail" WHERE "StockCountBatchId_FK" = stockcountbatchid;

  SELECT COUNT(*) INTO v_matchcount
  FROM public."StockCountBatchDetail" d
  WHERE d."StockCountBatchId_FK" = stockcountbatchid AND d."ItemId_FK" = ANY(itemids);

  IF array_length(itemids, 1) IS DISTINCT FROM v_detailcount OR v_matchcount IS DISTINCT FROM v_detailcount THEN
    RAISE EXCEPTION 'Deben contarse todos los artículos del lote antes de guardar';
  END IF;

  SELECT t1."DimensionId" INTO dimensionid
  FROM public."Dimension" t1
  JOIN public."Warehouse" t2 ON t2."WarehouseId" = t1."WarehouseId_FK" AND t2."WarehouseName" = warehousename
  JOIN public."Location" t3 ON t3."LocationId" = t1."LocationId_FK" AND t3."LocationName" = locationname
  JOIN public."Shelf" t4 ON t4."ShelfId" = t1."ShelfId_FK" AND t4."ShelfName" = shelfname
  WHERE t1."CompanyId_FK" = v_companyid;

  IF dimensionid IS NULL THEN
    RAISE EXCEPTION 'La combinación de Almacén, Ubicación y Estante no es válida';
  END IF;

  FOR i IN 1 .. array_length(itemids, 1) LOOP
    SELECT "SystemQuantity" INTO v_systemqty
    FROM public."StockCountBatchDetail"
    WHERE "StockCountBatchId_FK" = stockcountbatchid AND "ItemId_FK" = itemids[i];

    v_diff := countedquantities[i] - v_systemqty;

    UPDATE public."StockCountBatchDetail"
    SET "CountedQuantity" = countedquantities[i],
        "AdjustmentApplied" = (v_diff <> 0)
    WHERE "StockCountBatchId_FK" = stockcountbatchid AND "ItemId_FK" = itemids[i];

    IF v_diff <> 0 THEN
      INSERT INTO public."Inventory" ("ItemId_FK", "DimensionId_FK", "Quantity", "CompanyId_FK", "Notes")
      VALUES (itemids[i], dimensionid, v_diff, v_companyid,
              'Ajuste por toma física #' || v_stockcountid || ' - Lote ' || v_batchnumber);
    END IF;
  END LOOP;

  UPDATE public."StockCountBatch" SET "SavedAt" = now() WHERE "StockCountBatchId" = stockcountbatchid;
END
$function$;

-- ---------------------------------------------------------------------------
-- 8) Detalle de un lote (para historial: artículo, sistema, contado, si se ajustó).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_stock_count_batch_detail(stockcountbatchid bigint)
 RETURNS TABLE(itemid text, itemname text, systemquantity double precision,
               countedquantity double precision, adjustmentapplied boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN QUERY
  SELECT d."ItemId_FK", i."ItemName", d."SystemQuantity", d."CountedQuantity", d."AdjustmentApplied"
  FROM public."StockCountBatchDetail" d
  JOIN public."Item" i ON i."ItemId" = d."ItemId_FK" AND i."CompanyId_FK" = d."CompanyId_FK"
  WHERE d."StockCountBatchId_FK" = stockcountbatchid
  ORDER BY d."ItemId_FK" ASC;
END
$function$;

-- ---------------------------------------------------------------------------
-- 9) Cerrar la toma física manualmente. Falla si el lote más reciente todavía
--    no se ha guardado (evita dejar un lote huérfano sin ningún registro).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.close_stock_count(stockcountid bigint, closedbyemail text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_unsaved_count integer;
BEGIN
  SELECT COUNT(*) INTO v_unsaved_count
  FROM public."StockCountBatch"
  WHERE "StockCountId_FK" = stockcountid AND "SavedAt" IS NULL;

  IF v_unsaved_count > 0 THEN
    RAISE EXCEPTION 'Hay un lote sin guardar; guarde el conteo antes de cerrar la toma física';
  END IF;

  UPDATE public."StockCount"
  SET "Status" = 'Cerrada', "ClosedAt" = now(), "ClosedByEmail" = closedbyemail
  WHERE "StockCountId" = stockcountid AND "Status" = 'Abierta';
END
$function$;

-- ---------------------------------------------------------------------------
-- 10) Verificación opcional con datos reales, envuelta en BEGIN/ROLLBACK para
--     no dejar ningún dato de prueba en la base de datos real. Sustituir
--     <companyid real> y <itemcategoryid real con artículos activos y stock > 0
--     en GENERAL/GENERAL/GENERAL> antes de correr.
-- ---------------------------------------------------------------------------
-- BEGIN;
--   select proname from pg_proc where proname in (
--     'get_open_stock_count_by_category','create_stock_count','get_stock_counts_by_company',
--     'get_items_for_stock_count_batch','create_stock_count_batch','get_stock_count_batches',
--     'save_stock_count_batch','get_stock_count_batch_detail','close_stock_count'
--   ); -- esperado: 9 filas
--
--   select * from get_items_for_stock_count_batch(<companyid real>, <itemcategoryid real>, -1, 'GENERAL', 'GENERAL', 'GENERAL', 3);
--   -- esperado: hasta 3 artículos activos con stock > 0, ordenados por código
--
--   select create_stock_count(<companyid real>, <itemcategoryid real>, 'test@example.com'); -- esperado: nuevo id
--   select * from get_open_stock_count_by_category(<companyid real>, <itemcategoryid real>); -- esperado: la fila recién creada
--   select create_stock_count(<companyid real>, <itemcategoryid real>, 'test@example.com'); -- esperado: ERROR duplicate key (unique_violation)
-- ROLLBACK;
