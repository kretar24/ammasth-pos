# Toma Física de Inventario — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar un flujo de "Toma física" dentro de Inventario que permita, por categoría, contar en lotes (tamaño elegido por el usuario), imprimir un tiquete térmico de respaldo por lote, capturar lo contado en pantalla y ajustar automáticamente el inventario (entrada/salida) usando los movimientos ya existentes.

**Architecture:** 3 tablas nuevas + 9 funciones SQL en Supabase (100% aditivas) alimentan 9 métodos nuevos en `SupabaseService`, que a su vez alimentan dos componentes Angular standalone nuevos (`TomaFisicaComponent` para elegir categoría/iniciar/ver historial, `TomaFisicaDetalleComponent` para la pantalla activa de conteo y la vista de solo lectura) y un util compartido que construye e imprime el tiquete térmico (mismo mecanismo `window.open` + `document.write` + `window.print()` ya usado en `reporte-general.component.ts`).

**Tech Stack:** PostgreSQL (funciones `plpgsql`, Supabase), Angular 19 standalone components, TypeScript, `FormsModule` (ngModel) para los inputs de cantidad.

**Spec:** [docs/superpowers/specs/2026-11-03-toma-fisica-design.md](../specs/2026-11-03-toma-fisica-design.md)

## Global Constraints

- No existe suite de tests automatizados en este repo (los `.spec.ts` existentes son el stub por defecto de Angular CLI, "should create"). Verificación TS: `npx tsc --noEmit -p tsconfig.app.json`. Verificación de build: `npx ng build`, seguido de `git checkout -- dist .angular` (y `git clean -fd dist` si aparecen archivos sin trackear).
- Tampoco existe framework de pruebas para funciones SQL. La verificación de la lógica SQL se hace con consultas directas contra la base de datos real (proyecto AMMASTH, `uisglxbwxviylvikpniq`), envueltas en `BEGIN; ... ROLLBACK;` cuando la prueba escribe datos, para no dejar ningún registro de prueba en producción.
- El archivo SQL de la Task 1 (`docs/superpowers/sql/2026-11-03-01-toma-fisica-functions.sql`) ya está escrito y entregado. El usuario lo ejecuta manualmente, una sola vez, en el SQL Editor de Supabase — nadie más lo aplica por él. Las Tasks 2-7 asumen que ya quedó aplicado.
- No se modifica ninguna tabla ni función SQL existente — todo lo nuevo vive en `StockCount`, `StockCountBatch`, `StockCountBatchDetail` y las 9 funciones listadas en esa misma sección.
- La dimensión de conteo/ajuste es siempre `environment.ALMACEN` / `environment.UBICACION` / `environment.ESTANTE` (hoy `'GENERAL'`/`'GENERAL'`/`'GENERAL'`) — nunca `environment.APARTADO`.
- Solo entran a un lote artículos con `Item.Active = true` y stock > 0 en esa dimensión.
- El ajuste se calcula contra la foto de `SystemQuantity` tomada al crear el lote (no se recalcula en vivo al guardar) — decisión explícita del usuario.
- Guardar un lote exige la cantidad contada de absolutamente todos sus artículos; si coincide con el sistema, no se genera ningún movimiento.
- "Cerrar toma física" falla si el lote más reciente de esa toma física no se ha guardado.
- Si al "Iniciar toma física" o "Nuevo conteo" no hay ningún artículo candidato, no se crea ni el `StockCount` ni el lote — se muestra un mensaje.
- Cualquier usuario autenticado puede iniciar/continuar/cerrar una toma física — no se agrega ningún control de roles.
- El tiquete es térmico 80mm (`@page { size: 80mm auto; margin: 0mm; }`, `font-family: 'Courier New', monospace`), igual que los demás tiquetes de la app — nunca hoja carta.
- Fuera de alcance (no construir): reimpresión de tiquetes ya impresos, guardado parcial de un lote, soporte multi-bodega, control de permisos/roles.

## Review Focus

- Guardar un lote con la cantidad de un artículo en blanco o sin digitar: debe rechazarse por completo (ni ese artículo ni ningún otro del lote genera ajuste) — no un guardado parcial silencioso.
- Pedir "Nuevo conteo" cuando la cantidad pedida supera los artículos que quedan sin contar: debe devolver los que queden (aunque sean menos de los pedidos) sin lanzar error ni romper la pantalla.
- Dos clics (o dos personas) intentando iniciar una toma física para la misma categoría casi al mismo tiempo: el segundo intento debe fallar limpiamente por la restricción de unicidad, y la UI debe mostrar el mensaje de "ya existe una abierta", no un error crudo de Postgres.
- Intentar cerrar la toma física cuando el lote más reciente quedó impreso pero sin guardar: debe bloquearse (botón deshabilitado y/o error del backend), nunca cerrar dejando ese lote huérfano.
- Iniciar una toma física para una categoría que ya no tiene ningún artículo activo con stock en `GENERAL` (o donde el primer lote agota todo): no debe crear una toma física vacía ni un lote en blanco.

---

## File Structure

- **Create** `docs/superpowers/sql/2026-11-03-01-toma-fisica-functions.sql` — ya escrito (3 tablas + 9 funciones + verificación comentada).
- **Modify** `src/app/supabase.service.ts` — agrega 9 métodos nuevos, insertados después de `getInventoryByLOMByCompany` (línea 358) y antes de `createItemMovement` (línea 360).
- **Create** `src/app/inventario/toma-fisica/stock-count-ticket.util.ts` — construcción e impresión del tiquete térmico del lote (función pura, sin estado).
- **Create** `src/app/inventario/toma-fisica/toma-fisica.component.ts/.html/.scss/.spec.ts` — pantalla de selección de categoría, inicio de toma física e historial.
- **Create** `src/app/inventario/toma-fisica/toma-fisica-detalle/toma-fisica-detalle.component.ts/.html/.scss/.spec.ts` — pantalla activa de conteo (nuevo conteo / guardar / cerrar) y vista de lotes/detalle.
- **Modify** `src/app/app.routes.ts` — agrega las rutas `inventario-opciones/toma-fisica` y `inventario-opciones/toma-fisica/:stockCountId`.
- **Modify** `src/app/inventario/inventario-opciones/inventario-opciones/inventario-opciones.component.html` — agrega el tile "Toma física".

