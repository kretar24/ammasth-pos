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

  showPaymentModal: boolean = false;
  selectedApartado: any = null;
  cashPaymentAmount: number = 0;
  cardPaymentAmount: number = 0;
  sinpePaymentAmount: number = 0;
  transferPaymentAmount: number = 0;
  paymentAmount: number = 0;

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
  
  verDetalle(apartado: Apartado): void {
    // Navegar a la página de detalle
    console.log('Ver detalle de:', apartado);
    // this.router.navigate(['/cuentas-cobrar/apartados/detalle', apartado.id]);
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
    const formattedId = String(consecutive).padStart(10, '0');

    const result = await this.supabase.createPaymentByCompany(this.paymentAmount, formattedId, this.selectedApartado.customerid, this.companyId)

    const resultLine = await this.supabase.createTransactionByCompany(String(this.selectedApartado.invoiceid), this.paymentAmount, 0, result, this.selectedApartado.customerid, this.companyId, 'Recibo');

    if (this.cashPaymentAmount > 0) {
      const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Efectivo', this.cashPaymentAmount, this.companyId);
    }

    if (this.cardPaymentAmount > 0) {
      const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Tarjeta', this.cardPaymentAmount, this.companyId);
    }

    const updateSequence = await this.supabase.updateSequenceByCompany('Recibo', this.companyId);
    alert('Pago creado correctamente');
    await this.loadApartados();
    this.closePaymentModal();
  }
}
