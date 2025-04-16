import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';


@Component({
  selector: 'app-inventario-disponible',
  imports: [FormsModule, CommonModule, RouterModule],
  templateUrl: './inventario-disponible.component.html',
  styleUrl: './inventario-disponible.component.scss'
})
export class InventarioDisponibleComponent implements OnInit {
  inventario: any[] = [];
  filteredInventario: any[] = [];
  searchTerm: string = '';
  filterUbicacion: string = 'all';
  filterStock: string = 'all';
  companyId: number = 0;

  constructor(private supabase: SupabaseService, private storage: StorageService, private router: Router) { }

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    await this.loadInventario();
    this.applyFilters();
  }
  
  applyFilters(): void {
    this.filteredInventario = this.inventario;
    // filter(item => {
    //   // Filtro por término de búsqueda
    //   const matchesSearch = !this.searchTerm || 
    //     item.nombre.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
    //     item.codigo.toLowerCase().includes(this.searchTerm.toLowerCase());
      
    //   // Filtro por ubicación
    //   const matchesUbicacion = this.filterUbicacion === 'all' || 
    //     item.ubicacion.toLowerCase().includes(this.filterUbicacion.toLowerCase());
      
    //   // Filtro por estado de stock
    //   const matchesStock = this.filterStock === 'all' || item.estado === this.filterStock;
      
    //   return matchesSearch && matchesUbicacion && matchesStock;
    // });
  }
  
  crearMovimiento(item: any) {
    // Navegar a la página de creación de movimiento
    console.log('Crear movimiento para:', item);
    // this.router.navigate(['/inventario/movimiento/crear', item.id]);
  }
  
  verTransacciones(item: any) {
    // Navegar a la página de transacciones
    console.log('Ver transacciones de:', item);
    // this.router.navigate(['/inventario/transacciones', item.id]);
  }

  async loadInventario() {
    debugger;
    this.inventario = await this.supabase.getInventoryByCompany(this.companyId);
  }
}
