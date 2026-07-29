# Gift Cards v2 — Diseño (cambios sobre el v1)

**Fecha:** 2026-07-29
**Estado:** Aprobado, pendiente de plan de implementación
**Depende de:** [2026-07-28-gift-cards-design.md](2026-07-28-gift-cards-design.md) (v1, ya implementado y en producción sobre `main`)

## Contexto

El v1 de Gift Cards ya está implementado, revisado y con su SQL corrido en Supabase. Este documento cubre un segundo round de cambios solicitados después de usar la función: generación asistida de código, fecha de vencimiento elegible por el cajero, un campo de detalle/nota, listado completo de tarjetas en el panel admin, y un rediseño visual del panel admin como tarjetas.

Como el SQL del v1 ya corrió en la base de datos en producción, los cambios de esquema de este documento van en un **tercer script SQL incremental** (`ALTER TABLE` / `CREATE OR REPLACE FUNCTION`), no en los dos scripts originales.

## Cambios

### 1. Generación asistida de código (no reemplaza la entrada manual)

El campo de código en el modal "Vender Gift Card" se mantiene como input de texto editable (el cajero puede seguir digitando el código de una tarjeta física pre-impresa existente). Se agrega un botón **"Generar"** junto al campo que:
- Genera un número aleatorio de 10 dígitos (`Math.floor(1000000000 + Math.random() * 9000000000)`), siempre en el rango `[1000000000, 9999999999]`, por lo que nunca tiene un cero a la izquierda por construcción. La entrada manual de una tarjeta física, en cambio, sigue siendo texto libre y sí puede empezar con cero.
- Verifica que no esté en uso llamando a `getGiftCardByCode` (ya existente).
- Si está en uso, reintenta (hasta un límite razonable, ej. 10 intentos) antes de mostrar un error.
- Coloca el código generado en el campo, donde el cajero lo transcribe a mano en una tarjeta física en blanco.

No requiere cambios de esquema ni de RPC — la unicidad ya la garantiza `create_giftcard_by_company` (constraint `unique("Code","CompanyId_FK")` + su propio chequeo de duplicados). Es lógica 100% del lado de Angular.

### 2. Fecha de vencimiento elegible

Hoy el vencimiento se calcula automáticamente (`hoy + GiftCardExpirationDays de la compañía`) recién al completar el pago, dentro de `completePayment()`. Pasa a:
- Un selector de fecha (`<input type="date">`) en el modal de venta, precargado con `hoy + GiftCardExpirationDays` pero **editable**.
- **Obligatorio**: no se puede agregar la Gift Card al carrito sin una fecha seleccionada (no existe la opción de "sin vencimiento").
- Cada línea del carrito (`items[]`) guarda su propia fecha elegida (`giftCardExpiresAt`), en vez de calcularse todas igual al final. `createGiftCardByCompany` se sigue llamando después de crear la factura, pero usando el valor guardado en el ítem en lugar de recalcular con `calculateDueDate(this.giftCardExpirationDays)`.
- `giftCardExpirationDays` (ya cargado desde la compañía) se sigue usando, ahora solo para calcular el valor **sugerido** por defecto del selector.

### 3. Campo de detalle

Nota de texto libre y opcional, capturada en el modal de venta (ej. "Para María, cumpleaños"), guardada por tarjeta y visible después en el panel admin (vista de tarjeta y detalle). No se imprime en el recibo (confirmado con el usuario — es solo informativo/interno).

### 4. Listado completo en el panel admin

El panel admin deja de depender únicamente de "buscar por código" como punto de entrada. Al entrar a `/gift-cards`, se cargan **todas** las Gift Cards de la compañía de una vez (nueva función `list_giftcards_by_company`). Se agrega:
- Un campo de filtro por código (filtra la lista ya cargada en el cliente, sin nueva llamada al servidor).
- Botones de filtro por estado (`activa` / `anulada` / `agotada` / todas).

