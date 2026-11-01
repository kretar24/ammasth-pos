# Informe Financiero Formal — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar, dentro del módulo de Reportes, un botón "Generar Informe Formal" que produce un documento imprimible (hoja carta, para guardar como PDF desde el navegador) con el resumen de ingresos/cobros del rango de fechas seleccionado — excluyendo ventas anuladas — para uso ante bancos, proveedores o archivo propio.

**Architecture:** 4 funciones SQL nuevas en Supabase (aditivas, no tocan ninguna función existente) alimentan 3 métodos nuevos en `SupabaseService`, que a su vez alimentan un método nuevo en `ReporteGeneralComponent` que agrega los datos y construye un documento HTML, abierto en una ventana nueva con `window.print()` — mismo mecanismo que ya usa `cierre-caja.component.ts`, sin ninguna librería de PDF nueva.

**Tech Stack:** PostgreSQL (funciones `plpgsql`, Supabase), Angular 19 standalone component, TypeScript, HTML/CSS generado como string.

**Spec:** [docs/superpowers/specs/2026-11-01-reporte-financiero-formal-design.md](../specs/2026-11-01-reporte-financiero-formal-design.md)

## Global Constraints

- No existe suite de tests automatizados en este repo. Verificación de tareas TS: `npx tsc --noEmit -p tsconfig.app.json`. Verificación de build: `npx ng build`, seguido de `git checkout -- dist .angular` (y `git clean -fd dist` si aparecen archivos sin trackear) para no ensuciar el diff.
- No se modifica ninguna función SQL existente — solo se agregan 4 funciones nuevas, exclusivas de este informe.
- Las 4 funciones nuevas usan `America/Guatemala` como zona horaria (misma convención que todas las funciones de reportes existentes).
- El informe excluye ventas anuladas (`Invoice.AnnulmentDate is not null`) en las 4 secciones: resumen por tipo de documento, resumen por método de pago, listado de facturas y listado de recibos.
- Un pago aplicado a más de un documento se incluye completo en el resumen por método de pago mientras al menos uno de esos documentos no esté anulado; solo se excluye si todos lo están. Un pago o recibo cuyo documento de referencia no se puede resolver se incluye (no hay evidencia de que esté anulado).
- El número de recibo es `Payment.PaymentConsecutive` (ej. `RE-000003565`), no un ID interno.
- No se agrega ninguna librería de generación de PDF — se usa `window.open` + `window.print()`, igual patrón que `cierre-caja.component.ts`.
- El informe reutiliza `fechaInicial`/`fechaFinal` ya existentes en `ReporteGeneralComponent` — no se agrega un selector de periodo nuevo.
- Fuera de alcance (no construir): ventas por categoría, gastos, utilidad neta, gráficos, numeración de recibo propia, selector de periodo nuevo, guardado del informe en Supabase Storage.
- El archivo SQL de la Task 1 se entrega listo para que el usuario lo ejecute manualmente en el SQL Editor de Supabase (proyecto AMMASTH, `uisglxbwxviylvikpniq`) — nadie más lo aplica por él. El resto del plan (Tasks 2-4) asume que ya fue aplicado antes de empezar.

## Review Focus

- Rango de fechas sin movimientos: las 4 secciones deben mostrarse vacías/en cero sin que el informe falle o quede en blanco.
- Factura o apartado anulado dentro del rango: debe desaparecer de las 4 secciones del informe formal (no solo de una), aunque siga apareciendo en el dashboard normal sin cambios.
- Recibo de abono cuyo documento original fue anulado después de cobrarse: debe excluirse del listado de recibos y de su aporte al resumen por método de pago, salvo que ese mismo pago también haya cubierto otro documento que sigue vigente (ver regla de "pago aplicado a varios documentos").
- Ventana de impresión bloqueada por el navegador (`window.open` devuelve `null`): debe mostrar un aviso claro, igual que ya hace `cierre-caja`, en vez de fallar en silencio o lanzar una excepción no controlada.
- Rango de fechas con miles de facturas/recibos: el informe no debe crashear ni truncar silenciosamente los listados (aunque el documento resultante sea largo).

