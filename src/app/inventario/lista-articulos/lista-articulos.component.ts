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
  }
  
  applyFilters() {
    this.filteredArticulos = this.articulos.filter(articulo => {
      // Filtro por término de búsqueda
      const matchesSearch = !this.searchTerm || 
        articulo.nombre.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        articulo.codigo.toLowerCase().includes(this.searchTerm.toLowerCase());
      
      // Filtro por tipo
      const matchesType = this.filterType === 'all' || articulo.tipo === this.filterType;
      
      // Filtro por estado de venta
      const matchesVenta = this.filterVenta === 'all' || 
        (this.filterVenta === 'true' && articulo.esDeVenta) ||
        (this.filterVenta === 'false' && !articulo.esDeVenta);
      
      return matchesSearch && matchesType && matchesVenta;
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

  imprimirEtiqueta(): void {
    const printContent = document.getElementById('etiquetaParaImprimir');
    const iframe = this.printFrame.nativeElement;
    const iframeDocument = iframe.contentDocument || iframe.contentWindow.document;
    
    // Add print styles
    const printStyles = `
      <style>
        body {
          font-family: Arial, sans-serif;
          margin: 0;
          padding: 0;
        }
        .etiqueta {
          width: 100%;
          max-width: 300px;
          margin: 0 auto;
          padding: 10px;
          box-sizing: border-box;
        }
        .nombre {
          text-align: center;
          font-weight: bold;
          font-size: 14pt;
          margin-bottom: 10px;
        }
        .barcode {
          text-align: center;
          margin: 15px 0;
        }
        .codigo {
          text-align: center;
          font-size: 10pt;
          color: #333;
        }
        @media print {
          @page {
            size: 50mm 30mm;
            margin: 0;
          }
          body {
            margin: 0;
          }
        }
      </style>
    `;
    
    // Set up the iframe document
    iframeDocument.open();
    iframeDocument.write(`
      <html>
        <head>
          <title>Etiqueta - ${this.selectedArticulo?.itemname}</title>
          ${printStyles}
        </head>
        <body>
          <div class="etiqueta">
            ${printContent?.innerHTML || ''}
          </div>
        </body>
      </html>
    `);
    iframeDocument.close();
    
    // Wait for images to load before printing
    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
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
