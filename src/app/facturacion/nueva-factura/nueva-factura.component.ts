import { Component, ElementRef, ViewChild, ChangeDetectorRef } from '@angular/core';
import { CommonModule, formatDate } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-nueva-factura',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './nueva-factura.component.html'
})
export class NuevaFacturaComponent {
  @ViewChild('barcodeField')
  barcodeField!: ElementRef;

  @ViewChild('invoiceBarcodeElement')
  invoiceBarcodeElement!: ElementRef;

  showInvoiceReceiptModal: boolean = false;
  @ViewChild('printFrame')
  printFrame!: ElementRef;

  // Date and Invoice Number
  currentDate: Date = new Date();
  dueDateGlobal: string = '';
  invoiceNumber: string = 'FAC-' + Math.floor(Math.random() * 10000).toString().padStart(4, '0');

  // Client
  selectedClient: any = null;
  showClientModal: boolean = false;
  clientSearchTerm: string = '';
  clients: any[] = [];
  filteredClients: any[] = [];
  autorizado: boolean = true;

  // Products
  itemList: any[] = [];
  items: any[] = [];
  barcodeInput: string = '';
  newProduct: any = {
    code: '',
    name: '',
    price: null,
    stock: null,
    quantity: null,
    discount: 0
  };

  showProductNotFoundModal: boolean = false;
  notFoundBarcode: string = '';
  subtotalWithoutTax: number = 0;
  totalTax: number = 0;

  // Totals
  subtotal: number = 0;
  discount: number = 0;
  tax: number = 0;
  total: number = 0;
  esDevolucion: boolean = false;
  numeroFacturaDevolucion: string = '';

  // Payment
  showPaymentModal: boolean = false;
  paymentMethod: string = '';
  cashAmount: number = 0;
  cashChange: number = 0;
  referenceNumber: string = '';
  companyId: number = 0;
  isApartado: boolean = false;

  showProductModal: boolean = false;
  productSearchTerm: string = '';
  products: any[] = [];
  filteredProducts: any[] = [];
  payAsContado: boolean = false;

  companyName: string = '';
  cedula: string = '';
  telefono: string = '';
  leyenda: string = '';
  isLoading: boolean = false;
  isProcessingPayment: boolean = false;

  saldoAFavor: number = 0;
  usarSaldoAFavor: boolean = false;
  saldoAplicado: number = 0;
  totalConSaldo: number = 0;
  transSaldoAFavorList: any[] = [];

  mensajeAutorizacion: string = '';
  claveAutorizacion: string = '';
  diasApartado: number = 0;

  showCreateClientModal: boolean = false;
  newClient = {
    cedula: '',
    nombre: '',
    direccion: '',
    telefono: '',
    tipoCliente: 0,
    limiteCredito: 0,
    limiteCreditoDias: 0
  };
  tiposClientes: any[] = [];

  showDevolucionModal: boolean = false;
  itemsParaDevolucion: any[] = [];
  procesandoDevolucion: boolean = false;

  metodoPagoEfectivo: boolean = false;
  metodoPagoSinpe: boolean = false;
  metodoPagoTarjeta: boolean = false;
  metodoPagoTransferencia: boolean = false;

  // Montos por método de pago
  montoEfectivo: number = 0;
  montoSinpe: number = 0;
  montoTarjeta: number = 0;
  montoTransferencia: number = 0;

  // Referencias por método de pago
  referenceSinpe: string = '';
  referenceTarjeta: string = '';
  referenceTransferencia: string = '';

  bankNameList: any[] = [];
  bankName: string = '';
  nombreFactura: string = '';
  calculaiva: boolean = false;

