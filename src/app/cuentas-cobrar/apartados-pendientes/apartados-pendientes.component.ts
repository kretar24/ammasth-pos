import { CommonModule } from '@angular/common';
import { Component, OnInit, ViewChild, ElementRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseClient } from '@supabase/supabase-js';
import { StorageService } from '../../storage.service';
import { SupabaseService } from '../../supabase.service';
import { environment } from '../../../environments/environment';


@Component({
  selector: 'app-apartados-pendientes',
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './apartados-pendientes.component.html',
  styleUrl: './apartados-pendientes.component.scss'
})
export class ApartadosPendientesComponent implements OnInit {
  @ViewChild('printFrame', { static: false }) printFrame?: ElementRef<HTMLIFrameElement>;

  showPaymentReportModal: boolean = false;
  companyName: string = '';
  cedula: string = '';
  telefono: string = '';
  currentDate: Date = new Date();
  paymentNumber: string = '';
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
  nombreFactura: string = '';
  leyenda: string = '';

  constructor(private supabase: SupabaseService, private storage: StorageService, private router: Router) { }

  ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    this.companyName = this.storage.getItem('companyName');
    this.cedula = this.storage.getItem('cedula');
    this.telefono = this.storage.getItem('telefono');
    this.leyenda = this.storage.getItem('leyendaFactura');
    this.nombreFactura = this.storage.getItem('nombreFactura');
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

  // El vuelto solo aplica cuando el pago es ÚNICAMENTE en efectivo
  isCashOnlyPayment(): boolean {
    return (this.cashPaymentAmount || 0) > 0
      && !(this.cardPaymentAmount > 0)
      && !(this.sinpePaymentAmount > 0)
      && !(this.transferPaymentAmount > 0);
  }

  // Vuelto a dar al cliente: efectivo recibido menos el saldo pendiente del apartado
  getChangeAmount(): number {
    if (!this.selectedApartado || !this.isCashOnlyPayment()) return 0;
    const change = Math.round(((this.cashPaymentAmount || 0) - this.selectedApartado.pendingamount) * 100) / 100;
    return change > 0 ? change : 0;
  }

  // Método para validar el pago
  isPaymentValid(): boolean {
    if (!this.selectedApartado || !this.paymentAmount) return false;
    return this.paymentAmount > 0 && (this.paymentAmount <= this.selectedApartado.pendingamount || this.getChangeAmount() > 0);
  }