---

### Task 1: Esquema y funciones SQL

**Files:**
- Create: `docs/superpowers/sql/2026-11-03-01-toma-fisica-functions.sql` (ya escrito — ver contenido en el archivo)

**Interfaces:**
- Produces: tablas `public."StockCount"`, `public."StockCountBatch"`, `public."StockCountBatchDetail"`; RPCs `get_open_stock_count_by_category(companyid, itemcategoryid)`, `create_stock_count(companyid, itemcategoryid, openedbyemail)`, `get_stock_counts_by_company(companyid)`, `get_items_for_stock_count_batch(companyid, itemcategoryid, stockcountid, warehousename, locationname, shelfname, maxitems)`, `create_stock_count_batch(stockcountid, requestedquantity, createdbyemail, itemids, systemquantities)`, `get_stock_count_batches(stockcountid)`, `save_stock_count_batch(stockcountbatchid, warehousename, locationname, shelfname, itemids, countedquantities)`, `get_stock_count_batch_detail(stockcountbatchid)`, `close_stock_count(stockcountid, closedbyemail)`. Ninguna función/tabla existente se modifica.

- [x] **Step 1: Escribir el archivo SQL** — ya hecho: `docs/superpowers/sql/2026-11-03-01-toma-fisica-functions.sql`. Corregido tras el primer intento de aplicación: el PK real de `Item` es compuesto (`ItemId`, `CompanyId_FK`), así que `StockCountBatchDetail` referencia `Item` con esa misma pareja (igual que ya hace `Inventory`), con una columna `CompanyId_FK` nueva; `create_stock_count_batch` la obtiene de `StockCount` y la inserta; `get_stock_count_batch_detail` hace el join compuesto.

- [x] **Step 2: El usuario aplica el archivo manualmente** — hecho. El primer intento dejó fuera `StockCountBatchDetail` (PK compuesto de `Item` no contemplado); se corrigió el archivo y el usuario volvió a correrlo completo.

- [x] **Step 3: Verificar que las 3 tablas y las 9 funciones existen** — confirmado: `StockCount`, `StockCountBatch`, `StockCountBatchDetail` existen; `StockCountBatchDetail` tiene el FK compuesto correcto (`ItemId_FK`, `CompanyId_FK`) → `Item`(`ItemId`, `CompanyId_FK`); las 9 funciones existen.

Ejecutar:
```sql
select table_name from information_schema.tables where table_schema='public'
  and table_name in ('StockCount','StockCountBatch','StockCountBatchDetail');
select proname from pg_proc where proname in (
  'get_open_stock_count_by_category','create_stock_count','get_stock_counts_by_company',
  'get_items_for_stock_count_batch','create_stock_count_batch','get_stock_count_batches',
  'save_stock_count_batch','get_stock_count_batch_detail','close_stock_count'
);
```
Esperado: 3 filas en la primera consulta, 9 en la segunda.

- [ ] **Step 4: Commit**

```bash
git add docs/superpowers/sql/2026-11-03-01-toma-fisica-functions.sql
git commit -m "Add SQL schema and functions for physical inventory counts (toma física)"
```

---

### Task 2: Verificación end-to-end de la lógica SQL

**Files:** ninguno (solo verificación, usando una categoría/compañía reales con al menos 3 artículos activos con stock > 0 en `GENERAL`/`GENERAL`/`GENERAL`).

**Interfaces:**
- Consumes: las 9 funciones de la Task 1.

Las pruebas que escriben datos (crear tomas físicas, lotes, ajustes) se corren envueltas en `BEGIN; ... ROLLBACK;` para no dejar nada en producción. Los Steps 1-3 son solo lectura (no necesitan `BEGIN`/`ROLLBACK`).

- [ ] **Step 1: Confirmar el filtro de candidatos (activo, stock > 0, orden por código, límite)**

```sql
select * from get_items_for_stock_count_batch(<companyid real>, <itemcategoryid real>, -1, 'GENERAL', 'GENERAL', 'GENERAL', 3);
```
Esperado: a lo sumo 3 filas, todas con `itemid` ordenado ascendente, todas correspondientes a artículos `Active = true` con `SUM(Inventory.Quantity) > 0` en esa dimensión (comparar manualmente un par contra `select * from get_inventory_with_price_by_company(<companyid>)` filtrando por esa categoría y `shelfname = 'GENERAL'`).

- [ ] **Step 2: Confirmar que pedir más artículos de los que quedan no falla, solo devuelve menos**

```sql
select count(*) from get_items_for_stock_count_batch(<companyid real>, <itemcategoryid real>, -1, 'GENERAL', 'GENERAL', 'GENERAL', 1000000);
```
Anotar ese conteo total como `<totalcategoria>` (debe ser el número real de artículos activos con stock en `GENERAL` para esa categoría, sin error aunque `maxitems` sea enorme). Luego:
```sql
select count(*) from get_items_for_stock_count_batch(<companyid real>, <itemcategoryid real>, -1, 'GENERAL', 'GENERAL', 'GENERAL', <totalcategoria> + 50);
```
Esperado: mismo conteo `<totalcategoria>` (no revienta, no repite filas, simplemente no hay más que devolver).

- [ ] **Step 3: Confirmar que un artículo inactivo con stock no aparece**

