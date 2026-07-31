# Compartir Gift Card por WhatsApp — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar un componente reutilizable que exporta una Gift Card como imagen "tarjeta premium" (negro/dorado) compartible por WhatsApp, disponible tanto justo después de venderla como desde el panel admin.

**Architecture:** Un componente Angular standalone (`GiftCardShareComponent`) captura su propio DOM con `html2canvas` (cargado con `import()` dinámico, igual patrón que `jsbarcode` en este mismo repo) y produce un PNG. Expone dos acciones: compartir vía `navigator.share` (con detección de soporte de archivos) y descargar. No toca Supabase ni ningún RPC — es una capa de presentación sobre datos que sus dos consumidores (`nueva-factura` y `gift-cards`) ya tienen en memoria.

**Tech Stack:** Angular 19 standalone components, Tailwind CSS, `html2canvas` (nueva dependencia npm).

## Global Constraints

- No existe suite de tests automatizados en este repo (todos los `.spec.ts` son boilerplate de Angular CLI sin usar). Verificación de tareas TS: `npx tsc --noEmit -p tsconfig.app.json`. Verificación de tareas de template: `npx ng build`.
- `dist/` y `.angular/cache/` están versionados en git. Después de CUALQUIER `npx ng build`, ejecutar `git checkout -- dist .angular` (y `git clean -fd dist` si aparecen archivos nuevos sin trackear) antes de hacer commit, para no ensuciar el diff con artefactos de build.
- No hay cambios de esquema ni de funciones RPC en este plan — todo el trabajo es Angular/TypeScript/HTML.
- Estilo visual: negro/dorado (paleta ya aprobada), reutilizando el lenguaje de "tarjeta" (fuente monoespaciada con tracking amplio para el código, gradientes con círculos decorativos sutiles) ya usado en `sell-gift-card` modal y en la cuadrícula de `/gift-cards`.
- No se genera QR ni código de barras en la imagen (fuera de alcance según el spec).

---

## File Structure

- **Create** `src/app/shared/gift-card-share/gift-card-share.component.ts` — lógica del modal compartido: captura con html2canvas, compartir/descargar.
- **Create** `src/app/shared/gift-card-share/gift-card-share.component.html` — template: la tarjeta visual negro/dorado + botones de acción.
- **Create** `src/app/shared/gift-card-share/gift-card-share.component.scss` — vacío (sigue la convención de los demás componentes del repo, que usan solo clases de Tailwind).
- **Modify** `package.json` — agrega `html2canvas` a `dependencies`.
- **Modify** `src/app/facturacion/nueva-factura/nueva-factura.component.ts` — importa el componente, agrega estado y métodos `openGiftCardShare`/`closeGiftCardShare`.
- **Modify** `src/app/facturacion/nueva-factura/nueva-factura.component.html` — sección "Gift Cards vendidas" en el modal de recibo + `<app-gift-card-share>`.
- **Modify** `src/app/gift-cards/gift-cards.component.ts` — importa el componente, agrega `companyName`, estado y métodos `openShare`/`closeShare`.
- **Modify** `src/app/gift-cards/gift-cards.component.html` — botón "Compartir" en el panel de detalle + `<app-gift-card-share>`.

---

### Task 1: Instalar `html2canvas`

**Files:**
- Modify: `package.json`

**Interfaces:**
- Produces: paquete npm `html2canvas` disponible para `import()` dinámico en el resto de las tareas.

- [ ] **Step 1: Instalar la dependencia**

Run: `npm install html2canvas@^1.4.1`

- [ ] **Step 2: Verificar que quedó en `package.json` y que el árbol de dependencias resuelve**

