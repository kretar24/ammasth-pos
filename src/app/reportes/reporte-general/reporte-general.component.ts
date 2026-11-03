import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import { Routes } from '@angular/router';

@Component({
  selector: 'app-reporte-general',
  imports: [CommonModule, FormsModule],
  templateUrl: './reporte-general.component.html',
  styleUrl: './reporte-general.component.scss'
})
export class ReporteGeneralComponent implements OnInit {

  companyId: number = 0;
  selectedDate: string = new Date().toISOString().split('T')[0];
  opcionFecha: string = 'hoy';
  totalSalesByType: any[] = [];
  totalPaymentsByType: any[] = [];
  totalSales: number = 0;
  customerId: number = 0;
  montoContado: number = 0;
  montoCredito: number = 0;
  montoApartado: number = 0;
  montoNC: number = 0;

  montoEfectivo: number = 0;
  montoTarjeta: number = 0;
  montoSinpe: number = 0;
  montoTransferencia: number = 0;
  montoGiftCard: number = 0;

  totalInventario: number = 0;
  inventarioPorCategoria: any[] = [];

  isLoading: boolean = false;
  isGeneratingReport: boolean = false;
  isGeneratingTicketReport: boolean = false;

  ventasPorCategoria: any[] = [];

  inventWithPriceAndCategory: any[] = [];
  articulosFiltrados: any[] = [];
  categoriasArticuloFiltro: string[] = [];
  filtroArticuloCategoria: string = 'all';
  filtroArticuloNombre: string = '';
  ordenArticulosCampo: 'cantidad' | 'precio' | null = null;
  ordenArticulosDir: 'asc' | 'desc' = 'desc';
  vistaAgrupada: boolean = false;
  categoriasPrecio: any[] = [];

  fechaInicial: string = "";//new Date().toISOString().split('T')[0];
  fechaFinal: string = "";//new Date().toISOString().split('T')[0];

  showTransactionsModal: boolean = false;
  selectedTransactionType: string = '';
  transactions: any[] = [];

  sumaAbonosApartados: number = 0;
  sumaAbonosCreditos: number = 0;

  amountByCard: any[] = [];
  showTooltip: boolean = false;

  montoTotalGastos: any[] = [];
  montoGastos: number = 0;

  ventasPorCategoriaOrdenadas: { itemcategory: string; amount: number; percentage: number }[] = [];

  constructor(private supabase: SupabaseService, private storage: StorageService) {}

  async ngOnInit() {
    const options = { timeZone: 'America/Managua' }; // Managua usa GMT-6 todo el año
    this.fechaInicial = new Date().toLocaleDateString('en-CA', options); // Formato YYYY-MM-DD
    this.fechaFinal = new Date().toLocaleDateString('en-CA', options);

    this.companyId = this.storage.getItem('companyId');
    await this.loadInventario();
    await this.filtrarInformacion();
  }