---

## File Structure

- **Create** `docs/superpowers/sql/2026-11-01-05-informe-formal-functions.sql` — las 4 funciones SQL nuevas, documentadas y comentadas, siguiendo la convención de `2026-08-29-04-invoice-atomic-save.sql`.
- **Modify** `src/app/supabase.service.ts` — agrega 3 métodos nuevos (`getInvoicesForFormalReportByCompany`, `getPaymentsForFormalReportByCompany`, `getReceiptsForFormalReportByCompany`), insertados después de `getTotalAbonosForDateByCompany` (línea 1937).
- **Modify** `src/app/reportes/reporte-general/reporte-general.component.ts` — agrega `generarInformeFormal()`, `construirHtmlInformeFormal(data)` y el estado `isGeneratingReport`.
- **Modify** `src/app/reportes/reporte-general/reporte-general.component.html` — agrega el botón "Generar Informe Formal" dentro de la tarjeta de filtros ya existente.

---

### Task 1: Funciones SQL del informe formal

**Files:**
- Create: `docs/superpowers/sql/2026-11-01-05-informe-formal-functions.sql` (ya escrito y entregado al usuario — ver abajo)

**Interfaces:**
- Produces: RPCs `get_invoices_for_formal_report_by_company(companyid, datefrom, dateto, doctype)`, `get_payments_for_formal_report_by_company(companyid, datefrom, dateto)`, `get_receipts_for_formal_report_by_company(companyid, datefrom, dateto, doctype)` en el esquema `public` del proyecto Supabase `uisglxbwxviylvikpniq`. Ninguna función existente se modifica.

- [x] **Step 1: Escribir el archivo SQL** — ya hecho: `docs/superpowers/sql/2026-11-01-05-informe-formal-functions.sql`, con las 3 funciones y las consultas de verificación comentadas al final.

- [ ] **Step 2: El usuario aplica el archivo manualmente**

El usuario ejecuta el contenido completo del archivo en el SQL Editor de Supabase (proyecto AMMASTH, `uisglxbwxviylvikpniq`). Nadie más lo aplica por él. Las Tasks 2-4 de este plan asumen que ya quedó aplicado.

- [ ] **Step 3: Verificar que las 3 funciones existen**

Ejecutar:
```sql
select proname from pg_proc where proname in (
  'get_invoices_for_formal_report_by_company',
  'get_payments_for_formal_report_by_company',
  'get_receipts_for_formal_report_by_company'
);
```
Esperado: las 3 filas.

- [ ] **Step 4: Verificar con datos reales que se excluye una venta anulada conocida**

La compañía 3 tiene el apartado `FAC-000003395` (InvoiceId 6416), creado 2026-07-27, anulado el 2026-10-05. Ejecutar (también está comentada al final del archivo SQL):
```sql
select * from get_invoices_for_formal_report_by_company(3, '2026-07-27T00:00:00-06'::timestamptz, '2026-07-27T23:59:59-06'::timestamptz, 'Apartado');
```
Esperado: el resultado NO incluye `documento = 'FAC-000003395'` (comparar contra `get_transactions_by_date_by_type_by_company` con los mismos parámetros, que sí lo incluye hoy — confirma que el filtro nuevo realmente excluye algo, no que la consulta esté vacía por otra razón).

- [ ] **Step 5: Verificar con datos reales que se excluye el pago ligado a esa misma venta anulada**

Esa venta tuvo un pago inicial (`Payment.PaymentId = 7593`, consecutivo `RE-000004390`, monto 6900) ligado únicamente a ella. Ejecutar:
```sql
select * from get_payments_for_formal_report_by_company(3, '2026-07-27T00:00:00-06'::timestamptz, '2026-07-27T23:59:59-06'::timestamptz);
```
Esperado: la suma total para ese rango NO incluye los 6900 de ese pago (comparar contra `get_total_by_payment_by_company` con los mismos parámetros, que sí lo incluye hoy).

- [ ] **Step 6: Commit**