Run: `npm ls html2canvas`
Expected: imprime `html2canvas@1.4.x` sin errores de resolución.

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "Add html2canvas dependency for Gift Card image export"
```

---

### Task 2: Crear `GiftCardShareComponent`

**Files:**
- Create: `src/app/shared/gift-card-share/gift-card-share.component.ts`
- Create: `src/app/shared/gift-card-share/gift-card-share.component.html`
- Create: `src/app/shared/gift-card-share/gift-card-share.component.scss`

**Interfaces:**
- Produces: `GiftCardShareData` (interface: `{ code: string; balance: number; expiresAt: string; detail?: string | null }`), `GiftCardShareComponent` (selector `app-gift-card-share`, inputs `show: boolean`, `giftCard: GiftCardShareData | null`, `companyName: string`; output `closed: EventEmitter<void>`).
- Consumes: nada de otros componentes del proyecto — solo `html2canvas` (paquete npm) y APIs del navegador (`navigator.share`, `navigator.canShare`, `URL.createObjectURL`).

- [ ] **Step 1: Crear el directorio y el archivo `.scss` vacío**

Run: `mkdir -p src/app/shared/gift-card-share` (en PowerShell: `New-Item -ItemType Directory -Force src/app/shared/gift-card-share`)

Crear `src/app/shared/gift-card-share/gift-card-share.component.scss` con contenido vacío (0 bytes), igual que `gift-cards.component.scss`.

- [ ] **Step 2: Escribir el componente TypeScript**

`src/app/shared/gift-card-share/gift-card-share.component.ts`:

```typescript
import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface GiftCardShareData {
  code: string;
  balance: number;
  expiresAt: string;
  detail?: string | null;
}

@Component({
  selector: 'app-gift-card-share',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './gift-card-share.component.html',
  styleUrl: './gift-card-share.component.scss'
})
export class GiftCardShareComponent {
  @Input() show: boolean = false;
  @Input() giftCard: GiftCardShareData | null = null;
  @Input() companyName: string = '';
  @Output() closed = new EventEmitter<void>();

  @ViewChild('cardNode') cardNode!: ElementRef<HTMLDivElement>;

  isGenerating: boolean = false;
  shareError: string = '';

  get canShareFiles(): boolean {
    const nav = navigator as any;
    if (!nav.share || !nav.canShare) return false;
    try {
      const probe = new File([new Blob(['x'], { type: 'image/png' })], 'probe.png', { type: 'image/png' });
      return nav.canShare({ files: [probe] });
    } catch {
      return false;
    }
  }

