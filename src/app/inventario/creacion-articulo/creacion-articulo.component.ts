import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormGroup, FormBuilder, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-creacion-articulo',
  imports: [CommonModule, RouterModule, FormsModule, ReactiveFormsModule],
  templateUrl: './creacion-articulo.component.html',
  styleUrl: './creacion-articulo.component.scss'
})
export class CreacionArticuloComponent implements OnInit {
    articuloForm: FormGroup;
    imagenPreview: string | ArrayBuffer | null = null;
    itemCategories: any[] = [];
    companyId: number = 0;
    selectedFile: File | null = null;
    image: string = '';
  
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
        let imagePath = '';
        if (this.selectedFile) {
          const filePath = `articulos/${this.articuloForm.get('codigo')?.value}-${this.selectedFile.name}`;
          imagePath = await this.supabase.uploadImage(
            filePath,
            this.selectedFile
          );
          const publicUrl = await this.supabase.getPublicUrl(imagePath);
          this.image = publicUrl;
        } else {
          this.image = '';
        }
  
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

      debugger;
      const inventory = await this.supabase.createItemMovement(this.articuloForm.get('codigo')?.value, environment.ALMACEN, environment.UBICACION, environment.ESTANTE, this.articuloForm.get('cantidadDisponible')?.value, this.companyId, 'Ingreso inicial');
      const price = await this.supabase.saveItemPriceByCompany(this.articuloForm.get('codigo')?.value, this.articuloForm.get('precioUnitario')?.value, 3, 0, this.companyId);

      } else {
        // Marcar todos los campos como tocados para mostrar errores
        Object.keys(this.articuloForm.controls).forEach(key => {
          const control = this.articuloForm.get(key);
          control?.markAsTouched();
        });
      }
    }
}
