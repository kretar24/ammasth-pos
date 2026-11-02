import { Component, ElementRef, ViewChild, ChangeDetectorRef } from '@angular/core';
import { CommonModule, formatDate } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import { environment } from '../../../environments/environment';
import { GiftCardShareComponent, GiftCardShareData } from '../../shared/gift-card-share/gift-card-share.component';

@Component({
  selector: 'app-nueva-factura',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, GiftCardShareComponent],
  templateUrl: './nueva-factura.component.html',
  styleUrl: './nueva-factura.component.scss'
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

  giftCardExpirationDays: number = 365;

  // Venta de Gift Card
  showSellGiftCardModal: boolean = false;
  sellGiftCardCode: string = '';
  sellGiftCardAmount: number | null = null;
  sellGiftCardExpiresAt: string = '';
  sellGiftCardDetail: string = '';
  sellGiftCardError: string = '';
  isValidatingGiftCardSale: boolean = false;
  isGeneratingGiftCardCode: boolean = false;

  // Redención de Gift Card (pago)
  metodoPagoGiftCard: boolean = false;
  montoGiftCard: number = 0;
  referenceGiftCard: string = '';
  giftCardRedeemBalance: number | null = null;
  giftCardRedeemError: string = '';
  isValidatingGiftCardRedeem: boolean = false;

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
    this.giftCardExpirationDays = await this.supabase.getGiftCardExpirationDaysByCompany(this.companyId);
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

    this.addOrIncrementItem(foundProduct);
    this.barcodeInput = '';
    this.calculateTotals();

    // Focus back on the barcode field
    setTimeout(() => {
      this.barcodeField.nativeElement.focus();
    }, 0);
  }

  // Agrega un producto a la factura o incrementa su cantidad si ya existe,
  // respetando el stock disponible. Centraliza la lógica usada por el escáner,
  // la búsqueda manual y el modal de productos para evitar comportamientos divergentes.
  private addOrIncrementItem(product: any, quantity: number = 1, discount: number = 0): void {
    const existingItem = this.items.find(item => item.itemid === product.itemid);

    if (existingItem) {
      const nuevaCantidad = existingItem.quantity + quantity;
      existingItem.quantity = product.stock ? Math.min(nuevaCantidad, product.stock) : nuevaCantidad;
    } else {
      this.items.push({
        itemid: product.itemid,
        itemname: product.itemname,
        price: product.price,
        stock: product.stock,
        quantity: product.stock ? Math.min(quantity, product.stock) : quantity,
        discount: discount
      });
    }
  }

  searchProductByCode(): void {
    if (!this.newProduct.code) return;

    // Buscar el producto real en el catálogo cargado en lugar de inventar datos.
    const foundProduct = this.itemList.find(item => item.itemid === this.newProduct.code);

    if (!foundProduct) {
      this.showProductNotFoundModal = true;
      this.notFoundBarcode = this.newProduct.code;
      this.newProduct = { code: '', name: '', price: null, stock: null, quantity: null, discount: 0 };
      return;
    }

    this.newProduct = {
      ...this.newProduct,
      name: foundProduct.itemname,
      price: foundProduct.price,
      stock: foundProduct.stock,
      quantity: this.newProduct.quantity || 1
    };
  }

  addNewProduct(): void {
    if (!this.newProduct.code || !this.newProduct.name || !this.newProduct.quantity) return;

    // Solo se permite agregar productos que existan realmente en el catálogo.
    const foundProduct = this.itemList.find(item => item.itemid === this.newProduct.code);

    if (!foundProduct) {
      this.showProductNotFoundModal = true;
      this.notFoundBarcode = this.newProduct.code;
      this.newProduct = { code: '', name: '', price: null, stock: null, quantity: null, discount: 0 };
      return;
    }

    this.addOrIncrementItem(foundProduct, this.newProduct.quantity, this.newProduct.discount || 0);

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
    if (item.isGiftCardSale) {
      this.items = this.items.filter(i => !(i.isGiftCardSale && i.giftCardCode === item.giftCardCode));
    } else {
      this.items = this.items.filter(i => i.itemid !== item.itemid);
    }
    this.calculateTotals();
  }

  // Calculation Methods
  calculateTotals() {
  // Las líneas de venta de Gift Card están exentas de impuesto y no participan
  // del descuento global: se suman aparte y se agregan al total ya calculado.
  const taxableItems = this.items.filter(item => !item.isGiftCardSale);
  const giftCardSaleItems = this.items.filter(item => item.isGiftCardSale);

  // Calculate subtotal without tax
  this.subtotalWithoutTax = taxableItems.reduce((sum, item) => {
    let priceWithoutTax;
    if (this.calculaiva)
      priceWithoutTax = this.getItemPriceWithoutTax(item);
    else
      priceWithoutTax = item.price;
    const discount = item.discount || 0;
    const discountedPrice = priceWithoutTax * (1 - discount/100);
    return sum + (item.quantity * discountedPrice);
  }, 0);

  const giftCardSaleTotal = giftCardSaleItems.reduce((sum, item) => sum + item.quantity * item.price, 0);

  // Apply global discount if any
  const afterGlobalDiscount = this.subtotalWithoutTax * (1 - this.discount / 100);
  this.totalTax = afterGlobalDiscount * 0.13;

  let totalTaxable;
  if (this.calculaiva) {
    totalTaxable = afterGlobalDiscount + this.totalTax;
  } else {
    totalTaxable = afterGlobalDiscount;
  }

  this.subtotal = afterGlobalDiscount + giftCardSaleTotal;
  this.total = totalTaxable + giftCardSaleTotal;
  this.total = Math.round(this.total * 100) / 100;

  // 'total' siempre representa el monto completo de la factura. El 33% del apartado
  // se aplica donde corresponde (getPayableAmount, isPaymentValid, updateApartadoInfo)
  // para no contaminar el resto de los cálculos ni la impresión del recibo.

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
    this.metodoPagoGiftCard = false;
    this.montoEfectivo = 0;
    this.montoSinpe = 0;
    this.montoTarjeta = 0;
    this.montoTransferencia = 0;
    this.montoGiftCard = 0;
    this.referenceSinpe = '';
    this.referenceTarjeta = '';
    this.referenceTransferencia = '';
    this.referenceGiftCard = '';
    this.giftCardRedeemBalance = null;
    this.giftCardRedeemError = '';
    await this.loadSaldoAFavor();
    this.showPaymentModal = true;
    this.paymentMethod = '';
    this.cashAmount = 0;
    this.cashChange = 0;
    this.referenceNumber = '';
    this.usarSaldoAFavor = false;
  }

 async crearDovolucion() {
    // Mismo guard de reentrancia que completePayment(): evita procesar la devolución
    // dos veces si el botón recibe un doble clic/tap antes de deshabilitarse en el DOM.
    if (this.procesandoDevolucion) return;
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
    this.montoGiftCard = 0;
    this.referenceSinpe = '';
    this.referenceTarjeta = '';
    this.referenceTransferencia = '';
    this.referenceGiftCard = '';
    this.giftCardRedeemBalance = null;
    this.giftCardRedeemError = '';

    this.metodoPagoEfectivo = false;
    this.metodoPagoSinpe = false;
    this.metodoPagoTarjeta = false;
    this.metodoPagoTransferencia = false;
    this.metodoPagoGiftCard = false;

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
    } else if (method === 'giftcard' && !this.metodoPagoGiftCard) {
      this.montoGiftCard = 0;
      this.referenceGiftCard = '';
      this.giftCardRedeemBalance = null;
      this.giftCardRedeemError = '';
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
    } else if (this.metodoPagoGiftCard) {
      this.paymentMethod = 'giftcard';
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

  const hayMetodoPago = this.metodoPagoEfectivo || this.metodoPagoSinpe || this.metodoPagoTarjeta || this.metodoPagoTransferencia || this.metodoPagoGiftCard;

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
      if (this.metodoPagoGiftCard && (!this.referenceGiftCard || this.giftCardRedeemBalance === null || this.giftCardRedeemError)) return false;
      if (this.metodoPagoGiftCard && this.montoGiftCard > (this.giftCardRedeemBalance ?? 0)) return false;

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
  this.cashAmount = this.montoEfectivo + this.montoSinpe + this.montoTarjeta + this.montoTransferencia + this.montoGiftCard;
  this.calculateChange();
}