Identificar un `ItemId` con `Active = false` y stock > 0 en `GENERAL` para esa compañía (`select "ItemId" from "Item" where "Active" = false and "CompanyId_FK" = <companyid>` cruzado con `Inventory`); confirmar que no aparece en el resultado del Step 1 aunque se suba `maxitems` a un número alto. Si no existe ningún artículo inactivo con stock en los datos reales, documentar que no se pudo probar este caso con datos existentes y dejarlo pendiente para la QA manual de la Task 7.

- [ ] **Step 4: Confirmar la restricción de unicidad (no dos tomas abiertas por categoría)**

```sql
BEGIN;
  select create_stock_count(<companyid real>, <itemcategoryid real>, 'test@example.com'); -- devuelve un id
  select create_stock_count(<companyid real>, <itemcategoryid real>, 'test@example.com'); -- debe fallar
ROLLBACK;
```
Esperado: la segunda llamada lanza error de `unique_violation` (código `23505`) sobre `StockCount_open_category_unique`.

- [ ] **Step 5: Confirmar exclusión de artículos ya contados, guardado completo, ajuste correcto en ambos signos, y no-op cuando coincide**

```sql
BEGIN;
  select create_stock_count(<companyid real>, <itemcategoryid real>, 'test@example.com') as scid; -- anotar el id devuelto, usarlo abajo como <scid>

  select * from get_items_for_stock_count_batch(<companyid real>, <itemcategoryid real>, <scid>, 'GENERAL', 'GENERAL', 'GENERAL', 2);
  -- anotar los 2 itemid/systemquantity devueltos como <item1>/<qty1> y <item2>/<qty2>

  select create_stock_count_batch(<scid>, 2, 'test@example.com', array[<item1>,<item2>], array[<qty1>,<qty2>]) as batchid;
  -- anotar el id devuelto como <batchid>

  -- el mismo lote ya no debe ofrecer <item1>/<item2> como candidatos de un lote nuevo:
  select * from get_items_for_stock_count_batch(<companyid real>, <itemcategoryid real>, <scid>, 'GENERAL', 'GENERAL', 'GENERAL', 50);
  -- esperado: <item1> y <item2> NO aparecen en el resultado

  -- guardar con <item1> contado igual al sistema (no-op) y <item2> contado con +2 de diferencia:
  select save_stock_count_batch(<batchid>, 'GENERAL', 'GENERAL', 'GENERAL', array[<item1>,<item2>], array[<qty1>, <qty2> + 2]);

  select "Notes", "Quantity" from "Inventory" where "ItemId_FK" = <item2> order by "InventoryId" desc limit 1;
  -- esperado: una fila nueva con Quantity = 2 y Notes = 'Ajuste por toma física #<scid> - Lote 1'

  select count(*) from "Inventory" where "ItemId_FK" = <item1> and "Notes" like 'Ajuste por toma física%';
  -- esperado: 0 (no se generó movimiento porque coincidió con el sistema)

  -- confirmar que guardar el mismo lote dos veces falla:
  select save_stock_count_batch(<batchid>, 'GENERAL', 'GENERAL', 'GENERAL', array[<item1>,<item2>], array[<qty1>, <qty2>]);
  -- esperado: error "Este lote ya fue guardado"
ROLLBACK;
```

- [ ] **Step 6: Confirmar rechazo de guardado parcial**

```sql
BEGIN;
  select create_stock_count(<companyid real>, <itemcategoryid real>, 'test@example.com') as scid;
  select * from get_items_for_stock_count_batch(<companyid real>, <itemcategoryid real>, <scid>, 'GENERAL', 'GENERAL', 'GENERAL', 2);
  select create_stock_count_batch(<scid>, 2, 'test@example.com', array[<item1>,<item2>], array[<qty1>,<qty2>]) as batchid;

  -- solo se manda un artículo en vez de los 2 del lote:
  select save_stock_count_batch(<batchid>, 'GENERAL', 'GENERAL', 'GENERAL', array[<item1>], array[<qty1>]);
  -- esperado: error "Deben contarse todos los artículos del lote antes de guardar"

  select count(*) from "Inventory" where "Notes" like 'Ajuste por toma física #' || <scid> || '%';
  -- esperado: 0 (no se insertó ningún ajuste, ni siquiera parcialmente)
ROLLBACK;
```

- [ ] **Step 7: Confirmar que cerrar con un lote sin guardar falla, y que cerrar después de guardarlo funciona**

```sql
BEGIN;
  select create_stock_count(<companyid real>, <itemcategoryid real>, 'test@example.com') as scid;
  select * from get_items_for_stock_count_batch(<companyid real>, <itemcategoryid real>, <scid>, 'GENERAL', 'GENERAL', 'GENERAL', 1);
  select create_stock_count_batch(<scid>, 1, 'test@example.com', array[<item1>], array[<qty1>]) as batchid;

  select close_stock_count(<scid>, 'test@example.com');
  -- esperado: error "Hay un lote sin guardar; guarde el conteo antes de cerrar la toma física"

  select save_stock_count_batch(<batchid>, 'GENERAL', 'GENERAL', 'GENERAL', array[<item1>], array[<qty1>]);
  select close_stock_count(<scid>, 'test@example.com');
  select "Status", "ClosedAt" from "StockCount" where "StockCountId" = <scid>;
  -- esperado: Status = 'Cerrada', ClosedAt no nulo
ROLLBACK;
```

- [ ] **Step 8: Confirmar que iniciar sin candidatos no crea nada**

Usar una categoría sin ningún artículo activo con stock en `GENERAL` (o `maxitems = 0` sobre una categoría real):
```sql
select * from get_items_for_stock_count_batch(<companyid real>, <itemcategoryid sin stock>, -1, 'GENERAL', 'GENERAL', 'GENERAL', 20);
```
Esperado: 0 filas. (La responsabilidad de NO llamar a `create_stock_count` cuando esto pasa es de la capa Angular — Tasks 5 y 6 — esta consulta solo confirma que la función de candidatos devuelve vacío de forma predecible.)

- [ ] **Step 9: Commit**