  constructor(private supabase: SupabaseService, private storage: StorageService, private router: Router, private cdr: ChangeDetectorRef) { }

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    const result = await this.supabase.getCompanyInfo(this.companyId);
    this.companyName = this.storage.getItem('companyName');
    this.cedula = this.storage.getItem('cedula');
    this.telefono = this.storage.getItem('telefono');
    this.leyenda = this.storage.getItem('leyendaFactura');
    this.diasApartado = this.storage.getItem('diasApartado');
    this.nombreFactura = this.storage.getItem('nombreFactura');
    this.calculaiva = this.storage.getItem('calculaiva') === 'true';
    await this.loadClients();
    await this.loadArticulos();
    await this.loadTipoClientes();
    await this.loadBanks();
    this.calculateTotals();
  }

  async loadSaldoAFavor() {
    this.transSaldoAFavorList = await this.supabase.getTransactionsToUseByCompany(this.selectedClient.customerid, this.companyId);
    this.saldoAFavor = this.transSaldoAFavorList.reduce((total, trans) => total + trans.pendingamount, 0);
  }
  // Client Methods
  async loadClients() {
    this.clients = await this.supabase.loadCustomerWithCredit(this.companyId);
    this.filteredClients = this.clients;
  }

  async loadBanks() {
    this.bankNameList = await this.supabase.getBanksByCompany(this.companyId);
    this.referenceTarjeta = this.bankNameList[0]?.bankname || '';
  }

  async loadArticulos() {
    this.itemList = await this.supabase.getItemsWithPriceAndInventoryByCompany(3, this.companyId);
  }

  async loadTipoClientes() {
    this.tiposClientes = await this.supabase.loadCustomerType(this.companyId);
  }

  openClientModal(): void {
    this.showClientModal = true;
    this.clientSearchTerm = '';
    this.filteredClients = [...this.clients];
  }

  closeClientModal(): void {
    this.showClientModal = false;
  }

  searchClients(): void {
    if (this.clientSearchTerm) {
      this.filteredClients = this.clients.filter(client =>
        client.customername.toLowerCase().includes(this.clientSearchTerm.toLowerCase()) ||
        client.cedula.includes(this.clientSearchTerm)
      );
    } else {
      this.filteredClients = [...this.clients];
    }
  }

  selectClient(client: any): void {
    this.selectedClient = client;
    this.autorizado = this.selectedClient.montovencido === 0;
    this.closeClientModal();
  }

  // Product Methods
  openProductModal() {
    this.showProductModal = true;
    this.productSearchTerm = '';
    this.filteredProducts = [...this.itemList];
  }

  closeProductModal() {
    this.showProductModal = false;
  }

  getPayableAmount(): number {
    return this.isApartado ? this.total * 0.33 : this.usarSaldoAFavor ? this.totalConSaldo : this.total;
  }

  updatePaymentMethod(): void {
    if (this.payAsContado) {
      this.autorizado = true;
      // Si se marca pagar de contado, resetear el método de pago a efectivo
      this.paymentMethod = 'efectivo';
      // Inicializar el monto en efectivo si no existe
      if (!this.cashAmount) {
        this.cashAmount = this.total;
      }
    } else {
      // Si se desmarca, limpiar los valores relacionados con el pago
      this.paymentMethod = '';
      this.cashAmount = 0;
      this.cashChange = 0;
      this.isApartado = false;
      this.autorizado = this.selectedClient.montovencido === 0;;
    }
  }

  addProductByBarcode() {
    if (!this.barcodeInput) return;
    
    const foundProduct = this.itemList.find(item => item.itemid === this.barcodeInput);

    if (!foundProduct) {
      this.showProductNotFoundModal = true;
      this.notFoundBarcode = this.barcodeInput;
      this.barcodeInput = '';
      return;
    }
    this.items.push({
      itemid: foundProduct.itemid,
      itemname: foundProduct.itemname,
      price: foundProduct.price,
      stock: foundProduct.stock,
      quantity: 1,
      discount: 0
    });
    this.barcodeInput = '';
    this.calculateTotals();
    
    // Focus back on the barcode field
    setTimeout(() => {
      this.barcodeField.nativeElement.focus();
    }, 0);
  }

  searchProductByCode(): void {
    if (!this.newProduct.code) return;
    
    // In a real app, you would search for the product by code
    // For now, we'll simulate finding a product
    this.newProduct = {
      ...this.newProduct,
      name: 'Producto ' + this.newProduct.code,
      price: Math.floor(Math.random() * 100) + 10,
      stock: Math.floor(Math.random() * 50) + 1,
      quantity: 1
    };
  }

  addNewProduct(): void {
    if (!this.newProduct.code || !this.newProduct.name || !this.newProduct.quantity) return;
    
    const productToAdd = {
      id: Math.floor(Math.random() * 1000),
      code: this.newProduct.code,
      name: this.newProduct.name,
      price: this.newProduct.price,
      stock: this.newProduct.stock,
      quantity: this.newProduct.quantity,
      discount: 0, // Add default discount
    };
    
    this.items.push(productToAdd);
    this.newProduct = {
      code: '',
      name: '',
      price: null,
      stock: null,
      quantity: null,
      discount: 0 // Add default discount
    };
    this.calculateTotals();
  }

  focusNextRow(index: number): void {
    if (index === this.items.length - 1) {
      // If it's the last item, add a new empty row
      this.addNewProduct();
    }
  }

  quantityChanged(item: any): void {
    if (item.quantity < 1) {
      item.quantity = 1;
    } else if (item.quantity > item.stock) {
      item.quantity = item.stock;
    }
    this.calculateTotals();
  }

  increaseQuantity(item: any): void {
    if (item.quantity < item.stock) {
      item.quantity++;
      this.calculateTotals();
    }
  }

  decreaseQuantity(item: any): void {
    if (item.quantity > 1) {
      item.quantity--;
      this.calculateTotals();
    }
  }

  removeItem(item: any): void {
    this.items = this.items.filter(i => i.itemid !== item.itemid);
    this.calculateTotals();
  }

  // Calculation Methods
  calculateTotals() {
    debugger;
  // Calculate subtotal without tax
  this.subtotalWithoutTax = this.items.reduce((sum, item) => {
    let priceWithoutTax;
    if (this.calculaiva)
      priceWithoutTax = this.getItemPriceWithoutTax(item);
    else
      priceWithoutTax = item.price;
    const discount = item.discount || 0;
    const discountedPrice = priceWithoutTax * (1 - discount/100);
    return sum + (item.quantity * discountedPrice);
  }, 0);
  
  // Apply global discount if any
  const afterGlobalDiscount = this.subtotalWithoutTax * (1 - this.discount / 100);
  this.subtotal = afterGlobalDiscount;
  this.totalTax = afterGlobalDiscount * 0.13;

  if (this.calculaiva) {
    this.total = afterGlobalDiscount + this.totalTax;
  } else {
    this.total = afterGlobalDiscount;
  }
  this.total = Math.round(this.total * 100) / 100;

  if (this.isApartado) {
    this.total = this.total * 0.33;
  }

  if (this.paymentMethod === 'efectivo' && this.cashAmount) {
    this.calculateChange();
  }
  }

  // Payment Methods
  async openPaymentModal() {
    if (!this.selectedClient || this.items.length === 0) return;
    this.metodoPagoEfectivo = false;
    this.metodoPagoSinpe = false;
    this.metodoPagoTarjeta = false;
    this.metodoPagoTransferencia = false;
    this.montoEfectivo = 0;
    this.montoSinpe = 0;
    this.montoTarjeta = 0;
    this.montoTransferencia = 0;
    this.referenceSinpe = '';
    this.referenceTarjeta = '';
    this.referenceTransferencia = '';
    await this.loadSaldoAFavor();
    this.showPaymentModal = true;
    this.paymentMethod = '';
    this.cashAmount = 0;
    this.cashChange = 0;
    this.referenceNumber = '';
    this.usarSaldoAFavor = false;
  }

 async crearDovolucion() {
    try {
      this.procesandoDevolucion = true;
      for (const item of this.items) {
        const result = await this.supabase.createReturnOrdenByCompany(item.itemid, this.numeroFacturaDevolucion, item.quantity, this.companyId);
        if (result === 'Se ha hecho la devolución del artículo') {
          const resultMov = await this.supabase.createItemMovement(item.itemid, environment.ALMACEN, environment.UBICACION, environment.ESTANTE, item.quantity, this.companyId);
          alert('Se ha realizado la devolución del articulo');
        } else {
          alert(result);
        } 
      }

      this.resetForm();

    } catch (error) {
      console.error('Error al crear la devolución:', error);
    } finally {
      this.procesandoDevolucion = false;
    }
 }

  closePaymentModal() {
    this.showPaymentModal = false;
    this.usarSaldoAFavor = false;
    this.transSaldoAFavorList = [];
    this.saldoAFavor = 0;
    this.saldoAplicado = 0;

    this.montoEfectivo = 0;
    this.montoSinpe = 0;
    this.montoTarjeta = 0;
    this.montoTransferencia = 0;
    this.referenceSinpe = '';
    this.referenceTarjeta = '';
    this.referenceTransferencia = '';

    this.metodoPagoEfectivo = false;
    this.metodoPagoSinpe = false;
    this.metodoPagoTarjeta = false;
    this.metodoPagoTransferencia = false;

    this.payAsContado = false;
  }

  onPaymentMethodChange(method: string): void {
    // Resetear el monto correspondiente si se desmarca la opción
    if (method === 'efectivo' && !this.metodoPagoEfectivo) {
      this.montoEfectivo = 0;
    } else if (method === 'sinpe' && !this.metodoPagoSinpe) {
      this.montoSinpe = 0;
      this.referenceSinpe = '';
    } else if (method === 'tarjeta' && !this.metodoPagoTarjeta) {
      this.montoTarjeta = 0;
    } else if (method === 'transferencia' && !this.metodoPagoTransferencia) {
      this.montoTransferencia = 0;
      this.referenceTransferencia = '';
    }
    
    // Si se marca una opción y el monto es 0, sugerir un valor
    const montoRestante = this.getPayableAmount() - this.cashAmount;
    if (method === 'efectivo' && this.metodoPagoEfectivo && this.montoEfectivo === 0 && montoRestante > 0) {
      this.montoEfectivo = montoRestante;
    } else if (method === 'sinpe' && this.metodoPagoSinpe && this.montoSinpe === 0 && montoRestante > 0) {
      this.montoSinpe = montoRestante;
    } else if (method === 'tarjeta' && this.metodoPagoTarjeta && this.montoTarjeta === 0 && montoRestante > 0) {
      this.montoTarjeta = montoRestante;
    } else if (method === 'transferencia' && this.metodoPagoTransferencia && this.montoTransferencia === 0 && montoRestante > 0) {
      this.montoTransferencia = montoRestante;
    }
    
    // Actualizar el paymentMethod para mantener compatibilidad con la lógica existente
    if (this.metodoPagoEfectivo) {
      this.paymentMethod = 'efectivo';
    } else if (this.metodoPagoSinpe) {
      this.paymentMethod = 'sinpe';
    } else if (this.metodoPagoTarjeta) {
      this.paymentMethod = 'tarjeta';
    } else if (this.metodoPagoTransferencia) {
      this.paymentMethod = 'transferencia';
    } else {
      this.paymentMethod = '';
    }
    
    this.calcularTotalPagos();
  }

  calculateChange() {
    if (this.isApartado) {
      this.cashChange = 0;
    } else {
      if (this.totalConSaldo > 0) 
        this.cashChange = this.cashAmount - this.totalConSaldo;
      else
        this.cashChange = this.cashAmount - this.total;
    }
  }

