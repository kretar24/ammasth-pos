# Informe Financiero Formal (Ingresos y Cobros) — Diseño

**Fecha:** 2026-11-01
**Estado:** Aprobado, pendiente de plan de implementación
**Depende de:** módulo existente `src/app/reportes/reporte-general/` (dashboard de reportes actual)

## Contexto

El módulo de Reportes (`ReporteGeneralComponent`) ya calcula, para un rango de fechas elegido, los totales de ventas por tipo de documento (Factura Contado, Factura Crédito, Apartado) y por método de pago (Efectivo, Tarjeta, SINPE, Transferencia, Tarjeta de Regalo, Vale de pago), además de los abonos recibidos sobre créditos y apartados. Esto es correcto y funcional, pero solo existe como dashboard en pantalla (tarjetas + gráfico), sin ninguna forma de entregarlo como documento serio a un banco, proveedor, o para archivo propio.

Este documento cubre agregar, dentro de la misma pantalla de Reportes, la generación de un **informe formal imprimible/exportable a PDF** para el rango de fechas ya seleccionado, con el mismo nivel de detalle que hoy se puede consultar en pantalla (drill-down) pero presentado como un documento con encabezado de empresa, secciones claras y listados detallados de facturas y recibos.

No se agrega infraestructura de PDF nueva: se usa el mismo patrón ya existente en la app (ventana nueva + `window.print()`, visto en `cierre-caja.component.ts`), con una plantilla HTML/CSS propia de tamaño carta en vez del formato angosto tipo ticket térmico. El usuario genera el PDF eligiendo "Guardar como PDF" en el diálogo de impresión del navegador — no requiere ninguna librería adicional (`jsPDF`, `pdfmake`, etc.).

## Alcance del contenido

El informe cubre **únicamente ingresos y cobros**, para el rango `fechaInicial`–`fechaFinal` que el usuario ya tiene seleccionado en el dashboard (no se agrega un selector de periodo nuevo; se reutiliza el existente). Secciones, en este orden:

1. **Encabezado**: nombre de la empresa, cédula jurídica, teléfono, título del informe ("Informe Financiero de Ingresos y Cobros"), rango de fechas cubierto, fecha/hora de generación.
2. **Resumen por tipo de documento**: Factura Contado, Factura Crédito, Apartado — monto y total general. (Datos ya disponibles en `totalSalesByType`.)
3. **Resumen por método de pago**: Efectivo, Tarjeta, SINPE, Transferencia, Tarjeta de Regalo, Vale de pago — monto y total general. (Datos ya disponibles en `totalPaymentsByType`.)
4. **Listado de facturas del periodo**: una fila por factura (de cualquiera de los 3 tipos de documento), sin líneas de producto — solo cédula, cliente, número de documento, fecha, monto. Ordenado por fecha.
5. **Listado de recibos de abono del periodo**: una fila por recibo de abono a crédito o apartado — cliente, número de recibo, documento al que abona, fecha, monto. Ordenado por fecha.

No se incluye: ventas por categoría, gastos, utilidad neta, ni gráficos — quedan fuera por decisión explícita del usuario.

## Decisiones resueltas tras revisión técnica

Un revisor independiente cruzó esta primera versión del diseño contra el esquema real de la base de datos (Supabase, proyecto AMMASTH) y encontró dos puntos que debían resolverse antes de poder planear la construcción. Ambos ya se decidieron y están incorporados en las secciones siguientes:

1. **Ventas anuladas**: hay apartados anulados en el sistema (`Invoice.AnnulmentDate` no nulo) cuyo monto completo sigue contando como venta en el dashboard actual — no hay ningún filtro que los excluya hoy. Como este informe es para terceros (bancos/proveedores), **se excluyen del informe formal** las ventas anuladas y todo lo derivado de ellas (su presencia en el resumen por tipo de documento, en el resumen por método de pago, en el listado de facturas y en el listado de recibos). El dashboard en pantalla no cambia — esta exclusión aplica solo a las nuevas consultas que alimentan el informe formal.
2. **Número de recibo**: se confirmó que cada recibo de abono sí tiene un consecutivo legible por empresa, igual de prolijo que el de facturas (ej. `RE-000003565`) — vive en `Payment.PaymentConsecutive`, no en `CustTrans`. El enlace es `CustTrans.OrigDocument = Payment.PaymentId` para las filas con `DocType = 'Recibo'`. No se necesita crear ninguna numeración nueva.
3. **Pagos aplicados a varios documentos a la vez**: se encontraron 331 casos (de ~9000) donde un mismo `Payment` quedó enlazado a más de una fila `Recibo` en `CustTrans` — es decir, un mismo pago se aplicó a más de un documento (ej. dos apartados cubiertos con un solo recibo). Si alguno de esos documentos resultó anulado y otro no, **el pago se incluye completo en el resumen por método de pago mientras al menos uno de los documentos a los que se aplicó siga vigente** — solo se excluye si *todos* los documentos relacionados a ese pago fueron anulados. Los 20 pagos que no tienen ninguna fila `Recibo` asociada (no se pudo determinar a qué documento corresponden) se incluyen por defecto, ya que no hay evidencia de que estén ligados a algo anulado.

## Cambios

### 1. Nuevas funciones SQL para el informe formal (no se modifica ninguna función existente)

El dashboard actual no filtra ventas anuladas, así que sus funciones (`get_total_sales_for_report_by_company`, `get_total_by_payment_by_company`, `get_transactions_by_date_by_type_by_company`) no se pueden reutilizar tal cual para el informe formal — se agregan versiones nuevas, usadas solo por este informe, que sí excluyen lo anulado. Todas siguen la misma convención ya usada en el repo (mismo manejo de zona horaria `America/Guatemala`, mismo `SECURITY DEFINER`).

**a. Listado de facturas (reemplaza el uso directo de `get_transactions_by_date_by_type_by_company` para este informe):**

```sql
get_invoices_for_formal_report_by_company(companyid integer, datefrom timestamptz, dateto timestamptz, doctype text)
RETURNS TABLE(cedula text, nombre_cliente text, documento text, fecha timestamp, monto double precision)
```
Mismo join que la función existente (`CustTrans` → `Customer` → `Invoice` por `OrigDocument = InvoiceId`), agregando `and t3."AnnulmentDate" is null`. Se llama 3 veces (Contado/Crédito/Apartado) y se combinan los resultados — igual que estaba previsto.

**b. Resumen por tipo de documento:** se calcula del lado del cliente (Angular), sumando por `doctype` los montos que ya devuelve la función anterior — no se necesita una función de agregación aparte, porque ya se trae el detalle fila por fila para el listado de facturas. Es la misma fuente de datos para ambas secciones, evitando que puedan quedar desincronizadas.

**c. Resumen por método de pago (nueva función, sí requiere agregación en base de datos):**

```sql
get_payments_for_formal_report_by_company(companyid integer, datefrom timestamptz, dateto timestamptz)
RETURNS TABLE(amount double precision, doctype text)
```
Mismo origen que `get_total_by_payment_by_company` (`PaymentSplit` unido a `Payment`), pero con un filtro adicional por `Payment` (no un `JOIN` directo, para no duplicar filas cuando un pago tiene más de un `Recibo` asociado — ver punto 3 de "Decisiones resueltas" arriba): se excluye un `Payment` solo si **todas** sus filas `Recibo` en `CustTrans` (por `OrigDocument = Payment.PaymentId`) apuntan a documentos (`Invoice`, vía `DocuRef = InvoiceId`) anulados. Un `Payment` sin ninguna fila `Recibo` asociada se incluye (no hay evidencia de que esté ligado a algo anulado). Lo mismo aplica si el `DocuRef` de una fila `Recibo` no resuelve a ninguna factura real (se encontraron un par de casos así en los datos, de origen desconocido) — ante la duda, se incluye. Agrupa por `PaymentSplit.PaymentType`, igual que la función existente.

**d. Listado de recibos de abono (la que ya estaba prevista en la primera versión de este documento):**

