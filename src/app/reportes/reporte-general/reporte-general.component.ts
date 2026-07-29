import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import { Routes } from '@angular/router';
import { Chart, registerables } from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';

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

  ventasPorCategoria: any[] = [];

  inventWithPriceAndCategory: any[] = [];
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

  private chart: any;
  
  constructor(private supabase: SupabaseService, private storage: StorageService) {
    Chart.register(...registerables, ChartDataLabels);
  }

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
      this.crearGraficoVentasPorCategoria();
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
      
    // Calcular datos agrupados por categoría
    this.calcularCategoriasPrecio();
  }

  crearGraficoVentasPorCategoria() {
    const ctx = document.getElementById('ventasPorCategoriaChart') as HTMLCanvasElement;
    
    if (this.chart) {
      this.chart.destroy();
    }

    this.chart = new Chart(ctx, {
      type: 'pie',
      data: {
        // Modificar las etiquetas para incluir el monto
        labels: this.ventasPorCategoria.map(item => `${item.itemcategory}\n₡${item.amount.toLocaleString()}`),
        datasets: [{
          data: this.ventasPorCategoria.map(item => item.amount),
          backgroundColor: [
            'rgba(255, 99, 132, 0.8)',
            'rgba(54, 162, 235, 0.8)',
            'rgba(255, 206, 86, 0.8)',
            'rgba(75, 192, 192, 0.8)',
            'rgba(153, 102, 255, 0.8)',
            'rgba(255, 159, 64, 0.8)'
          ],
          borderColor: [
            'rgba(255, 99, 132, 1)',
            'rgba(54, 162, 235, 1)',
            'rgba(255, 206, 86, 1)',
            'rgba(75, 192, 192, 1)',
            'rgba(153, 102, 255, 1)',
            'rgba(255, 159, 64, 1)'
          ],
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: {
              color: '#9CA3AF', // text-gray-400
              // Ajustar el padding para mejor legibilidad
              padding: 10,
              font: {
                size: 12
              }
            }
          },
          tooltip: {
            callbacks: {
              label: function(tooltipItem: any) {
                const category = tooltipItem.label.split('\n')[0];
                const value = tooltipItem.parsed;
                const percentage = ((value / tooltipItem.dataset.data.reduce((a: number, b: number) => a + b, 0)) * 100).toFixed(1);
                return `${category}: ₡${value.toLocaleString()} (${percentage}%)`;
              }
            }
          },
          // Agregar etiquetas dentro del gráfico
          datalabels: {
            color: '#FFFFFF',
            font: {
              weight: 'bold',
              size: 12
            },
            formatter: (value: number, ctx: any) => {
              const percentage = ((value / ctx.dataset.data.reduce((a: number, b: number) => a + b, 0)) * 100).toFixed(1);
              return `₡${value.toLocaleString()}\n${percentage}%`;
            }
          }
        }
      }
    });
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
    return this.inventWithPriceAndCategory.reduce((total, articulo) => total + (articulo.total * articulo.invent), 0).toFixed(2);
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
}