  private async renderToBlob(): Promise<Blob> {
    const html2canvasModule = await import('html2canvas');
    const html2canvas = html2canvasModule.default;
    const canvas = await html2canvas(this.cardNode.nativeElement, {
      backgroundColor: null,
      scale: 3
    });
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('No se pudo generar la imagen.'));
        }
      }, 'image/png');
    });
  }

  async onShare(): Promise<void> {
    if (!this.giftCard) return;
    this.shareError = '';
    this.isGenerating = true;
    try {
      const blob = await this.renderToBlob();
      const file = new File([blob], `gift-card-${this.giftCard.code}.png`, { type: 'image/png' });
      await (navigator as any).share({
        files: [file],
        title: 'Gift Card',
        text: `Tu Gift Card ${this.giftCard.code}`
      });
    } catch (error: any) {
      if (error?.name !== 'AbortError') {
        console.error('Error al compartir la Gift Card:', error);
        this.shareError = 'No se pudo compartir la imagen. Intenta descargarla.';
      }
    } finally {
      this.isGenerating = false;
    }
  }

  async onDownload(): Promise<void> {
    if (!this.giftCard) return;
    this.shareError = '';
    this.isGenerating = true;
    try {
      const blob = await this.renderToBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `gift-card-${this.giftCard.code}.png`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error al descargar la Gift Card:', error);
      this.shareError = 'No se pudo generar la imagen. Intenta de nuevo.';
    } finally {
      this.isGenerating = false;
    }
  }

  onClose(): void {
    this.shareError = '';
    this.closed.emit();
  }
}
```

- [ ] **Step 3: Escribir el template**

`src/app/shared/gift-card-share/gift-card-share.component.html`:

```html
<div *ngIf="show && giftCard as gc" class="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="share-modal-title" role="dialog" aria-modal="true">
  <div class="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
    <div class="fixed inset-0 bg-slate-900/50 dark:bg-black/70 backdrop-blur-[1px] transition-opacity" aria-hidden="true" (click)="onClose()"></div>

    <div class="inline-block align-bottom bg-slate-100 dark:bg-gray-800 rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-md sm:w-full border border-gray-700 relative z-[9999]">
      <div class="px-4 pt-5 pb-4 sm:p-6">
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-xl leading-6 font-medium text-sky-600 dark:text-sky-400" id="share-modal-title">Compartir Gift Card</h3>
          <button type="button" class="rounded-full p-1 hover:bg-gray-700 focus:outline-none transition-colors" (click)="onClose()">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-slate-600 dark:text-gray-400 hover:text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Tarjeta premium negro/dorado (esto es lo que se captura como imagen) -->
        <div class="mx-auto rounded-2xl p-6 shadow-2xl text-white relative overflow-hidden"
             style="width: 400px; max-width: 100%; height: 252px; background: linear-gradient(135deg, #1a1a1a 0%, #0a0a0a 60%, #1f1f1f 100%); border: 1px solid #d4af7a;"
             #cardNode>
          <div class="absolute -right-10 -top-10 w-40 h-40 rounded-full" style="background: radial-gradient(circle, rgba(212,175,122,0.15) 0%, rgba(212,175,122,0) 70%);"></div>
          <div class="absolute -left-8 -bottom-10 w-32 h-32 rounded-full" style="background: radial-gradient(circle, rgba(212,175,122,0.08) 0%, rgba(212,175,122,0) 70%);"></div>

          <div class="relative flex justify-between items-start">
            <div>
              <p class="text-[10px] uppercase tracking-[0.2em]" style="color:#d4af7a;">{{ companyName || 'Gift Card' }}</p>
              <p class="text-xs font-semibold uppercase tracking-widest text-white/70 mt-0.5">Gift Card</p>
            </div>
            <svg xmlns="http://www.w3.org/2000/svg" class="h-7 w-7" style="color:#d4af7a;" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 8v13m0-13V6a2 2 0 10-2-2c0 1.1 2 2 2 2zm0 0V6a2 2 0 112 2c0-1.1-2 2-2-2zm-9 6h18M5 8h14a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2v-9a2 2 0 012-2z" />
            </svg>
          </div>

          <div class="relative mt-7">
            <p class="font-mono text-2xl tracking-[0.25em]" style="color:#f4e4c1;">{{ gc.code }}</p>
            <p class="text-[11px] italic text-white/60 mt-1 truncate" *ngIf="gc.detail">{{ gc.detail }}</p>
          </div>

          <div class="relative flex justify-between items-end mt-6">
            <div>
              <p class="text-[9px] uppercase tracking-widest text-white/50">Vence</p>
              <p class="text-sm font-medium" style="color:#f4e4c1;">{{ gc.expiresAt | date:'dd/MM/yyyy' }}</p>
            </div>
            <div class="text-right">
              <p class="text-[9px] uppercase tracking-widest text-white/50">Saldo</p>
              <p class="text-xl font-bold" style="color:#d4af7a;">₡{{ gc.balance | number }}</p>
            </div>
          </div>
        </div>

        <p *ngIf="shareError" class="text-xs text-red-400 mt-3">{{ shareError }}</p>
      </div>

      <div class="bg-slate-100 dark:bg-gray-900 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse border-t border-slate-200 dark:border-gray-800">
        <button *ngIf="canShareFiles" type="button"
          [disabled]="isGenerating"
          class="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 text-base font-medium text-black hover:opacity-90 focus:outline-none sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50"
          style="background-color:#d4af7a;"
          (click)="onShare()">
          Compartir
        </button>
        <button type="button"
          [disabled]="isGenerating"
          class="mt-3 w-full inline-flex justify-center rounded-md border border-gray-700 shadow-sm px-4 py-2 bg-slate-100 dark:bg-gray-800 text-base font-medium text-slate-700 dark:text-gray-300 hover:bg-gray-700 focus:outline-none sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50"
          (click)="onDownload()">
          Descargar imagen
        </button>
      </div>
    </div>
  </div>