// Update the isPaymentValid method
isPaymentValid(): boolean {
  if (!this.selectedClient) return false;
  if (!this.autorizado) return false;

  const hayMetodoPago = this.metodoPagoEfectivo || this.metodoPagoSinpe || this.metodoPagoTarjeta || this.metodoPagoTransferencia;

  if (!this.usarSaldoAFavor) {
    if (this.selectedClient && this.selectedClient.customertype.toLowerCase() === 'crédito' && !this.payAsContado) {
      return true;
    }
    
    // Verificar que el monto total cubra el pago requerido
    if (hayMetodoPago) {
      // Verificar que cada método de pago tenga su referencia si es necesario
      if (this.metodoPagoSinpe && !this.referenceSinpe) return false;
      if (this.metodoPagoTarjeta && !this.referenceTarjeta) return false;
      if (this.metodoPagoTransferencia && !this.referenceTransferencia) return false;
      
      if (this.isApartado) {
        // Para apartado, el pago debe ser al menos 33% del total
        return this.cashAmount >= (this.total * 0.33) || (this.cashAmount < (this.total * 0.33) && this.autorizado);
      } else {
        // Para pago regular, debe cubrir el monto completo
        return this.cashAmount >= this.total;
      }
    }
  } else {
    if (this.saldoAFavor > this.total) return false;
    if (this.cashAmount === 0 && this.totalConSaldo !== 0) return false;
    if (this.cashAmount < this.totalConSaldo && this.totalConSaldo !== 0) return false;
    
    return true;
  }
  return false;
}

