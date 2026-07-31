# Compartir Gift Card por WhatsApp — Diseño

**Fecha:** 2026-07-30
**Estado:** Aprobado, pendiente de plan de implementación
**Depende de:** [2026-07-28-gift-cards-design.md](2026-07-28-gift-cards-design.md) (v1), [2026-07-29-gift-cards-v2-design.md](2026-07-29-gift-cards-v2-design.md) (v2)

## Contexto

Los clientes que compran una Gift Card pero no están físicamente en la tienda (regalo a distancia) necesitan recibir la información de su tarjeta de alguna forma. Este documento cubre exportar la Gift Card como una imagen de estilo "tarjeta premium" (negro/dorado) que el cajero puede compartir por WhatsApp u otro canal, desde dos puntos de la app: justo después de venderla, y desde el panel admin para reenviarla más tarde.

No hay cambios de esquema ni de RPC — es una capa 100% de presentación sobre datos que ya existen (`code`, `balance`/`price`, `expiresAt`, `detail`, `companyName`).

## Cambios

### 1. Nueva dependencia: `html2canvas`

Se agrega `html2canvas` (~50KB) a `package.json`. Convierte un nodo DOM ya renderizado (HTML + Tailwind) a un `<canvas>`/PNG. Se usa exclusivamente dentro del nuevo componente compartido — el resto de la app no lo referencia.

### 2. Componente compartido: `GiftCardShareComponent`

Nuevo componente standalone en `src/app/shared/gift-card-share/gift-card-share.component.ts` (+ `.html`), usado desde ambos puntos de entrada.

**Inputs:**
```ts
@Input() show: boolean = false;
@Input() giftCard: { code: string; balance: number; expiresAt: string; detail?: string | null } | null = null;
@Input() companyName: string = '';
@Output() closed = new EventEmitter<void>();
```

**Responsabilidad:** renderizar la tarjeta visual (negro/dorado, 1200×750px lógicos, escalados a un tamaño legible en el modal vía CSS transform) y ofrecer dos acciones:

- **"Compartir"**: captura el nodo de la tarjeta con `html2canvas`, convierte a `Blob` PNG, construye un `File` y llama `navigator.share({ files: [file] })` si `navigator.canShare?.({ files: [file] })` es `true`. Esto abre el selector nativo de apps del dispositivo (incluye WhatsApp en móviles). Si el usuario cancela el selector, `navigator.share` rechaza con `AbortError` — se trata como no-error (no se muestra mensaje).
- **"Descargar imagen"**: siempre visible; genera el mismo PNG y dispara una descarga (`<a download="gift-card-<code>.png">`).
- Si `navigator.share`/`canShare` con archivos no existe en el navegador (la mayoría de escritorio), el botón "Compartir" no se muestra — solo queda "Descargar imagen", para que el cajero la adjunte manualmente en WhatsApp Web.

**Contenido visual de la tarjeta:**
- Fondo degradado negro → gris muy oscuro, acentos dorados/champagne (bordes sutiles, texto de etiquetas, iconos).
- Arriba: nombre de la empresa (`companyName`) en mayúsculas pequeñas + etiqueta "GIFT CARD".
- Centro: código en fuente monoespaciada grande, con tracking amplio (igual lenguaje visual que el modal de venta).
- Abajo: "Vence" (fecha formateada `dd/MM/yyyy`) y "Saldo" (`₡` + monto) como los dos datos destacados, distribución horizontal tipo tarjeta de crédito real.
- Si `detail` tiene valor: línea secundaria en itálica debajo del código (ej. "Para María, cumpleaños"). Si no, esa línea no se renderiza (sin espacio vacío notorio).

**Manejo de errores:** si `html2canvas` lanza una excepción (ej. problema de renderizado), se muestra un mensaje de error inline dentro del modal ("No se pudo generar la imagen, intenta de nuevo") sin cerrar el modal, permitiendo reintentar.

### 3. Punto de entrada 1 — Recibo de factura (`nueva-factura`)

En el modal `showInvoiceReceiptModal` (que ya se muestra tras `completePayment()`, antes de que `closeInvoiceReceiptModal()` resetee el formulario), se agrega una sección "Gift Cards vendidas" visible solo si `this.items.some(i => i.isGiftCardSale)`. Lista cada ítem de ese tipo con su código y monto, y un botón "Compartir tarjeta" por línea que:
- Setea `giftCardToShare = { code: item.giftCardCode, balance: item.price, expiresAt: item.giftCardExpiresAt, detail: item.giftCardDetail }`.
- Abre `<app-gift-card-share [show]="true" [giftCard]="giftCardToShare" [companyName]="companyName">` (companyName ya está cargado en este componente).

Esto cubre múltiples Gift Cards vendidas en una misma factura (cada una con su propio botón).

### 4. Punto de entrada 2 — Panel admin (`gift-cards.component`)

En el panel de detalle de la tarjeta seleccionada (`*ngIf="selectedGiftCard"`), se agrega un botón "Compartir" junto a los de Ajustar/Anular, que abre el mismo componente con los datos de `selectedGiftCard` (`code`, `balance`, `expiresat`, `detail`).

`gift-cards.component.ts` no carga hoy el nombre de la empresa — se agrega `companyName: string = ''` y `this.companyName = this.storage.getItem('companyName');` en `ngOnInit`, igual que ya existe en `nueva-factura.component.ts`.

## Fuera de alcance

- No se genera QR ni código de barras en la imagen — la redención de Gift Cards en este sistema siempre es por código digitado manualmente (no hay flujo de escaneo para Gift Cards en ningún punto existente).
- No se envía la imagen automáticamente ni se integra con la API de WhatsApp Business — el cajero comparte manualmente desde su propio dispositivo usando el selector nativo del sistema.
- No se guarda ni se sube la imagen a Supabase Storage — se genera en el cliente y se descarta al cerrar el modal.
- No se modifica el recibo impreso térmico existente (`printInvoiceReceipt`) — es una funcionalidad aparte, adicional.
