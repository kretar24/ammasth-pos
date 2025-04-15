import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';


@Component({
  selector: 'app-lista-articulos',
  imports: [FormsModule, CommonModule, RouterModule],
  templateUrl: './lista-articulos.component.html',
  styleUrl: './lista-articulos.component.scss'
})
export class ListaArticulosComponent implements OnInit {
  articulos: any[] = [];
  filteredArticulos: any[] = [];
  searchTerm: string = '';
  filterType: string = 'all';
  filterVenta: string = 'all';
  companyId: number = 0;

  constructor(private supabase: SupabaseService, private storage: StorageService, private router: Router) { }

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    await this.loadArticulos();
    this.applyFilters();
    
    // Observar cambios en los filtros
    this.watchFilters();
  }
  
  watchFilters() {
    // En un componente real, usarías observables para esto
    // Por simplicidad, solo llamamos a applyFilters cuando cambian los valores
  }

  async loadArticulos() {
    this.articulos = await this.supabase.getItemsByCompany(this.companyId);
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
  
  verDetalles(articulo: any): void {
    // Navegar a la página de detalles
    console.log('Ver detalles de:', articulo);
    // this.router.navigate(['/inventario/detalle', articulo.id]);
  }
  
  editarArticulo(articulo: any): void {
    // Navegar a la página de edición
    console.log('Editar artículo:', articulo);
    // this.router.navigate(['/inventario/editar', articulo.id]);
  }

}
