import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import JsBarcode from 'jsbarcode';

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
  currentDate = new Date();

  showPaymentReportModal = false;
  paymentNumber: string = '';
  companyName: string = 'AMMASTH POS';
  cedula: string = '123456789';
  telefono: string = '8888-8888';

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
    this.updateClient(this.editingClient);
    this.closeEditModal();
  }
  async updateClient(client: any) {
    const result = await this.supabase.updateCustomerPOS(this.editingClient.customerid, this.editingClient.customername, this.editingClient.customertypeid, this.editingClient.phone, this.editingClient.email, this.editingClient.creditlimit, this.editingClient.creditlimitdays, this.editingClient.address, this.editingClient.cedula, this.companyId);
    alert(result);
  }

  openPaymentModal(cliente: any) {
    this.selectedClient = cliente;
    this.showPaymentModal = true;
    this.paymentAmount = 0;
    this.remainingAmount = 0;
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
    this.clientTransactions = [];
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
  updateRemainingAmount() {
    const totalApplied = this.clientTransactions
      .filter(t => t.selected)
      .reduce((sum, t) => sum + (t.applyAmount || 0), 0);
    
    this.remainingAmount = this.paymentAmount - totalApplied;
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
    const paymentsToApply = this.clientTransactions
      .filter(t => t.selected && t.applyAmount > 0)
      .map(t => ({
        transactionId: t.invoiceid,
        documentid: t.invoiceconsecutive,
        totalamount : t.totalamount,
        pendingamount: t.pendingamount,
        amount: t.applyAmount
      }));

    this.selectedDocuments = paymentsToApply;

    // Aquí deberías hacer la llamada a tu servicio para guardar los pagos
    console.log('Pagos a aplicar:', paymentsToApply);

    const consecutive = await this.supabase.getSequenceByCompany('Recibo', this.companyId);
    const formattedId = String(consecutive).padStart(10, '0');

    const result = await this.supabase.createPaymentByCompany(this.paymentAmount, formattedId, this.selectedClient.customerid, this.companyId)
    
    for (const payment of paymentsToApply) {
      const resultLine = await this.supabase.createTransactionByCompany(String(payment.transactionId), payment.amount, 0, result, this.selectedClient.customerid, this.companyId, 'Recibo');
    }

    if (this.cashPaymentAmount > 0) {
      const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Efectivo', this.cashPaymentAmount, this.companyId);
    }

    if (this.cardPaymentAmount > 0) {
      const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Tarjeta', this.cardPaymentAmount, this.companyId);
    }

    if (this.sinpePaymentAmount > 0) {
      const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'SINPE', this.cashPaymentAmount, this.companyId);
    }

    if (this.transferPaymentAmount > 0) {
      const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Transferencia', this.cardPaymentAmount, this.companyId);
    }

    const updateSequence = await this.supabase.updateSequenceByCompany('Recibo', this.companyId);
    this.generatePaymentReport();
    this.closePaymentModal();

    alert('Pago aplicado con éxito');
  }

  getTotalPendingAmount(): number {
    if (!this.clientTransactions) {
      return 0;
    }
    return this.clientTransactions.reduce((total, transaction) => {
      return total + (transaction.pendingamount || 0);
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
    this.paymentNumber = 'PAG-' + new Date().getTime().toString().slice(-6);
    
    // Mostrar el modal del reporte
    this.showPaymentReportModal = true;
    
    // Generar código de barras si es necesario
    setTimeout(() => {
      this.generatePaymentBarcode();
    }, 100);
  }
  
  // Método para cerrar el modal de reporte
  closePaymentReportModal() {
    this.showPaymentReportModal = false;
  }
  
  // Método para imprimir el reporte
  printPaymentReport() {
    const printElement = document.getElementById('paymentReportForPrinting');
    if (!printElement) {
      console.error('Payment report element not found');
      return;
    }
    const printContents = printElement.innerHTML;
    const originalContents = document.body.innerHTML;
    
    document.body.innerHTML = `
      <html>
        <head>
          <title>Recibo de Pago</title>
          <style>
            body {
              font-family: 'Courier New', monospace;
              font-size: 12px;
              line-height: 1.3;
              color: #000;
              background: #fff;
              width: 80mm;
              margin: 0 auto;
              padding: 5mm;
            }
            @media print {
              body {
                width: 80mm;
              }
            }
          </style>
        </head>
        <body>
          ${printContents}
        </body>
      </html>
    `;
    
    window.print();
    
    document.body.innerHTML = originalContents;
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
    return this.selectedDocuments.reduce((total, doc) => total + doc.totalamount, 0);
  }
  
  getTotalAppliedAmount() {
    return this.selectedDocuments.reduce((total, doc) => total + doc.amount, 0);
  }
}
