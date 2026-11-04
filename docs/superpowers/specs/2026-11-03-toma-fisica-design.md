# Toma Física de Inventario — Diseño

**Fecha:** 2026-11-03
**Estado:** Aprobado, pendiente de plan de implementación
**Depende de:** módulo existente `src/app/inventario/` y de las funciones de movimiento de inventario ya creadas (`move_item_without_origin`, `move_item_without_destiny`)
**Plan:** [docs/superpowers/plans/2026-11-03-toma-fisica.md](../plans/2026-11-03-toma-fisica.md)

## Contexto

Hoy no existe ningún proceso de conteo físico de inventario. Las diferencias entre lo que dice el sistema y lo que hay en la tienda se descubren de forma reactiva: un vendedor ve en la pantalla de facturación que el stock de un artículo no corresponde con lo que tiene enfrente (ej. el sistema dice 2 y en realidad hay 4). No hay ninguna herramienta para hacer un reconteo ordenado y corregir esas diferencias.

Este documento cubre una nueva funcionalidad de **toma física por categoría**: se cuenta en lotes de tamaño elegido por el usuario, se imprime un tiquete térmico de respaldo por cada lote, se captura el conteo en pantalla, y el sistema ajusta automáticamente el inventario usando los mismos movimientos de entrada/salida que ya existen. Todo el trabajo de un reconteo de una categoría queda agrupado bajo una **toma física**, que permanece abierta hasta que alguien la cierra manualmente.

## Alcance

**Incluye:**
- Crear una toma física para una categoría de artículos.
- Pedir un lote (cantidad de artículos a contar, elegida por el usuario cada vez), limitado a artículos de esa categoría con stock actual > 0 en el estante de piso (`GENERAL`), ordenados por código, excluyendo los que ya se contaron en un lote anterior de esa misma toma física.
- Imprimir, en la impresora térmica de tiquetes (igual que facturación), un comprobante por lote con Código, Nombre, Cantidad en sistema y un espacio en blanco para la cantidad contada.
- Pantalla para digitar la cantidad contada de cada artículo del lote.
- Al guardar el lote: comparar cantidad contada vs. cantidad en sistema por artículo y generar automáticamente el ajuste (entrada si contaron más, salida si contaron menos) usando los movimientos de inventario existentes. Si son iguales, no se genera ningún movimiento.
- Permitir pedir un nuevo lote (nuevo conteo) dentro de la misma toma física hasta que no queden artículos pendientes.
- Bloquear la creación de una nueva toma física para una categoría mientras ya exista una abierta para esa misma categoría.
- Cierre manual de la toma física (no se cierra sola aunque se agoten los artículos).
- Historial: ver tomas físicas pasadas y activas, y el detalle de cada lote contado (cantidad en sistema al momento de contar, cantidad contada, ajuste aplicado), como respaldo de lo que había antes del ajuste.

**No incluye (fuera de alcance):**
- Restricción por rol: cualquier usuario autenticado puede iniciar, continuar y cerrar una toma física (igual que el resto del sistema, que solo exige sesión iniciada).
- Reimpresión de tiquetes de lotes ya impresos (el respaldo impreso se genera una sola vez, al pedir el lote).
- Guardado parcial de un lote: todos los artículos del lote deben tener cantidad contada antes de guardar.
- Conteo de artículos sin stock en `GENERAL` (no entran al lote) ni de lo reservado en `APARTADO`.
- Soporte multi-bodega/multi-ubicación: se usa siempre `environment.ALMACEN` / `environment.UBICACION` / `environment.ESTANTE` (`GENERAL`), igual que el resto de la app.

## Modelo de datos

Se agregan tres tablas nuevas en Supabase, siguiendo la convención ya usada en el esquema (`PascalCase`, sufijo `_FK` en llaves foráneas), inspiradas en el patrón ya existente de `CashSession` / `CashSessionCount` / `CashSessionCountDetail` (usado para el conteo de efectivo en cierre de caja):

