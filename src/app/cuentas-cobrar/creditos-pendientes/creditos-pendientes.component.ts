import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { StorageService } from '../../storage.service';
import { SupabaseService } from '../../supabase.service';


@Component({
  selector: 'app-creditos-pendientes',
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './creditos-pendientes.component.html',
  styleUrl: './creditos-pendientes.component.scss'
})
export class CreditosPendientesComponent implements OnInit {
  filteredCreditos: any[] = [];
  searchTerm: string = '';
  filterStatus: string = 'all';
  companyId: number = 0
  creditosList: any[] = [];

  showPaymentModal: boolean = false;
  selectedCredit: any = null;
  cashPaymentAmount: number = 0;
  cardPaymentAmount: number = 0;
  sinpePaymentAmount: number = 0;
  transferPaymentAmount: number = 0;
  paymentAmount: number = 0;
  showDetailsModal = false;
  itemDetails: any[] = [];

  constructor(private supabase: SupabaseService, private storage: StorageService, private router: Router) { }

  ngOnInit(): void {
    this.companyId = this.storage.getItem('companyId');
    this.loadCreditos();
    this.applyFilters();
  }

  async loadCreditos() {
    this.creditosList = await this.supabase.getTransactionsByTypeByCompany('Factura Crédito', this.companyId);
    this.filteredCreditos = this.creditosList;
  }
  
  applyFilters(): void {
    this.filteredCreditos = this.creditosList.filter(credito => {
      // Filtro por término de búsqueda
      const matchesSearch = !this.searchTerm || 
        credito.cedula.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        credito.customername.toLowerCase().includes(this.searchTerm.toLowerCase());
      
        const estadoApartado = this.filterStatus === 'all' ? 'all' : this.filterStatus === 'vigente' ? 'Al día' : this.filterStatus === 'vencido'? 'Vencido' : 'Próximo a vencer';
        const matchesStatus = estadoApartado === 'all' || credito.estado_vencimiento === estadoApartado;
      
      return matchesSearch && matchesStatus;
    });
  }
  
  
  verDetalle(credito: any) {
    this.selectedCredit = credito;
  
    // Parsear los detalles de los artículos si existen
    try {
      if (credito.itemdetails) {
        // Si itemdetails es un string JSON, parsearlo
        if (typeof credito.itemdetails === 'string') {
          this.itemDetails = JSON.parse(credito.itemdetails);
        } else {
              // Si ya es un objeto, usarlo directamente
          this.itemDetails = credito.itemdetails;
        }
      } else {
        this.itemDetails = [];
      }
    } catch (error) {
      console.error('Error al parsear los detalles de los artículos:', error);
      this.itemDetails = [];
    }
    
    this.showDetailsModal = true; 
  }

  closeDetailsModal() {
    this.showDetailsModal = false;
    this.itemDetails = [];
  }

  crearAdelanto(credito: any): void {
    this.selectedCredit = credito;
    this.showPaymentModal = true;
    this.cashPaymentAmount = 0;
    this.cardPaymentAmount = 0;
    this.paymentAmount = 0;
  }

  // Método para cerrar el modal
  closePaymentModal(): void {
    this.showPaymentModal = false;
    this.selectedCredit = null;
    this.cashPaymentAmount = 0;
    this.cardPaymentAmount = 0;
    this.sinpePaymentAmount = 0;
    this.transferPaymentAmount = 0;
    this.paymentAmount = 0;
  }

  // Método para actualizar el total del pago
  updateTotalPayment(): void {
    this.paymentAmount = (this.cashPaymentAmount || 0) + (this.cardPaymentAmount || 0) + (this.sinpePaymentAmount || 0) + (this.transferPaymentAmount || 0);
  }

  // Método para validar el pago
  isPaymentValid(): boolean {
    if (!this.selectedCredit || !this.paymentAmount) return false;
    return this.paymentAmount > 0 && this.paymentAmount <= this.selectedCredit.pendingamount;
  }

  // Método para procesar el pago
  async processPayment(){
    if (!this.isPaymentValid()) return;
    
    const consecutive = await this.supabase.getSequenceByCompany('Recibo', this.companyId);
    const formattedId = 'RE-' + String(consecutive).padStart(9, '0');

    const result = await this.supabase.createPaymentByCompany(this.paymentAmount, formattedId, this.selectedCredit.customerid, this.companyId)

    const resultLine = await this.supabase.createTransactionByCompany(String(this.selectedCredit.invoiceid), this.paymentAmount, 0, result, this.selectedCredit.customerid, this.companyId, 'Recibo');

    if (this.cashPaymentAmount > 0) {
      const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Efectivo', this.cashPaymentAmount, this.companyId, '');
    }

    if (this.cardPaymentAmount > 0) {
      const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Tarjeta', this.cardPaymentAmount, this.companyId, '');
    }

    const updateSequence = await this.supabase.updateSequenceByCompany('Recibo', this.companyId);
    alert('Pago creado correctamente');
    await this.loadCreditos();
    this.closePaymentModal();
  }

    getTotalPendiente(): number {
    return this.filteredCreditos.reduce((total, credito) => {
      return total + (credito.pendingamount || 0);
    }, 0);
  }
}