calcularTotalPagos(): void {
  this.cashAmount = this.montoEfectivo + this.montoSinpe + this.montoTarjeta + this.montoTransferencia;
  this.calculateChange();
}

async completePayment() {

  if (!this.isPaymentValid()) return;

  try {
    this.isProcessingPayment = true;
    let pendingAmountForThis = 0;

    this.invoiceNumber = "";
    const invoice = await this.supabase.getSequenceByCompany("Factura", this.companyId);
    const formattedId = 'FAC-' + String(invoice).padStart(9, '0');
    this.invoiceNumber = formattedId;

    const invoiceType = this.isApartado ? 'Apartado' : 'Factura';
    const docType = this.usarSaldoAFavor? 'Factura Contado' : this.isApartado? 'Apartado': this.selectedClient.customertype.toLowerCase() !== 'crédito' || (this.selectedClient.customertype.toLowerCase() === 'crédito' && this.payAsContado)? 'Factura Contado' : this.selectedClient.customertype.toLowerCase() === 'crédito' && !this.payAsContado? 'Factura Crédito' : 'Sin Tipo Documento';

    pendingAmountForThis = this.total;
    if (this.usarSaldoAFavor) {
      pendingAmountForThis = this.totalConSaldo;
    }

    const daysToAdd = this.isApartado? this.diasApartado: this.selectedClient.customertype.toLowerCase() === 'crédito' && !this.payAsContado? this.selectedClient.creditlimitdays: 0;
    const dueDate = this.calculateDueDate(daysToAdd);
    this.dueDateGlobal = dueDate;
    const result = await this.supabase.createInvoiceByCompany(this.selectedClient.customerid, this.subtotal, this.discount, this.tax, pendingAmountForThis, invoiceType, pendingAmountForThis, formattedId, this.paymentMethod, this.companyId, docType, dueDate);
    if (result === null || result === undefined) {
      throw new Error('No se pudo crear la cabecera de la factura.');
    }

    for (const item of this.items) {
      const discountLocal = item.discount === null || item.discount === undefined ? 0 : item.discount;
      const lineAmount = item.price * (item.quantity  * (1 - (discountLocal/100)));
      const linea = await this.supabase.createInvoiceDetailByCompany(result, item.price, ((item.price * item.quantity) * 0.13), discountLocal, lineAmount,  item.quantity, item.itemid, this.companyId);
      if (linea !== 'Linea creada correctamente') {
        throw new Error(`Error al guardar el producto: ${item.itemname}`);
      }
      await this.createMovement(item.itemid, item.quantity, docType, formattedId);
    }

    const result2 = await this.supabase.updateSequenceByCompany("Factura", this.companyId);

    if (this.selectedClient.customertype.toLowerCase() !== 'crédito' || (this.selectedClient.customertype.toLowerCase() === 'crédito' && this.payAsContado) || this.isApartado) {
      await this.createPayment(result);
    }
    await this.showInvoiceReceipt();
    this.closePaymentModal();
  }
  catch (error) {
    console.error('Error al registrar la factura:', error);
    alert("Error al registrar la factura. Por favor, intente nuevamente.");
    
  } finally {
    this.isProcessingPayment = false;
  }
  
}

