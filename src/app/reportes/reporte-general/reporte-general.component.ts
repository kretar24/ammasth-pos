import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-reporte-general',
  imports: [CommonModule, FormsModule],
  templateUrl: './reporte-general.component.html',
  styleUrl: './reporte-general.component.scss'
})
export class ReporteGeneralComponent implements OnInit {
  // Datos para el inventario por categoría
  inventarioPorCategoria = [
    { categoria: 'Electrónicos', unidades: 45, porcentaje: 70 },
    { categoria: 'Ropa', unidades: 32, porcentaje: 55 },
    { categoria: 'Accesorios', unidades: 28, porcentaje: 40 },
    { categoria: 'Calzado', unidades: 20, porcentaje: 30 },
    { categoria: 'Otros', unidades: 15, porcentaje: 25 }
  ];

  constructor() {}

  ngOnInit() {
    // Aquí puedes cargar los datos reales 
    }
}
