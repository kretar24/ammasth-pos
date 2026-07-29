# Gift Cards — Diseño

**Fecha:** 2026-07-28
**Estado:** Aprobado, pendiente de plan de implementación

## Contexto

El sistema (Angular 19 standalone + Tailwind, "AmmaSales") no tiene backend propio en este repo: toda la lógica vive en funciones RPC de Postgres alojadas en Supabase, invocadas desde `src/app/supabase.service.ts` (capa central de acceso a datos, ~90 métodos). No existen migraciones SQL en el repo — cualquier tabla/función nueva se crea directamente en el proyecto de Supabase.

Ya existe un concepto similar a una gift card: **"saldo a favor"** (crédito de cliente por notas de crédito), implementado en `nueva-factura.component.ts` (líneas ~87-91, 153-156, 412, 546-552, 656-709, 1017-1038) con el flujo: cargar saldo pendiente del cliente → aplicarlo contra el total → registrar como `payment_split` con tipo `'Vale de pago'` → marcar la transacción origen como consumida. Este es el patrón de UI/flujo que se reutiliza para Gift Cards, sin tocar sus tablas (`custtrans`/notas de crédito), porque son conceptos de negocio distintos (crédito ligado a un cliente vs. tarjeta al portador).

El escaneo de códigos de barra en facturación no usa un listener de bajo nivel: es un `<input>` con `[(ngModel)]` + `(keydown.enter)`, donde el lector USB actúa como teclado. Se reutiliza ese mismo patrón (input + Enter) para los campos de código de Gift Card, pero en inputs propios y separados del buscador de productos, para no colisionar con `addProductByBarcode()`.

## Alcance del v1

- Venta de Gift Cards (carga de saldo en una tarjeta física pre-impresa) desde `nueva-factura`, como ítem especial de la factura.
- Redención (aplicar saldo de Gift Card como método de pago) desde el modal de pago de `nueva-factura`.
- Panel de administración básico: buscar por código, ver historial, ajustar saldo, anular.
- Reporte de pasivo (suma de saldos activos).
- Gift Cards al portador (sin `customerid`), monto libre, saldo reutilizable (tipo monedero), con vencimiento configurable, exentas de impuesto al venderse, una sola Gift Card por factura.

**Explícitamente fuera de alcance del v1:**
- Reversión automática de saldo si se anula una factura donde se redimió una Gift Card.
- Anulación automática de una Gift Card si se anula la factura donde se vendió.
- Redención de múltiples Gift Cards distintas en una misma factura.
- Emisión de Gift Cards desde el panel admin (solo se emiten vendiéndolas en `nueva-factura`).
- Denominaciones fijas (el monto siempre es libre).
- Generación automática de código por el sistema (el código siempre corresponde a una tarjeta física pre-impresa, digitada o escaneada por el cajero).

## Modelo de datos (Supabase Postgres)

> **Nota post-implementación:** el plan de implementación ([2026-07-28-gift-cards.md](../plans/2026-07-28-gift-cards.md)), escrito tras confirmar el esquema real de Supabase directamente contra la base de datos, refinó lo siguiente respecto a lo descrito aquí — el plan es la fuente de verdad para estos puntos:
> - Nombres de tabla reales: `"GiftCard"` y `"GiftCardMovement"` (PascalCase entre comillas, como el resto del esquema), no `gift_cards`/`gift_card_movements`.
> - Sin columnas `createdby`/parámetro `userid`: el esquema existente no rastrea "quién hizo qué" en ninguna otra tabla, así que Gift Cards tampoco lo hace, por consistencia.
> - El ítem especial no usa una columna `isgiftcard` nueva: se sembró una fila normal en `"Item"` (`ItemId = 'GIFTCARD-' || CompanyId`, una por cada una de las 6 compañías activas, ya que `ItemId` es un identificador global) con `IsItemForSale = false`, evitando tocar el esquema de items existente.

### `gift_cards`

| columna | tipo | notas |
|---|---|---|
| `giftcardid` | uuid/serial PK | |
| `companyid` | fk | multi-empresa |
| `code` | text, unique por `companyid` | código pre-impreso de la tarjeta física |
| `initialamount` | numeric | monto original cargado |
| `balance` | numeric | saldo disponible actual |
| `status` | text | `'activa' \| 'anulada' \| 'agotada'` |
| `issuedat` | timestamp | |
| `expiresat` | timestamp, nullable | |
| `soldinvoiceid` | fk invoice, nullable | trazabilidad de la venta |
| `createdby` | usuario | |

### `gift_card_movements`

| columna | tipo | notas |
|---|---|---|
| `movementid` | PK | |
| `giftcardid` | fk | |
| `movementtype` | text | `'emision' \| 'redencion' \| 'ajuste' \| 'anulacion'` |
| `amount` | numeric | positivo (carga/ajuste+) o negativo (redención/ajuste-) |
| `balanceafter` | numeric | saldo resultante, para auditoría |
| `invoiceid` | fk, nullable | factura donde se usó, si es redención |
| `companyid`, `createdby`, `createdat` | | |

No se modifica el esquema de `payment_split`: se reutiliza `paymenttype` (campo texto libre) con el nuevo valor `'Tarjeta de Regalo'`, igual que ya se hace hoy con `'Vale de pago'`.

### Tabla de items (existente)

Se agrega una columna `isgiftcard boolean default false` y se crea un ítem especial (ej. `itemid = 'GIFTCARD'`, nombre "Gift Card") con `isgiftcard = true`, para representar la venta de saldo sin afectar stock ni reportes de inventario.

## Funciones RPC nuevas