  async filtrarInformacion() {
    this.isLoading = true;
    try
    {
      this.totalSales = 0;
      this.montoContado = 0;
      this.montoCredito = 0;
      this.montoApartado = 0;

      this.montoEfectivo = 0;
      this.montoTarjeta = 0;
      this.montoSinpe = 0;
      this.montoTransferencia = 0;
      this.montoGiftCard = 0;
      this.montoNC = 0;
      this.sumaAbonosApartados = 0;
      this.sumaAbonosCreditos = 0;

      this.totalSalesByType = [];
      this.totalPaymentsByType = [];
      this.montoTotalGastos = [];

      this.montoGastos = 0;

      const fechaInicialTZ = new Date(this.fechaInicial + 'T00:00:00').toISOString();
      const fechaFinalTZ = new Date(this.fechaFinal + 'T23:59:59').toISOString();
      
      this.totalSalesByType = await this.supabase.getTotalSalesForDateByCompany(this.customerId, fechaInicialTZ, fechaFinalTZ, this.companyId, this.opcionFecha);
      this.montoTotalGastos = await this.supabase.getExpensesForDateByCompany(fechaInicialTZ, fechaFinalTZ, this.companyId);
      this.montoGastos = this.montoTotalGastos.reduce((total, gasto) => total + gasto.amount, 0);
      this.totalPaymentsByType = await this.supabase.getTotalPaymentForDateByCompany(this.customerId, fechaInicialTZ, fechaFinalTZ, this.companyId, this.opcionFecha);

      const apartados = await this.supabase.getTotalAbonosForDateByCompany(fechaInicialTZ, fechaFinalTZ, this.companyId, 'Apartado');
      this.sumaAbonosApartados = apartados[0].amount;
      const creditos = await this.supabase.getTotalAbonosForDateByCompany(fechaInicialTZ, fechaFinalTZ, this.companyId, 'Factura Crédito');
      this.sumaAbonosCreditos = creditos[0].amount;

      for (let sale of this.totalSalesByType) {
        if (sale.doctype === 'Factura Contado') {
          this.montoContado = sale.amount;
          this.totalSales += sale.amount;
        } else if (sale.doctype === 'Factura Crédito') {
          this.montoCredito = sale.amount;
          this.totalSales += sale.amount;
        } else if (sale.doctype === 'Apartado') {
          this.montoApartado = sale.amount;
          this.totalSales += sale.amount;
        }
      }

      for (let payment of this.totalPaymentsByType) {
        if (payment.doctype === 'Efectivo') {
          this.montoEfectivo = payment.amount;
        } else if (payment.doctype === 'Tarjeta') {
          this.montoTarjeta = payment.amount;
          this.amountByCard = await this.supabase.getTotalPaymentForCardByDateByCompany(
            fechaInicialTZ,
            fechaFinalTZ,
            this.companyId,
          );
        } else if (payment.doctype === 'SINPE') {
          this.montoSinpe = payment.amount;
        } else if (payment.doctype === 'Transferencia') {
          this.montoTransferencia = payment.amount;
        } else if (payment.doctype === 'Tarjeta de Regalo') {
          this.montoGiftCard = payment.amount;
        } else if (payment.doctype === 'Vale de pago') {
          this.montoNC = payment.amount;
        }
      }

      this.ventasPorCategoria = await this.supabase.getTotalSalesByCategoryByCompany(this.customerId, fechaInicialTZ, fechaFinalTZ, this.companyId, this.opcionFecha);
      this.prepararVentasPorCategoria();
    }	
    catch (error)
    {
      console.error('Error al obtener datos:', error);
    }
    finally
    {
      this.isLoading = false;
    }
  }

  async loadInventario () {
    this.inventarioPorCategoria = await this.supabase.getInventoryByCategoryByCompany(this.companyId);

    this.totalInventario = this.inventarioPorCategoria.reduce((sum, categoria) => {
      return sum + (categoria.quantity || 0);
    }, 0);

    this.inventWithPriceAndCategory = await this.supabase.getTotalByPriceByCompany(this.companyId);

    this.categoriasArticuloFiltro = Array.from(
      new Set(this.inventWithPriceAndCategory.map(item => item.category).filter((c: string) => !!c))
    ).sort((a, b) => a.localeCompare(b));
    this.filtroArticuloCategoria = 'all';
    this.filtroArticuloNombre = '';
    this.ordenArticulosCampo = null;
    this.aplicarFiltrosArticulos();

    // Calcular datos agrupados por categoría
    this.calcularCategoriasPrecio();
  }

  aplicarFiltrosArticulos() {
    const nombreBuscado = this.filtroArticuloNombre.trim().toLowerCase();

    let resultado = this.inventWithPriceAndCategory.filter(item => {
      const coincideCategoria = this.filtroArticuloCategoria === 'all' || item.category === this.filtroArticuloCategoria;
      const coincideNombre = !nombreBuscado || (item.itemname || '').toLowerCase().includes(nombreBuscado);
      return coincideCategoria && coincideNombre;
    });

    if (this.ordenArticulosCampo) {
      const dir = this.ordenArticulosDir === 'desc' ? -1 : 1;
      resultado = [...resultado].sort((a, b) => {
        const valorA = this.ordenArticulosCampo === 'cantidad' ? (a.invent || 0) : (a.total || 0) * (a.invent || 0);
        const valorB = this.ordenArticulosCampo === 'cantidad' ? (b.invent || 0) : (b.total || 0) * (b.invent || 0);
        return (valorA - valorB) * dir;
      });
    }

    this.articulosFiltrados = resultado;
  }

