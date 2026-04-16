import { CommonModule } from '@angular/common';
import { Component, OnInit, ViewChild, ElementRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import JsBarcode from 'jsbarcode';

/** Ajustar si el driver o el rollo no coinciden con la impresión (hueco físico entre columnas). */
const LABEL_WIDTH_MM = 30;
const LABEL_HEIGHT_MM = 45;
const COLUMN_GAP_MM = 2;

@Component({
  selector: 'app-lista-articulos',
  imports: [FormsModule, CommonModule, RouterModule],
  templateUrl: './lista-articulos.component.html',
  styleUrl: './lista-articulos.component.scss'
})
export class ListaArticulosComponent implements OnInit {
    showEtiquetaModal: boolean = false;
    selectedArticulo: any = null;
    /** Copias del mismo artículo; se reparten en rejilla 2 columnas por fila del rollo. */
    etiquetaCantidad: number = 1;

    readonly labelWidthMm = LABEL_WIDTH_MM;
    readonly labelHeightMm = LABEL_HEIGHT_MM;
    readonly columnGapMm = COLUMN_GAP_MM;
    readonly stripWidthMm = 2 * LABEL_WIDTH_MM + COLUMN_GAP_MM;

    @ViewChild('printFrame')
  printFrame!: ElementRef;
    @ViewChild('barcodeElement')
  barcodeElement!: ElementRef;

  articulos: any[] = [];
  filteredArticulos: any[] = [];
  searchTerm: string = '';
  filterType: string = 'all';
  filterVenta: string = 'all';
  companyId: number = 0;
  showEditModal: boolean = false;
  editingArticle: any = null;
  categories: any[] = []; // You'll need to populate this with your categories

  constructor(private supabase: SupabaseService, private storage: StorageService, private router: Router) { }

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    await this.loadArticulos();
    await this.loadCategories();
    this.applyFilters();
    
    // Observar cambios en los filtros
    this.watchFilters();
  }

  async loadCategories() {
    this.categories = await this.supabase.getItemCategoryByCompany(this.companyId);
  }
  
  watchFilters() {
    // En un componente real, usarías observables para esto
    // Por simplicidad, solo llamamos a applyFilters cuando cambian los valores
  }

  async loadArticulos() {
    this.articulos = await this.supabase.getItemsPOSByCompany(this.companyId);
    this.filteredArticulos = this.articulos;
  }
  
  applyFilters() {
    
    this.filteredArticulos = this.articulos.filter(articulo => {
      // Filtro por término de búsqueda
      const matchesSearch = !this.searchTerm || 
        articulo.itemname.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        articulo.itemid.toLowerCase().includes(this.searchTerm.toLowerCase());
      
      // Filtro por tipo
      const matchesType = this.filterType === 'all' || articulo.itemcategoryid === Number(this.filterType);
      
      
      return matchesSearch && matchesType;
    });
  }
  
  verDetalles(articulo: any) {
  // Create a deep copy of the article to avoid modifying the original directly
  this.editingArticle = articulo;
  this.showEditModal = true;
  }

  // Closes the edit modal
  closeEditModal() {
    this.showEditModal = false;
    this.editingArticle = null;
  }
  

  // Add these methods
  generarEtiqueta(articulo: any): void {
    this.selectedArticulo = articulo;
    this.etiquetaCantidad = 1;
    this.showEtiquetaModal = true;
    setTimeout(() => this.generateBarcode(), 100);
  }

  closeEtiquetaModal(): void {
    this.showEtiquetaModal = false;
  }

  formatPrecioEtiqueta(value: unknown): string {
    const n = Math.round(Number(value) || 0);
    return String(n);
  }

  private escapeHtml(text: string): string {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /** Genera el SVG del código de barras en un nodo fuera del DOM (una copia por etiqueta al imprimir). */
  private renderBarcodeSvgHtml(barcodeValue: string): string {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    try {
      JsBarcode(svg, barcodeValue, {
        format: 'CODE128',
        width: 2,
        height: 42,
        fontSize: 11,
        displayValue: true,
        margin: 4,
        textMargin: 2
      });
    } catch {
      return '';
    }
    return svg.outerHTML;
  }

  generateBarcode(): void {
    if (this.selectedArticulo && this.barcodeElement) {
      JsBarcode(this.barcodeElement.nativeElement,
        String(this.selectedArticulo.itemid), {
        format: 'CODE128',
        width: 2,
        height: 42,
        fontSize: 11,
        displayValue: true,
        margin: 4,
        textMargin: 2
      });
    }
  }

  imprimirEtiqueta(): void {
    if (!this.selectedArticulo) {
      return;
    }
    const printFrame = this.printFrame.nativeElement as HTMLIFrameElement;
    const printWindow = printFrame.contentWindow;
    if (!printWindow) {
      return;
    }
    const printDocument = printFrame.contentDocument || printWindow.document;

    let qty = Math.floor(Number(this.etiquetaCantidad));
    if (!Number.isFinite(qty) || qty < 1) {
      qty = 1;
    }

    const w = LABEL_WIDTH_MM;
    const h = LABEL_HEIGHT_MM;
    const gap = COLUMN_GAP_MM;
    const stripW = this.stripWidthMm;
    const barcodeValue = String(this.selectedArticulo.itemid);
    const nombre = this.escapeHtml(String(this.selectedArticulo.itemname ?? ''));
    const precioTxt = this.escapeHtml(this.formatPrecioEtiqueta(this.selectedArticulo.price));

    const celdasHtml: string[] = [];
    for (let i = 0; i < qty; i++) {
      const svg = this.renderBarcodeSvgHtml(barcodeValue);
      celdasHtml.push(`
        <div class="etiqueta-celda">
          <div class="etiqueta-inner">
            <div class="titulo">HAPPY PLACE</div>
            <div class="nombre">${nombre}</div>
            <div class="precio">${precioTxt}</div>
            <div class="codigo-barras">${svg}</div>
          </div>
        </div>`);
    }

    const filasHtml: string[] = [];
    for (let i = 0; i < celdasHtml.length; i += 2) {
      const left = celdasHtml[i];
      const right = celdasHtml[i + 1] ?? `<div class="etiqueta-celda etiqueta-celda--vacia" aria-hidden="true"></div>`;
      const esUltima = i + 2 >= celdasHtml.length;
      filasHtml.push(`
        <div class="label-strip"${esUltima ? '' : ' style="page-break-after: always;"'}">
          ${left}
          <div class="col-gap" aria-hidden="true"></div>
          ${right}
        </div>`);
    }

    printDocument.open();
    printDocument.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8">
    <title>Etiquetas</title>
    <style>
      @page {
        size: ${stripW}mm ${h}mm;
        margin: 0;
      }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        font-family: Arial, Helvetica, sans-serif;
        color: #000;
        background: #fff;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .label-strip {
        width: ${stripW}mm;
        height: ${h}mm;
        display: flex;
        flex-direction: row;
        flex-wrap: nowrap;
        align-items: stretch;
        overflow: hidden;
      }
      .etiqueta-celda {
        width: ${w}mm;
        height: ${h}mm;
        flex: 0 0 ${w}mm;
        overflow: hidden;
      }
      .etiqueta-celda--vacia {
        background: #fff;
      }
      .col-gap {
        width: ${gap}mm;
        flex: 0 0 ${gap}mm;
        height: ${h}mm;
      }
      .etiqueta-inner {
        width: 100%;
        height: 100%;
        padding: 1.5mm;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-start;
        gap: 0.35mm;
      }
      .titulo {
        text-align: center;
        font-size: 7pt;
        font-weight: bold;
        letter-spacing: 0.02em;
        margin: 0;
        padding: 0;
        line-height: 1.1;
        text-transform: uppercase;
      }
      .nombre {
        text-align: center;
        font-size: 5.75pt;
        font-weight: bold;
        line-height: 1.12;
        margin: 0;
        padding: 0;
        width: 100%;
        max-width: 100%;
        overflow-wrap: anywhere;
        word-break: break-word;
        hyphens: none;
        text-transform: uppercase;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 5;
        overflow: hidden;
      }
      .precio {
        text-align: center;
        font-size: 9pt;
        font-weight: bold;
        line-height: 1.1;
        margin: 0;
        padding: 0;
      }
      .codigo-barras {
        display: flex;
        justify-content: center;
        align-items: flex-end;
        width: 100%;
        flex: 0 0 auto;
        margin-top: 0.45mm;
        min-height: 0;
      }
      .codigo-barras svg {
        max-width: 100%;
        height: auto;
        max-height: 18mm;
      }
    </style>
  </head>
  <body>
    ${filasHtml.join('')}
  </body>
</html>`);
    printDocument.close();

    setTimeout(() => {
      printWindow.focus();
      printWindow.print();
    }, 250);
  }
// Saves the changes made to the article
  async saveArticleChanges() {
    await this.updateArticle(this.editingArticle);
    this.closeEditModal();
  }

  // This should connect to your existing update function
  // Replace this with your actual implementation
  async updateArticle(article: any) {
    const result = await this.supabase.updateItemPOSByCompany(article.itemid, article.itemname, article.itemdescription, article.price, article.itemcategoryid, this.companyId);
    alert(result);
  }
}