async completePayment() {
  // Guard de reentrancia: bloquea sincrónicamente cualquier ejecución concurrente
  // (doble clic/doble tap antes de que Angular refleje el botón deshabilitado en el DOM),
  // evitando que se cree la factura por duplicado.
  if (this.isProcessingPayment) return;

  if (!this.isPaymentValid()) return;

  // Validación previa (mitigación parcial de la falta de transacción): se verifica
  // el stock disponible ANTES de crear la cabecera para reducir el riesgo de quedar
  // con una factura a medio crear. La atomicidad real requiere un RPC transaccional.
  // Las líneas de venta de Gift Card no tienen stock real, se excluyen de esta validación.
  for (const item of this.items) {
    if (!item.isGiftCardSale && item.quantity > item.stock) {
      alert(`Stock insuficiente para "${item.itemname}". Disponible: ${item.stock}.`);
      return;
    }
  }

  try {
    this.isProcessingPayment = true;
    let pendingAmountForThis = 0;

    this.invoiceNumber = "";

    const invoiceType = this.isApartado ? 'Apartado' : 'Factura';
    const docType = this.usarSaldoAFavor? 'Factura Contado' : this.isApartado? 'Apartado': this.selectedClient.customertype.toLowerCase() !== 'crédito' || (this.selectedClient.customertype.toLowerCase() === 'crédito' && this.payAsContado)? 'Factura Contado' : this.selectedClient.customertype.toLowerCase() === 'crédito' && !this.payAsContado? 'Factura Crédito' : 'Sin Tipo Documento';

    pendingAmountForThis = this.total;
    if (this.usarSaldoAFavor) {
      pendingAmountForThis = this.totalConSaldo;
    }

    const daysToAdd = this.isApartado? this.diasApartado: this.selectedClient.customertype.toLowerCase() === 'crédito' && !this.payAsContado? this.selectedClient.creditlimitdays: 0;
    const dueDate = this.calculateDueDate(daysToAdd);
    this.dueDateGlobal = dueDate;

    // Se arma el detalle de líneas con la misma matemática de impuesto/monto que antes,
    // para enviarlo junto con la cabecera en una sola instrucción.
    const lineas = this.items.map(item => {
      const discountLocal = item.discount === null || item.discount === undefined ? 0 : item.discount;
      const cantidadConDescuento = item.quantity * (1 - (discountLocal / 100));
      const lineAmount = item.price * cantidadConDescuento;
      // Si el precio incluye IVA, el impuesto de la línea es la porción contenida en el
      // precio neto; si la empresa no calcula IVA, no se registra impuesto. Esto evita el
      // doble cobro que ocurría al aplicar 13% sobre el precio que ya incluía impuesto.
      // Las líneas de venta de Gift Card están exentas de impuesto sin importar CalculaIVA.
      const precioNeto = (this.calculaiva && !item.isGiftCardSale) ? item.price / 1.13 : item.price;
      const taxAmount = (this.calculaiva && !item.isGiftCardSale) ? (precioNeto * cantidadConDescuento * 0.13) : 0;
      return {
        salesprice: item.price,
        taxamount: taxAmount,
        discount: discountLocal,
        lineamount: lineAmount,
        quantity: item.quantity,
        itemid: item.itemid
      };
    });

    // Cabecera + CustTrans + líneas en una sola transacción. El consecutivo se genera
    // dentro del RPC (bloqueo de fila sobre la secuencia), lo que impide que dos
    // terminales/pestañas tomen el mismo InvoiceConsecutive; el UNIQUE en la tabla es
    // la red de seguridad.
    const created = await this.supabase.createInvoiceWithDetailsByCompany(this.selectedClient.customerid, this.subtotal, this.discount, this.tax, pendingAmountForThis, invoiceType, pendingAmountForThis, this.companyId, this.paymentMethod, docType, dueDate, lineas);
    if (created === null || created === undefined || created.invoice_id === null || created.invoice_id === undefined) {
      throw new Error('No se pudo crear la factura.');
    }
    const result = created.invoice_id;
    const formattedId = created.invoice_consecutive;
    this.invoiceNumber = formattedId;

    // Movimientos de inventario (antes se hacían dentro del bucle de líneas).
    for (const item of this.items) {
      if (!item.isGiftCardSale) {
        await this.createMovement(item.itemid, item.quantity, docType, formattedId);
      }
    }

    // Activar las Gift Cards vendidas en esta factura, ya con el InvoiceId real.
    // Cada línea guarda su propia fecha de vencimiento y detalle, elegidos por el
    // cajero al venderla (en vez de recalcular una fecha compartida aquí).
    for (const item of this.items.filter(i => i.isGiftCardSale)) {
      await this.supabase.createGiftCardByCompany(item.giftCardCode, item.price, this.companyId, item.giftCardExpiresAt, result, item.giftCardDetail);
    }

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
  // Fecha actual + los días indicados. toISOString() ya entrega el instante en UTC,
  // por lo que no se aplica ningún desfase horario manual (que distorsionaba la fecha).
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + Number(daysToAdd));
  return dueDate.toISOString();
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
  // Se incrementa el consecutivo inmediatamente después de leerlo, antes de crear el
  // recibo, para reducir la ventana de carrera con otras sesiones/terminales.
  await this.supabase.updateSequenceByCompany('Recibo', this.companyId);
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
      if (this.montoGiftCard > 0) {
        await this.supabase.redeemGiftCardByCompany(this.referenceGiftCard, this.montoGiftCard, invoiceid, this.companyId);
        await this.supabase.createPaymentSplitByCompany(result, 'Tarjeta de Regalo', this.montoGiftCard, this.companyId, this.referenceGiftCard);
        if (this.paymentMethod === '')
          this.paymentMethod = 'Tarjeta de Regalo';
        else
          this.paymentMethod += ', Tarjeta de Regalo';
      }
      if (this.montoEfectivo > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Efectivo', this.montoEfectivo, this.companyId, '');
        if (this.paymentMethod === '')
          this.paymentMethod = 'Efectivo';
        else
          this.paymentMethod += ', Efectivo';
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
      if (this.montoGiftCard > 0) {
        await this.supabase.redeemGiftCardByCompany(this.referenceGiftCard, this.montoGiftCard, invoiceid, this.companyId);
        await this.supabase.createPaymentSplitByCompany(result, 'Tarjeta de Regalo', this.montoGiftCard, this.companyId, this.referenceGiftCard);
        if (this.paymentMethod === '')
          this.paymentMethod = 'Tarjeta de Regalo';
        else
          this.paymentMethod += ', Tarjeta de Regalo';
      }
      if (this.montoEfectivo > 0) {
        await this.supabase.createPaymentSplitByCompany(result, 'Efectivo', this.montoEfectivo - this.cashChange, this.companyId, '');
        if (this.paymentMethod === '')
          this.paymentMethod = 'Efectivo';
        else
          this.paymentMethod += ', Efectivo';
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

    this.addOrIncrementItem(product);
    this.calculateTotals();

    // Close the modal after selecting a product
    this.closeProductModal();
  }

  openSellGiftCardModal(): void {
    this.sellGiftCardCode = '';
    this.sellGiftCardAmount = null;
    this.sellGiftCardExpiresAt = this.calculateDueDate(this.giftCardExpirationDays).split('T')[0];
    this.sellGiftCardDetail = '';
    this.sellGiftCardError = '';
    this.showSellGiftCardModal = true;
  }

  async generateGiftCardCode(): Promise<void> {
    this.sellGiftCardError = '';
    this.isGeneratingGiftCardCode = true;
    try {
      for (let intento = 0; intento < 10; intento++) {
        const candidato = Math.floor(1000000000 + Math.random() * 9000000000).toString();
        const existing = await this.supabase.getGiftCardByCode(candidato, this.companyId);
        if (!existing || existing.length === 0) {
          this.sellGiftCardCode = candidato;
          return;
        }
      }
      this.sellGiftCardError = 'No se pudo generar un código único, intente de nuevo.';
    } catch (error) {
      console.error('Error al generar el código de la Gift Card:', error);
      this.sellGiftCardError = 'Ocurrió un error al generar el código. Intente de nuevo.';
    } finally {
      this.isGeneratingGiftCardCode = false;
    }
  }

  closeSellGiftCardModal(): void {
    this.showSellGiftCardModal = false;
  }

  async addGiftCardSale(): Promise<void> {
    this.sellGiftCardError = '';

    if (!this.sellGiftCardCode || !this.sellGiftCardAmount || this.sellGiftCardAmount <= 0 || !this.sellGiftCardExpiresAt) {
      this.sellGiftCardError = 'Ingrese un código, un monto válido y una fecha de vencimiento.';
      return;
    }

    const yaEnFactura = this.items.some(item => item.isGiftCardSale && item.giftCardCode === this.sellGiftCardCode);
    if (yaEnFactura) {
      this.sellGiftCardError = 'Este código ya fue agregado a esta factura.';
      return;
    }

    this.isValidatingGiftCardSale = true;
    try {
      const existing = await this.supabase.getGiftCardByCode(this.sellGiftCardCode, this.companyId);
      if (existing && existing.length > 0) {
        this.sellGiftCardError = 'Este código ya está activo, use otro.';
        return;
      }

      this.items.push({
        itemid: 'GIFTCARD-' + this.companyId,
        itemname: 'Gift Card - ' + this.sellGiftCardCode,
        price: this.sellGiftCardAmount,
        stock: null,
        quantity: 1,
        discount: 0,
        isGiftCardSale: true,
        giftCardCode: this.sellGiftCardCode,
        giftCardExpiresAt: new Date(this.sellGiftCardExpiresAt + 'T23:59:59').toISOString(),
        giftCardDetail: this.sellGiftCardDetail || null
      });

      this.calculateTotals();
      this.closeSellGiftCardModal();
    } catch (error) {
      console.error('Error al validar la Gift Card:', error);
      this.sellGiftCardError = 'Ocurrió un error al validar el código. Intente de nuevo.';
    } finally {
      this.isValidatingGiftCardSale = false;
    }
  }

  async validarGiftCardRedencion(): Promise<void> {
    this.giftCardRedeemError = '';
    this.giftCardRedeemBalance = null;

    if (!this.referenceGiftCard) {
      this.giftCardRedeemError = 'Ingrese un código.';
      return;
    }

    this.isValidatingGiftCardRedeem = true;
    try {
      const result = await this.supabase.getGiftCardByCode(this.referenceGiftCard, this.companyId);
      if (!result || result.length === 0) {
        this.giftCardRedeemError = 'Gift Card no encontrada.';
        return;
      }

      const giftCard = result[0];
      if (giftCard.status === 'anulada') {
        this.giftCardRedeemError = 'Gift Card anulada.';
        return;
      }
      if (giftCard.status === 'agotada' || giftCard.balance <= 0) {
        this.giftCardRedeemError = 'Esta Gift Card no tiene saldo disponible.';
        return;
      }
      if (giftCard.expiresat && new Date(giftCard.expiresat) < new Date()) {
        this.giftCardRedeemError = 'Gift Card vencida el ' + new Date(giftCard.expiresat).toLocaleDateString('es-CR') + '.';
        return;
      }

      this.giftCardRedeemBalance = giftCard.balance;
      const montoRestante = this.getPayableAmount() - this.cashAmount;
      this.montoGiftCard = Math.min(giftCard.balance, montoRestante > 0 ? montoRestante : this.getPayableAmount());
      this.calcularTotalPagos();
    } catch (error) {
      console.error('Error al validar la Gift Card:', error);
      this.giftCardRedeemError = 'Ocurrió un error al validar el código. Intente de nuevo.';
    } finally {
      this.isValidatingGiftCardRedeem = false;
    }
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

showGiftCardShare: boolean = false;
giftCardToShare: GiftCardShareData | null = null;

openGiftCardShare(item: any): void {
  this.giftCardToShare = {
    code: item.giftCardCode,
    balance: item.price,
    expiresAt: item.giftCardExpiresAt,
    detail: item.giftCardDetail
  };
  this.showGiftCardShare = true;
}

closeGiftCardShare(): void {
  this.showGiftCardShare = false;
  this.giftCardToShare = null;
}

hasGiftCardSaleItems(): boolean {
  return !!this.items && this.items.some((i: any) => i.isGiftCardSale);
}

printInvoiceReceipt() {
  try {
    const printContent = document.getElementById('invoiceReceiptForPrinting');
    if (!printContent) {
      alert('No se pudo acceder al contenido de la factura para imprimir.');
      return;
    }
    if (!this.printFrame) return;

    const iframe = this.printFrame.nativeElement;
    const iframeDocument = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDocument) return;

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
        .receipt { width: 100%; }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        .font-bold { font-weight: 700; }
        .border-t, .border-b {
          border-top: 1px dashed #000;
          border-bottom: 1px dashed #000;
          margin: 2mm 0;
        }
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
        .totals-section {
          margin-top: 3mm;
          border-top: 1px dashed #000;
          padding-top: 2mm;
        }
        .total-row { display: flex; justify-content: flex-start; padding: 1mm 0; }
        .total-label { font-weight: 700; width: 25mm; }
        .total-amount { width: 25mm; text-align: right; }
        .footer { text-align: center; margin-top: 5mm; font-size: 13px; font-weight: 700; }
      </style>
    `;

    iframeDocument.open();
    iframeDocument.write(`
      <html>
        <head>
          <title>Factura #${this.invoiceNumber}</title>
          ${printStyles}
        </head>
        <body>
          <div class="receipt">
            ${printContent.innerHTML}
          </div>
        </body>
      </html>
    `);
    iframeDocument.close();

    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();

        const handleAfterPrint = () => {
          iframe.contentWindow?.removeEventListener('afterprint', handleAfterPrint);
          setTimeout(() => {
            try {
              iframe.contentWindow?.print();
            } catch (e) {
              console.error('Error al imprimir copia:', e);
            }
          }, 300);
        };

        iframe.contentWindow?.addEventListener('afterprint', handleAfterPrint);
        iframe.contentWindow?.print();
      } catch (e) {
        console.error('Error al ejecutar impresión:', e);
      }
    }, 250);

  } catch (e) {
    console.error('Error al preparar impresión:', e);
    alert('Ocurrió un error al preparar la impresión. Puede cerrar la factura con el botón Cerrar.');
  }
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
  
    try {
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

      if (result === null || result === undefined) {
        alert('No se pudo crear el cliente. Por favor, intente nuevamente.');
        return;
      }

      alert('Cliente creado exitosamente');
      await this.loadClients();
      this.closeCreateClientModal();
    } catch (error) {
      console.error('Error al crear el cliente:', error);
      alert('Ocurrió un error al crear el cliente. Por favor, intente nuevamente.');
    }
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
        this.itemsParaDevolucion = facturaDevolucion[0].itemdetails.map((item: any) => ({
          ...item,
          cantidadOriginal: item.quantity,
          cantidadDevolver: item.quantity,
          seleccionado: false
        }));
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

    if (itemsSeleccionados.length === 0) {
      alert('Debe seleccionar al menos un artículo para devolver.');
      return;
    }

    // Validar las cantidades a devolver: entero, mayor a 0 y no mayor a lo facturado
    const itemsInvalidos = itemsSeleccionados.filter(item => {
      const cantidad = Number(item.cantidadDevolver);
      return !Number.isInteger(cantidad) || cantidad <= 0 || cantidad > item.cantidadOriginal;
    });

    if (itemsInvalidos.length > 0) {
      const detalle = itemsInvalidos
        .map(item => `- ${item.itemname}: la cantidad a devolver debe ser un número entero entre 1 y ${item.cantidadOriginal}.`)
        .join('\n');
      alert(`Hay cantidades a devolver inválidas:\n${detalle}`);
      return;
    }

    for (const item of itemsSeleccionados) {
      this.items.push({
        itemid: item.itemid,
        itemname: item.itemname,
        price: item.salesprice,
        stock: item.cantidadOriginal,
        quantity: Number(item.cantidadDevolver),
        discount: 0
      });
    }

    // Recalcular totales
    this.calculateTotals();

    // Cerrar el modal de devolución
    this.closeDevolucionModal();
  }
}