La búsqueda por código exacto existente (`buscarGiftCard`) se elimina como UI dedicada — como se implementó, la grilla + filtro por código la reemplaza como único punto de entrada. Al hacer clic en una tarjeta ya no se dispara esa acción de búsqueda separada; en su lugar, `selectGiftCard` re-consulta el estado en vivo de la tarjeta (vía `getGiftCardByCode`) antes de cargar `listGiftCardMovementsByCompany`, para no quedarse con el saldo/estado del snapshot cargado al abrir la página (ver ronda de fixes posterior al v2).

### 5. Rediseño visual — cuadrícula de tarjetas

El panel admin cambia de un formulario de búsqueda + tabla de texto a una **cuadrícula de tarjetas visuales**, una por Gift Card: fondo con gradiente, código en fuente grande/monoespaciada, saldo destacado, badge de color por estado (verde=activa, gris=anulada, ámbar=agotada), y detalle/vencimiento como texto secundario. Al hacer clic en una tarjeta se abre el panel de historial de movimientos + acciones de ajustar/anular que ya existe (sin cambios de comportamiento ahí, solo el punto de entrada cambia).

Decisión de diseño delegada al criterio del equipo de implementación (el usuario confió el detalle visual explícitamente) — se sigue el sistema de diseño existente de la app (Tailwind, paleta sky/purple/slate ya usada en el resto del POS).

## Modelo de datos — cambios incrementales

### `"GiftCard"` (ALTER)

| columna nueva | tipo | notas |
|---|---|---|
| `"Detail"` | text, nullable | nota libre opcional capturada al vender |

### Funciones RPC

- **`create_giftcard_by_company`** — gana un parámetro nuevo `detail text` (nullable), insertado en la nueva columna. Signature completa nueva: `(code text, amount double precision, companyid integer, expiresat timestamp with time zone, invoiceid integer, detail text default null)`. El `default null` existe específicamente para que un frontend con caché desactualizada que siga llamando con los 5 argumentos originales, durante una ventana de deploy, siga resolviendo correctamente contra la nueva firma.
- **`get_giftcard_by_code`** — agrega `detail` a las columnas devueltas (`returns table(..., detail text)`), para que la validación de venta/redención y el panel admin puedan mostrarlo sin una llamada adicional.
- **`list_giftcards_by_company(companyid integer)`** *(nueva)* — `returns table(giftcardid bigint, code text, balance double precision, status text, expiresat timestamptz, issuedat timestamptz, detail text)`, sin filtro de código, para cargar la cuadrícula completa del panel admin.

Nota: los dos cambios sobre funciones existentes (`create_giftcard_by_company` y `get_giftcard_by_code`) no son un simple `CREATE OR REPLACE` — ambos requieren un `DROP FUNCTION` previo de la firma v1, porque Postgres no permite alterar la lista de parámetros ni el tipo de retorno de una función existente in situ. El SQL exacto de ambos `DROP` está en el plan de implementación.

## Fuera de alcance (sin cambios respecto al v1)

Todo lo que ya estaba fuera de alcance en el v1 sigue igual: reversión automática de saldo al anular facturas, anulación automática de Gift Card al anular su factura de venta, redención de múltiples Gift Cards por factura, y expiración automática por trabajo en segundo plano (se sigue validando de forma perezosa al momento de redimir).

## Preguntas resueltas durante este round

- Código: input manual se mantiene, se agrega botón "Generar" (10 dígitos, aleatorio, verificado contra duplicados).
- Vencimiento: selector de fecha con sugerencia precargada, editable, siempre obligatorio (no se permite "sin vencimiento").
- Detalle: nota libre del cajero, sin impresión en recibo.
- Listado: se cargan todas las tarjetas, con filtro por código y por estado.
- Diseño visual: delegado al equipo de implementación, estilo "tarjeta" con gradiente y badges de estado.
