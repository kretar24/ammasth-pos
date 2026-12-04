import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import JsBarcode from 'jsbarcode';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-lista-clientes',
  imports: [FormsModule, CommonModule, RouterModule],
  templateUrl: './lista-clientes.component.html',
  styleUrl: './lista-clientes.component.scss'
})
export class ListaClientesComponent implements OnInit{

  showTransactionReportModal: boolean = false;
  @ViewChild('printFrame') printFrame!: ElementRef;
  clientes: any[] = [];
  filteredClientes: any[] = [];
  searchTerm: string = '';
  filterType: string = 'all';
  companyId: number = 0;

  showEditModal: boolean = false;
  editingClient: any = null;
  showPaymentModal: boolean = false;
  selectedClient: any = null;
  paymentAmount: number = 0;
  remainingAmount: number = 0;
  clientTransactions: any[] = [];
  cashPaymentAmount: number = 0;
  cardPaymentAmount: number = 0;
  sinpePaymentAmount: number = 0;
  transferPaymentAmount: number = 0;
  selectedDocuments: any[] = [];
  // Efectivo entregado por el cliente y vuelto devuelto (solo cuando se paga únicamente en efectivo)
  cashReceived: number = 0;
  changeGiven: number = 0;
  currentDate = new Date();
  tiposClientes: any[] = []

  showPaymentReportModal = false;
  paymentNumber: string = '';
  allTransactions: any[] = [];
  showTransactionDetailsModal = false;
  selectedTransaction: any = null;
  selectedTransactionItems: any[] = [];

  showTransactionsModal = false;
  filteredTransactions: any[] = [];
  transactionFilterType = 'all';
  transactionDateFrom: string = '';
  transactionDateTo: string = '';
  currentTransactionPage = 1;
  transactionsPerPage = 10;
  documentNum: string = '';
  diasVencidos: number = 0;
  interesesAplicados: boolean = false;
  montoInteres: number = 0;
  processingPayment: boolean = false;

  companyName: string = '';
  cedula: string = '';
  telefono: string = '';
  leyenda: string = '';

  bankNameList: any[] = [];
  bankName: string = '';
  referenceTarjeta: string = '';

  showCancellationModalFlag: boolean = false;
  cancellationReason: string = '';
  nombreFactura: string = '';

