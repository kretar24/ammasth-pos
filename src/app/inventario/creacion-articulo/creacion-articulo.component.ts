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
    itemPrice: number = 0;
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
      this.itemPrice = this.articuloForm.get('precioUnitario')?.value;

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
    this.articuloForm.reset();
    // this.showEtiquetaModalMethod(this.itemId);
    } else {
      // Marcar todos los campos como tocados para mostrar errores
      Object.keys(this.articuloForm.controls).forEach(key => {
        const control = this.articuloForm.get(key);
        control?.markAsTouched();
      });
    }
  }

  showEtiquetaModalMethod(itemId: string) {
    this.showEtiquetaModal = true;
    // Generar el código de barras después de que el modal esté visible
    setTimeout(() => {
      this.generateBarcode(itemId);
    }, 100);
  }

  closeEtiquetaModal(): void {
    this.showEtiquetaModal = false;
    this.itemId = '';
    this.itemName = '';
    this.itemPrice = 0;
    this.imagenPreview = null;
    this.articuloForm.reset();
  }
  
  generateBarcode(itemId: string) {
    if (this.barcodeElement && this.barcodeElement.nativeElement) {
      JsBarcode(this.barcodeElement.nativeElement, itemId, {
        format: "CODE128",
        lineColor: "#000",
        width: 2,
        height: 50,
        displayValue: false
      });
    } else {
      console.error('Elemento de código de barras no encontrado');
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
              size: 100mm 32mm;
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
              font-family: Arial, sans-serif;
            }
            .etiqueta {
              width: 100mm;
              height: 32mm;
              padding: 1mm;
              box-sizing: border-box;
              overflow: hidden;
            }
            .titulo {
              text-align: center;
              margin-bottom: 0.5mm;
              font-size: 8pt;
              font-weight: bold;
              color: #2563eb;
            }
            .nombre {
              text-align: center;
              margin-bottom: 0.5mm;
              font-size: 7pt;
              font-weight: bold;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .codigo-barras {
              display: flex;
              justify-content: center;
              margin: 0.5mm 0;
              height: 12mm;
            }
            .codigo-texto {
              text-align: center;
              margin-top: 0.5mm;
              font-size: 6pt;
              color: #4b5563;
            }
          </style>
        </head>
        <body>
          <div class="etiqueta">
            <div class="titulo">Happy Place</div>
            <div class="nombre">${this.itemName}</div>
            <div class="codigo-barras">${printContent.querySelector('svg')?.outerHTML || ''}</div>
            <div class="codigo-texto">Código: ${this.itemId}</div>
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

  generarCodigoAleatorio() {
    // Generar un número aleatorio de 8 dígitos (entre 0 y 99999999)
    const codigoNumerico = Math.floor(Math.random() * 100000000);
    
    // Convertir a string y asegurar que tenga 8 dígitos (rellenando con ceros a la izquierda si es necesario)
    const codigo = codigoNumerico.toString().padStart(8, '0');
    
    // Asignar el código generado al campo del formulario
    this.articuloForm.get('codigo')?.setValue(codigo);
  }
}
