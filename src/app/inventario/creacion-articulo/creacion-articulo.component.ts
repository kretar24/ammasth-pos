import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { FormGroup, FormBuilder, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import { environment } from '../../../environments/environment';
import JsBarcode from 'jsbarcode';

@Component({
  selector: 'app-creacion-articulo',
  imports: [CommonModule, RouterModule, FormsModule, ReactiveFormsModule],
  templateUrl: './creacion-articulo.component.html',
  styleUrl: './creacion-articulo.component.scss'
})
export class CreacionArticuloComponent  implements OnInit, AfterViewInit {
    articuloForm: FormGroup;
    itemId: string = '';
    itemName: string = '';
    imagenPreview: string | ArrayBuffer | null = null;
    itemCategories: any[] = [];
    companyId: number = 0;
    selectedFile: File | null = null;
    image: string = '';
    showEtiquetaModal: boolean = false;
    nuevoArticulo: any = null;
    @ViewChild('printFrame')
  printFrame!: ElementRef;
    @ViewChild('barcodeElement')
  barcodeElement!: ElementRef;
  
    constructor(
      private supabase: SupabaseService,
      private storage: StorageService,
      private fb: FormBuilder,
      private router: Router
    ) {
// In your component class, update the form initialization:

    this.articuloForm = this.fb.group({
      codigo: ['', Validators.required],
      nombre: ['', Validators.required],
      descripcion: [''],
      precioUnitario: [0, [Validators.required, Validators.min(0)]],
      cantidadDisponible: [0, [Validators.required, Validators.min(0)]],
      tipo: ['', Validators.required],
    });
    }
  ngAfterViewInit(): void {

  }
  
    async ngOnInit() {
      this.companyId = this.storage.getItem('companyId');
      await this.loadItemCategories();
    }

    async loadItemCategories() {
      this.itemCategories = await this.supabase.getItemCategoryByCompany(this.companyId);

    }
  
    onFileSelected(event: any): void {
      if (event.target.files && event.target.files[0]) {
        const reader = new FileReader();
        reader.onload = () => {
          this.imagenPreview = reader.result;
        };
        this.selectedFile = event.target.files[0];
      }
    }
  
  async onSubmit() {
    if (this.articuloForm.valid) {
      
      this.itemId = this.articuloForm.get('codigo')?.value;
      this.itemName = this.articuloForm.get('nombre')?.value;

      const response = await this.supabase.createItemByCompany({
        id: this.articuloForm.get('codigo')?.value,
        nombre: this.articuloForm.get('nombre')?.value,
        descripcion: this.articuloForm.get('descripcion')?.value,
        tipoarticulo: 2,
        esfabricado: false,
        imagen: this.image,
        companyid: this.companyId,
        vendorid: environment.VENDOR_ID,
        isitemforsale: true,
        itemcategoryid: this.articuloForm.get('tipo')?.value
      });

    alert('Se ha creado el artículo correctamente.');

    const inventory = await this.supabase.createItemMovement(this.articuloForm.get('codigo')?.value, environment.ALMACEN, environment.UBICACION, environment.ESTANTE, this.articuloForm.get('cantidadDisponible')?.value, this.companyId, 'Ingreso inicial');
    const price = await this.supabase.saveItemPriceByCompany(this.articuloForm.get('codigo')?.value, this.articuloForm.get('precioUnitario')?.value, 3, 0, this.companyId);
    this.showEtiquetaModal = true
    // this.generateBarcode(this.itemId);
    } else {
      // Marcar todos los campos como tocados para mostrar errores
      Object.keys(this.articuloForm.controls).forEach(key => {
        const control = this.articuloForm.get(key);
        control?.markAsTouched();
      });
    }
  }

  closeEtiquetaModal(): void {
    this.showEtiquetaModal = false;
    this.itemId = '';
    this.itemName = '';
    this.imagenPreview = null;
    this.articuloForm.reset();
  }
  
    generateBarcode(codigo: string) {
      if (this.itemId && this.barcodeElement) {
        JsBarcode(this.barcodeElement.nativeElement, 
          codigo, {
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
            <title>Etiqueta - ${this.itemName}</title>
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

  generarCodigoAleatorio() {
    // Generar un número aleatorio de 8 dígitos (entre 0 y 99999999)
    const codigoNumerico = Math.floor(Math.random() * 100000000);
    
    // Convertir a string y asegurar que tenga 8 dígitos (rellenando con ceros a la izquierda si es necesario)
    const codigo = codigoNumerico.toString().padStart(8, '0');
    
    // Asignar el código generado al campo del formulario
    this.articuloForm.get('codigo')?.setValue(codigo);
  }
}