- `create_giftcard_by_company(code, amount, companyid, expiresat, invoiceid, userid)` — valida que el código no exista ya activo; crea `gift_cards` + movimiento `'emision'`. Se llama al completar la factura de venta.
- `get_giftcard_by_code(code, companyid)` — saldo, estado, vencimiento. Usado al validar el código antes de vender o redimir.
- `redeem_giftcard_by_company(code, amount, invoiceid, companyid, userid)` — `UPDATE gift_cards SET balance = balance - amount WHERE code=... AND status='activa' AND balance >= amount RETURNING balance` (atómico), valida vencimiento, inserta movimiento `'redencion'`. Errores posibles: no encontrada, saldo insuficiente, vencida, anulada.
- `adjust_giftcard_by_company(giftcardid, deltaamount, reason, companyid, userid)` — panel admin, movimiento `'ajuste'`.
- `void_giftcard_by_company(giftcardid, reason, companyid, userid)` — `status='anulada'`, `balance=0`, movimiento `'anulacion'`.
- `list_giftcard_movements_by_company(giftcardid, companyid)` — historial para panel admin.
- `get_giftcard_liability_by_company(companyid)` — suma de `balance` de tarjetas `status='activa'`.

Cada una se envuelve en `supabase.service.ts` siguiendo el patrón existente de los métodos RPC actuales.

## Flujo de venta (en `nueva-factura`)

1. El cajero agrega el ítem especial "Gift Card" al carrito (búsqueda normal o botón dedicado).
2. Se abre un modal que pide: código de la tarjeta física (scan o digitado) y monto a cargar (libre).
3. Se valida el código con `get_giftcard_by_code` — si ya existe activo, error: "Este código ya está activo, use otro".
4. Se agrega como línea del carrito: `"Gift Card - <código>"`, cantidad 1, precio = monto, **exenta de impuesto**.
5. Al completar el pago, tras crear factura + líneas normalmente, el código detecta las líneas `isgiftcard=true` y llama `create_giftcard_by_company` por cada una.

## Flujo de redención (modal de pago)

1. Nuevo bloque "Tarjeta de Regalo" en el modal de pago, junto a Efectivo/SINPE/Tarjeta/Transferencia (mismo patrón de toggle + monto + referencia).
2. Input de código con botón "Validar" → `get_giftcard_by_code` → muestra saldo/vencimiento o error (no existe / vencida / anulada).
3. Monto a aplicar se autocompleta con `min(saldo, totalPendiente)`, editable hacia abajo únicamente.
4. Si el saldo no cubre el total, el resto se paga con otros métodos (split tender, ya soportado). Si el saldo sobra, el remanente queda en la tarjeta (no hay cambio en efectivo).
5. Al completar el pago: `redeem_giftcard_by_company(code, monto, invoiceid, companyid)` (revalida atómicamente) y luego `createPaymentSplitByCompany(receiptId, 'Tarjeta de Regalo', monto, companyId, code)`.
6. Si la redención falla en este último paso (ej. condición de carrera), se cancela solo ese método de pago; la factura no se completa con un pago fantasma y el cajero reintenta o usa otro medio.
7. Solo se permite una Gift Card por factura en el v1.

## Panel de administración (`gift-cards/`, paralelo a `clientes/`)

- Buscar por código → ver saldo, estado, emisión, vencimiento, factura de venta, historial de movimientos.
- Ajustar saldo (requiere motivo, queda como movimiento `'ajuste'` con usuario y fecha).
- Anular (requiere motivo; saldo pasa a 0, estado `'anulada'`, ya no se puede redimir).
- Vista de pasivo total: suma de saldos activos (`get_giftcard_liability_by_company`).

## Reportería

- `reporte-general.component.ts:300` — agregar `'Tarjeta de Regalo'` a la lista blanca de tipos de pago para que aparezca desglosado, igual que "Vale de pago".
- `cierre-caja` — si `get_total_by_payment_by_company` agrupa genéricamente por tipo (a confirmar al implementar), el nuevo tipo aparece automáticamente; si no, se agrega ahí también.

## Casos borde

| Caso | Comportamiento |
|---|---|
| Código no existe | Error: "Gift Card no encontrada" |
| Código vencido | Error: "Tarjeta vencida el `dd/mm/yyyy`" |
| Código anulado | Error: "Tarjeta anulada" |
| Monto de redención mayor al saldo | Campo no permite superar el saldo mostrado |
| Venta con código ya activo | Error al validar: "Este código ya está activo, use otro" |
| Falla la redención al completar el pago | Se cancela ese método de pago, factura no se crea con pago fantasma, cajero reintenta |
| Anulación de factura con Gift Card redimida | Fuera de alcance v1 — no repone saldo automáticamente |
| Anulación de factura con Gift Card vendida | Fuera de alcance v1 — la tarjeta emitida no se anula automáticamente, requeriría anulación manual |

## Preguntas resueltas durante el diseño

- Emisión: se venden desde el mismo POS (no hay carga externa en v1).
- Saldo: reutilizable tipo monedero, no de un solo uso.
- Sobrante: se cubre el total y el resto queda en la tarjeta.
- Identificación: soporta tanto scanner como digitado.
- Vencimiento: sí, configurable.
- Concurrencia: una sola caja — no se requiere diseño multi-terminal, aunque el RPC de redención es atómico de todas formas.
- Titularidad: al portador (sin `customerid`).
- Monto: libre, no denominaciones fijas.
- Código: siempre de tarjeta física pre-impresa (nunca generado por el sistema).
- Administración: sí, incluida (ajustar/anular).
- Múltiples Gift Cards por factura: no en v1, solo una.
- Impuesto en venta: exenta.
- Reporte de pasivo: incluido en v1.