  constructor(private supabase: SupabaseService, private storage: StorageService) { }

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    this.companyName = this.storage.getItem('companyName');
    this.cedula = this.storage.getItem('cedula');
    this.telefono = this.storage.getItem('telefono');
    this.leyenda = this.storage.getItem('leyendaFactura');
    this.nombreFactura = this.storage.getItem('nombreFactura');
    await this.loadClientes();
    await this.loadTiposClientes();
    await this.loadBanks();
  }

  async loadTiposClientes() {
    this.tiposClientes = await this.supabase.loadCustomerType(this.companyId)
  }

  async loadBanks() {
    this.bankNameList = await this.supabase.getBanksByCompany(this.companyId);
    this.referenceTarjeta = this.bankNameList[0]?.bankname || '';
  }

  applyFilters() {
    let results = this.clientes;
    
    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      results = results.filter(cliente =>
        cliente.cedula.toLowerCase().includes(term) ||
        cliente.customername.toLowerCase().includes(term)
      );
    }
    
    if (this.filterType !== 'all') {
      results = results.filter(cliente => cliente.customertypeid === Number(this.filterType));
    }
    
    this.filteredClientes = results;
  }
  async loadClientes() {
    this.clientes = await this.supabase.loadCustomerWithCredit(this.companyId);
    this.filteredClientes = this.clientes;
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
    this.updateClient(this.editingClient);
    this.closeEditModal();
  }
  async updateClient(client: any) {
    const result = await this.supabase.updateCustomerPOS(this.editingClient.customerid, this.editingClient.customername, this.editingClient.customertypeid, this.editingClient.phone, this.editingClient.email, this.editingClient.creditlimit, this.editingClient.creditlimitdays, this.editingClient.address, this.editingClient.cedula, this.companyId);
    alert(result);
  }

  isInvoiceOverdue(invoice: any): boolean {
    let fechaUltimoInteres;
    if (!invoice || !invoice.duedate) return false;
    
    const fechaVencimiento = new Date(invoice.duedate);
    if (invoice.lastdateinterestapplied !== null) {
      fechaUltimoInteres = new Date(invoice.lastdateinterestapplied);
    }
    const fechaActual = new Date();

    // Resetear las horas para comparar solo fechas
    fechaVencimiento.setHours(0, 0, 0, 0);
    fechaActual.setHours(0, 0, 0, 0);

    if (fechaUltimoInteres !== undefined) {
      fechaUltimoInteres.setHours(0, 0, 0, 0);
      if (fechaActual.getTime() === fechaUltimoInteres.getTime()) return false;
    }
    
    return fechaVencimiento < fechaActual;
  }
  
  // Método para calcular intereses de una factura específica
  calcularInteresesFactura(invoice: any): number {
    if (!this.isInvoiceOverdue(invoice)) return 0;
    
    const fechaVencimiento = new Date(invoice.duedate);
    const fechaActual = new Date();
    
    // Resetear las horas para comparar solo fechas
    fechaVencimiento.setHours(0, 0, 0, 0);
    fechaActual.setHours(0, 0, 0, 0);
    
    // Calcular días de diferencia
    const diferenciaTiempo = fechaActual.getTime() - fechaVencimiento.getTime();
    const diasVencidos = Math.floor(diferenciaTiempo / (1000 * 3600 * 24));
    
    const tasaInteresMensual = 0.035; // 3.5% mensual
    const montoBase = invoice.pendingamount;
    
    // Fórmula: 3.5% del pendingamount * días vencidos / 30
    return montoBase * tasaInteresMensual * (diasVencidos / 30);
}
  
  // Método para aplicar intereses a una factura específica
  async aplicarInteresesFactura(index: number) {
    const transaction = this.clientTransactions[index];
    if (!transaction || transaction.interesesAplicados) return;
    
    transaction.interestamount += this.calcularInteresesFactura(transaction);
    const update = await this.supabase.updateInterestByCompany(transaction.custtransid, transaction.interestamount, this.companyId);
    transaction.interesesAplicados = true;
    transaction.interesAPagar = 0;
    
    // Actualizar el total del pago
    this.updateRemainingAmount();
  }

  openPaymentModal(cliente: any) {
    this.selectedClient = cliente;
    this.showPaymentModal = true;
    this.paymentAmount = 0;
    this.remainingAmount = 0;
      // Resetear valores de intereses
    this.interesesAplicados = false;
    this.montoInteres = 0;
    this.diasVencidos = 0;
    // Aquí deberías cargar las transacciones del cliente desde tu servicio
    this.loadClientTransactions(cliente.customerid);
  }

  // Método para cerrar el modal de pagos
  closePaymentModal() {
    this.showPaymentModal = false;
    this.paymentAmount = 0;
    this.cashPaymentAmount = 0;
    this.cardPaymentAmount = 0;
    this.sinpePaymentAmount = 0;
    this.transferPaymentAmount = 0;
    this.remainingAmount = 0;
    this.interesesAplicados = false;
    this.montoInteres = 0;
    this.diasVencidos = 0;
    this.paymentNumber = '';
    this.cashReceived = 0;
    this.changeGiven = 0;
    this.clientTransactions = [];
  }

  // El vuelto solo aplica cuando el pago es ÚNICAMENTE en efectivo
  isCashOnlyPayment(): boolean {
    return (this.cashPaymentAmount || 0) > 0
      && !(this.cardPaymentAmount > 0)
      && !(this.sinpePaymentAmount > 0)
      && !(this.transferPaymentAmount > 0);
  }

  // Vuelto a dar al cliente: efectivo recibido menos lo que cubren los documentos seleccionados.
  // Solo hay vuelto si todos los documentos seleccionados quedan cubiertos por completo.
  getChangeAmount(): number {
    if (!this.isCashOnlyPayment()) return 0;
    const selected = (this.clientTransactions || []).filter(t => t.selected);
    if (selected.length === 0) return 0;
    if (!selected.every(t => (t.applyAmount || 0) >= t.pendingamount)) return 0;
    const totalApplied = selected.reduce((sum, t) => sum + (t.applyAmount || 0) + (t.interesAPagar || 0), 0);
    const change = Math.round(((this.cashPaymentAmount || 0) - totalApplied) * 100) / 100;
    return change > 0 ? change : 0;
  }

  // Habilita "Procesar pago": todo el monto debe estar aplicado, salvo el sobrante que se devuelve como vuelto
  canProcessPayment(): boolean {
    if (this.processingPayment || this.paymentAmount <= 0) return false;
    return this.remainingAmount <= 0 || this.getChangeAmount() >= this.remainingAmount;
  }

  // Método para cargar las transacciones del cliente
  async loadClientTransactions(clientId: number) {
    this.clientTransactions = await this.supabase.getTransactionsByCompany(clientId, this.companyId);
  }

  // Método para actualizar la distribución del pago
  updatePaymentDistribution() {
    let remainingPayment = this.paymentAmount;
    
    // Resetear montos a aplicar
    this.clientTransactions.forEach(transaction => {
      if (transaction.selected) {
        if (remainingPayment >= transaction.pendingamount) {
          transaction.applyAmount = transaction.pendingamount;
          remainingPayment -= transaction.pendingamount;
        } else {
          transaction.applyAmount = remainingPayment;
          remainingPayment = 0;
        }
      } else {
        transaction.applyAmount = 0;
      }
    });

    this.remainingAmount = remainingPayment;
  }

  // Método para actualizar el monto restante cuando se modifica manualmente
  updateRemainingAmount(): void {
    const totalAplicado = this.clientTransactions.reduce((total, transaction) => {
      if (transaction.selected) {
        // Sumar monto principal
        let montoAplicado = transaction.applyAmount || 0;
        
        // Sumar intereses si están aplicados
        if (transaction.interesesAplicados || transaction.interesAPagar > 0) {
          montoAplicado += transaction.interesAPagar || 0;
        }
        
        return total + montoAplicado;
      }
      return total;
    }, 0);
    
    this.remainingAmount = this.paymentAmount - totalAplicado;
  }

  sendWhatsAppNotification() {
    const clientPhone = this.selectedClient?.phone; // reemplaza con tu variable real
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const overdueTransactions = this.allTransactions.filter(t => {
      if (!t.duedate) return false;
      const due = new Date(t.duedate);
      due.setHours(0, 0, 0, 0);
      return due < today && t.pendingamount > 0;
    });

    if (overdueTransactions.length === 0) {
      alert('Este cliente no tiene documentos vencidos.');
      return;
    }

    // Construir lista de documentos vencidos
    const docList = overdueTransactions.map(t => {
      const due = new Date(t.duedate).toLocaleDateString('es-CR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const amount = t.pendingamount.toLocaleString('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return `▪ ${t.documentnum} | Venc: ${due} | Saldo: ₡${amount}`;
    }).join('\n');

    const totalPending = overdueTransactions.reduce((sum, t) => sum + t.pendingamount, 0);
    const totalFormatted = totalPending.toLocaleString('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const message = 
  `Estimado(a) ${this.selectedClient?.customername},

  Le informamos que tiene los siguientes documentos vencidos pendientes de pago:

  ${docList}

  💰 *Total pendiente: ₡${totalFormatted}*

  Le agradecemos gestionar su pago a la brevedad posible.`;

    debugger;
    const encodedMessage = encodeURIComponent(message);
    const phone = this.selectedClient?.phone?.replace(/\D/g, ''); // limpia el número, deja solo dígitos
    const url = `https://wa.me/${phone}?text=${encodedMessage}`;

    window.open(url, '_blank');
  }

  async loadAlltransactions(customerid: number) {
    this.allTransactions = await this.supabase.getAllTransactionsByCompany(customerid, this.companyId);
    this.filteredTransactions = this.allTransactions;
  }

  // Método para seleccionar/deseleccionar todas las transacciones
  toggleAllTransactions(event: any) {
    const checked = event.target.checked;
    this.clientTransactions.forEach(transaction => {
      transaction.selected = checked;
    });
    if (checked) {
      this.updatePaymentDistribution();
    } else {
      this.clientTransactions.forEach(transaction => {
        transaction.applyAmount = 0;
      });
      this.remainingAmount = this.paymentAmount;
    }
  }

  // Método para aplicar el pago
  async applyPayment() {
    if (this.processingPayment) return;

    // Vuelto (solo efectivo): se confirma antes de registrar y se aplican únicamente los documentos seleccionados
    const change = this.getChangeAmount();
    if (change > 0) {
      const confirmed = confirm('Vuelto a dar al cliente: ₡' + change.toLocaleString('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '\n\n¿Desea continuar?');
      if (!confirmed) return;
    }
    const cashReceived = this.cashPaymentAmount;
    const netPaymentAmount = this.paymentAmount - change;
    const netCashAmount = this.cashPaymentAmount - change;

    this.processingPayment = true;

    try {
      const paymentsToApply = this.clientTransactions
        .filter(t => t.selected && t.applyAmount > 0)
        .map(t => ({
          transactionId: t.invoiceid,
          documentid: t.invoiceconsecutive,
          totalamount : t.totalamount,
          pendingamount: t.pendingamount,
          amount: t.applyAmount,
          lines: t.itemdetails,
          doctype: t.doctype,
          interestapplied: t.interesAPagar,
        }));

      this.selectedDocuments = paymentsToApply;

      // Aquí deberías hacer la llamada a tu servicio para guardar los pagos
      console.log('Pagos a aplicar:', paymentsToApply);

      const consecutive = await this.supabase.getSequenceByCompany('Recibo', this.companyId);
      // Se incrementa el consecutivo inmediatamente después de leerlo, antes de crear el
      // recibo, para reducir la ventana de carrera con otras sesiones/terminales.
      await this.supabase.updateSequenceByCompany('Recibo', this.companyId);
      const formattedId = 'RE-' + String(consecutive).padStart(9, '0');
      this.paymentNumber = formattedId;

      const result = await this.supabase.createPaymentByCompany(netPaymentAmount, formattedId, this.selectedClient.customerid, this.companyId)

      const apartadosToRelease: any[] = [];

      for (const payment of paymentsToApply) {
        const resultLine = await this.supabase.createTransactionByCompany(String(payment.transactionId), payment.amount, 0, result, this.selectedClient.customerid, this.companyId, 'Recibo');
        if (payment.interestapplied > 0) {
          const pagoInteres = await this.supabase.createTransactionByCompany(String(payment.transactionId), payment.interestapplied, 0, result, this.selectedClient.customerid, this.companyId, 'Intereses');
        }
        
        if (payment.doctype === 'Apartado' && this.supabase.isSettled(payment.pendingamount, payment.amount)) {
          apartadosToRelease.push(payment);
        }
      }

      // En caja solo queda el efectivo neto (lo recibido menos el vuelto)
      if (netCashAmount > 0) {
        const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Efectivo', netCashAmount, this.companyId, '');
      }

      if (this.cardPaymentAmount > 0) {
        const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Tarjeta', this.cardPaymentAmount, this.companyId, this.referenceTarjeta);
      }

      if (this.sinpePaymentAmount > 0) {
        const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'SINPE', this.sinpePaymentAmount, this.companyId, '');
      }

      if (this.transferPaymentAmount > 0) {
        const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Transferencia', this.transferPaymentAmount, this.companyId, '');
      }

      // La salida de inventario va al final: así, si falla, el recibo y los métodos de pago
      // ya quedaron completos y el cierre de caja no se descuadra.
      const stockErrors: string[] = [];
      for (const apartado of apartadosToRelease) {
        try {
          let lines = apartado.lines;
          if (typeof lines === 'string') {
            lines = JSON.parse(lines);
          }
          await this.supabase.releaseApartadoStock(lines, environment.ALMACEN, environment.UBICACION, environment.APARTADO, this.companyId);
        } catch (stockError) {
          console.error('Error en la salida de inventario del apartado:', stockError);
          stockErrors.push(String(apartado.documentid));
        }
      }

      // El recibo muestra lo realmente aplicado, más el efectivo recibido y el vuelto
      this.cashReceived = cashReceived;
      this.changeGiven = change;
      this.paymentAmount = netPaymentAmount;
      this.cashPaymentAmount = netCashAmount;

      this.generatePaymentReport();
      // this.closePaymentModal();

      if (stockErrors.length > 0) {
        alert('El pago se registró (' + formattedId + ') pero NO se pudo dar salida al inventario de los apartados: ' + stockErrors.join(', ') + '. Avise al administrador para ajustarlo manualmente.');
      }
      alert('Pago aplicado con éxito');
    } catch (error) {
      // Manejo de errores
      console.error('Error al procesar el pago:', error);
      alert('Error al procesar el pago. Por favor, inténtalo de nuevo.');
    } finally {
      // Asegúrate de que processingPayment vuelva a false incluso si hay errores
      this.processingPayment = false;
    }
    
  }

  getTotalPendingAmount(): number {
    if (!this.clientTransactions) {
      return 0;
    }
    return this.clientTransactions.reduce((total, transaction) => {
      return total + ((transaction.pendingamount + transaction.interestamount) || 0);
    }, 0);
  }
  
  getSelectedAmount(): number {
    if (!this.clientTransactions) {
      return 0;
    }
    return this.clientTransactions.reduce((total, transaction) => {
      if (transaction.selected) {
        return total + (transaction.pendingamount || 0);
      }
      return total;
    }, 0);
  }

  updateTotalPayment(): void {
    this.paymentAmount = (this.cashPaymentAmount || 0) + (this.cardPaymentAmount || 0) + (this.sinpePaymentAmount || 0) + (this.transferPaymentAmount || 0);
    this.updatePaymentDistribution();
  }
  
  generatePaymentReport() {
    // Generar un número de recibo único
    // this.paymentNumber = 'PAG-' + new Date().getTime().toString().slice(-6);
    
    // Mostrar el modal del reporte
    this.showPaymentReportModal = true;

    // Guardar el HTML del recibo apenas se crea el pago (no depende de que el usuario
    // presione "Imprimir"). Se espera a que Angular pinte el modal para tomar su contenido.
    setTimeout(() => this.savePaymentReceiptHTML(), 0);
  }

  private async savePaymentReceiptHTML() {
    const html = this.buildPaymentReceiptHTML();
    if (!html) {
      console.error('No se pudo armar el HTML del recibo para guardarlo:', this.paymentNumber);
      return;
    }
    await this.saveHTMLToDatabase(html);
  }
  
  // Método para cerrar el modal de reporte
  closePaymentReportModal() {
    this.showPaymentReportModal = false;
    this.closePaymentModal();
  }
  
  // Arma el HTML completo del recibo tal como se imprime (estilos + contenido del modal).
  // Es el mismo HTML que se guarda en la base de datos para las reimpresiones.
  private buildPaymentReceiptHTML(): string | null {
    const printElement = document.getElementById('paymentReportForPrinting');
    if (!printElement) {
      console.error('Payment report element not found');
      return null;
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
    
    return `
      <html>
        <head>
          <title>Recibo de Pago ${this.paymentNumber}</title>
          ${printStyles}
        </head>
        <body>
          <div class="receipt">
            ${printElement.innerHTML || ''}
          </div>
        </body>
      </html>
    `;
  }

  async printPaymentReport() {
    // Crear iframe en lugar de ventana emergente para mejor control
    const iframe = this.printFrame?.nativeElement;
    if (!iframe) {
      console.error('Print frame not found');
      return;
    }

    const completeHTML = this.buildPaymentReceiptHTML();
    if (!completeHTML) {
      return;
    }

    const iframeDocument = iframe.contentDocument || iframe.contentWindow.document;

    // Set up the iframe document
    iframeDocument.open();
    iframeDocument.write(completeHTML);
    iframeDocument.close();

    // Wait for content to load before printing
    setTimeout(() => {
      iframe.contentWindow.focus();
      
      // Función para manejar el evento afterprint
      const handleAfterPrint = () => {
        // Remover el listener para evitar bucles infinitos
        iframe.contentWindow.removeEventListener('afterprint', handleAfterPrint);
        
        // Ejecutar la segunda impresión después de un breve delay
        setTimeout(() => {
          iframe.contentWindow.print();
        }, 300);
      };
      
      // Agregar listener para detectar cuando termine la primera impresión
      iframe.contentWindow.addEventListener('afterprint', handleAfterPrint);
      
      // Primera impresión
      iframe.contentWindow.print();
      
    }, 250);
  }
  
  // Método para generar código de barras para el recibo de pago
  generatePaymentBarcode() {
    const barcodeElement = document.getElementById('paymentBarcode');
    if (barcodeElement && this.paymentNumber) {
      JsBarcode(barcodeElement, this.paymentNumber, {
        format: "CODE128",
        width: 1.5,
        height: 40,
        displayValue: true,
        fontSize: 10,
        margin: 0
      });
    }
  }
  
  // Métodos para calcular los totales
  getTotalOriginalAmount() {
    return this.selectedDocuments.reduce((total, doc) => total + doc.pendingamount, 0);
  }
  
  getTotalAppliedAmount() {
    return this.selectedDocuments.reduce((total, doc) => total + doc.amount, 0);
  }

  // Método para abrir el modal de transacciones
  async openTransactionsModal(client: any) {
    this.selectedClient = client;
    await this.loadAlltransactions(this.selectedClient.customerid);
    this.showTransactionsModal = true;
    
    // Establecer fechas por defecto (último mes)
    const today = new Date();
    const lastMonth = new Date();
    lastMonth.setMonth(lastMonth.getMonth() - 1);
    
    this.transactionDateTo = this.formatDateForInput(today);
    this.transactionDateFrom = this.formatDateForInput(lastMonth);

  }

  // Método para cerrar el modal de transacciones
  closeTransactionsModal() {
    this.documentNum = '';
    this.showTransactionsModal = false;
    this.clientTransactions = [];
    this.filteredTransactions = [];
    this.currentTransactionPage = 1;
  }


  // Método para filtrar las transacciones
  filterTransactions() {
    debugger;
    let filtered = [...this.allTransactions];
    const docType = this.transactionFilterType === 'contado' ? 'Factura Contado' : this.transactionFilterType === 'credito'? 'Factura Crédito' : this.transactionFilterType === 'apartado'? 'Apartado' : this.transactionFilterType === 'pago' ? 'Recibo' : '';
    if (this.transactionFilterType !== 'all') {
      filtered = filtered.filter(t => t.doctype === docType);
    }

    if (this.documentNum !== '') {
      filtered = filtered.filter(t => 
        (t.documentnum || '').toLowerCase().includes(this.documentNum.toLowerCase())
      );
    }
    
    this.filteredTransactions = filtered;
    this.currentTransactionPage = 1;
  }

  // Método para verificar si se puede imprimir una copia de factura
  canPrintInvoiceCopy(transaction: any): boolean {
    return ['Recibo'].includes(transaction.doctype);
  }

  // Método para imprimir una copia de factura
  printInvoiceCopy(transaction: any) {
    if (!transaction.htmltoprint || !String(transaction.htmltoprint).trim()) {
      alert('Este recibo no tiene una copia guardada para reimprimir.');
      return;
    }
    this.executePrintFromCompleteHTML(transaction.htmltoprint);
  }

  // Métodos para la paginación
  prevTransactionPage() {
    if (this.currentTransactionPage > 1) {
      this.currentTransactionPage--;
    }
  }

  nextTransactionPage() {
    if (this.currentTransactionPage * this.transactionsPerPage < this.filteredTransactions.length) {
      this.currentTransactionPage++;
    }
  }

  // Método para formatear una fecha para input type="date"
  formatDateForInput(date: Date): string {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Método para obtener la etiqueta del tipo de documento
  getDocumentTypeLabel(type: string): string {
    const labels: {[key: string]: string} = {
      'factura-contado': 'Factura Contado',
      'factura-credito': 'Factura Crédito',
      'apartado': 'Apartado',
      'pago': 'Pago'
    };
    return labels[type] || type;
  }

  // Método para obtener transacciones de ejemplo (para desarrollo)
  getMockTransactions(clientId: string): any[] {
    // Generar algunas transacciones de ejemplo
    const types = ['factura-contado', 'factura-credito', 'apartado', 'pago'];
    const transactions = [];
    
    // Generar 20 transacciones aleatorias
    for (let i = 1; i <= 20; i++) {
      const type = types[Math.floor(Math.random() * types.length)];
      const originalAmount = Math.floor(Math.random() * 500000) + 10000;
      const pendingAmount = type === 'pago' ? 0 : Math.floor(Math.random() * originalAmount);
      
      // Fecha aleatoria en los últimos 3 meses
      const date = new Date();
      date.setDate(date.getDate() - Math.floor(Math.random() * 90));
      
      transactions.push({
        documentid: `DOC-${i.toString().padStart(4, '0')}`,
        documenttype: type,
        creationdate: date.toISOString(),
        originalamount: originalAmount,
        pendingamount: pendingAmount,
        clientid: clientId
      });
    }
    
    // Ordenar por fecha, más reciente primero
    return transactions.sort((a, b) => new Date(b.creationdate).getTime() - new Date(a.creationdate).getTime());
  }

  hasItemDetails(transaction: any): boolean {
    return transaction.itemdetails && 
           Array.isArray(transaction.itemdetails) && 
           transaction.itemdetails.length > 0;
  }
  
  // Método para ver los detalles de una transacción
  viewTransactionDetails(transaction: any) {
    debugger;
    this.selectedTransaction = transaction;
    
    // Parsear los detalles de items si es necesario
    if (typeof transaction.itemdetails === 'string') {
      try {
        this.selectedTransactionItems = JSON.parse(transaction.itemdetails);
      } catch (e) {
        console.error('Error al parsear los detalles de items:', e);
        this.selectedTransactionItems = [];
      }
    } else {
      this.selectedTransactionItems = transaction.itemdetails || [];
    }
    
    this.showTransactionDetailsModal = true;
  }
  
  // Método para cerrar el modal de detalles de transacción
  async closeTransactionDetailsModal() {
    this.showTransactionDetailsModal = false;
    this.selectedTransaction = null;
    this.selectedTransactionItems = [];
    await this.loadAlltransactions(this.selectedClient.customerid);
  }
  
  // Método para calcular el total de un item
  calculateItemTotal(item: any): number {
    const price = item.price || 0;
    const quantity = item.quantity || 0;
    const discount = item.discount || 0;
    
    return price * quantity * (1 - discount / 100);
  }
  
  // Método para calcular el subtotal
  calculateSubtotal(): number {
    return this.selectedTransactionItems.reduce((total, item) => {
      return total + (item.price * item.quantity);
    }, 0);
  }
  
  // Método para calcular el descuento
  calculateDiscount(): number {
    const subtotal = this.calculateSubtotal();
    const discountPercentage = this.selectedTransaction?.discount || 0;
    
    return subtotal * (discountPercentage / 100);
  }
  
  // Método para calcular el impuesto
  calculateTax(): number {
    const subtotal = this.calculateSubtotal();
    const discount = this.calculateDiscount();
    
    return (subtotal - discount) * 0.13; // 13% de IVA
  }

  printTransactionReport() {
    this.showTransactionReportModal = true;
    // Esperar a que el DOM se actualice
    setTimeout(() => {
      this.generateTransactionBarcode();
    }, 100);
  }
  
  // Método para cerrar el modal de reimpresión
  closeTransactionReportModal() {
    this.showTransactionReportModal = false;
  }
  
  // Método para generar el código de barras del documento
  generateTransactionBarcode() {
    const barcodeElement = document.getElementById('transactionBarcode');
    if (barcodeElement && this.selectedTransaction?.documentnum) {
      // Usar la misma biblioteca de códigos de barras que se usa en el resto de la aplicación
      import('jsbarcode').then(JsBarcode => {
        JsBarcode.default(barcodeElement, this.selectedTransaction.documentnum, {
          format: "CODE128",
          width: 1.5,
          height: 40,
          displayValue: true,
          fontSize: 10,
          margin: 5
        });
      });
    }
  }
  
  // Método para imprimir el contenido del reporte
  printTransactionReportContent() {
    const printElement = document.getElementById('transactionReportForPrinting');
    if (!printElement) {
      console.error('Transaction report element not found');
      return;
    }
    
    const iframe = this.printFrame.nativeElement;
    const iframeDocument = iframe.contentDocument || iframe.contentWindow.document;
    
    // Agregar estilos de impresión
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
          padding: 3mm;
          width: 74mm;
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
        .border-t, .border-b {
          border-top: 1px dashed #000;
          border-bottom: 1px dashed #000;
          margin: 2mm 0;
        }
        /* Estilos para el detalle de productos */
        .detail-header {
          display: grid;
          grid-template-columns: 30mm 10mm 15mm 15mm;
          border-bottom: 1px dashed #000;
          padding: 1mm 0;
          font-weight: 700;
          margin-bottom: 2mm;
        }
        .detail-row {
          display: grid;
          grid-template-columns: 30mm 10mm 15mm 15mm;
          padding: 1mm 0;
          border-bottom: 1px dotted #000;
        }
        /* Estilos para los totales */
        .totals-section {
          margin-top: 3mm;
          border-top: 1px dashed #000;
          padding-top: 2mm;
        }
        .total-row {
          display: flex;
          justify-content: flex-start;
          padding: 1mm 0;
        }
        .total-label {
          font-weight: 700;
          width: 25mm;
        }
        .total-amount {
          width: 25mm;
          text-align: right;
        }
        /* Estilos para el pie de página */
        .footer {
          text-align: center;
          margin-top: 5mm;
          font-size: 13px;
          font-weight: 700;
        }
      </style>
    `;
    
    // Configurar el documento del iframe
    iframeDocument.open();
    iframeDocument.write(`
      <html>
        <head>
          <title>Documento #${this.selectedTransaction?.documentid}</title>
          ${printStyles}
        </head>
        <body>
          <div class="receipt">
            ${printElement?.innerHTML || ''}
          </div>
        </body>
      </html>
    `);
    iframeDocument.close();
    
    // Esperar a que el contenido se cargue antes de imprimir
    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    }, 250);
  }

  async saveHTMLToDatabase(htmlContent: string) {
    try {
      await this.supabase.saveHTMLReportForPaymentByCompany(htmlContent, this.paymentNumber, this.companyId);
    } catch (error) {
      console.error('Error in saveHTMLToDatabase:', error);
      alert('El recibo ' + this.paymentNumber + ' se registró, pero no se pudo guardar su copia para reimpresión.');
    }
  }

  executePrintFromCompleteHTML(completeHTML: string) {
    const iframe = this.printFrame?.nativeElement;
    if (!iframe) {
      console.error('Print frame not found');
      return;
    }
    
    const iframeDocument = iframe.contentDocument || iframe.contentWindow.document;
    
    // Simplemente escribir el HTML completo guardado
    iframeDocument.open();
    iframeDocument.write(completeHTML);
    iframeDocument.close();
    
    // Misma lógica de impresión
    setTimeout(() => {
      iframe.contentWindow.focus();

      
      iframe.contentWindow.print();
    }, 250);
  }

  async anularInteresesFactura(transaction: any) {
    if (!transaction) return;
    
    // Confirmar la acción
    if (!confirm(`¿Está seguro de que desea anular los intereses de la factura #${transaction.invoiceconsecutive}?`)) {
      return;
    }
    
    // Actualizar en la base de datos
    const update = await this.supabase.updateInterestByCompany(transaction.custtransid, 0, this.companyId);
    
    // Actualizar en el objeto local
    transaction.interestamount = 0;
    transaction.interesesAplicados = false;
    transaction.interesAPagar = 0;
    
    // Actualizar el total del pago
    this.updateRemainingAmount();
    
    alert('Intereses anulados correctamente');
  }

  showCancellationModal(): void {
    this.showCancellationModalFlag = true;
    this.cancellationReason = '';
  }

  closeCancellationModal(): void {
    this.showCancellationModalFlag = false;
    this.cancellationReason = '';
  }

  async confirmCancellation() {
    debugger;
  if (this.cancellationReason && this.cancellationReason.trim().length > 0) {
    const reponse = await this.supabase.cancelInvoiceByCompany(this.selectedTransaction.custtransid, this.companyId, this.selectedTransaction.documentid, this.cancellationReason);

    if (reponse === 'Apartado cancelado de manera exitosa') {
      for (const line of this.selectedTransaction.itemdetails) {
        const result = await this.supabase.createItemMovementWithOrigin(line.itemid, environment.ALMACEN, environment.UBICACION, environment.APARTADO, environment.ALMACEN, environment.UBICACION, environment.ESTANTE, line.quantity, this.companyId);
      }
      alert(reponse);
      this.closeCancellationModal();
    }
  }
}
}
