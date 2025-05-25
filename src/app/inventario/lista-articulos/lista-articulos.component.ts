import { CommonModule } from '@angular/common';
import { Component, OnInit, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import JsBarcode from 'jsbarcode';


@Component({
  selector: 'app-lista-articulos',
  imports: [FormsModule, CommonModule, RouterModule],
  templateUrl: './lista-articulos.component.html',
  styleUrl: './lista-articulos.component.scss'
})
export class ListaArticulosComponent implements OnInit, AfterViewInit {
    // Add these properties
    showEtiquetaModal: boolean = false;
    selectedArticulo: any = null;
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
  ngAfterViewInit(): void {
    throw new Error('Method not implemented.');
  }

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
    this.showEtiquetaModal = true;
    // Need to wait for view to be ready
    setTimeout(() => this.generateBarcode(), 100);
  }

  closeEtiquetaModal(): void {
    this.showEtiquetaModal = false;
  }

  generateBarcode(): void {
    if (this.selectedArticulo && this.barcodeElement) {
      JsBarcode(this.barcodeElement.nativeElement, 
        this.selectedArticulo.itemid, {
        width: 2,
        height: 50,
        fontSize: 14,
        displayValue: true,
        margin: 10
      });
    }
  }

  imprimirEtiqueta() {
    const printContent = document.getElementById('etiquetaParaImprimir');
    if (!printContent) return;
    
    const printFrame = this.printFrame.nativeElement;
    const printDocument = printFrame.contentDocument || printFrame.contentWindow.document;
    
    printDocument.open();
    printDocument.write(`
      <html>
        <head>
          <title>Etiqueta de Producto</title>
          <style>
            @page {
              size: 30mm 45mm; /* Cambiado el orden para rotar la orientación */
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
              font-family: Arial, sans-serif;
              transform: rotate(90deg);
              transform-origin: top left;
              width: 30mm;
              height: 45mm;
              position: absolute;
              top: 0;
              left: 30mm;
            }
            .etiqueta {
              width: 30mm;
              height: 45mm;
              padding: 2mm;
              box-sizing: border-box;
              overflow: hidden;
            }
            .titulo {
              text-align: center;
              margin-bottom: 1mm;
              font-size: 10pt;
              font-weight: bold;
              color: #2563eb;
            }
            .nombre {
              text-align: center;
              margin-bottom: 1mm;
              font-size: 9pt;
              font-weight: bold;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .codigo-barras {
              display: flex;
              justify-content: center;
              margin: 1mm 0;
              height: 14mm;
            }
            .info-container {
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-top: 1mm;
            }
            .codigo {
              font-size: 8pt;
              color: #4b5563;
              margin: 0;
            }
            .precio {
              font-size: 11pt;
              font-weight: bold;
              color: #2563eb;
              margin: 0;
            }
          </style>
        </head>
        <body>
          <div class="etiqueta">
            <div class="titulo">Happy Place</div>
            <div class="nombre">${this.selectedArticulo?.itemname}</div>
            <div class="codigo-barras">${printContent.querySelector('svg')?.outerHTML || ''}</div>
            <div class="info-container">
              <div class="codigo">Código: ${this.selectedArticulo?.itemid}</div>
              <div class="precio">₡${this.selectedArticulo?.price}</div>
            </div>
          </div>
        </body>
      </html>
    `);
    printDocument.close();
    
    // Esperar a que se cargue el contenido
    setTimeout(() => {
      printFrame.contentWindow.focus();
      printFrame.contentWindow.print();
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