```sql
get_receipts_for_formal_report_by_company(companyid integer, datefrom timestamptz, dateto timestamptz, doctype text)
RETURNS TABLE(cedula text, nombre_cliente text, numero_recibo text, documento_referencia text, fecha timestamp, monto double precision)
```
Selecciona `CustTrans` con `DocType = 'Recibo'`, uniendo con `Customer` (cédula/nombre), con `Payment` (por `OrigDocument = PaymentId`, para traer `PaymentConsecutive` como `numero_recibo`), y con `Invoice` (por `DocuRef = InvoiceId`, para traer `InvoiceConsecutive` como `documento_referencia` y para filtrar `AnnulmentDate is null`). El parámetro `doctype` distingue si el documento original referenciado es `Factura Crédito` o `Apartado`, igual que ya hace `get_total_payments_by_document_by_company`. Se llama dos veces (crédito y apartado) y se combinan los resultados.

Las cuatro funciones se documentan en un nuevo archivo `docs/superpowers/sql/2026-11-01-05-informe-formal-functions.sql`, siguiendo la convención ya usada en el repo (ver `2026-08-29-04-invoice-atomic-save.sql`).

### 2. Nuevos métodos en `SupabaseService`

`getInvoicesForFormalReportByCompany(...)`, `getPaymentsForFormalReportByCompany(...)`, `getReceiptsForFormalReportByCompany(...)` — llaman a los RPCs anteriores, mismo estilo que los métodos vecinos en `supabase.service.ts`.

### 3. Nuevo método en `ReporteGeneralComponent`

`async generarInformeFormal()`:
- Llama las 3 funciones nuevas (facturas ×3 tipos, pagos, recibos ×2 tipos) — **no reutiliza** los totales ya cargados por `filtrarInformacion()`, porque esos sí incluyen ventas anuladas.
- Calcula el resumen por tipo de documento sumando client-side el listado de facturas ya obtenido.
- Combina y ordena por fecha el listado de facturas (3 llamadas) y el de recibos (2 llamadas).
- Lee del `StorageService` los datos de empresa ya guardados desde el login (`companyName`, `cedula`, `telefono`) para el encabezado — sin llamada nueva a `getCompanyInfo`.
- Construye un string HTML con esas secciones y lo abre en una ventana nueva (`window.open` + `document.write`), igual mecanismo que `cierre-caja.component.ts`, y llama `window.print()` dentro de esa ventana.

### 4. Nueva plantilla de impresión (hoja carta, no ticket)

CSS propio para esta plantilla (no se reutiliza el CSS tipo recibo térmico de `cierre-caja`): ancho tipo carta/A4, tipografía legible (sans-serif, no monoespaciada), tablas con encabezado por columna para cada sección, totales en negrita al pie de cada tabla, formato de moneda consistente con el resto de la app (`₡` + separador de miles).

### 5. Nuevo botón en la UI

En `reporte-general.component.html`, junto a los filtros de fecha ya existentes, se agrega un botón "Generar Informe Formal" que llama a `generarInformeFormal()`. Usa el rango de fechas que el usuario ya tiene seleccionado en pantalla — no se agrega un selector de periodo aparte.

## Fuera de alcance

- Ventas por categoría, gastos, utilidad neta: excluidos explícitamente.
- Ninguna librería nueva de generación de PDF — se usa el diálogo de impresión del navegador, igual que el resto de la app.
- No se agrega un selector de periodo nuevo (mensual, trimestral, etc.) — el informe usa el rango de fechas que ya existe en el dashboard.
- No se guarda ni se sube el informe generado a ningún almacenamiento — se genera al momento, igual que los demás reportes imprimibles de la app.
- No se modifica ninguna función SQL existente (`get_transactions_by_date_by_type_by_company`, `get_total_sales_for_report_by_company`, `get_total_by_payment_by_company`, `get_total_payments_by_document_by_company`, etc.) — el dashboard en pantalla sigue funcionando exactamente igual que hoy, incluyendo su comportamiento actual de no filtrar ventas anuladas. Las 4 funciones nuevas descritas arriba son exclusivas del informe formal.
- No se cambia cómo se calculan o muestran las ventas anuladas en ningún otro lugar de la app (dashboard, cierre de caja, etc.) — la exclusión de anuladas aplica únicamente dentro del informe formal nuevo.
- No se agrupan ni paginan los listados de facturas/recibos por volumen — si el rango de fechas trae muchas filas, el documento simplemente será largo (varias páginas al imprimir).
