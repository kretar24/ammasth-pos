import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormGroup, FormBuilder, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';

@Component({
  selector: 'app-creacion-articulo',
  imports: [CommonModule, RouterModule, FormsModule, ReactiveFormsModule],
  templateUrl: './creacion-articulo.component.html',
  styleUrl: './creacion-articulo.component.scss'
})
export class CreacionArticuloComponent implements OnInit {
    articuloForm: FormGroup;
    imagenPreview: string | ArrayBuffer | null = null;
  
    constructor(
      private fb: FormBuilder,
      private router: Router
    ) {
      this.articuloForm = this.fb.group({
        codigo: ['', Validators.required],
        nombre: ['', Validators.required],
        descripcion: [''],
        imagen: [''],
        tipo: ['', Validators.required],
        esDeVenta: [true]
      });
    }
  
    ngOnInit(): void {
    }
  
    onFileSelected(event: Event): void {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (file) {
        // Preview the image
        const reader = new FileReader();
        reader.onload = () => {
          this.imagenPreview = reader.result;
        };
        reader.readAsDataURL(file);
      }
    }
  
    onSubmit(): void {
      if (this.articuloForm.valid) {
        console.log('Formulario enviado:', this.articuloForm.value);
        // Aquí iría la lógica para guardar el artículo
        // this.articuloService.crearArticulo(this.articuloForm.value).subscribe(...)
        
        // Redirigir a la lista de artículos o mostrar mensaje de éxito
        // this.router.navigate(['/inventario-opciones/lista-articulos']);
      } else {
        // Marcar todos los campos como tocados para mostrar errores
        Object.keys(this.articuloForm.controls).forEach(key => {
          const control = this.articuloForm.get(key);
          control?.markAsTouched();
        });
      }
    }
}