No hay archivos nuevos que commitear en este task (es solo verificación). Si se documentó algo en el Step 2 (artículo inactivo no probado con datos reales), anotarlo en el mensaje de progreso de la skill de ejecución usada.

---

### Task 3: Métodos nuevos en `SupabaseService`

**Files:**
- Modify: `src/app/supabase.service.ts:358` (después de `getInventoryByLOMByCompany`, antes de `createItemMovement`)

**Interfaces:**
- Consumes: las 9 funciones RPC de la Task 1 (mismos nombres y parámetros).
- Produces:
  - `getOpenStockCountByCategory(companyId: number, itemCategoryId: number): Promise<{stockcountid: number, openedat: string, openedbyemail: string}[]>`
  - `createStockCount(companyId: number, itemCategoryId: number, openedByEmail: string): Promise<number>`
  - `getStockCountsByCompany(companyId: number): Promise<any[]>`
  - `getItemsForStockCountBatch(companyId: number, itemCategoryId: number, stockCountId: number, warehouseName: string, locationName: string, shelfName: string, maxItems: number): Promise<{itemid: string, itemname: string, systemquantity: number}[]>`
  - `createStockCountBatch(stockCountId: number, requestedQuantity: number, createdByEmail: string, itemIds: string[], systemQuantities: number[]): Promise<number>`
  - `getStockCountBatches(stockCountId: number): Promise<any[]>`
  - `saveStockCountBatch(stockCountBatchId: number, warehouseName: string, locationName: string, shelfName: string, itemIds: string[], countedQuantities: number[]): Promise<void>`
  - `getStockCountBatchDetail(stockCountBatchId: number): Promise<any[]>`
  - `closeStockCount(stockCountId: number, closedByEmail: string): Promise<void>`

- [ ] **Step 1: Agregar los 9 métodos**

En `src/app/supabase.service.ts`, inmediatamente después del cierre de `getInventoryByLOMByCompany` (línea 358) y antes de `async createItemMovement`, insertar (mismo estilo que los métodos vecinos: `rpc(...)`, `console.error` + `throw error` si hay error, `createStockCount`/`createStockCountBatch` devuelven directamente `data` ya que el RPC retorna un `bigint` escalar; los que escriben sin retorno como `saveStockCountBatch`/`closeStockCount` no retornan nada):

```typescript
  async getOpenStockCountByCategory(companyId: number, itemCategoryId: number) {
    const { data, error } = await this.supabase.rpc('get_open_stock_count_by_category',
      { companyid: companyId, itemcategoryid: itemCategoryId });
    if (error) {
      console.error('Error al consultar la toma física abierta:', error.message);
      throw error;
    }
    return data || [];
  }

  async createStockCount(companyId: number, itemCategoryId: number, openedByEmail: string) {
    const { data, error } = await this.supabase.rpc('create_stock_count',
      { companyid: companyId, itemcategoryid: itemCategoryId, openedbyemail: openedByEmail });
    if (error) {
      console.error('Error al crear la toma física:', error.message);
      throw error;
    }
    return data;
  }

  async getStockCountsByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_stock_counts_by_company', { companyid: companyId });
    if (error) {
      console.error('Error al obtener el historial de tomas físicas:', error.message);
      throw error;
    }
    return data || [];
  }

  async getItemsForStockCountBatch(companyId: number, itemCategoryId: number, stockCountId: number,
    warehouseName: string, locationName: string, shelfName: string, maxItems: number) {
    const { data, error } = await this.supabase.rpc('get_items_for_stock_count_batch',
      {
        companyid: companyId, itemcategoryid: itemCategoryId, stockcountid: stockCountId,
        warehousename: warehouseName, locationname: locationName, shelfname: shelfName, maxitems: maxItems
      });
    if (error) {
      console.error('Error al obtener los artículos para el lote:', error.message);
      throw error;
    }
    return data || [];
  }

  async createStockCountBatch(stockCountId: number, requestedQuantity: number, createdByEmail: string,
    itemIds: string[], systemQuantities: number[]) {
    const { data, error } = await this.supabase.rpc('create_stock_count_batch',
      {
        stockcountid: stockCountId, requestedquantity: requestedQuantity, createdbyemail: createdByEmail,
        itemids: itemIds, systemquantities: systemQuantities
      });
    if (error) {
      console.error('Error al crear el lote de conteo:', error.message);
      throw error;
    }
    return data;
  }

  async getStockCountBatches(stockCountId: number) {
    const { data, error } = await this.supabase.rpc('get_stock_count_batches', { stockcountid: stockCountId });
    if (error) {
      console.error('Error al obtener los lotes de la toma física:', error.message);
      throw error;
    }
    return data || [];
  }

  async saveStockCountBatch(stockCountBatchId: number, warehouseName: string, locationName: string, shelfName: string,
    itemIds: string[], countedQuantities: number[]) {
    const { error } = await this.supabase.rpc('save_stock_count_batch',
      {
        stockcountbatchid: stockCountBatchId, warehousename: warehouseName, locationname: locationName, shelfname: shelfName,
        itemids: itemIds, countedquantities: countedQuantities
      });
    if (error) {
      console.error('Error al guardar el conteo del lote:', error.message);
      throw error;
    }
  }

  async getStockCountBatchDetail(stockCountBatchId: number) {
    const { data, error } = await this.supabase.rpc('get_stock_count_batch_detail', { stockcountbatchid: stockCountBatchId });
    if (error) {
      console.error('Error al obtener el detalle del lote:', error.message);
      throw error;
    }
    return data || [];
  }

  async closeStockCount(stockCountId: number, closedByEmail: string) {
    const { error } = await this.supabase.rpc('close_stock_count', { stockcountid: stockCountId, closedbyemail: closedByEmail });
    if (error) {
      console.error('Error al cerrar la toma física:', error.message);
      throw error;
    }
  }
```

