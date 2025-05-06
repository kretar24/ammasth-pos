import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { StorageService } from '../../storage.service';
import { SupabaseService } from '../../supabase.service';

interface Credito {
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
  selector: 'app-creditos-pendientes',
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './creditos-pendientes.component.html',
  styleUrl: './creditos-pendientes.component.scss'
})
export class CreditosPendientesComponent implements OnInit {
  creditos: Credito[] = [];
  filteredCreditos: Credito[] = [];
  searchTerm: string = '';
  filterStatus: string = 'all';
  companyId: number = 0
  creditosList: any[] = [];

  constructor(private supabase: SupabaseService, private storage: StorageService, private router: Router) { }

  ngOnInit(): void {
    this.companyId = this.storage.getItem('companyId');
    this.loadCreditos();
    this.applyFilters();
  }

  async loadCreditos() {
    this.creditosList = await this.supabase.getTransactionsByTypeByCompany('Factura', this.companyId);
  }
  
  applyFilters(): void {
    this.filteredCreditos = this.creditos.filter(credito => {
      // Filtro por término de búsqueda
      const matchesSearch = !this.searchTerm || 
        credito.nombreCliente.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        credito.codigoCliente.toLowerCase().includes(this.searchTerm.toLowerCase());
      
      // Filtro por estado
      const matchesStatus = this.filterStatus === 'all' || credito.estado === this.filterStatus;
      
      return matchesSearch && matchesStatus;
    });
  }
  
  crearAdelanto(credito: Credito): void {
    // Navegar a la página de creación de adelanto
    console.log('Crear adelanto para:', credito);
    // this.router.navigate(['/cuentas-cobrar/creditos/adelanto', credito.id]);
  }
  
  verDetalle(credito: Credito): void {
    // Navegar a la página de detalle
    console.log('Ver detalle de:', credito);
    // this.router.navigate(['/cuentas-cobrar/creditos/detalle', credito.id]);
  }

}