calculateDueDate(daysToAdd: number): string {
  // Obtener fecha actual
  const currentDate = new Date();
  const days = Number(daysToAdd);
  // Sumar los días
  currentDate.setDate(currentDate.getDate() + days);
  
  // Ajustar manualmente para zona horaria de Managua (GMT-6)
  const managauDate = new Date(currentDate.getTime() - (6 * 60 * 60 * 1000));
  
  return managauDate.toISOString();
}
calculateSpecificDueDate(daysToAdd: number): string {
  // Siempre devolver el 20 de diciembre del año actual
  const year = new Date().getFullYear();
  const fixedDate = new Date(`2025-12-20T00:00:00-06:00`);
  return fixedDate.toISOString();
}


async createMovement (itemid: string, quantity: number, docType: string, invoice: string) {
  let movResult;
  if (docType === 'Apartado') {
    movResult = await this.supabase.createItemMovementWithOrigin(itemid, environment.ALMACEN, environment.UBICACION, environment.ESTANTE, environment.ALMACEN, environment.UBICACION, environment.APARTADO, quantity, this.companyId, 'Apartado: ' + invoice);
  } else {
    movResult = await this.supabase.createItemMovementWithoutDestiny(itemid, environment.ALMACEN, environment.UBICACION, environment.ESTANTE, quantity, this.companyId, invoice);
  }
  if (movResult === null || movResult === undefined) {
    throw new Error('Error al registrar el movimiento de inventario.');
  }
}