  ordenarArticulosPor(campo: 'cantidad' | 'precio') {
    if (this.ordenArticulosCampo === campo) {
      this.ordenArticulosDir = this.ordenArticulosDir === 'desc' ? 'asc' : 'desc';
    } else {
      this.ordenArticulosCampo = campo;
      this.ordenArticulosDir = 'desc';
    }
    this.aplicarFiltrosArticulos();
  }

  prepararVentasPorCategoria() {
    const total = this.ventasPorCategoria.reduce((sum, item) => sum + (item.amount || 0), 0);
    this.ventasPorCategoriaOrdenadas = [...this.ventasPorCategoria]
      .sort((a, b) => b.amount - a.amount)
      .map(item => ({
        itemcategory: item.itemcategory,
        amount: item.amount,
        percentage: total > 0 ? (item.amount / total) * 100 : 0
      }));
  }

  toggleVistaAgrupada() {
    this.vistaAgrupada = !this.vistaAgrupada;
  }
  
  calcularCategoriasPrecio() {
    // Crear un mapa para agrupar por categoría
    const categoriasMap = new Map();
    
    // Agrupar artículos por categoría
    this.inventWithPriceAndCategory.forEach(item => {
      const categoria = item.category || 'Sin Categoría';
      const precio = item.total || 0;
      const inventario = item.invent|| 0;
      
      if (!categoriasMap.has(categoria)) {
        categoriasMap.set(categoria, {
          nombre: categoria,
          cantidad: 0,
          total: 0,
          promedio: 0
        });
      }
      
      const categoriaActual = categoriasMap.get(categoria);
      categoriaActual.cantidad++;
      categoriaActual.total += (precio * inventario);
    });
    
    // Calcular promedios y convertir a array
    this.categoriasPrecio = Array.from(categoriasMap.values()).map(cat => {
      cat.promedio = cat.cantidad > 0 ? cat.total / cat.cantidad : 0;
      return cat;
    });
    
    // Ordenar por valor total descendente
    this.categoriasPrecio.sort((a, b) => b.total - a.total);
  }

  calcularTotalArticulos() {
    return this.articulosFiltrados.reduce((total, articulo) => total + (articulo.total * articulo.invent), 0).toFixed(2);
  }
  
  // Función para calcular el total por categorías
  calcularTotalCategorias() {
    return this.categoriasPrecio.reduce((total, categoria) => total + categoria.total, 0).toFixed(2);
  }

  async showTransactions(type: string) {
    this.selectedTransactionType = type;
    const fechaInicialTZ = new Date(this.fechaInicial + 'T00:00:00').toISOString();
    const fechaFinalTZ = new Date(this.fechaFinal + 'T23:59:59').toISOString();
    
    try {
      if (type === 'Efectivo' || type === 'Tarjeta' || type === 'SINPE' || type === 'Transferencia' || type === 'Tarjeta de Regalo' || type === 'Vale de pago') {
        this.transactions = await this.supabase.getTransactionsForDateByPaymentByCompany(
          fechaInicialTZ,
          fechaFinalTZ,
          this.companyId,
          type,
        ); 
      } else {
        this.transactions = await this.supabase.getTransactionsForDateByTypeByCompany(
          fechaInicialTZ,
          fechaFinalTZ,
          this.companyId,
          type,
        ); 
      }
      this.showTransactionsModal = true;
    } catch (error) {
      console.error('Error fetching transactions:', error);
    }
  }

  closeModal() {
    this.showTransactionsModal = false;
    this.transactions = [];
  }

  private async fetchAllPages(fetchPage: (from: number, to: number) => Promise<any[]>): Promise<any[]> {
    const pageSize = 1000;
    let all: any[] = [];
    let from = 0;
    while (true) {
      const page = await fetchPage(from, from + pageSize - 1);
      all = all.concat(page);
      if (page.length < pageSize) break;
      from += pageSize;
    }
    return all;
  }