```sql
-- Toma física por categoría
create table public."StockCount" (
  "StockCountId" bigint generated always as identity primary key,
  "CompanyId_FK" bigint not null,
  "ItemCategoryId_FK" bigint not null references public."ItemCategory"("ItemCategoryId"),
  "Status" text not null default 'Abierta', -- 'Abierta' | 'Cerrada'
  "OpenedAt" timestamptz not null default now(),
  "OpenedByEmail" text not null,
  "ClosedAt" timestamptz,
  "ClosedByEmail" text
);

-- Garantiza que no haya dos tomas abiertas para la misma categoría/empresa
create unique index "StockCount_open_category_unique"
  on public."StockCount" ("CompanyId_FK", "ItemCategoryId_FK")
  where "Status" = 'Abierta';

-- Un lote (nuevo conteo) dentro de una toma física
create table public."StockCountBatch" (
  "StockCountBatchId" bigint generated always as identity primary key,
  "StockCountId_FK" bigint not null references public."StockCount"("StockCountId"),
  "BatchNumber" integer not null,
  "RequestedQuantity" integer not null,
  "CreatedAt" timestamptz not null default now(),
  "CreatedByEmail" text not null,
  "SavedAt" timestamptz -- null hasta que se guarda el conteo de este lote
);

-- Artículos de un lote, con la foto de la cantidad en sistema al momento de imprimir.
-- El PK real de "Item" es compuesto (ItemId, CompanyId_FK), así que la referencia
-- también lo es, igual que ya hace "Inventory".
create table public."StockCountBatchDetail" (
  "StockCountBatchDetailId" bigint generated always as identity primary key,
  "StockCountBatchId_FK" bigint not null references public."StockCountBatch"("StockCountBatchId"),
  "ItemId_FK" text not null,
  "CompanyId_FK" bigint not null references public."Company"("CompanyId"),
  "SystemQuantity" double precision not null,
  "CountedQuantity" double precision,
  "AdjustmentApplied" boolean not null default false,
  foreign key ("ItemId_FK", "CompanyId_FK") references public."Item"("ItemId", "CompanyId_FK")
);
```

`OpenedByEmail`/`CreatedByEmail`/`ClosedByEmail` se guardan como texto (no como `uuid` contra `auth.users`), igual que el resto de las funciones de movimiento de inventario, que reciben todos sus parámetros (incluyendo `companyid`) directamente del cliente en vez de derivarlos de la sesión autenticada server-side. El cliente ya puede obtener el correo con `supabase.getUserId()` (método existente, a pesar del nombre devuelve el email).

## Funciones SQL nuevas (`docs/superpowers/sql/2026-11-03-01-toma-fisica-functions.sql`)

Todas `SECURITY DEFINER`, mismo estilo que las existentes.

**1. Consultar si hay una toma física abierta para una categoría** (para bloquear creación y para poder "continuar"):
```sql
get_open_stock_count_by_category(companyid bigint, itemcategoryid bigint)
RETURNS TABLE(stockcountid bigint, openedat timestamptz, openedbyemail text)
```

**2. Crear una toma física nueva** (falla si ya hay una abierta para esa categoría — se apoya en el índice único):
```sql
create_stock_count(companyid bigint, itemcategoryid bigint, openedbyemail text)
RETURNS bigint -- nuevo StockCountId
```

**3. Obtener artículos candidatos para el siguiente lote** — stock > 0 en estante `GENERAL`, de la categoría, ordenados por código, excluyendo los ya incluidos en lotes previos de esta toma física, limitados a la cantidad pedida:
```sql
get_items_for_stock_count_batch(
  companyid bigint, itemcategoryid bigint, stockcountid bigint,
  warehousename text, locationname text, shelfname text, maxitems integer
)
RETURNS TABLE(itemid text, itemname text, systemquantity double precision)
```
Filtra `Item."Active" = true`. Si hay menos artículos pendientes que `maxitems`, devuelve los que queden (puede ser 0 filas).

**4. Crear el lote con la foto de cantidades** (inserta `StockCountBatch` + un `StockCountBatchDetail` por cada artículo devuelto por la función anterior):
```sql
create_stock_count_batch(
  stockcountid bigint, requestedquantity integer, createdbyemail text,
  itemids text[], itemnames text[], systemquantities double precision[]
)
RETURNS bigint -- nuevo StockCountBatchId
```

**5. Guardar el conteo de un lote** — recibe la cantidad contada de cada artículo, calcula la diferencia y, si es distinta de cero, inserta directamente en `Inventory` (misma lógica que `move_item_without_origin`/`move_item_without_destiny`, buscando el `DimensionId` de `GENERAL`) con `Notes = 'Ajuste por toma física #<StockCountId> - Lote <BatchNumber>'`:
```sql
save_stock_count_batch(
  stockcountbatchid bigint, warehousename text, locationname text, shelfname text,
  itemids text[], countedquantities double precision[]
)
RETURNS void
```
Exige que `itemids` cubra exactamente todos los `StockCountBatchDetail` del lote (todas las cantidades contadas, sin parciales) — si falta alguno, la función lanza error y no guarda nada.