async createPayment(invoiceid: number) {
  this.paymentMethod = '';
  let montoRecibo = 0;
  if (this.usarSaldoAFavor)
    montoRecibo = this.cashAmount > this.totalConSaldo ? this.totalConSaldo : this.cashAmount;
  else
    montoRecibo = this.cashAmount > this.total? this.total : this.cashAmount;

  const paymentSequence = await this.supabase.getSequenceByCompany("Recibo", this.companyId);
  const formattedId = 'RE-' + String(paymentSequence).padStart(9, '0');
  
  if (this.usarSaldoAFavor) {
    const result = await this.supabase.createPaymentByCompany(this.totalConSaldo, formattedId, this.selectedClient.customerid, this.companyId);
    if (result === null || result === undefined) {
      throw new Error('No se pudo crear el recibo de pago.');
    }

    if (montoRecibo > 0) {
      const resultLine = await this.supabase.createTransactionByCompany(String(invoiceid), montoRecibo, 0, result, this.selectedClient.customerid, this.companyId, 'Recibo');
      if (resultLine === null || resultLine === undefined) {
        throw new Error('No se pudo registrar la transacción de pago.');
      }
      const updateSequence = await this.supabase.updateSequenceByCompany('Recibo', this.companyId);
      if (this.montoEfectivo > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Efectivo', this.montoEfectivo, this.companyId, '');
        this.paymentMethod = 'Efectivo';
      }
      if (this.montoSinpe > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'SINPE', this.montoSinpe, this.companyId, '');
        if (this.paymentMethod === '')
          this.paymentMethod = 'SINPE';
        else
          this.paymentMethod += ', SINPE';
      }
      if (this.montoTarjeta > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Tarjeta', this.montoTarjeta, this.companyId, this.referenceTarjeta);
        if (this.paymentMethod === '')
          this.paymentMethod = 'Tarjeta';
        else
          this.paymentMethod += ', Tarjeta';
      }
      if (this.montoTransferencia > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Transferencia', this.montoTransferencia, this.companyId, '');
        if (this.paymentMethod === '')
          this.paymentMethod = 'Transferencia';
        else
          this.paymentMethod += ', Transferencia';
      }
    }

    const resultPayment = await this.supabase.createPaymentSplitByCompany(result, 'Vale de pago', this.saldoAplicado, this.companyId, '');
    for (const trans of this.transSaldoAFavorList) {
      const update = await this.supabase.updateNCByCompany(trans.custtransid, this.companyId)
    }
  } else {
    const result = await this.supabase.createPaymentByCompany(montoRecibo, formattedId, this.selectedClient.customerid, this.companyId);
    if (result === null || result === undefined) {
      throw new Error('No se pudo crear el recibo de pago.');
    }
    if (montoRecibo > 0) {
      const resultLine = await this.supabase.createTransactionByCompany(String(invoiceid), montoRecibo, 0, result, this.selectedClient.customerid, this.companyId, 'Recibo');
      if (resultLine === null || resultLine === undefined) {
        throw new Error('No se pudo registrar la transacción de pago.');
      }
      const updateSequence = await this.supabase.updateSequenceByCompany('Recibo', this.companyId);
      if (this.montoEfectivo > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Efectivo', this.montoEfectivo - this.cashChange, this.companyId, '');
        this.paymentMethod = 'Efectivo';
      }
      if (this.montoSinpe > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'SINPE', this.montoSinpe, this.companyId, '');
        if (this.paymentMethod === '')
          this.paymentMethod = 'SINPE';
        else
          this.paymentMethod += ', SINPE';
      }
      if (this.montoTarjeta > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Tarjeta', this.montoTarjeta, this.companyId, this.referenceTarjeta);
        if (this.paymentMethod === '')
          this.paymentMethod = 'Tarjeta';
        else
          this.paymentMethod += ', Tarjeta';
      }
      if (this.montoTransferencia > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Transferencia', this.montoTransferencia, this.companyId, '');
        if (this.paymentMethod === '')
          this.paymentMethod = 'Transferencia';
        else
          this.paymentMethod += ', Transferencia';
      }
    }
  }
}