</div>
```

- [ ] **Step 4: Verificar que compila**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: sin errores.

Run: `npx ng build`
Expected: build exitoso, sin errores de template (los warnings preexistentes de jsbarcode/ws/sass-import no cuentan como fallo).

Luego: `git checkout -- dist .angular` (y `git clean -fd dist` si hay archivos nuevos) para restaurar los artefactos de build antes de commitear.

- [ ] **Step 5: Commit**

```bash
git add src/app/shared/gift-card-share
git commit -m "Add GiftCardShareComponent (premium black/gold card export)"
```

---

### Task 3: Integrar en el recibo de factura (`nueva-factura`)

**Files:**
- Modify: `src/app/facturacion/nueva-factura/nueva-factura.component.ts`
- Modify: `src/app/facturacion/nueva-factura/nueva-factura.component.html`

**Interfaces:**
- Consumes: `GiftCardShareComponent` (selector `app-gift-card-share`, inputs `show`/`giftCard`/`companyName`, output `closed`) y `GiftCardShareData` de `../../shared/gift-card-share/gift-card-share.component` (Task 2).
- Consumes: `item.giftCardCode: string`, `item.price: number`, `item.giftCardExpiresAt: string`, `item.giftCardDetail: string | null` — ya existen en cada elemento de `this.items` marcado con `isGiftCardSale: true` (ver `addGiftCardSale()` en este mismo archivo).
- Consumes: `this.companyName: string` — ya cargado en `ngOnInit` (línea 159 de este archivo).

- [ ] **Step 1: Importar el componente y registrar en el decorador**

En `src/app/facturacion/nueva-factura/nueva-factura.component.ts`, después de la línea `import { environment } from '../../../environments/environment';` (línea 7):

```typescript
import { GiftCardShareComponent, GiftCardShareData } from '../../shared/gift-card-share/gift-card-share.component';
```

Y en el decorador `@Component`, cambiar:

```typescript
  imports: [CommonModule, FormsModule, RouterModule],
```

por:

```typescript
  imports: [CommonModule, FormsModule, RouterModule, GiftCardShareComponent],
```

- [ ] **Step 2: Agregar estado y métodos**

En `src/app/facturacion/nueva-factura/nueva-factura.component.ts`, reemplazar:

```typescript
// Close the invoice receipt modal
closeInvoiceReceiptModal(): void {
  this.showInvoiceReceiptModal = false;
  this.resetForm();
}
```

por:

```typescript
// Close the invoice receipt modal
closeInvoiceReceiptModal(): void {
  this.showInvoiceReceiptModal = false;
  this.resetForm();
}

showGiftCardShare: boolean = false;
giftCardToShare: GiftCardShareData | null = null;

openGiftCardShare(item: any): void {
  this.giftCardToShare = {
    code: item.giftCardCode,
    balance: item.price,
    expiresAt: item.giftCardExpiresAt,
    detail: item.giftCardDetail
  };
  this.showGiftCardShare = true;
}

closeGiftCardShare(): void {
  this.showGiftCardShare = false;
  this.giftCardToShare = null;
}
```

- [ ] **Step 3: Agregar la sección "Gift Cards vendidas" y el componente al template**

En `src/app/facturacion/nueva-factura/nueva-factura.component.html`, dentro del modal de recibo (`showInvoiceReceiptModal`), el div `id="invoiceReceiptForPrinting"` se cierra justo antes de una secuencia de 4 cierres de `</div>` seguidos de un comentario `<!-- Hidden iframe for printing -->` (es la única ocurrencia de ese comentario en el archivo, así que sirve como ancla única). Buscar exactamente:

```html
        </div>
      </div>
    </div>
  </div>
