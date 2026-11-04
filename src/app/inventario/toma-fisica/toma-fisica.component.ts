import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import { environment } from '../../../environments/environment';
import { construirHtmlTicketTomaFisica, abrirVentanaTicket, escribirTicketTomaFisica } from './stock-count-ticket.util';

@Component({
  selector: 'app-toma-fisica',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './toma-fisica.component.html',
  styleUrl: './toma-fisica.component.scss'
})
export class TomaFisicaComponent implements OnInit {
  companyId: number = 0;
  userEmail: string = '';

  categories: any[] = [];
  selectedCategoryId: number | null = null;

  openStockCount: { stockcountid: number, openedat: string, openedbyemail: string } | null = null;

  requestedQuantity: number = 20;

  isChecking = false;
  isCreating = false;

  historyRows: any[] = [];
  historyCategoryFilter: number | 'all' = 'all';
  historyStatusFilter: 'all' | 'Abierta' | 'Cerrada' = 'all';

  constructor(private supabase: SupabaseService, private storage: StorageService, private router: Router) { }

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    this.categories = await this.supabase.getItemCategoryByCompany(this.companyId);
    this.userEmail = (await this.supabase.getUserId()) ?? '';
    this.historyRows = await this.supabase.getStockCountsByCompany(this.companyId);
  }

  async onCategoryChange() {
    if (this.selectedCategoryId === null) {
      this.openStockCount = null;
      return;
    }
    this.isChecking = true;
    try {
      const rows = await this.supabase.getOpenStockCountByCategory(this.companyId, this.selectedCategoryId);
      this.openStockCount = rows[0] ?? null;
    } finally {
      this.isChecking = false;
    }
  }

  continuarTomaAbierta() {
    this.router.navigate(['/inventario-opciones/toma-fisica', this.openStockCount!.stockcountid]);
  }

  get historyFiltered(): any[] {
    return this.historyRows.filter((row) => {
      const matchesCategory =
        this.historyCategoryFilter === 'all' || row.itemcategoryid === this.historyCategoryFilter;
      const matchesStatus =
        this.historyStatusFilter === 'all' || row.status === this.historyStatusFilter;
      return matchesCategory && matchesStatus;
    });
  }

  async iniciarTomaFisica() {
    if (!this.selectedCategoryId || this.requestedQuantity < 1 || this.openStockCount) { return; }

    const ventana = abrirVentanaTicket();
    if (!ventana) { return; }
    let ticketWritten = false;

    this.isCreating = true;
    try {
      const candidatos = await this.supabase.getItemsForStockCountBatch(
        this.companyId, this.selectedCategoryId, -1,
        environment.ALMACEN, environment.UBICACION, environment.ESTANTE, this.requestedQuantity
      );
      if (candidatos.length === 0) {
        alert('No hay artículos con existencia para contar en esta categoría.');
        return;
      }

      let stockCountId: number;
      try {
        stockCountId = await this.supabase.createStockCount(this.companyId, this.selectedCategoryId, this.userEmail);
      } catch (e: any) {
        if (e?.code === '23505') {
          alert('Ya existe una toma física abierta para esta categoría.');
          await this.onCategoryChange();
          return;
        }
        throw e;
      }

      const itemIds = candidatos.map((c: any) => c.itemid);
      const systemQuantities = candidatos.map((c: any) => c.systemquantity);
      await this.supabase.createStockCountBatch(stockCountId, this.requestedQuantity, this.userEmail, itemIds, systemQuantities);

      const categoryName = this.categories.find((c: any) => c.itemcategoryid === this.selectedCategoryId)?.itemcategoryname ?? '';
      const html = construirHtmlTicketTomaFisica(categoryName, 1, candidatos);
      escribirTicketTomaFisica(ventana, html);
      ticketWritten = true;

      this.router.navigate(['/inventario-opciones/toma-fisica', stockCountId]);
    } catch (error) {
      console.error('Error al iniciar la toma física:', error);
      alert('Ocurrió un error al iniciar la toma física. Intenta de nuevo.');
    } finally {
      if (!ticketWritten) {
        try { ventana.close(); } catch { /* ignore */ }
      }
      this.isCreating = false;
    }
  }
}