async resetForm() {
  this.selectedClient = null;
  this.items = [];
  this.discount = 0;
  this.isApartado = false;
  this.numeroFacturaDevolucion = '';
  this.esDevolucion = false;
  this.newProduct = { code: '', name: '', price: null, stock: null, quantity: null, discount: 0 };
  this.usarSaldoAFavor = false;
  this.saldoAplicado = 0;
  this.totalConSaldo = 0;
  this.saldoAFavor = 0;
  this.transSaldoAFavorList = [];
  this.calculateTotals();
  await this.loadArticulos();
  await this.loadClients();
}

  // Other Methods
  cancelInvoice(): void {
    // Ask for confirmation
    if (this.items.length > 0) {
      if (confirm('¿Está seguro que desea cancelar esta factura? Se perderán todos los datos.')) {
        this.resetForm();
      }
    } else {
      this.resetForm();
    }
  }

  getReferenceLabel(): string {
    switch (this.paymentMethod) {
      case 'sinpe':
        return 'Número de Comprobante SINPE';
      case 'tarjeta':
        return 'Número de Autorización';
      case 'transferencia':
        return 'Número de Transferencia';
      default:
        return 'Referencia';
    }
  }

  getReferencePlaceholder(): string {
    switch (this.paymentMethod) {
      case 'sinpe':
        return 'Ej: 123456789';
      case 'tarjeta':
        return 'Ej: AUTH-12345';
      case 'transferencia':
        return 'Ej: TR-123456';
      default:
        return '';
    }
  }

  searchProducts(): void {
    if (!this.productSearchTerm) {
      this.filteredProducts = [...this.itemList];
      return;
    }
  
    const term = this.productSearchTerm.toLowerCase();
    this.filteredProducts = this.itemList.filter(product => 
      product.itemname.toLowerCase().includes(term) || 
      product.itemid.toLowerCase().includes(term)
    );
  }
  
  selectProduct(product: any) {
    if (product.stock <= 0) return;
    
    // Check if product already exists in items
    const existingItem = this.items.find(item => item.itemid === product.itemid);
    
    if (existingItem) {
      // If the product already exists, increase quantity if possible
      if (existingItem.quantity < existingItem.stock) {
        existingItem.quantity++;
        this.calculateTotals();
      }
    } else {
      // Add new product to items
      this.items.push({
        itemid: product.itemid,
        itemname: product.itemname,
        price: product.price,
        stock: product.stock,
        quantity: 1,
        discount: 0
      });
      this.calculateTotals();
    }
    
    // Close the modal after selecting a product
    this.closeProductModal();
  }

  // Show the invoice receipt modal
async showInvoiceReceipt() {
  this.showInvoiceReceiptModal = true;
  this.cdr.detectChanges();
  setTimeout(() => {
    try {
      this.generateInvoiceBarcode();
    } catch (e) {
      console.warn('Error al generar código de barras:', e);
    }
  }, 150);
}

// Close the invoice receipt modal
closeInvoiceReceiptModal(): void {
  this.showInvoiceReceiptModal = false;
  this.resetForm();
}

