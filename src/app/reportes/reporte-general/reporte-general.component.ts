import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import { Routes } from '@angular/router';
import { Chart, registerables } from 'chart.js';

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

  montoEfectivo: number = 0;
  montoTarjeta: number = 0;
  montoSinpe: number = 0;
  montoTransferencia: number = 0;

  totalInventario: number = 0;
  inventarioPorCategoria: any[] = [];

  isLoading: boolean = false;

  ventasPorCategoria: any[] = [];
  private chart: any;
  
  constructor(private supabase: SupabaseService, private storage: StorageService) {
    Chart.register(...registerables);
  }

  async ngOnInit() {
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

      this.totalSalesByType = [];
      this.totalPaymentsByType = [];

      if (this.opcionFecha === 'hoy') {
        this.selectedDate = new Date().toISOString().split('T')[0];
      } else if (this.opcionFecha === 'ayer') {
        const ayer = new Date();
        ayer.setDate(ayer.getDate() - 1);
        this.selectedDate = ayer.toISOString().split('T')[0];
      } else if (this.opcionFecha === 'semana') {
        const semana = new Date();
        semana.setDate(semana.getDate() - 7);
        this.selectedDate = semana.toISOString().split('T')[0];
      } else if (this.opcionFecha === 'mes') {
        const mes = new Date();
        mes.setMonth(mes.getMonth() - 1);
        this.selectedDate = mes.toISOString().split('T')[0];
      } else if (this.opcionFecha ==='anio') {
        const anio = new Date();
        anio.setFullYear(anio.getFullYear() - 1);
        this.selectedDate = anio.toISOString().split('T')[0];
      }
      
      this.totalSalesByType = await this.supabase.getTotalSalesForDateByCompany(this.customerId, this.selectedDate, this.companyId, this.opcionFecha);
      this.totalPaymentsByType = await this.supabase.getTotalPaymentForDateByCompany(this.customerId, this.selectedDate, this.companyId, this.opcionFecha);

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
        } else if (payment.doctype === 'Sinpe') {
          this.montoSinpe = payment.amount;
        } else if (payment.doctype === 'Transferencia') {
          this.montoTransferencia = payment.amount;
        }
      }

      this.ventasPorCategoria = await this.supabase.getTotalSalesByCategoryByCompany(this.customerId, this.selectedDate, this.companyId, this.opcionFecha);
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
  }

  crearGraficoVentasPorCategoria() {
    const ctx = document.getElementById('ventasPorCategoriaChart') as HTMLCanvasElement;
    
    if (this.chart) {
      this.chart.destroy();
    }

    this.chart = new Chart(ctx, {
      type: 'pie',
      data: {
        labels: this.ventasPorCategoria.map(item => item.itemcategory),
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
              color: '#9CA3AF' // text-gray-400
            }
          },
          tooltip: {
            callbacks: {
              label: function(tooltipItem: any) {
                const label = tooltipItem.dataset.label || '';
                const value = tooltipItem.dataset.raw;
                return `${label}: ₡${value.toLocaleString()}`;
              }
            }
          }
        }
      }
    });
  }
}