**6. Cerrar la toma física manualmente** (falla si el lote más reciente de esa toma física tiene `SavedAt` nulo — hay que guardar su conteo primero):
```sql
close_stock_count(stockcountid bigint, closedbyemail text)
RETURNS void
```

**7. Historial** (listado y detalle, para la pantalla de historial):
```sql
get_stock_counts_by_company(companyid bigint)
RETURNS TABLE(stockcountid bigint, itemcategoryid bigint, itemcategoryname text,
              status text, openedat timestamptz, openedbyemail text,
              closedat timestamptz, closedbyemail text, totalbatches integer)

get_stock_count_batches(stockcountid bigint)
RETURNS TABLE(stockcountbatchid bigint, batchnumber integer, requestedquantity integer,
              createdat timestamptz, createdbyemail text, savedat timestamptz)

get_stock_count_batch_detail(stockcountbatchid bigint)
RETURNS TABLE(itemid text, itemname text, systemquantity double precision,
              countedquantity double precision, adjustmentapplied boolean)
```

## Nuevos métodos en `SupabaseService`

Un método por cada función anterior, mismo estilo que los vecinos (`rpc(...)`, log de error en consola, `throw error`).

## Flujo de UI

Nuevo submódulo `src/app/inventario/toma-fisica/`, con un nuevo tile "Toma física" en `inventario-opciones.component.html`, junto a los tres ya existentes.

**1. `TomaFisicaComponent`** (ruta `/inventario-opciones/toma-fisica`):
- Selector de categoría (reutiliza `getItemCategoryByCompany`).
- Al elegir una categoría, consulta `get_open_stock_count_by_category`:
  - Si no hay ninguna abierta: muestra un campo "¿Cuántos artículos quiere contar?" y un botón "Iniciar toma física", que crea la toma física y el primer lote, imprime el tiquete y navega a la pantalla de detalle.
  - Si ya hay una abierta: muestra "Ya existe una toma física abierta para esta categoría (iniciada por `<email>` el `<fecha>`)" con un botón "Continuar" que navega directo a su pantalla de detalle. No se puede crear una segunda.
- Tabla de historial (todas las tomas físicas de la empresa, `get_stock_counts_by_company`), con filtro por categoría/estado y un enlace "Ver detalle" por fila.

**2. `TomaFisicaDetalleComponent`** (ruta `/inventario-opciones/toma-fisica/:stockCountId`):
- Encabezado: categoría, estado (abierta/cerrada), quién y cuándo la abrió/cerró.
- Si está **abierta**:
  - Si el lote más reciente no se ha guardado (`SavedAt` nulo): muestra la tabla de conteo de ese lote (código, nombre, cantidad sistema, input de cantidad contada) con botón "Guardar conteo" (exige todas las cantidades) y vuelve a imprimir no es necesario porque ya se imprimió al crearlo.
  - Si el lote más reciente ya se guardó (o no hay ninguno todavía): muestra el campo "¿Cuántos artículos quiere contar?" y botón "Nuevo conteo", que pide el siguiente lote (`get_items_for_stock_count_batch` + `create_stock_count_batch`), imprime su tiquete y muestra la tabla de conteo. Si no quedan artículos pendientes, el botón se deshabilita con el mensaje "No quedan artículos pendientes por contar en esta categoría".
  - Botón "Cerrar toma física" visible mientras está abierta, pero deshabilitado (con mensaje) si el lote más reciente aún no se ha guardado; habilitado y con confirmación en cualquier otro momento.
- Si está **cerrada**: vista de solo lectura con todos los lotes y, por cada uno, su detalle completo (artículo, cantidad sistema, cantidad contada, si se aplicó ajuste) — el respaldo de lo que había antes de cerrar el conteo.

## Impresión del tiquete por lote

Mismo mecanismo ya usado para los tiquetes térmicos de reportes (`reporte-general.component.ts`, `construirHtmlInformeFormalTicket`): `window.open('', '_blank', ...)` síncrono + `document.write` con CSS `@page { size: 80mm auto; margin: 0mm; }` y `font-family: 'Courier New', monospace`, con `window.onload = () => window.print()`. Contenido: encabezado "TOMA FÍSICA DE INVENTARIO", categoría, número de lote, fecha, y una tabla con Código / Nombre / Cantidad sistema / espacio en blanco para contado. Se imprime automáticamente al crear el lote (tanto el primero como cada "nuevo conteo" posterior).

