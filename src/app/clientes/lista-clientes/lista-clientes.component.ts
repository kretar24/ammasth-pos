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

  showEditModal: boolean = false;
  editingClient: any = null;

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

  openEditModal(cliente: any): void {
    // Create a deep copy of the client to avoid modifying the original directly
    this.editingClient = cliente;
    this.showEditModal = true;
  }

  // Closes the edit modal
  async closeEditModal() {
    await this.loadClientes();
    this.showEditModal = false;
    this.editingClient = null;
  }

  // Saves the changes made to the client
  saveClientChanges() {
    debugger;
    this.updateClient(this.editingClient);
    this.closeEditModal();
  }
  async updateClient(client: any) {
    const result = await this.supabase.updateCustomerPOS(this.editingClient.customerid, this.editingClient.customername, this.editingClient.customertypeid, this.editingClient.phone, this.editingClient.email, this.editingClient.creditlimit, this.editingClient.creditlimitdays, this.editingClient.address, this.editingClient.cedula, this.companyId);
    alert(result);
  }
}
