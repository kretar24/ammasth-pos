import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseClient } from '@supabase/supabase-js';
import { StorageService } from '../../storage.service';
import { SupabaseService } from '../../supabase.service';


@Component({
  selector: 'app-apartados-pendientes',
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './apartados-pendientes.component.html',
  styleUrl: './apartados-pendientes.component.scss'
})
export class ApartadosPendientesComponent implements OnInit {
  filteredApartados: any[] = [];
  searchTerm: string = '';
  filterStatus: string = 'all';
  companyId: number = 0
  apartadosList: any[] = [];

  showPaymentModal: boolean = false;
  selectedApartado: any = null;
  cashPaymentAmount: number = 0;
  cardPaymentAmount: number = 0;
  sinpePaymentAmount: number = 0;
  transferPaymentAmount: number = 0;
  paymentAmount: number = 0;
  showDetailsModal = false;
  itemDetails: any[] = [];

  constructor(private supabase: SupabaseService, private storage: StorageService, private router: Router) { }

  ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    this.loadApartados();
    this.applyFilters();
  }

  async loadApartados() {
    this.apartadosList = await this.supabase.getTransactionsByTypeByCompany('Apartado', this.companyId);
    this.filteredApartados = this.apartadosList;
  }
  
  applyFilters(): void {
    this.filteredApartados = this.apartadosList.filter(apartado => {
      // Filtro por término de búsqueda
      const matchesSearch = !this.searchTerm || 
        apartado.cedula.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        apartado.customername.toLowerCase().includes(this.searchTerm.toLowerCase());
      
      // Filtro por estado
      const estadoApartado = this.filterStatus === 'all' ? 'all' : this.filterStatus === 'vigente' ? 'Al día' : this.filterStatus === 'vencido'? 'Vencido' : 'Próximo a vencer';
      const matchesStatus = estadoApartado === 'all' || apartado.estado_vencimiento === estadoApartado;
      
      return matchesSearch && matchesStatus;
    });
  }
  
  verDetalle(apartado: any): void {
    this.selectedApartado = apartado;
  
    // Parsear los detalles de los artículos si existen
    try {
      if (apartado.itemdetails) {
        // Si itemdetails es un string JSON, parsearlo
        if (typeof apartado.itemdetails === 'string') {
          this.itemDetails = JSON.parse(apartado.itemdetails);
        } else {
              // Si ya es un objeto, usarlo directamente
          this.itemDetails = apartado.itemdetails;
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

  // Método para abrir el modal de pago
  crearAdelanto(apartado: any): void {
    this.selectedApartado = apartado;
    this.showPaymentModal = true;
    this.cashPaymentAmount = 0;
    this.cardPaymentAmount = 0;
    this.paymentAmount = 0;
  }

  // Método para cerrar el modal
  closePaymentModal(): void {
    this.showPaymentModal = false;
    this.selectedApartado = null;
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
    if (!this.selectedApartado || !this.paymentAmount) return false;
    return this.paymentAmount > 0 && this.paymentAmount <= this.selectedApartado.pendingamount;
  }

  // Método para procesar el pago
  async processPayment(){
    if (!this.isPaymentValid()) return;
    
    const consecutive = await this.supabase.getSequenceByCompany('Recibo', this.companyId);
    const formattedId = 'RE-' + String(consecutive).padStart(9, '0');

    const result = await this.supabase.createPaymentByCompany(this.paymentAmount, formattedId, this.selectedApartado.customerid, this.companyId)

    const resultLine = await this.supabase.createTransactionByCompany(String(this.selectedApartado.invoiceid), this.paymentAmount, 0, result, this.selectedApartado.customerid, this.companyId, 'Recibo');

    if (this.cashPaymentAmount > 0) {
      const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Efectivo', this.cashPaymentAmount, this.companyId, '');
    }

    if (this.cardPaymentAmount > 0) {
      const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Tarjeta', this.cardPaymentAmount, this.companyId, '');
    }

    const updateSequence = await this.supabase.updateSequenceByCompany('Recibo', this.companyId);
    alert('Pago creado correctamente');
    await this.loadApartados();
    this.closePaymentModal();
  }

  getTotalPendiente(): number {
    return this.filteredApartados.reduce((total, apartado) => {
      return total + (apartado.pendingamount || 0);
    }, 0);
  }
}