  // Método para procesar el pago
  async processPayment(){
    if (!this.isPaymentValid()) return;

    // Vuelto (solo efectivo): se confirma y se aplica únicamente el saldo del apartado
    const change = this.getChangeAmount();
    if (change > 0) {
      const confirmed = confirm('Vuelto a dar al cliente: ₡' + change.toLocaleString('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '\n\n¿Desea continuar?');
      if (!confirmed) return;
    }
    const netPaymentAmount = this.paymentAmount - change;
    const netCashAmount = this.cashPaymentAmount - change;

    try {
      this.paymentNumber = '';
      const consecutive = await this.supabase.getSequenceByCompany('Recibo', this.companyId);
      // Se incrementa el consecutivo inmediatamente después de leerlo, antes de crear el
      // recibo, para reducir la ventana de carrera con otras sesiones/terminales.
      await this.supabase.updateSequenceByCompany('Recibo', this.companyId);
      const formattedId = 'RE-' + String(consecutive).padStart(9, '0');
      const result = await this.supabase.createPaymentByCompany(netPaymentAmount, formattedId, this.selectedApartado.customerid, this.companyId)
      this.paymentNumber = formattedId;
      await this.supabase.createTransactionByCompany(String(this.selectedApartado.invoiceid), netPaymentAmount, 0, result, this.selectedApartado.customerid, this.companyId, 'Recibo');

      // En caja solo queda el efectivo neto (lo recibido menos el vuelto)
      if (netCashAmount > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Efectivo', netCashAmount, this.companyId, '');
      }

      if (this.cardPaymentAmount > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Tarjeta', this.cardPaymentAmount, this.companyId, '');
      }

      if (this.sinpePaymentAmount > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'SINPE', this.sinpePaymentAmount, this.companyId, '');
      }

      if (this.transferPaymentAmount > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Transferencia', this.transferPaymentAmount, this.companyId, '');
      }

      // La salida de inventario va al final: así, si falla, el recibo y los métodos de pago
      // ya quedaron completos y el cierre de caja no se descuadra.
      if (this.supabase.isSettled(this.selectedApartado.pendingamount, netPaymentAmount)) {
        let lines = this.selectedApartado.itemdetails;
        if (typeof lines === 'string') {
          lines = JSON.parse(lines);
        }
        try {
          await this.supabase.releaseApartadoStock(lines, environment.ALMACEN, environment.UBICACION, environment.APARTADO, this.companyId);
        } catch (stockError) {
          console.error('Error en la salida de inventario del apartado:', stockError);
          alert('El pago se registró (' + formattedId + ') pero NO se pudo dar salida al inventario del apartado. Avise al administrador para ajustarlo manualmente.');
        }
      }

      alert(change > 0
        ? 'Pago creado correctamente. Vuelto a dar al cliente: ₡' + change.toLocaleString('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : 'Pago creado correctamente');
      this.showPaymentReportModal = true;
      await this.loadApartados();
      this.closePaymentModal();
    } catch (error) {
      console.error('Error al procesar el pago:', error);
      alert('Error al procesar el pago. Por favor, inténtalo de nuevo.');
    }
  }

  getTotalPendiente(): number {
    return this.filteredApartados.reduce((total, apartado) => {
      return total + (apartado.pendingamount || 0);
    }, 0);
  }
  closePaymentReportModal(): void {
    this.showPaymentReportModal = false;
  }

  async printPaymentReport() {
    const printElement = document.getElementById('paymentReportForPrinting');
    if (!printElement) {
      console.error('Payment report element not found');
      return;
    }
    
    const iframe = this.printFrame?.nativeElement;
    if (!iframe) {
      console.error('Print frame not found');
      return;
    }
    
    const iframeDocument = iframe.contentDocument || iframe.contentWindow?.document;

    if (!iframeDocument) {
      console.error('iframe document not found');
      return;
    }

    const printStyles = `
      <style>
        @page {
          size: 80mm auto;
          margin: 0mm;
        }
        body {
          font-family: 'Courier New', monospace;
          font-size: 12px;
          margin: 0;
          padding: 5mm;
          width: 70mm;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
          color-adjust: exact;
          font-weight: 600;
          -webkit-font-smoothing: none;
        }
        .receipt {
          width: 100%;
        }
        .text-center {
          text-align: center;
        }
        .text-right {
          text-align: right;
        }
        .font-bold {
          font-weight: 700;
        }
        .border-t {
          border-top: 1px dashed #000;
          margin-top: 2mm;
        }
        .border-b {
          border-bottom: 1px dashed #000;
          margin-bottom: 2mm;
        }
        .flex {
          display: flex;
          justify-content: flex-start;
        }
        .truncate {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          width: 50%;
        }
        .amount {
          width: 50%;
          text-align: right;
          font-weight: 600;
        }
        .total-row {
          display: flex;
          justify-content: flex-start;
          margin: 2mm 0;
        }
        .total-label {
          width: 50%;
          font-weight: 700;
        }
        .total-amount {
          width: 50%;
          text-align: right;
          font-weight: 700;
        }
        .text-sm {
          font-size: 11px;
          font-weight: 600;
        }
        .text-xs {
          font-size: 10px;
          font-weight: 600;
        }
        .text-lg {
          font-size: 13px;
          font-weight: 700;
        }
        .header {
          text-align: center;
          margin-bottom: 4mm;
          font-weight: 700;
        }
        .footer {
          text-align: center;
          margin-top: 4mm;
          font-size: 13px;
          font-weight: 700;
        }
      </style>
    `;
    
    iframeDocument.open();
    const completeHTML = `
      <html>
        <head>
          <title>Recibo de Pago ${this.paymentNumber}</title>
          ${printStyles}
        </head>
        <body>
          <div class="receipt">
            ${printElement?.innerHTML || ''}
          </div>
        </body>
      </html>
    `;
    iframeDocument.write(completeHTML);
    iframeDocument.close();
    
    setTimeout(() => {
      if (!iframe.contentWindow) {
        console.error('iframe contentWindow is not available');
        return;
      }
      iframe.contentWindow.focus();
      
      const handleAfterPrint = () => {
        iframe.contentWindow?.removeEventListener('afterprint', handleAfterPrint);
        setTimeout(() => {
          iframe.contentWindow?.print();
        }, 300);
      };
      
      iframe.contentWindow.addEventListener('afterprint', handleAfterPrint);
      iframe.contentWindow.print();
    }, 250);
  }
}
