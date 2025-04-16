import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';

@Component({
  selector: 'app-lista-clientes',
  imports: [FormsModule, CommonModule, RouterModule],
  templateUrl: './lista-clientes.component.html',
  styleUrl: './lista-clientes.component.scss'
})
export class ListaClientesComponent {
  clientes: any[] = [];
  filteredClientes: any[] = [];
  searchTerm: string = '';
  filterType: string = 'all';
  companyId: number = 0;

  constructor(private supabase: SupabaseService, private storage: StorageService) { }

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    await this.loadClientes();
    this.applyFilters();
  }

  applyFilters(): void {
    let results = this.clientes;
    
    // // Apply search filter
    // if (this.searchTerm) {
    //   const term = this.searchTerm.toLowerCase();
    //   results = results.filter(cliente => 
    //     cliente.codigo.toLowerCase().includes(term) ||
    //     cliente.nombre.toLowerCase().includes(term) ||
    //     cliente.email.toLowerCase().includes(term) ||
    //     cliente.telefono.includes(term)
    //   );
    // }
    
    // // Apply type filter
    // if (this.filterType !== 'all') {
    //   results = results.filter(cliente => cliente.tipoCliente === this.filterType);
    // }
    
    this.filteredClientes = results;
  }
  async loadClientes() {
    this.clientes = await this.supabase.loadCustomerWithCredit(this.companyId);
  }
}
