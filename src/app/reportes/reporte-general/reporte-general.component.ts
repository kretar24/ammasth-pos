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
  totalSales: number = 0;
  customerId: number = 0;
  montoContado: number = 0;
  montoCredito: number = 0;
  montoApartado: number = 0;

  inventarioPorCategoria = [
    { categoria: 'Electrónicos', unidades: 45, porcentaje: 70 },
    { categoria: 'Ropa', unidades: 32, porcentaje: 55 },
    { categoria: 'Accesorios', unidades: 28, porcentaje: 40 },
    { categoria: 'Calzado', unidades: 20, porcentaje: 30 },
    { categoria: 'Otros', unidades: 15, porcentaje: 25 }
  ];

  constructor(private supabase: SupabaseService, private storage: StorageService) {}

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    await this.filtrarInformacion();
  }

  async filtrarInformacion() {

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
    debugger;
    this.totalSalesByType = await this.supabase.getTotalSalesForDateByCompany(this.customerId, this.selectedDate, this.companyId)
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
  }
}