  async generarInformeFormal() {
    await this.ejecutarGeneracionInformeFormal({
      windowFeatures: 'width=900,height=700',
      tituloCarga: 'Informe Financiero de Ingresos y Cobros',
      loadingFlag: 'isGeneratingReport',
      construirHtml: (data) => this.construirHtmlInformeFormal(data)
    });
  }

  async generarInformeFormalTicket() {
    await this.ejecutarGeneracionInformeFormal({
      windowFeatures: 'width=420,height=640',
      tituloCarga: 'Resumen de Totales',
      loadingFlag: 'isGeneratingTicketReport',
      construirHtml: (data) => this.construirHtmlInformeFormalTicket(data)
    });
  }

  private async ejecutarGeneracionInformeFormal(opciones: {
    windowFeatures: string;
    tituloCarga: string;
    loadingFlag: 'isGeneratingReport' | 'isGeneratingTicketReport';
    construirHtml: (data: any) => string;
  }) {
    if (!this.fechaInicial || !this.fechaFinal || this.fechaInicial > this.fechaFinal) {
      alert('Selecciona un rango de fechas válido (la fecha inicial no puede ser posterior a la fecha final).');
      return;
    }

    // Abrir la ventana de forma síncrona, antes de cualquier await, para evitar
    // que el navegador bloquee el popup por no estar ya dentro del gesto del click.
    const ventanaImpresion = window.open('', '_blank', opciones.windowFeatures);

    if (!ventanaImpresion) {
      alert('Por favor, permite las ventanas emergentes para generar el informe.');
      return;
    }

    ventanaImpresion.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${opciones.tituloCarga}</title></head><body><p style="font-family: Arial, Helvetica, sans-serif; padding: 24px;">Generando informe...</p></body></html>`);
    ventanaImpresion.document.close();

    (this as any)[opciones.loadingFlag] = true;
    try {
      const fechaInicialTZ = new Date(this.fechaInicial + 'T00:00:00').toISOString();
      const fechaFinalTZ = new Date(this.fechaFinal + 'T23:59:59').toISOString();

      const datosInforme = await this.recopilarDatosInformeFormal(fechaInicialTZ, fechaFinalTZ);

      const html = opciones.construirHtml({
        companyName: this.storage.getItem('companyName'),
        cedula: this.storage.getItem('cedula'),
        telefono: this.storage.getItem('telefono'),
        fechaInicial: this.fechaInicial,
        fechaFinal: this.fechaFinal,
        ...datosInforme
      });

      ventanaImpresion.document.open();
      ventanaImpresion.document.write(html);
      ventanaImpresion.document.close();
    } catch (error) {
      console.error('Error al generar el informe formal:', error);
      alert('Ocurrió un error al generar el informe. Intenta de nuevo.');
      try {
        ventanaImpresion.document.open();
        ventanaImpresion.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${opciones.tituloCarga}</title></head><body><p style="font-family: Arial, Helvetica, sans-serif; padding: 24px; color: #b91c1c;">Ocurrió un error al generar el informe.</p></body></html>`);
        ventanaImpresion.document.close();
      } catch (writeError) {
        console.error('Error al actualizar la ventana del informe con el mensaje de error:', writeError);
      }
    } finally {
      (this as any)[opciones.loadingFlag] = false;
    }
  }

  private async recopilarDatosInformeFormal(fechaInicialTZ: string, fechaFinalTZ: string) {
    const tiposDocumento = ['Factura Contado', 'Factura Crédito', 'Apartado'];
    const facturasPorTipo = await Promise.all(
      tiposDocumento.map(tipo =>
        this.fetchAllPages((from, to) =>
          this.supabase.getInvoicesForFormalReportByCompany(fechaInicialTZ, fechaFinalTZ, this.companyId, tipo, from, to)
        )
      )
    );
    const facturasInforme = tiposDocumento
      .flatMap((tipo, i) => facturasPorTipo[i].map((f: any) => ({ ...f, tipo })))
      .sort((a: any, b: any) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());

    const resumenPorTipoInforme = tiposDocumento.map(tipo => ({
      tipo,
      monto: facturasInforme.filter((f: any) => f.tipo === tipo).reduce((sum: number, f: any) => sum + f.monto, 0)
    }));

    const ordenMetodosPago = ['Efectivo', 'Tarjeta', 'SINPE', 'Transferencia', 'Tarjeta de Regalo', 'Vale de pago'];
    const resumenPorPagoInforme = (await this.supabase.getPaymentsForFormalReportByCompany(fechaInicialTZ, fechaFinalTZ, this.companyId))
      .slice()
      .sort((a: any, b: any) => {
        const iA = ordenMetodosPago.indexOf(a.doctype);
        const iB = ordenMetodosPago.indexOf(b.doctype);
        const posA = iA === -1 ? ordenMetodosPago.length : iA;
        const posB = iB === -1 ? ordenMetodosPago.length : iB;
        return posA - posB;
      });

    const tiposAbono = ['Factura Crédito', 'Apartado'];
    const recibosPorTipo = await Promise.all(
      tiposAbono.map(tipo =>
        this.fetchAllPages((from, to) =>
          this.supabase.getReceiptsForFormalReportByCompany(fechaInicialTZ, fechaFinalTZ, this.companyId, tipo, from, to)
        )
      )
    );
    const recibosInforme = tiposAbono
      .flatMap((tipo, i) => recibosPorTipo[i].map((r: any) => ({ ...r, tipo })))
      .sort((a: any, b: any) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());

    return {
      facturasInforme,
      resumenPorTipoInforme,
      resumenPorPagoInforme,
      recibosInforme
    };
  }

  escapeHtml(value: any): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  construirHtmlInformeFormal(data: any): string {
    const formatMonto = (monto: number) => '₡' + (monto || 0).toLocaleString('es-CR');
    const formatFecha = (fecha: string) => new Date(fecha).toLocaleDateString('es-CR');
    const fechaGeneracion = new Date().toLocaleString('es-CR');
    const esc = (value: any) => this.escapeHtml(value);

    const totalPorTipo = (data.resumenPorTipoInforme || []).reduce((sum: number, r: any) => sum + (r.monto || 0), 0);
    const totalPorPago = (data.resumenPorPagoInforme || []).reduce((sum: number, r: any) => sum + (r.amount || 0), 0);

    const filasResumenTipo = (data.resumenPorTipoInforme || []).map((r: any) => `
      <tr>
        <td>${esc(r.tipo)}</td>
        <td class="monto">${formatMonto(r.monto)}</td>
      </tr>`).join('');

    const filasResumenPago = (data.resumenPorPagoInforme || []).map((r: any) => `
      <tr>
        <td>${esc(r.doctype)}</td>
        <td class="monto">${formatMonto(r.amount)}</td>
      </tr>`).join('');

    const filasFacturas = (data.facturasInforme || []).map((f: any) => `
      <tr>
        <td>${esc(f.cedula)}</td>
        <td>${esc(f.nombre_cliente)}</td>
        <td>${esc(f.documento)}</td>
        <td>${esc(f.tipo)}</td>
        <td>${formatFecha(f.fecha)}</td>
        <td class="monto">${formatMonto(f.monto)}</td>
      </tr>`).join('');

    const filasRecibos = (data.recibosInforme || []).map((r: any) => `
      <tr>
        <td>${esc(r.cedula)}</td>
        <td>${esc(r.nombre_cliente)}</td>
        <td>${esc(r.numero_recibo)}</td>
        <td>${esc(r.documento_referencia)}</td>
        <td>${esc(r.tipo)}</td>
        <td>${formatFecha(r.fecha)}</td>
        <td class="monto">${formatMonto(r.monto)}</td>
      </tr>`).join('');

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>Informe Financiero de Ingresos y Cobros</title>
        <style>
          * {
            box-sizing: border-box;
          }
          body {
            font-family: Arial, Helvetica, sans-serif;
            color: #1a1a1a;
            width: 21.59cm;
            max-width: 816px;
            margin: 0 auto;
            padding: 24px;
            font-size: 12px;
          }
          .encabezado {
            text-align: center;
            margin-bottom: 20px;
            border-bottom: 2px solid #1a1a1a;
            padding-bottom: 12px;
          }
          .encabezado h1 {
            font-size: 18px;
            margin: 0 0 4px 0;
          }
          .encabezado h2 {
            font-size: 15px;
            margin: 8px 0 4px 0;
          }
          .encabezado p {
            margin: 2px 0;
            font-size: 12px;
          }
          .seccion {
            margin-bottom: 24px;
            break-inside: avoid;
          }
          .seccion h3 {
            font-size: 14px;
            background: #f0f0f0;
            padding: 6px 8px;
            margin: 0 0 8px 0;
            border-left: 4px solid #0369a1;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 11px;
          }
          th, td {
            border: 1px solid #cccccc;
            padding: 6px 8px;
            text-align: left;
          }
          th {
            background: #e5e7eb;
            font-weight: bold;
          }
          td.monto, th.monto {
            text-align: right;
          }
          tfoot td {
            font-weight: bold;
            background: #f9fafb;
          }
          tr {
            break-inside: avoid;
          }
          .vacio {
            text-align: center;
            font-style: italic;
            color: #666666;
          }
          @media print {
            body {
              width: 100%;
              padding: 0;
            }
            .seccion {
              break-inside: avoid;
            }
            tr {
              break-inside: avoid;
            }
          }
        </style>
      </head>
      <body>
        <div class="encabezado">
          <h1>${esc(data.companyName)}</h1>
          <p>Cédula: ${esc(data.cedula)} &nbsp;|&nbsp; Teléfono: ${esc(data.telefono)}</p>
          <h2>Informe Financiero de Ingresos y Cobros</h2>
          <p>Periodo: ${esc(data.fechaInicial)} al ${esc(data.fechaFinal)}</p>
          <p>Generado el: ${fechaGeneracion}</p>
        </div>

        <div class="seccion">
          <h3>Resumen por Tipo de Documento</h3>
          <table>
            <thead>
              <tr>
                <th>Tipo de Documento</th>
                <th class="monto">Monto</th>
              </tr>
            </thead>
            <tbody>
              ${filasResumenTipo || '<tr><td colspan="2" class="vacio">Sin movimientos en el periodo seleccionado</td></tr>'}
            </tbody>
            <tfoot>
              <tr>
                <td>Total General</td>
                <td class="monto">${formatMonto(totalPorTipo)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="seccion">
          <h3>Resumen por Método de Pago</h3>
          <table>
            <thead>
              <tr>
                <th>Método de Pago</th>
                <th class="monto">Monto</th>
              </tr>
            </thead>
            <tbody>
              ${filasResumenPago || '<tr><td colspan="2" class="vacio">Sin movimientos en el periodo seleccionado</td></tr>'}
            </tbody>
            <tfoot>
              <tr>
                <td>Total General</td>
                <td class="monto">${formatMonto(totalPorPago)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="seccion">
          <h3>Listado de Facturas</h3>
          <table>
            <thead>
              <tr>
                <th>Cédula</th>
                <th>Cliente</th>
                <th>Documento</th>
                <th>Tipo</th>
                <th>Fecha</th>
                <th class="monto">Monto</th>
              </tr>
            </thead>
            <tbody>
              ${filasFacturas || '<tr><td colspan="6" class="vacio">Sin facturas en el periodo seleccionado</td></tr>'}
            </tbody>
          </table>
        </div>

        <div class="seccion">
          <h3>Listado de Recibos</h3>
          <table>
            <thead>
              <tr>
                <th>Cédula</th>
                <th>Cliente</th>
                <th>Número de Recibo</th>
                <th>Documento de Referencia</th>
                <th>Tipo</th>
                <th>Fecha</th>
                <th class="monto">Monto</th>
              </tr>
            </thead>
            <tbody>
              ${filasRecibos || '<tr><td colspan="7" class="vacio">Sin recibos en el periodo seleccionado</td></tr>'}
            </tbody>
          </table>
        </div>

        <script>
          window.onload = function() {
            try {
              window.print();
            } catch (e) {
              console.log('Error al imprimir:', e);
            }
            setTimeout(function() {
              window.close();
            }, 1000);
          };
        </script>
      </body>
      </html>
    `;
  }

  construirHtmlInformeFormalTicket(data: any): string {
    const formatMonto = (monto: number) => '₡' + Math.round(monto || 0).toLocaleString('es-CR');
    const fechaGeneracion = new Date().toLocaleString('es-CR');
    const esc = (value: any) => this.escapeHtml(value);

    const totalPorTipo = (data.resumenPorTipoInforme || []).reduce((sum: number, r: any) => sum + (r.monto || 0), 0);
    const totalPorPago = (data.resumenPorPagoInforme || []).reduce((sum: number, r: any) => sum + (r.amount || 0), 0);

    const filasResumenTipo = (data.resumenPorTipoInforme || [])
      .map((r: any) => `
        <div class="fila">
          <span>${esc(r.tipo)}</span>
          <span class="monto">${formatMonto(r.monto)}</span>
        </div>`).join('') || '<div class="vacio">Sin movimientos en el periodo</div>';

    const filasResumenPago = (data.resumenPorPagoInforme || [])
      .map((r: any) => `
        <div class="fila">
          <span>${esc(r.doctype)}</span>
          <span class="monto">${formatMonto(r.amount)}</span>
        </div>`).join('') || '<div class="vacio">Sin movimientos en el periodo</div>';

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>Resumen de Totales</title>
        <style>
          @page {
            size: 80mm auto;
            margin: 0mm;
          }
          * {
            box-sizing: border-box;
          }
          body {
            font-family: 'Courier New', monospace;
            font-size: 12px;
            margin: 0;
            padding: 3mm;
            width: 74mm;
            color: #000;
            font-weight: 600;
            -webkit-font-smoothing: none;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            color-adjust: exact;
          }
          .encabezado {
            text-align: center;
            margin-bottom: 8px;
          }
          .encabezado .nombre {
            font-size: 14px;
            font-weight: 700;
          }
          .separador {
            border-bottom: 1px dashed #000;
            margin: 6px 0;
          }
          .seccion {
            margin-bottom: 8px;
          }
          .seccion h3 {
            font-size: 12px;
            font-weight: 700;
            margin: 0 0 4px 0;
          }
          .fila {
            display: flex;
            justify-content: space-between;
            gap: 4px;
            padding: 1px 0;
          }
          .fila span:first-child {
            flex: 1;
          }
          .monto {
            text-align: right;
            white-space: nowrap;
          }
          .total-row {
            display: flex;
            justify-content: space-between;
            font-weight: 700;
            border-top: 1px dashed #000;
            margin-top: 4px;
            padding-top: 4px;
          }
          .vacio {
            font-style: italic;
            text-align: center;
            padding: 4px 0;
          }
        </style>
      </head>
      <body>
        <div class="encabezado">
          <div class="nombre">${esc(data.companyName)}</div>
          <div>Cédula: ${esc(data.cedula)}</div>
          <div>Tel: ${esc(data.telefono)}</div>
          <div>Resumen de Totales</div>
          <div>Periodo: ${esc(data.fechaInicial)} al ${esc(data.fechaFinal)}</div>
          <div>Generado: ${fechaGeneracion}</div>
        </div>
        <div class="separador"></div>

        <div class="seccion">
          <h3>Por Tipo de Documento</h3>
          ${filasResumenTipo}
          <div class="total-row">
            <span>Total</span>
            <span class="monto">${formatMonto(totalPorTipo)}</span>
          </div>
        </div>

        <div class="separador"></div>

        <div class="seccion">
          <h3>Por Método de Pago</h3>
          ${filasResumenPago}
          <div class="total-row">
            <span>Total</span>
            <span class="monto">${formatMonto(totalPorPago)}</span>
          </div>
        </div>

        <script>
          window.onload = function() {
            try {
              window.print();
            } catch (e) {
              console.log('Error al imprimir:', e);
            }
            setTimeout(function() {
              window.close();
            }, 1000);
          };
        </script>
      </body>
      </html>
    `;
  }
}