</div>

<!-- Hidden iframe for printing -->
```

y reemplazarlo por:

```html
        </div>

        <div *ngIf="items && items.length > 0 && items.some(i => i.isGiftCardSale)" class="mt-4 pt-4 border-t border-gray-200">
          <h4 class="text-sm font-semibold text-gray-700 mb-2">Gift Cards vendidas</h4>
          <div *ngFor="let item of items" class="flex justify-between items-center mb-2" [hidden]="!item.isGiftCardSale">
            <div class="text-left">
              <p class="text-sm font-mono text-gray-900">{{ item.giftCardCode }}</p>
              <p class="text-xs text-gray-500">₡{{ item.price | number:'1.0-0' }}</p>
            </div>
            <button type="button"
              class="px-3 py-1 text-xs bg-gray-900 text-white rounded hover:bg-black transition-colors"
              (click)="openGiftCardShare(item)">
              Compartir tarjeta
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

<app-gift-card-share
  [show]="showGiftCardShare"
  [giftCard]="giftCardToShare"
  [companyName]="companyName"
  (closed)="closeGiftCardShare()">
</app-gift-card-share>

<!-- Hidden iframe for printing -->
```

Nota: el `*ngFor` con `[hidden]` (en vez de un segundo `*ngIf` anidado) evita crear un `<ng-container>` adicional y es consistente con que `items` puede incluir productos normales junto a líneas de Gift Card en la misma factura.

- [ ] **Step 4: Verificar que compila**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: sin errores.

Run: `npx ng build`
Expected: build exitoso.

Luego: `git checkout -- dist .angular` (y `git clean -fd dist` si aplica).

- [ ] **Step 5: QA manual**

Levantar la app (`npm start`), vender una Gift Card en una factura, completar el pago, y en el modal "Vista previa de factura" verificar:
- Aparece la sección "Gift Cards vendidas" con el código y monto correctos.
- El botón "Compartir tarjeta" abre el modal con la tarjeta negro/dorado mostrando código, saldo y vencimiento correctos.
- Vender dos Gift Cards en la misma factura y confirmar que aparecen dos filas, cada una compartiendo su propia tarjeta.

- [ ] **Step 6: Commit**

```bash
git add src/app/facturacion/nueva-factura/nueva-factura.component.ts src/app/facturacion/nueva-factura/nueva-factura.component.html
git commit -m "Add Gift Card share button to the invoice receipt modal"
```

---

### Task 4: Integrar en el panel admin (`gift-cards`)

**Files:**
- Modify: `src/app/gift-cards/gift-cards.component.ts`
- Modify: `src/app/gift-cards/gift-cards.component.html`

**Interfaces:**
- Consumes: `GiftCardShareComponent` / `GiftCardShareData` de `../shared/gift-card-share/gift-card-share.component` (Task 2).
- Consumes: `this.selectedGiftCard: any` (ya existe, con `code`, `balance`, `expiresat`, `detail`, `status` — provienen de `list_giftcards_by_company`/`get_giftcard_by_code`, ver v1/v2).

- [ ] **Step 1: Importar el componente y registrar en el decorador**

En `src/app/gift-cards/gift-cards.component.ts`, después de `import { StorageService } from '../storage.service';` (línea 6):

```typescript
import { GiftCardShareComponent, GiftCardShareData } from '../shared/gift-card-share/gift-card-share.component';
```

Y cambiar:

```typescript
  imports: [CommonModule, FormsModule, RouterModule],
```

por:

```typescript
  imports: [CommonModule, FormsModule, RouterModule, GiftCardShareComponent],
