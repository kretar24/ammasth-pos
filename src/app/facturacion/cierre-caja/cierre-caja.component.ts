import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-cierre-caja',
  imports: [CommonModule, FormsModule],
  templateUrl: './cierre-caja.component.html',
  styleUrl: './cierre-caja.component.scss'
})
export class CierreCajaComponent {
currentDate: string | number | Date | undefined;
companyId: number = 0;
salesList: any[] = [];
montoCredito: number = 0;
montoContado: number = 0;
montoApartado: number = 0;
contador20mil: number = 0;
contador10mil: number = 0;
contador5mil: number = 0;
contador2mil: number = 0;
contador1mil: number = 0;
contador500: number = 0;
contador200: number = 0;
contador100: number = 0;
contador50: number = 0;
contador25: number = 0;
contador10: number = 0;
contador5: number = 0;

constructor(private supabase: SupabaseService, private storage: StorageService, private route: Router) { }

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    await this.loadSales();
  }

  async loadSales() {
    this.salesList = await this.supabase.getSalesForDayByCompany(this.companyId);

    for (const sale of this.salesList) {
      if (sale.doctype == 'Factura Crédito')
        this.montoCredito = sale.amount;
      else if (sale.doctype == 'Factura Contado')
        this.montoContado = sale.amount;
    }
  }
}
