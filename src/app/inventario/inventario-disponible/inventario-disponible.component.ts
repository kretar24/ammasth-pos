import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';

interface InventarioItem {
  id: number;
  codigo: string;
  nombre: string;
  ubicacion: string;
  cantidad: number;
  estado: 'disponible' | 'agotado' | 'bajo';
}

@Component({
  selector: 'app-inventario-disponible',
  imports: [FormsModule, CommonModule, RouterModule],
  templateUrl: './inventario-disponible.component.html',
  styleUrl: './inventario-disponible.component.scss'
})
export class InventarioDisponibleComponent implements OnInit {
  inventario: InventarioItem[] = [];
  filteredInventario: InventarioItem[] = [];
  searchTerm: string = '';
  filterUbicacion: string = 'all';
  filterStock: string = 'all';

  constructor(private router: Router) { }

  ngOnInit(): void {
    // Aquí cargarías los datos de inventario desde tu servicio
    // Por ahora, usamos datos de ejemplo
    this.inventario = [
      {
        id: 1,
        codigo: 'ART001',
        nombre: 'Laptop HP Pavilion',
        ubicacion: 'Bodega Principal',
        cantidad: 15,
        estado: 'disponible'
      },
      {
        id: 2,
        codigo: 'ART002',
        nombre: 'Monitor Dell 24"',
        ubicacion: 'Tienda',
        cantidad: 5,
        estado: 'bajo'
      },
      {
        id: 3,
        codigo: 'ART003',
        nombre: 'Teclado Mecánico Logitech',
        ubicacion: 'Exhibición',
        cantidad: 0,
        estado: 'agotado'
      },
      {
        id: 4,
        codigo: 'ART004',
        nombre: 'Mouse Inalámbrico HP',
        ubicacion: 'Bodega Principal',
        cantidad: 25,
        estado: 'disponible'
      },
      {
        id: 5,
        codigo: 'ART005',
        nombre: 'Impresora Epson L3150',
        ubicacion: 'Tienda',
        cantidad: 3,
        estado: 'bajo'
      }
    ];
    
    this.applyFilters();
  }
  
  applyFilters(): void {
    this.filteredInventario = this.inventario.filter(item => {
      // Filtro por término de búsqueda
      const matchesSearch = !this.searchTerm || 
        item.nombre.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        item.codigo.toLowerCase().includes(this.searchTerm.toLowerCase());
      
      // Filtro por ubicación
      const matchesUbicacion = this.filterUbicacion === 'all' || 
        item.ubicacion.toLowerCase().includes(this.filterUbicacion.toLowerCase());
      
      // Filtro por estado de stock
      const matchesStock = this.filterStock === 'all' || item.estado === this.filterStock;
      
      return matchesSearch && matchesUbicacion && matchesStock;
    });
  }
  
  crearMovimiento(item: InventarioItem): void {
    // Navegar a la página de creación de movimiento
    console.log('Crear movimiento para:', item);
    // this.router.navigate(['/inventario/movimiento/crear', item.id]);
  }
  
  verTransacciones(item: InventarioItem): void {
    // Navegar a la página de transacciones
    console.log('Ver transacciones de:', item);
    // this.router.navigate(['/inventario/transacciones', item.id]);
  }
}