```

- [ ] **Step 2: Cargar `companyName` y agregar estado/métodos de compartir**

Reemplazar:

```typescript
  companyId: number = 0;
  liability: number = 0;
  isLoading: boolean = false;
```

por:

```typescript
  companyId: number = 0;
  companyName: string = '';
  liability: number = 0;
  isLoading: boolean = false;
```

Reemplazar:

```typescript
  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    await this.loadLiability();
    await this.loadGiftCards();
  }
```

por:

```typescript
  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    this.companyName = this.storage.getItem('companyName');
    await this.loadLiability();
    await this.loadGiftCards();
  }
```

Reemplazar:

```typescript
  showVoidModal: boolean = false;
  voidReason: string = '';
  voidError: string = '';
```

por:

```typescript
  showVoidModal: boolean = false;
  voidReason: string = '';
  voidError: string = '';

  showShareModal: boolean = false;
  giftCardToShare: GiftCardShareData | null = null;
```

Al final de la clase, reemplazar el cierre del método `confirmVoid`:

```typescript
  async confirmVoid(): Promise<void> {
    this.voidError = '';
    if (!this.voidReason) {
      this.voidError = 'Ingrese un motivo.';
      return;
    }

    try {
      await this.supabase.voidGiftCardByCompany(this.selectedGiftCard.giftcardid, this.voidReason, this.companyId);
      this.closeVoidModal();
      await this.refreshSelectedGiftCard();
    } catch (error: any) {
      console.error('Error al anular la Gift Card:', error);
      this.voidError = error?.message || 'Ocurrió un error al anular la Gift Card.';
    }
  }
}
```

por:

```typescript
  async confirmVoid(): Promise<void> {
    this.voidError = '';
    if (!this.voidReason) {
      this.voidError = 'Ingrese un motivo.';
      return;
    }

    try {
      await this.supabase.voidGiftCardByCompany(this.selectedGiftCard.giftcardid, this.voidReason, this.companyId);
      this.closeVoidModal();
      await this.refreshSelectedGiftCard();
    } catch (error: any) {
      console.error('Error al anular la Gift Card:', error);
      this.voidError = error?.message || 'Ocurrió un error al anular la Gift Card.';
    }
  }

  openShare(): void {
    if (!this.selectedGiftCard) return;
    this.giftCardToShare = {
      code: this.selectedGiftCard.code,
      balance: this.selectedGiftCard.balance,
      expiresAt: this.selectedGiftCard.expiresat,
      detail: this.selectedGiftCard.detail
    };
    this.showShareModal = true;
  }

  closeShare(): void {
    this.showShareModal = false;
    this.giftCardToShare = null;
  }
}
```

- [ ] **Step 3: Agregar el botón "Compartir" y el componente al template**

En `src/app/gift-cards/gift-cards.component.html`, reemplazar:

```html
      <div class="flex space-x-2 mb-6">
        <button
          type="button"
          (click)="openAdjustModal()"
          [disabled]="selectedGiftCard.status === 'anulada'"
          class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
          Ajustar Saldo
        </button>
        <button
          type="button"
          (click)="openVoidModal()"
          [disabled]="selectedGiftCard.status === 'anulada'"
          class="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
          Anular
        </button>
      </div>
```

por:

```html
      <div class="flex space-x-2 mb-6">
        <button
          type="button"
          (click)="openAdjustModal()"
          [disabled]="selectedGiftCard.status === 'anulada'"
          class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
          Ajustar Saldo
        </button>
        <button
          type="button"
          (click)="openVoidModal()"
          [disabled]="selectedGiftCard.status === 'anulada'"
          class="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
          Anular
        </button>
        <button
          type="button"
          (click)="openShare()"
          class="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-black">
          Compartir
        </button>
      </div>
