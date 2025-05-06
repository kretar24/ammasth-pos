import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseClient } from '@supabase/supabase-js';
import { StorageService } from '../../storage.service';
import { SupabaseService } from '../../supabase.service';

interface Apartado {
  id: number;
  codigoCliente: string;
  nombreCliente: string;
  cantidadProductos: number;
  saldoOriginal: number;
  saldoPendiente: number;
  fechaVencimiento: Date;
  estado: 'vigente' | 'vencido' | 'proximo';
}

@Component({
  selector: 'app-apartados-pendientes',
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './apartados-pendientes.component.html',
  styleUrl: './apartados-pendientes.component.scss'
})
export class ApartadosPendientesComponent implements OnInit {
  apartados: Apartado[] = [];
  filteredApartados: Apartado[] = [];
  searchTerm: string = '';
  filterStatus: string = 'all';
  companyId: number = 0
  apartadosList: any[] = [];

  constructor(private supabase: SupabaseService, private storage: StorageService, private router: Router) { }

  ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    this.loadApartados();
    this.applyFilters();
  }

  async loadApartados() {
    this.apartadosList = await this.supabase.getTransactionsByTypeByCompany('Apartado', this.companyId);
  }
  
  applyFilters(): void {
    this.filteredApartados = this.apartados.filter(apartado => {
      // Filtro por término de búsqueda
      const matchesSearch = !this.searchTerm || 
        apartado.nombreCliente.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        apartado.codigoCliente.toLowerCase().includes(this.searchTerm.toLowerCase());
      
      // Filtro por estado
      const matchesStatus = this.filterStatus === 'all' || apartado.estado === this.filterStatus;
      
      return matchesSearch && matchesStatus;
    });
  }
  
  crearAdelanto(apartado: Apartado): void {
    // Navegar a la página de creación de adelanto
    console.log('Crear adelanto para:', apartado);
    // this.router.navigate(['/cuentas-cobrar/apartados/adelanto', apartado.id]);
  }
  
  verDetalle(apartado: Apartado): void {
    // Navegar a la página de detalle
    console.log('Ver detalle de:', apartado);
    // this.router.navigate(['/cuentas-cobrar/apartados/detalle', apartado.id]);
  }

}
