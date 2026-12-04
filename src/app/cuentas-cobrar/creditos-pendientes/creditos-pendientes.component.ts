import { CommonModule } from '@angular/common';
import { Component, OnInit, ViewChild, ElementRef } from '@angular/core';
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
    @ViewChild('printFrame', { static: false }) printFrame?: ElementRef<HTMLIFrameElement>;

  showPaymentReportModal: boolean = false;
  companyName: string = '';
  cedula: string = '';
  telefono: string = '';
  currentDate: Date = new Date();
  paymentNumber: string = '';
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
  nombreFactura: string = '';
  leyenda: string = '';

  constructor(private supabase: SupabaseService, private storage: StorageService, private router: Router) { }

  ngOnInit(): void {
    this.companyId = this.storage.getItem('companyId');
    this.cedula = this.storage.getItem('cedula');
    this.telefono = this.storage.getItem('telefono');
    this.leyenda = this.storage.getItem('leyendaFactura');
    this.nombreFactura = this.storage.getItem('nombreFactura');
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

  // El vuelto solo aplica cuando el pago es ÚNICAMENTE en efectivo
  isCashOnlyPayment(): boolean {
    return (this.cashPaymentAmount || 0) > 0
      && !(this.cardPaymentAmount > 0)
      && !(this.sinpePaymentAmount > 0)
      && !(this.transferPaymentAmount > 0);
  }

  // Vuelto a dar al cliente: efectivo recibido menos el saldo pendiente de la factura
  getChangeAmount(): number {
    if (!this.selectedCredit || !this.isCashOnlyPayment()) return 0;
    const change = Math.round(((this.cashPaymentAmount || 0) - this.selectedCredit.pendingamount) * 100) / 100;
    return change > 0 ? change : 0;
  }

  // Método para validar el pago
  isPaymentValid(): boolean {
    if (!this.selectedCredit || !this.paymentAmount) return false;
    return this.paymentAmount > 0 && (this.paymentAmount <= this.selectedCredit.pendingamount || this.getChangeAmount() > 0);
  }

  // Método para procesar el pago
  async processPayment(){
    if (!this.isPaymentValid()) return;

    // Vuelto (solo efectivo): se confirma y se aplica únicamente el saldo de la factura
    const change = this.getChangeAmount();
    if (change > 0) {
      const confirmed = confirm('Vuelto a dar al cliente: ₡' + change.toLocaleString('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '\n\n¿Desea continuar?');
      if (!confirmed) return;
    }
    const netPaymentAmount = this.paymentAmount - change;
    const netCashAmount = this.cashPaymentAmount - change;

    try {
      const consecutive = await this.supabase.getSequenceByCompany('Recibo', this.companyId);
      // Se incrementa el consecutivo inmediatamente después de leerlo, antes de crear el
      // recibo, para reducir la ventana de carrera con otras sesiones/terminales.
      await this.supabase.updateSequenceByCompany('Recibo', this.companyId);
      const formattedId = 'RE-' + String(consecutive).padStart(9, '0');

      const result = await this.supabase.createPaymentByCompany(netPaymentAmount, formattedId, this.selectedCredit.customerid, this.companyId)

      await this.supabase.createTransactionByCompany(String(this.selectedCredit.invoiceid), netPaymentAmount, 0, result, this.selectedCredit.customerid, this.companyId, 'Recibo');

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

      alert(change > 0
        ? 'Pago creado correctamente. Vuelto a dar al cliente: ₡' + change.toLocaleString('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : 'Pago creado correctamente');
      this.showPaymentReportModal = true;
      await this.loadCreditos();
      this.closePaymentModal();
    } catch (error) {
      console.error('Error al procesar el pago:', error);
      alert('Error al procesar el pago. Por favor, inténtalo de nuevo.');
    }
  }

    getTotalPendiente(): number {
    return this.filteredCreditos.reduce((total, credito) => {
      return total + (credito.pendingamount || 0);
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