```bash
git add docs/superpowers/sql/2026-11-01-05-informe-formal-functions.sql
git commit -m "Add SQL functions for the formal financial report (excludes voided sales)"
```

---

### Task 2: Métodos nuevos en `SupabaseService`

**Files:**
- Modify: `src/app/supabase.service.ts:1937` (después de `getTotalAbonosForDateByCompany`, antes de `getBanksByCompany`)

**Interfaces:**
- Consumes: las 3 funciones RPC de la Task 1 (mismos nombres y parámetros).
- Produces: `getInvoicesForFormalReportByCompany(dateFrom: string, dateTo: string, companyId: number, doctype: string): Promise<any[]>` (filas `{cedula, nombre_cliente, documento, fecha, monto}`), `getPaymentsForFormalReportByCompany(dateFrom: string, dateTo: string, companyId: number): Promise<any[]>` (filas `{amount, doctype}`), `getReceiptsForFormalReportByCompany(dateFrom: string, dateTo: string, companyId: number, doctype: string): Promise<any[]>` (filas `{cedula, nombre_cliente, numero_recibo, documento_referencia, fecha, monto}`).

- [ ] **Step 1: Agregar los 3 métodos**

En `src/app/supabase.service.ts`, inmediatamente después del cierre de `getTotalAbonosForDateByCompany` (línea 1937) y antes de `async getBanksByCompany`, insertar:

```typescript
  async getInvoicesForFormalReportByCompany(dateFrom: string, dateTo: string, companyId: number, doctype: string) {
    const { data, error } = await this.supabase.rpc('get_invoices_for_formal_report_by_company',
      {
        datefrom: dateFrom,
        dateto: dateTo,
        companyid: companyId,
        doctype: doctype
      });
    if (error) {
      console.error('Error al obtener las facturas del informe formal:', error.message);
      throw error;
    }
    return data;
  }

  async getPaymentsForFormalReportByCompany(dateFrom: string, dateTo: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_payments_for_formal_report_by_company',
      {
        datefrom: dateFrom,
        dateto: dateTo,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener los pagos del informe formal:', error.message);
      throw error;
    }
    return data;
  }

  async getReceiptsForFormalReportByCompany(dateFrom: string, dateTo: string, companyId: number, doctype: string) {
    const { data, error } = await this.supabase.rpc('get_receipts_for_formal_report_by_company',
      {
        datefrom: dateFrom,
        dateto: dateTo,
        companyid: companyId,
        doctype: doctype
      });
    if (error) {
      console.error('Error al obtener los recibos del informe formal:', error.message);
      throw error;
    }
    return data;
  }
```

- [ ] **Step 2: Verificar que compila**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: sin errores.

- [ ] **Step 3: Commit**

```bash
git add src/app/supabase.service.ts
git commit -m "Add SupabaseService methods for the formal financial report"
```

---

### Task 3: Lógica, plantilla de impresión y botón en `ReporteGeneralComponent`

**Files:**
- Modify: `src/app/reportes/reporte-general/reporte-general.component.ts`
- Modify: `src/app/reportes/reporte-general/reporte-general.component.html`

**Interfaces:**
- Consumes: `getInvoicesForFormalReportByCompany`, `getPaymentsForFormalReportByCompany`, `getReceiptsForFormalReportByCompany` (Task 2); `this.storage.getItem('companyName'|'cedula'|'telefono')` (ya existen desde el login); `this.fechaInicial`, `this.fechaFinal`, `this.companyId` (ya existen en el componente).
- Produces: `generarInformeFormal(): Promise<void>` (enlazado al nuevo botón), `isGeneratingReport: boolean`.

- [ ] **Step 1: Agregar el estado y `generarInformeFormal()`**

En `src/app/reportes/reporte-general/reporte-general.component.ts`, agregar la propiedad `isGeneratingReport: boolean = false;` junto a `isLoading`, y el método:

```typescript
  async generarInformeFormal() {
    this.isGeneratingReport = true;
    try {
      const fechaInicialTZ = new Date(this.fechaInicial + 'T00:00:00').toISOString();
      const fechaFinalTZ = new Date(this.fechaFinal + 'T23:59:59').toISOString();

      const tiposDocumento = ['Factura Contado', 'Factura Crédito', 'Apartado'];
      const facturasPorTipo = await Promise.all(
        tiposDocumento.map(tipo =>
          this.supabase.getInvoicesForFormalReportByCompany(fechaInicialTZ, fechaFinalTZ, this.companyId, tipo)
        )
      );
      const facturasInforme = tiposDocumento
        .flatMap((tipo, i) => facturasPorTipo[i].map((f: any) => ({ ...f, tipo })))
        .sort((a: any, b: any) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());

      const resumenPorTipoInforme = tiposDocumento.map(tipo => ({
        tipo,
        monto: facturasInforme.filter((f: any) => f.tipo === tipo).reduce((sum: number, f: any) => sum + f.monto, 0)
      }));

      const resumenPorPagoInforme = await this.supabase.getPaymentsForFormalReportByCompany(fechaInicialTZ, fechaFinalTZ, this.companyId);

      const tiposAbono = ['Factura Crédito', 'Apartado'];
      const recibosPorTipo = await Promise.all(
        tiposAbono.map(tipo =>
          this.supabase.getReceiptsForFormalReportByCompany(fechaInicialTZ, fechaFinalTZ, this.companyId, tipo)
        )
      );
      const recibosInforme = tiposAbono
        .flatMap((tipo, i) => recibosPorTipo[i].map((r: any) => ({ ...r, tipo })))
        .sort((a: any, b: any) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());

      this.abrirVentanaInformeFormal({
        companyName: this.storage.getItem('companyName'),
        cedula: this.storage.getItem('cedula'),
        telefono: this.storage.getItem('telefono'),
        fechaInicial: this.fechaInicial,
        fechaFinal: this.fechaFinal,
        facturasInforme,
        resumenPorTipoInforme,
        resumenPorPagoInforme,
        recibosInforme
      });
    } catch (error) {
      console.error('Error al generar el informe formal:', error);
      alert('Ocurrió un error al generar el informe. Intenta de nuevo.');
    } finally {
      this.isGeneratingReport = false;
    }
  }
```

- [ ] **Step 2: Agregar `abrirVentanaInformeFormal` y `construirHtmlInformeFormal`**

Mismo archivo. `abrirVentanaInformeFormal(data: any): void` abre la ventana (mismo patrón que `imprimirReporte` en `cierre-caja.component.ts`: `window.open('', '_blank', 'width=900,height=700')`; si devuelve `null`, `alert('Por favor, permite las ventanas emergentes para generar el informe.')` y `return`; si no, `document.write(html)` + `document.close()`).

`construirHtmlInformeFormal(data: any): string` devuelve el documento HTML completo. Requisitos de contenido y orden (de la spec, sección "Alcance del contenido"):
1. Encabezado: `data.companyName`, `data.cedula`, `data.telefono`, título "Informe Financiero de Ingresos y Cobros", rango `data.fechaInicial`–`data.fechaFinal`, fecha/hora de generación (`new Date()`).
2. Tabla resumen por tipo de documento (`data.resumenPorTipoInforme`: `tipo`, `monto`) con total general en negrita al pie.
3. Tabla resumen por método de pago (`data.resumenPorPagoInforme`: `doctype`, `amount`) con total general en negrita al pie.
4. Tabla listado de facturas (`data.facturasInforme`: columnas cédula, cliente, documento, tipo, fecha, monto), una fila por factura, sin líneas de producto.
5. Tabla listado de recibos (`data.recibosInforme`: columnas cédula, cliente, número de recibo, documento de referencia, tipo, fecha, monto).

Requisitos de estilo (CSS embebido en el `<style>` del documento, dentro de un `<script>` que llame `window.print()` al cargar y `window.close()` después, igual patrón que `cierre-caja.component.ts`):
- Ancho tipo hoja carta (~21.59cm / 816px), tipografía sans-serif legible (no monoespaciada/no estilo ticket).
- Una tabla por sección, con encabezado de columna y el total en negrita.
- Montos formateados con separador de miles (`monto.toLocaleString('es-CR')`) y prefijo `₡`.
- Reglas `@media print` para que cada tabla no se corte a la mitad entre páginas de forma ilegible (`break-inside: avoid` o equivalente en las filas).