printInvoiceReceipt() {
  const printContent = document.getElementById('invoiceReceiptForPrinting');
  if (!printContent) {
    alert('No se pudo acceder al contenido de la factura para imprimir.');
    return;
  }
  const iframe = this.printFrame.nativeElement;
  const iframeDocument = iframe.contentDocument || iframe.contentWindow.document;
  
  // Add print styles
  const printStyles = `
    <style>
          @page {
      size: 80mm 150mm;  /* Establecer un tamaño fijo para cada página */
      margin: 0;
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
    .receipt-copy {
      height: 150mm;  /* Altura fija igual al tamaño de página */
      page-break-after: always !important;
      page-break-inside: avoid !important;
      display: block;
      position: relative;
      overflow: hidden;
    }
    .receipt-copy:last-child {
      page-break-after: avoid;
    }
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
  
  // Set up the iframe document
  iframeDocument.open();
  iframeDocument.write(`
    <html>
      <head>
        <title>Factura #${this.invoiceNumber}</title>
        ${printStyles}
      </head>
      <body>
        <div class="receipt">
          ${printContent?.innerHTML || ''}
        </div>
      </body>
    </html>
  `);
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


getItemPriceWithoutTax(item: any): number {
  // The current price includes 13% tax, so we need to remove it
  return item.price / 1.13;
}

  closeProductNotFoundModal(): void {
    this.showProductNotFoundModal = false;
    this.notFoundBarcode = '';
    // Focus back on the barcode input field
    setTimeout(() => {
      if (this.barcodeField) {
        this.barcodeField.nativeElement.focus();
      }
    }, 100);
  }

  getItemTotal(item: any): number {
  // Calculate price without tax
  const priceWithoutTax = this.getItemPriceWithoutTax(item);
  
  // Apply discount
  const discount = item.discount || 0;
  const discountedPrice = priceWithoutTax * (1 - discount/100);
  
  // Calculate total for the line (quantity * discounted price)
  const lineTotal = item.quantity * discountedPrice;
  
  // Add tax (13%)
  return lineTotal * 1.13;
  }

  generateInvoiceBarcode(): void {
    if (this.invoiceBarcodeElement && this.invoiceNumber) {
      // Use the same barcode library you're using elsewhere in your app
      // This example assumes you're using JsBarcode
      import('jsbarcode').then(JsBarcode => {
        JsBarcode.default(this.invoiceBarcodeElement.nativeElement, this.invoiceNumber, {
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

  updateApartadoInfo() {
    // This method only updates the apartado section without modifying the total
    if (this.isApartado) {
      // Reset cash amount if it was previously set
      if (!this.cashAmount) {
        this.cashAmount = Math.ceil(this.total * 0.33);
      }
    }
  }

  aplicarSaldoAFavor() {
    if (this.usarSaldoAFavor && this.selectedClient && this.saldoAFavor > 0) {
      // Si el saldo a favor es mayor que el total, solo aplicamos el total
      if (this.saldoAFavor >= this.total) {
        this.saldoAplicado = this.total;
        this.totalConSaldo = 0;
      } else {
        // Si el saldo a favor es menor que el total, aplicamos todo el saldo
        this.saldoAplicado = this.saldoAFavor;
        this.totalConSaldo = this.total - this.saldoAplicado;
      }
    } else {
      // Si no se usa el saldo a favor, reiniciamos los valores
      this.saldoAplicado = 0;
      this.totalConSaldo = this.total;
    }
    
    // Actualizar los montos de pago si es necesario
    if (this.isApartado) {
      this.updateApartadoInfo();
    }
  }
  
  verificarAutorizacion(): void {
    if (this.claveAutorizacion === environment.CLAVE_AUTORIZACION) {
      this.autorizado = true;
      this.mensajeAutorizacion = 'Autorización correcta. Puede continuar con el pago.';
    } else {
      this.autorizado = false;
      this.mensajeAutorizacion = 'Clave incorrecta. Intente nuevamente.';
    }
  }

  openCreateClientModal() {
    this.showCreateClientModal = true;
  }
  
  closeCreateClientModal() {
    this.showCreateClientModal = false;
    // Limpiar los campos
    this.newClient = {
      cedula: '',
      nombre: '',
      direccion: '',
      telefono: '',
      tipoCliente: 0,
      limiteCredito: 0,
      limiteCreditoDias: 0
    };
  }

  isNewClientValid() {
    // Validación básica
    return this.newClient.cedula && this.newClient.nombre && this.newClient.tipoCliente;
  }

  async saveNewClient() {
    // Aquí debes implementar la lógica para guardar el cliente
    // Por ejemplo:
    const clientData = {
      cedula: this.newClient.cedula,
      customername: this.newClient.nombre,
      address: this.newClient.direccion,
      phone: this.newClient.telefono,
      customertype: this.newClient.tipoCliente,
      creditlimit: this.newClient.limiteCredito,
      creditdays: this.newClient.limiteCreditoDias,
      montopendiente: 0, // Cliente nuevo sin deuda
      status: 'Activo'
    };
  
    const result = await this.supabase.saveCustomerWithCredit(
        clientData.customername,
        clientData.customertype,
        1, 
        3,
        clientData.phone,
        '',
        clientData.address,
        clientData.creditlimit,
        clientData.creditdays,
        clientData.cedula,
        this.companyId
      );
      
      alert('Cliente creado exitosamente');
      await this.loadClients();
      this.closeCreateClientModal();
  }
  onDevolucionChange() {
    if (!this.esDevolucion) {
      this.numeroFacturaDevolucion = '';
      // Limpiar datos de devolución si es necesario
    }
  }
  
  async buscarFactura() {
    if (this.numeroFacturaDevolucion) {
      this.numeroFacturaDevolucion = this.numeroFacturaDevolucion.replace(/'/g, '-');
      const facturaDevolucion = await this.supabase.getInvoiceToReturnbyCompany(this.numeroFacturaDevolucion, this.selectedClient.customerid, this.companyId);

      if (facturaDevolucion.length > 0) {
        this.itemsParaDevolucion = facturaDevolucion[0].itemdetails;
        this.openDevolucionModal();
      } else {
        alert('No se encontró la factura para devolver.');
      }

    }
  }

  openDevolucionModal() {
    this.showDevolucionModal = true;
  }

  closeDevolucionModal() {
    this.showDevolucionModal = false;
    this.itemsParaDevolucion = [];
  }

  procesarDevolucion() {
    const itemsSeleccionados = this.itemsParaDevolucion.filter(item => item.seleccionado);
    
    for (const item of itemsSeleccionados) {
      this.items.push({
        itemid: item.itemid,
        itemname: item.itemname,
        price: item.salesprice,
        stock: item.quantity, 
        quantity: item.quantity,
        discount: 0
      });
    }
    
    // Recalcular totales
    this.calculateTotals();
    
    // Cerrar el modal de devolución
    this.closeDevolucionModal();
  }
}