- [ ] **Step 2: Verificar que compila**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: sin errores.

- [ ] **Step 3: Commit**

```bash
git add src/app/supabase.service.ts
git commit -m "Add SupabaseService methods for physical inventory counts"
```

---

### Task 4: Util de impresión del tiquete térmico

**Files:**
- Create: `src/app/inventario/toma-fisica/stock-count-ticket.util.ts`

**Interfaces:**
- Consumes: nada de la app (función pura).
- Produces:
  - `interface StockCountTicketItem { itemid: string; itemname: string; systemquantity: number; }`
  - `construirHtmlTicketTomaFisica(categoryName: string, batchNumber: number, items: StockCountTicketItem[]): string`
  - `imprimirTicketTomaFisica(html: string): void`

Usados por `TomaFisicaComponent` (Task 5) y `TomaFisicaDetalleComponent` (Task 6) cada vez que se crea un lote (incluyendo el primero).

- [ ] **Step 1: Escribir el archivo**

```typescript
export interface StockCountTicketItem {
  itemid: string;
  itemname: string;
  systemquantity: number;
}

function escapeHtml(value: string): string {
  return String(value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  } as any)[c]);
}

export function construirHtmlTicketTomaFisica(categoryName: string, batchNumber: number, items: StockCountTicketItem[]): string {
  const filas = items.map(it => `
    <tr>
      <td>${escapeHtml(it.itemid)}</td>
      <td>${escapeHtml(it.itemname)}</td>
      <td style="text-align:right;">${it.systemquantity}</td>
      <td style="text-align:right;">____</td>
    </tr>`).join('');

  return `<!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <style>
      @page { size: 80mm auto; margin: 0mm; }
      body { font-family: 'Courier New', monospace; width: 74mm; font-size: 11px; margin: 0; padding: 4px; }
      table { width: 100%; border-collapse: collapse; }
      th, td { padding: 2px 0; }
      .center { text-align: center; }
      .dashed { border-top: 1px dashed #000; margin: 4px 0; }
    </style>
  </head>
  <body>
    <div class="center"><strong>TOMA FÍSICA DE INVENTARIO</strong></div>
    <div class="center">Lote #${batchNumber}</div>
    <div class="dashed"></div>
    <div>Categoría: ${escapeHtml(categoryName)}</div>
    <div>Fecha: ${new Date().toLocaleString('es-CR')}</div>
    <div>Orden: Código (asc)</div>
    <div class="dashed"></div>
    <table>
      <thead><tr><th style="text-align:left;">Código</th><th style="text-align:left;">Nombre</th><th>Sist.</th><th>Cont.</th></tr></thead>
      <tbody>${filas}</tbody>
    </table>
    <script>window.onload = function () { window.print(); };</script>
  </body>
  </html>`;
}

export function imprimirTicketTomaFisica(html: string): void {
  const ventana = window.open('', '_blank', 'width=400,height=600');
  if (!ventana) {
    alert('Por favor, permite las ventanas emergentes para imprimir el tiquete de la toma física.');
    return;
  }
  ventana.document.write(html);
  ventana.document.close();
}
```

- [ ] **Step 2: Verificar que compila**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: sin errores.

- [ ] **Step 3: Commit**

```bash
git add src/app/inventario/toma-fisica/stock-count-ticket.util.ts
git commit -m "Add thermal ticket builder for physical inventory count batches"
```

---

### Task 5: `TomaFisicaComponent` (selección de categoría, inicio, historial)

**Files:**
- Create: `src/app/inventario/toma-fisica/toma-fisica.component.ts`
- Create: `src/app/inventario/toma-fisica/toma-fisica.component.html`
- Create: `src/app/inventario/toma-fisica/toma-fisica.component.scss`
- Create: `src/app/inventario/toma-fisica/toma-fisica.component.spec.ts`
- Modify: `src/app/app.routes.ts`
- Modify: `src/app/inventario/inventario-opciones/inventario-opciones/inventario-opciones.component.html`

**Interfaces:**
- Consumes: `SupabaseService.getItemCategoryByCompany`, `getOpenStockCountByCategory`, `createStockCount`, `getItemsForStockCountBatch`, `createStockCountBatch`, `getStockCountsByCompany`, `getUserId` (Task 3 + ya existentes); `StorageService.getItem('companyId')`; `environment.ALMACEN/UBICACION/ESTANTE`; `construirHtmlTicketTomaFisica`/`imprimirTicketTomaFisica` (Task 4).
- Produces: ruta `/inventario-opciones/toma-fisica`; navega a `/inventario-opciones/toma-fisica/:stockCountId` (consumida por la Task 6).

- [ ] **Step 1: Crear el componente standalone**

`src/app/inventario/toma-fisica/toma-fisica.component.ts`, mismo patrón que `inventario-disponible.component.ts` (`CommonModule, FormsModule, RouterModule` en `imports`, inyecta `SupabaseService`, `StorageService`, `Router`, implementa `OnInit`). Estado:
- `companyId: number`, `userEmail: string`
- `categories: any[] = []`
- `selectedCategoryId: number | null = null`
- `openStockCount: { stockcountid: number, openedat: string, openedbyemail: string } | null = null`
- `requestedQuantity: number = 20`
- `isChecking = false`, `isCreating = false`
- `historyRows: any[] = []`, `historyCategoryFilter: number | 'all' = 'all'`, `historyStatusFilter: 'all' | 'Abierta' | 'Cerrada' = 'all'`

`ngOnInit()`: lee `companyId` de `storage.getItem('companyId')`; carga `categories` vía `getItemCategoryByCompany`; carga `userEmail` vía `supabase.getUserId()`; carga `historyRows` vía `getStockCountsByCompany(companyId)`.

`async onCategoryChange()`: si `selectedCategoryId` es null, limpia `openStockCount` y retorna. Si no, `isChecking = true`; `const rows = await getOpenStockCountByCategory(companyId, selectedCategoryId)`; `openStockCount = rows[0] ?? null`; `isChecking = false`.

`continuarTomaAbierta()`: `this.router.navigate(['/inventario-opciones/toma-fisica', this.openStockCount!.stockcountid])`.

`get historyFiltered(): any[]` — filtra `historyRows` por `historyCategoryFilter`/`historyStatusFilter`, usado en la plantilla.

- [ ] **Step 2: Implementar `iniciarTomaFisica()`**

```typescript
async iniciarTomaFisica() {
  if (!this.selectedCategoryId || this.requestedQuantity < 1 || this.openStockCount) { return; }
  this.isCreating = true;
  try {
    const candidatos = await this.supabase.getItemsForStockCountBatch(
      this.companyId, this.selectedCategoryId, -1,
      environment.ALMACEN, environment.UBICACION, environment.ESTANTE, this.requestedQuantity
    );
    if (candidatos.length === 0) {
      alert('No hay artículos con existencia para contar en esta categoría.');
      return;
    }

    let stockCountId: number;
    try {
      stockCountId = await this.supabase.createStockCount(this.companyId, this.selectedCategoryId, this.userEmail);
    } catch (e: any) {
      if (e?.code === '23505') {
        alert('Ya existe una toma física abierta para esta categoría.');
        await this.onCategoryChange();
        return;
      }
      throw e;
    }

    const itemIds = candidatos.map((c: any) => c.itemid);
    const systemQuantities = candidatos.map((c: any) => c.systemquantity);
    await this.supabase.createStockCountBatch(stockCountId, this.requestedQuantity, this.userEmail, itemIds, systemQuantities);

    const categoryName = this.categories.find((c: any) => c.itemcategoryid === this.selectedCategoryId)?.itemcategoryname ?? '';
    imprimirTicketTomaFisica(construirHtmlTicketTomaFisica(categoryName, 1, candidatos));

    this.router.navigate(['/inventario-opciones/toma-fisica', stockCountId]);
  } catch (error) {
    console.error('Error al iniciar la toma física:', error);
    alert('Ocurrió un error al iniciar la toma física. Intenta de nuevo.');
  } finally {
    this.isCreating = false;
  }
}
```

- [ ] **Step 3: Crear la plantilla**

`src/app/inventario/toma-fisica/toma-fisica.component.html`, mismo estilo visual (`scr-page`, `scr-inner`, `scr-back`, `scr-title`) que `inventario-opciones.component.html`:
- Selector `<select [(ngModel)]="selectedCategoryId" (ngModelChange)="onCategoryChange()">` con `categories` (`itemcategoryid`/`itemcategoryname`).
- Si `isChecking`: indicador de carga.
- Si `openStockCount`: bloque "Ya existe una toma física abierta para esta categoría (iniciada por {{ openStockCount.openedbyemail }} el {{ openStockCount.openedat | date:'short' }})" + botón "Continuar" → `continuarTomaAbierta()`.
- Si no hay `openStockCount` y hay categoría seleccionada: input numérico `[(ngModel)]="requestedQuantity"` ("¿Cuántos artículos quiere contar?") + botón "Iniciar toma física" (`[disabled]="isCreating"`) → `iniciarTomaFisica()`.
- Tabla de historial (`historyFiltered`): columnas categoría, estado, abierta por/fecha, cerrada por/fecha, total de lotes, y un `routerLink` "Ver detalle" a `/inventario-opciones/toma-fisica/{{ row.stockcountid }}`. Selectores de filtro por categoría y estado ligados a `historyCategoryFilter`/`historyStatusFilter`.

- [ ] **Step 4: Registrar la ruta**

En `src/app/app.routes.ts`, después del bloque de la ruta `inventario-opciones/lista-articulos` (termina en la línea 82) y antes del bloque de `cuentas-cobrar-opciones` (línea 83), importar `TomaFisicaComponent` y agregar:
```typescript
{
  path: 'inventario-opciones/toma-fisica',
  component: TomaFisicaComponent,
  canActivate: [AuthGuard]
},
```
(mismo patrón de `canActivate: [AuthGuard]` que las rutas vecinas de `inventario-opciones/*`).

- [ ] **Step 5: Agregar el tile en `inventario-opciones.component.html`**

Dentro de `<div class="scr-grid cols-3">` (línea 13), después del tile "Inventario disponible" (línea 43) y antes del `</div>` que cierra el grid (línea 45), agregar:
```html
      <a [routerLink]="['/inventario-opciones/toma-fisica']" class="scr-tile">
        <span class="scr-tile-head">
          <svg class="scr-icon" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span class="scr-tile-title">Toma física</span>
        </span>
        <span class="scr-tile-desc">Recuento físico de inventario por categoría, con ajuste automático</span>
      </a>
```

- [ ] **Step 6: Verificar que compila**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: sin errores.

- [ ] **Step 7: Commit**

```bash
git add src/app/inventario/toma-fisica/toma-fisica.component.ts src/app/inventario/toma-fisica/toma-fisica.component.html src/app/inventario/toma-fisica/toma-fisica.component.scss src/app/inventario/toma-fisica/toma-fisica.component.spec.ts src/app/app.routes.ts src/app/inventario/inventario-opciones/inventario-opciones/inventario-opciones.component.html
git commit -m "Add stock count category screen, start flow, and history list"
```

---

### Task 6: `TomaFisicaDetalleComponent` (conteo activo, nuevo conteo, cerrar, lotes/detalle)

**Files:**
- Create: `src/app/inventario/toma-fisica/toma-fisica-detalle/toma-fisica-detalle.component.ts`
- Create: `src/app/inventario/toma-fisica/toma-fisica-detalle/toma-fisica-detalle.component.html`
- Create: `src/app/inventario/toma-fisica/toma-fisica-detalle/toma-fisica-detalle.component.scss`
- Create: `src/app/inventario/toma-fisica/toma-fisica-detalle/toma-fisica-detalle.component.spec.ts`
- Modify: `src/app/app.routes.ts`

**Interfaces:**
- Consumes: `SupabaseService.getStockCountsByCompany` (para el encabezado: se filtra por `stockcountid` en memoria, ya que no hay un `get_stock_count_by_id`; alternativa más simple: reusar `getOpenStockCountByCategory`/`getStockCountsByCompany` — ver Step 1), `getStockCountBatches`, `getItemsForStockCountBatch`, `createStockCountBatch`, `saveStockCountBatch`, `getStockCountBatchDetail`, `closeStockCount`, `getUserId`; `construirHtmlTicketTomaFisica`/`imprimirTicketTomaFisica` (Task 4); `environment.ALMACEN`/`UBICACION`/`ESTANTE`; `ActivatedRoute` para leer `:stockCountId`.
- Produces: ruta `/inventario-opciones/toma-fisica/:stockCountId`.

- [ ] **Step 1: Crear el componente y cargar el encabezado + lotes**

`src/app/inventario/toma-fisica/toma-fisica-detalle/toma-fisica-detalle.component.ts`, standalone (`CommonModule, FormsModule, RouterModule`), inyecta `SupabaseService`, `StorageService`, `ActivatedRoute`, `Router`. Estado:
- `stockCountId: number` (de `route.snapshot.paramMap.get('stockCountId')`)
- `companyId: number`, `userEmail: string`
- `stockCountHeader: any | null` (de `getStockCountsByCompany(companyId)` filtrando por `stockcountid === this.stockCountId` en memoria — no hace falta una función nueva para un solo registro)
- `batches: any[] = []` (de `getStockCountBatches(stockCountId)`)
- `batchDetails: Record<number, any[]>` — detalle cargado perezosamente por `stockcountbatchid` (para los lotes ya guardados, vía `getStockCountBatchDetail`)
- `pendingBatch: { stockcountbatchid: number, items: { itemid: string, itemname: string, systemquantity: number, countedquantity: number | null }[] } | null` — el lote más reciente si su `savedat` es `null`
- `requestedQuantity: number = 20`, `isRequestingBatch = false`, `isSaving = false`, `isClosing = false`

`ngOnInit()`: carga `companyId`/`userEmail`; `await cargarEstado()`.

`async cargarEstado()`: recarga `stockCountHeader` y `batches`; si el último elemento de `batches` (máximo `batchnumber`) tiene `savedat == null`, construye `pendingBatch` a partir de `getStockCountBatchDetail(ese batchid)` (mapeando `countedquantity` ya guardado como `null` inicial para los campos del formulario); si no, `pendingBatch = null`.

`get lotesGuardados()`: `batches` cuyo `savedat` no es null, para la sección "Lotes anteriores".

`async verDetalleLote(batchId: number)`: si `batchDetails[batchId]` no existe, `batchDetails[batchId] = await getStockCountBatchDetail(batchId)` (carga perezosa para el detalle expandible de cada lote guardado).

`get puedeCerrar(): boolean`: `this.stockCountHeader?.status === 'Abierta' && this.pendingBatch === null`.

- [ ] **Step 2: Implementar "Nuevo conteo"**

```typescript
async solicitarNuevoLote() {
  if (this.requestedQuantity < 1 || this.pendingBatch) { return; }
  this.isRequestingBatch = true;
  try {
    const candidatos = await this.supabase.getItemsForStockCountBatch(
      this.companyId, this.stockCountHeader.itemcategoryid, this.stockCountId,
      environment.ALMACEN, environment.UBICACION, environment.ESTANTE, this.requestedQuantity
    );
    if (candidatos.length === 0) {
      alert('No quedan artículos pendientes por contar en esta categoría.');
      return;
    }

    const itemIds = candidatos.map((c: any) => c.itemid);
    const systemQuantities = candidatos.map((c: any) => c.systemquantity);
    await this.supabase.createStockCountBatch(this.stockCountId, this.requestedQuantity, this.userEmail, itemIds, systemQuantities);

    const siguienteNumero = (this.batches.at(-1)?.batchnumber ?? 0) + 1;
    imprimirTicketTomaFisica(construirHtmlTicketTomaFisica(this.stockCountHeader.itemcategoryname, siguienteNumero, candidatos));

    await this.cargarEstado();
  } catch (error) {
    console.error('Error al pedir el nuevo lote:', error);
    alert('Ocurrió un error al pedir el nuevo lote. Intenta de nuevo.');
  } finally {
    this.isRequestingBatch = false;
  }
}
```

- [ ] **Step 3: Implementar "Guardar conteo"**

```typescript
async guardarConteo() {
  if (!this.pendingBatch) { return; }
  const incompletos = this.pendingBatch.items.some(i => i.countedquantity === null || i.countedquantity === undefined);
  if (incompletos) {
    alert('Debe ingresar la cantidad contada de todos los artículos antes de guardar.');
    return;
  }
  this.isSaving = true;
  try {
    const itemIds = this.pendingBatch.items.map(i => i.itemid);
    const countedQuantities = this.pendingBatch.items.map(i => i.countedquantity as number);
    await this.supabase.saveStockCountBatch(
      this.pendingBatch.stockcountbatchid,
      environment.ALMACEN, environment.UBICACION, environment.ESTANTE,
      itemIds, countedQuantities
    );
    await this.cargarEstado();
  } catch (error) {
    console.error('Error al guardar el conteo:', error);
    alert('Ocurrió un error al guardar el conteo. Intenta de nuevo.');
  } finally {
    this.isSaving = false;
  }
}
```

- [ ] **Step 4: Implementar "Cerrar toma física"**

```typescript
async cerrarTomaFisica() {
  if (!this.puedeCerrar || !confirm('¿Cerrar esta toma física? No se podrá seguir contando en esta categoría hasta abrir una nueva.')) { return; }
  this.isClosing = true;
  try {
    await this.supabase.closeStockCount(this.stockCountId, this.userEmail);
    await this.cargarEstado();
  } catch (error) {
    console.error('Error al cerrar la toma física:', error);
    alert('Ocurrió un error al cerrar la toma física. Intenta de nuevo.');
  } finally {
    this.isClosing = false;
  }
}
```

- [ ] **Step 5: Crear la plantilla**

`src/app/inventario/toma-fisica/toma-fisica-detalle/toma-fisica-detalle.component.html`:
- Encabezado: `stockCountHeader.itemcategoryname`, `status`, `openedbyemail`/`openedat`, y si está cerrada, `closedbyemail`/`closedat`.
- Sección "Lotes anteriores" (`lotesGuardados`): una fila por lote con número, cantidad pedida, fecha/usuario, y un botón "Ver detalle" que llama `verDetalleLote(batch.stockcountbatchid)` y expande una tabla con `batchDetails[batch.stockcountbatchid]` (código, nombre, sistema, contado, si se ajustó).
- Si `stockCountHeader.status === 'Abierta'`:
  - Si `pendingBatch`: tabla con `itemid`/`itemname`/`systemquantity` y un `<input type="number" [(ngModel)]="item.countedquantity">` por fila; botón "Guardar conteo" (`[disabled]="isSaving"`) → `guardarConteo()`.
  - Si no `pendingBatch`: input `[(ngModel)]="requestedQuantity"` + botón "Nuevo conteo" (`[disabled]="isRequestingBatch"`) → `solicitarNuevoLote()`.
  - Botón "Cerrar toma física" (`[disabled]="!puedeCerrar || isClosing"`), con el texto "Guarde el conteo del lote actual antes de cerrar" visible cuando `pendingBatch` no es null.
- Enlace `routerLink="/inventario-opciones/toma-fisica"` para volver al listado.

- [ ] **Step 6: Registrar la ruta**

En `src/app/app.routes.ts`, inmediatamente después del bloque de la ruta `inventario-opciones/toma-fisica` agregado en la Task 5:
```typescript
{
  path: 'inventario-opciones/toma-fisica/:stockCountId',
  component: TomaFisicaDetalleComponent,
  canActivate: [AuthGuard]
},
```

- [ ] **Step 7: Verificar que compila**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: sin errores.

- [ ] **Step 8: Commit**

```bash
git add src/app/inventario/toma-fisica/toma-fisica-detalle/ src/app/app.routes.ts
git commit -m "Add active counting screen, batch history, and manual close for stock counts"
```

---

### Task 7: Verificación final y QA manual end-to-end

**Files:** ninguno (solo verificación).

- [ ] **Step 1: Build limpio de punta a punta**

Run: `npx tsc --noEmit -p tsconfig.app.json` → sin errores.
Run: `npx ng build` → build exitoso.
Run: `git checkout -- dist .angular` (y `git clean -fd dist` si aplica) → sin cambios pendientes en esas carpetas.
Run: `git status --short` → limpio salvo los commits ya hechos en las tareas anteriores.

- [ ] **Step 2: QA manual con datos reales en la app**

Levantar la app (`npm start`), ir a Inventario → Toma física, usando una categoría real con varios artículos activos con stock en `GENERAL`:
1. Elegir la categoría, pedir un lote de 2-3 artículos, confirmar que se abre la ventana de impresión del tiquete térmico (80mm) con Código/Nombre/Sistema/espacio en blanco, y que la pantalla muestra la misma lista con un campo de cantidad contada por fila.
2. Digitar cantidades (una igual al sistema, una mayor, una menor) y guardar. Confirmar en "Inventario disponible" → "ver transacciones" de esos artículos que aparecen los movimientos nuevos con la nota "Ajuste por toma física #... - Lote 1", con el signo correcto, y que el artículo con cantidad igual no tiene ningún movimiento nuevo.
3. Pedir un "Nuevo conteo" (lote 2) y confirmar que se imprime otro tiquete y que no repite ningún artículo del lote 1.
4. Intentar guardar un lote dejando una cantidad en blanco: confirmar que se rechaza y no se guarda nada.
5. Sin guardar el lote actual, intentar "Cerrar toma física": confirmar que el botón está deshabilitado o que se muestra el error correspondiente.
6. Guardar ese lote y cerrar la toma física; confirmar que el estado cambia a "Cerrada" y que la pantalla queda de solo lectura con todos los lotes y su detalle visibles.
7. Volver a la pantalla de categorías, elegir la misma categoría: confirmar que ya no ofrece "Iniciar" (porque está cerrada) y que se puede iniciar una toma física nueva para ella.
8. Mientras una toma física para una categoría está abierta (sin cerrar), intentar iniciar otra para la misma categoría desde otra pestaña o después de recargar: confirmar que se ofrece "Continuar" en vez de poder crear una segunda.
9. Elegir una categoría sin ningún artículo con existencia en `GENERAL` (o pedir un lote después de agotar todos los artículos) y confirmar el mensaje de "no hay artículos" sin crear nada vacío.
10. Revisar el historial: confirmar que lista tanto la toma física cerrada del Step 6 como cualquier otra existente, con los filtros de categoría/estado funcionando.

- [ ] **Step 3: Repasar la sección "Review Focus" de este plan una vez más end-to-end**

Confirmar, en la app real, cada punto de "Review Focus" (guardado parcial rechazado, lote con menos artículos de los pedidos sin romper la pantalla, doble intento de abrir la misma categoría bloqueado con mensaje claro, cierre bloqueado con lote sin guardar, categoría sin candidatos no crea nada vacío).

- [ ] **Step 4: Actualizar el ledger de progreso (si se usa subagent-driven-development)**

Si se ejecuta este plan vía `superpowers:subagent-driven-development`, este paso ya lo cubre el flujo estándar de esa skill (`.superpowers/sdd/progress.md`).