El cuerpo exacto del HTML/CSS queda a criterio del implementador — la spec fija el contenido y el orden de las secciones, no el markup.

- [ ] **Step 3: Agregar el botón al template**

En `src/app/reportes/reporte-general/reporte-general.component.html`, dentro del contenedor `grid grid-cols-1 md:grid-cols-4 gap-4` (línea 17), después del `</div>` que cierra el bloque de "Fecha Final" (línea 35) y antes del `</div>` que cierra el grid (línea 36), agregar una celda nueva:

```html
          <div class="flex items-end">
            <button
              type="button"
              (click)="generarInformeFormal()"
              [disabled]="isGeneratingReport"
              class="w-full p-2 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white rounded font-medium text-sm">
              {{ isGeneratingReport ? 'Generando...' : 'Generar Informe Formal' }}
            </button>
          </div>
```

- [ ] **Step 4: Verificar que compila**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: sin errores.

Run: `npx ng build`
Expected: build exitoso.

Luego: `git checkout -- dist .angular` (y `git clean -fd dist` si aplica).

- [ ] **Step 5: QA manual con datos reales**

Levantar la app (`npm start`), ir a Reportes:
1. Seleccionar la compañía 3, rango 2026-07-27 a 2026-07-27, y hacer clic en "Generar Informe Formal". En la ventana/PDF resultante, confirmar que `FAC-000003395` NO aparece en el listado de facturas ni su monto (₡20,900) en el resumen por tipo Apartado, y que los ₡6,900 de `RE-000004390` no aparecen en el resumen por método de pago — aunque esa misma venta y ese mismo pago SÍ se ven hoy en las tarjetas del dashboard normal (sin cambios).
2. Seleccionar un rango con movimiento normal (sin anulados) y confirmar que los totales por tipo de documento y por método de pago del informe coinciden con los que ya muestra el dashboard para ese mismo rango (cuando no hay anulados de por medio, deben coincidir).
3. Seleccionar un rango sin ningún movimiento (ej. una fecha futura) y confirmar que el informe se genera igual, con las tablas vacías, sin error en consola.
4. Bloquear las ventanas emergentes en el navegador y confirmar que aparece el aviso "Por favor, permite las ventanas emergentes..." en vez de fallar en silencio.
5. Confirmar visualmente que el documento se ve como una hoja carta legible (no como un ticket angosto), con las 4 secciones en el orden correcto y los montos con separador de miles.

- [ ] **Step 6: Commit**

```bash
git add src/app/reportes/reporte-general/reporte-general.component.ts src/app/reportes/reporte-general/reporte-general.component.html
git commit -m "Add formal financial report generation to the Reportes screen"
```

---

### Task 4: Verificación final

**Files:** ninguno (solo verificación).

- [ ] **Step 1: Build limpio de punta a punta**

Run: `npx tsc --noEmit -p tsconfig.app.json` → sin errores.
Run: `npx ng build` → build exitoso.
Run: `git checkout -- dist .angular` (y `git clean -fd dist` si aplica) → sin cambios pendientes en esas carpetas.
Run: `git status --short` → limpio salvo los commits ya hechos en las tareas anteriores.

- [ ] **Step 2: Repasar el checklist de "Review Focus" una vez más end-to-end**

Confirmar, generando el informe real en la app, cada punto de la sección "Review Focus" de este plan (rango vacío, venta anulada excluida en las 4 secciones, recibo de un documento anulado excluido salvo pago mixto con documento vigente, aviso de pop-up bloqueado, rango con volumen alto de filas sin errores).

- [ ] **Step 3: Actualizar el ledger de progreso (si se usa subagent-driven-development)**

Si se ejecuta este plan vía `superpowers:subagent-driven-development`, este paso ya lo cubre el flujo estándar de esa skill (`.superpowers/sdd/progress.md`).
