import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';

interface Articulo {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string;
  tipo: string;
  esDeVenta: boolean;
  imagen?: string;
}

@Component({
  selector: 'app-lista-articulos',
  imports: [FormsModule, CommonModule, RouterModule],
  templateUrl: './lista-articulos.component.html',
  styleUrl: './lista-articulos.component.scss'
})
export class ListaArticulosComponent implements OnInit {
  articulos: Articulo[] = [];
  filteredArticulos: Articulo[] = [];
  searchTerm: string = '';
  filterType: string = 'all';
  filterVenta: string = 'all';

  constructor(private router: Router) { }

  ngOnInit(): void {
    // Aquí cargarías los artículos desde tu servicio
    // Por ahora, usamos datos de ejemplo
    this.articulos = [
      {
        id: 1,
        codigo: 'ART001',
        nombre: 'Laptop HP Pavilion',
        descripcion: 'Laptop HP Pavilion con procesador i5, 8GB RAM, 512GB SSD',
        tipo: 'producto',
        esDeVenta: true
      },
      {
        id: 2,
        codigo: 'ART002',
        nombre: 'Servicio de Mantenimiento',
        descripcion: 'Servicio de mantenimiento preventivo para equipos de cómputo',
        tipo: 'servicio',
        esDeVenta: true
      },
      {
        id: 3,
        codigo: 'ART003',
        nombre: 'Kit de Oficina',
        descripcion: 'Kit de oficina que incluye mouse, teclado y audífonos',
        tipo: 'kit',
        esDeVenta: true
      },
      {
        id: 4,
        codigo: 'ART004',
        nombre: 'Material de Embalaje',
        descripcion: 'Material de embalaje para uso interno',
        tipo: 'otro',
        esDeVenta: false
      }
    ];
    
    this.applyFilters();
    
    // Observar cambios en los filtros
    this.watchFilters();
  }
  
  watchFilters(): void {
    // En un componente real, usarías observables para esto
    // Por simplicidad, solo llamamos a applyFilters cuando cambian los valores
  }
  
  applyFilters(): void {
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
  
  verDetalles(articulo: Articulo): void {
    // Navegar a la página de detalles
    console.log('Ver detalles de:', articulo);
    // this.router.navigate(['/inventario/detalle', articulo.id]);
  }
  
  editarArticulo(articulo: Articulo): void {
    // Navegar a la página de edición
    console.log('Editar artículo:', articulo);
    // this.router.navigate(['/inventario/editar', articulo.id]);
  }

}