```

El archivo termina con el modal "Void Modal" seguido del cierre de los dos contenedores raíz (`app-shell` y `max-w-6xl mx-auto`). Buscar exactamente (es la única ocurrencia de `closeVoidModal()` en el archivo, así que el bloque completo es un ancla única):

```html
          <button type="button" class="w-full sm:w-auto sm:ml-3 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700" (click)="confirmVoid()">Anular</button>
          <button type="button" class="mt-3 sm:mt-0 w-full sm:w-auto px-4 py-2 bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 rounded-md border border-gray-700 hover:bg-gray-700" (click)="closeVoidModal()">Cancelar</button>
        </div>
      </div>
    </div>
  </div>
</div>
```

y reemplazarlo por:

```html
          <button type="button" class="w-full sm:w-auto sm:ml-3 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700" (click)="confirmVoid()">Anular</button>
          <button type="button" class="mt-3 sm:mt-0 w-full sm:w-auto px-4 py-2 bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 rounded-md border border-gray-700 hover:bg-gray-700" (click)="closeVoidModal()">Cancelar</button>
        </div>
      </div>
    </div>
  </div>
</div>

<app-gift-card-share
  [show]="showShareModal"
  [giftCard]="giftCardToShare"
  [companyName]="companyName"
  (closed)="closeShare()">
</app-gift-card-share>
```

- [ ] **Step 4: Verificar que compila**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: sin errores.

Run: `npx ng build`
Expected: build exitoso.

Luego: `git checkout -- dist .angular` (y `git clean -fd dist` si aplica).

- [ ] **Step 5: QA manual**

En `/gift-cards`, seleccionar una tarjeta existente y verificar:
- Aparece el botón "Compartir" junto a "Ajustar Saldo"/"Anular".
- Abre el modal con la tarjeta negro/dorado mostrando el código, saldo y vencimiento reales de esa tarjeta (los mismos que el panel de detalle).
- El nombre de la empresa aparece en la tarjeta.

- [ ] **Step 6: Commit**

```bash
git add src/app/gift-cards/gift-cards.component.ts src/app/gift-cards/gift-cards.component.html
git commit -m "Add Gift Card share button to the admin panel"
```

---

### Task 5: Verificación final y checklist de QA manual

**Files:** ninguno (solo verificación).

- [ ] **Step 1: Build limpio de punta a punta**

Run: `npx tsc --noEmit -p tsconfig.app.json` → sin errores.
Run: `npx ng build` → build exitoso.
Run: `git checkout -- dist .angular` (y `git clean -fd dist` si aplica) → sin cambios pendientes en esas carpetas.
Run: `git status --short` → limpio salvo los commits ya hechos en las tareas anteriores.

- [ ] **Step 2: Checklist de QA manual (dispositivo real, idealmente celular)**

1. Vender una Gift Card, completar el pago, compartir desde el recibo con el botón "Compartir" (no solo "Descargar") en un celular real y confirmar que el selector nativo del sistema aparece con WhatsApp como una de las opciones, con la imagen adjunta.
2. En escritorio (donde `navigator.share` con archivos normalmente no existe), confirmar que el botón "Compartir" NO aparece y solo se ve "Descargar imagen"; descargar y verificar que el PNG se ve correctamente (código, saldo, vencimiento, nombre de empresa legibles, sin recortes).
3. Vender una Gift Card con el campo "Detalle" lleno y otra sin detalle; confirmar que la tarjeta con detalle lo muestra en cursiva y la que no lo tiene no deja un espacio vacío notorio.
4. Desde `/gift-cards`, compartir una tarjeta ya vendida anteriormente (no en la sesión actual) y confirmar que los datos de la imagen coinciden con los del panel de detalle.
5. Confirmar que cerrar el modal de compartir (botón X o click fuera) no dispara ningún error en consola ni dependencies colgadas.

- [ ] **Step 3: Actualizar el ledger de progreso (si se usa subagent-driven-development)**

Si se ejecuta este plan vía `superpowers:subagent-driven-development`, este paso ya lo cubre el flujo estándar de esa skill (`.superpowers/sdd/progress.md`).
