import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { SupabaseService } from '../../../supabase.service';
import { StorageService } from '../../../storage.service';
import { environment } from '../../../../environments/environment';
import { construirHtmlTicketTomaFisica, abrirVentanaTicket, escribirTicketTomaFisica } from '../stock-count-ticket.util';

@Component({
  selector: 'app-toma-fisica-detalle',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './toma-fisica-detalle.component.html',
  styleUrl: './toma-fisica-detalle.component.scss'
})
export class TomaFisicaDetalleComponent implements OnInit {
  stockCountId: number = 0;
  companyId: number = 0;
  userEmail: string = '';

  stockCountHeader: any | null = null;
  batches: any[] = [];
  batchDetails: Record<number, any[]> = {};
  pendingBatch: { stockcountbatchid: number, items: { itemid: string, itemname: string, systemquantity: number, countedquantity: number | null }[] } | null = null;

  requestedQuantity: number = 20;
  isRequestingBatch = false;
  isSaving = false;
  isClosing = false;

  constructor(
    private supabase: SupabaseService,
    private storage: StorageService,
    private route: ActivatedRoute,
    private router: Router
  ) { }

  async ngOnInit() {
    this.stockCountId = Number(this.route.snapshot.paramMap.get('stockCountId'));
    this.companyId = this.storage.getItem('companyId');
    this.userEmail = (await this.supabase.getUserId()) ?? '';
    await this.cargarEstado();
  }

  async cargarEstado() {
    const historyRows = await this.supabase.getStockCountsByCompany(this.companyId);
    this.stockCountHeader = historyRows.find((row: any) => row.stockcountid === this.stockCountId) ?? null;
    this.batches = await this.supabase.getStockCountBatches(this.stockCountId);

    const ultimoLote = this.batches.at(-1);
    if (ultimoLote && ultimoLote.savedat == null) {
      const detalle = await this.supabase.getStockCountBatchDetail(ultimoLote.stockcountbatchid);
      this.pendingBatch = {
        stockcountbatchid: ultimoLote.stockcountbatchid,
        items: detalle.map((item: any) => ({
          itemid: item.itemid,
          itemname: item.itemname,
          systemquantity: item.systemquantity,
          countedquantity: null
        }))
      };
    } else {
      this.pendingBatch = null;
    }
  }

  get lotesGuardados(): any[] {
    return this.batches.filter((batch: any) => batch.savedat != null);
  }

  marcarSinCambio(item: { systemquantity: number, countedquantity: number | null }) {
    item.countedquantity = item.systemquantity;
  }

  reimprimirTicket() {
    if (!this.pendingBatch || !this.stockCountHeader) { return; }

    const ventana = abrirVentanaTicket();
    if (!ventana) { return; }

    const batchNumber = this.batches.find(b => b.stockcountbatchid === this.pendingBatch!.stockcountbatchid)?.batchnumber ?? 0;
    const html = construirHtmlTicketTomaFisica(this.stockCountHeader.itemcategoryname, batchNumber, this.pendingBatch.items);
    escribirTicketTomaFisica(ventana, html);
  }

  async verDetalleLote(batchId: number) {
    if (!this.batchDetails[batchId]) {
      try {
        this.batchDetails[batchId] = await this.supabase.getStockCountBatchDetail(batchId);
      } catch (error) {
        console.error('Error al cargar el detalle del lote:', error);
        alert('Ocurrió un error al cargar el detalle del lote. Intenta de nuevo.');
      }
    }
  }

  get puedeCerrar(): boolean {
    return this.stockCountHeader?.status === 'Abierta' && this.pendingBatch === null;
  }

  async solicitarNuevoLote() {
    if (this.requestedQuantity < 1 || this.pendingBatch) { return; }

    const ventana = abrirVentanaTicket();
    if (!ventana) { return; }
    let ticketWritten = false;

    this.isRequestingBatch = true;
    try {
      const candidatos = await this.supabase.getItemsForStockCountBatch(
        this.companyId, this.stockCountHeader.itemcategoryid, this.stockCountId,
        environment.ALMACEN, environment.UBICACION, environment.ESTANTE, this.requestedQuantity
      );
      if (candidatos.length === 0) {
        alert('No quedan artículos pendientes por contar en esta categoría.');
        return;
      }

      const itemIds = candidatos.map((c: any) => c.itemid);
      const systemQuantities = candidatos.map((c: any) => c.systemquantity);
      await this.supabase.createStockCountBatch(this.stockCountId, this.requestedQuantity, this.userEmail, itemIds, systemQuantities);

      const siguienteNumero = (this.batches.at(-1)?.batchnumber ?? 0) + 1;
      const html = construirHtmlTicketTomaFisica(this.stockCountHeader.itemcategoryname, siguienteNumero, candidatos);
      escribirTicketTomaFisica(ventana, html);
      ticketWritten = true;

      await this.cargarEstado();
    } catch (error) {
      console.error('Error al pedir el nuevo lote:', error);
      alert('Ocurrió un error al pedir el nuevo lote. Intenta de nuevo.');
      try {
        await this.cargarEstado();
      } catch { /* ignore */ }
    } finally {
      if (!ticketWritten) {
        try { ventana.close(); } catch { /* ignore */ }
      }
      this.isRequestingBatch = false;
    }
  }

  async guardarConteo() {
    if (!this.pendingBatch) { return; }
    const incompletos = this.pendingBatch.items.some(i => i.countedquantity === null || i.countedquantity === undefined);
    if (incompletos) {
      alert('Debe ingresar la cantidad contada de todos los artículos antes de guardar.');
      return;
    }
    this.isSaving = true;
    try {
      const itemIds = this.pendingBatch.items.map(i => i.itemid);
      const countedQuantities = this.pendingBatch.items.map(i => i.countedquantity as number);
      await this.supabase.saveStockCountBatch(
        this.pendingBatch.stockcountbatchid,
        environment.ALMACEN, environment.UBICACION, environment.ESTANTE,
        itemIds, countedQuantities
      );
      await this.cargarEstado();
    } catch (error) {
      console.error('Error al guardar el conteo:', error);
      alert('Ocurrió un error al guardar el conteo. Intenta de nuevo.');
    } finally {
      this.isSaving = false;
    }
  }

  async cerrarTomaFisica() {
    if (!this.puedeCerrar || !confirm('¿Cerrar esta toma física? No se podrá seguir contando en esta categoría hasta abrir una nueva.')) { return; }
    this.isClosing = true;
    try {
      await this.supabase.closeStockCount(this.stockCountId, this.userEmail);
      await this.cargarEstado();
    } catch (error) {
      console.error('Error al cerrar la toma física:', error);
      alert('Ocurrió un error al cerrar la toma física. Intenta de nuevo.');
    } finally {
      this.isClosing = false;
    }
  }
}