## Ejemplo de ajuste automático

Artículo con `SystemQuantity = 2`, se cuenta `4`: diferencia `+2` → se inserta en `Inventory` una fila con `Quantity = 2` para la dimensión `GENERAL` (equivalente a `move_item_without_origin`). Si se contara `1`: diferencia `-1` → se inserta una fila con `Quantity = -1` (equivalente a `move_item_without_destiny`). Si se cuenta igual a sistema, no se inserta nada. En ambos casos, `Notes` queda como `'Ajuste por toma física #<StockCountId> - Lote <BatchNumber>'`, visible luego en el historial de transacciones del artículo (`get_inventory_by_item_and_dimension_by_company`, ya usado en "Inventario disponible").

## Puntos aclarados tras revisión técnica

Un revisor independiente cruzó esta primera versión del diseño contra el esquema real y el código existente, y encontró cuatro puntos que debían resolverse antes de poder planear la construcción:

1. **Cálculo del ajuste: foto fija vs. en vivo.** Entre que se imprime el tiquete de un lote y se guarda el conteo, la tienda puede seguir vendiendo esos artículos, así que la cantidad en sistema puede cambiar en ese lapso. Se decidió explícitamente comparar siempre contra la **foto fija tomada al crear el lote** (`StockCountBatchDetail.SystemQuantity`), no contra la cantidad en sistema recalculada al momento de guardar — tal como ya describía la sección 5. Esto es más simple y coincide con lo que el tiquete impreso le muestra a la persona que cuenta, a costa de que una venta de ese artículo durante la ventana de conteo pueda hacer que el ajuste no sea perfectamente exacto; se acepta ese riesgo como parte del diseño.
2. **Cerrar con el último lote sin guardar.** "Cerrar toma física" **no** debe estar disponible mientras el lote más reciente tenga un conteo impreso pero no guardado (`SavedAt` nulo): primero hay que terminar de digitar y guardar ese conteo, para evitar lotes huérfanos sin ningún registro de qué pasó con esos artículos. `close_stock_count` valida esta condición y la UI deshabilita el botón "Cerrar toma física" (con un mensaje) mientras el lote actual no esté guardado.
3. **Artículos inactivos (`Item.Active = false`).** No se incluyen como candidatos aunque tengan stock > 0 en `GENERAL` — una toma física es para corregir inventario que se sigue vendiendo, no artículos descontinuados. `get_items_for_stock_count_batch` agrega `and i."Active" = true` al filtro.
4. **Categoría sin artículos contables desde el inicio.** Si al presionar "Iniciar toma física" la categoría no tiene ningún artículo con stock > 0 en `GENERAL` (activo), no se crea la toma física: se muestra el mensaje "No hay artículos con existencia para contar en esta categoría" y no se inserta ningún registro.

## Decisiones confirmadas con el usuario

1. El conteo se hace en lotes de tamaño elegido por el usuario cada vez (no hay avance automático al siguiente lote).
2. Solo entran al lote artículos con stock > 0 en el estante `GENERAL` (piso de venta); se excluye lo reservado en `APARTADO`.
3. El tiquete es térmico (80mm), igual al de facturación — no una hoja carta.
4. Se imprime un tiquete nuevo por cada lote, incluyendo los "nuevos conteos" posteriores al primero.
5. La toma física se cierra manualmente; no se cierra sola aunque se agoten los artículos pendientes.
6. El ajuste se registra como un movimiento de inventario normal (mismas funciones ya existentes), etiquetado en `Notes` como "Ajuste por toma física", para poder filtrarlo después.
7. Cualquier usuario autenticado puede iniciar/continuar/cerrar una toma física.
8. Para guardar un lote, todas las cantidades deben estar digitadas; si la cantidad contada coincide con la de sistema, no se genera ningún movimiento.
9. Se requiere una pantalla de historial para revisar tomas físicas pasadas y su detalle, como respaldo de lo que había antes de cada ajuste.

## Fuera de alcance

- No se agrega ningún control de permisos/roles nuevo.
- No se permite reimprimir el tiquete de un lote ya impreso.
- No se soporta guardar un lote con cantidades incompletas.
- No se contempla más de una bodega/ubicación/estante de piso — se usa siempre `environment.ALMACEN`/`UBICACION`/`ESTANTE`.
- No se modifica ninguna función ni tabla existente de movimientos de inventario; todo lo nuevo vive en las tres tablas y funciones listadas arriba.
