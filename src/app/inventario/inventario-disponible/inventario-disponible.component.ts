import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import { environment } from '../../../environments/environment';


@Component({
  selector: 'app-inventario-disponible',
  imports: [FormsModule, CommonModule, RouterModule, ReactiveFormsModule],
  templateUrl: './inventario-disponible.component.html',
  styleUrl: './inventario-disponible.component.scss'
})
export class InventarioDisponibleComponent implements OnInit {
  movimientoForm: FormGroup;
  inventario: any[] = [];
  filteredInventario: any[] = [];
  searchTerm: string = '';
  filterUbicacion: string = 'all';
  filterStock: string = 'all';
  companyId: number = 0;
  showMovementsModal: boolean = false;
  selectedItem: any = null;
  movements: any[] = [];
  showCreateMovementModal: boolean = false;

  itemList: any[] = [];

  showIngresoInventarioModal = false;
  busquedaArticulo: string = '';
  articulosEncontrados: any[] = [];
  articuloSeleccionado: any = null;
  ubicacionIngreso: string = '';
  cantidadIngreso: number = 1;
  detalleIngreso: string = '';
  isProcessingIngreso = false;
  mostrarErrores = false;
  isProcessingMovimiento = false;

  constructor(private supabase: SupabaseService, private storage: StorageService, private router: Router, private fb: FormBuilder) { 
    this.movimientoForm = this.fb.group({
      tipoMovimiento: ['', Validators.required],
      cantidad: [1, [Validators.required, Validators.min(1)]],
      esNotaCredito: [false],
      numeroFactura: [''],
      notas: ['']
    });
  }

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    await this.loadInventario();
    await this.loadItems();
  }
  
  async loadItems () {
    this.itemList = await this.supabase.getItemsByCompany(this.companyId);
  }
  applyFilters() {
    const term = (this.searchTerm ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

    this.filteredInventario = this.inventario.filter((item) => {
      const itemName = (item?.itemname ?? '').toString().toLowerCase().replace(/\s+/g, ' ');
      const itemId = (item?.itemid ?? '').toString().toLowerCase();
      const shelfName = (item?.shelfname ?? '').toString().toLowerCase();

      const matchesSearch =
        !term || itemName.includes(term) || itemId.includes(term);

      const matchesUbicacion =
        this.filterUbicacion === 'all' ||
        shelfName.includes((this.filterUbicacion ?? '').toString().toLowerCase());

      const quantity = Number(item?.quantity ?? 0);
      const matchesStock =
        this.filterStock === 'all' ||
        (this.filterStock === 'agotado' && quantity === 0) ||
        (this.filterStock === 'bajo' && quantity > 0 && quantity < 9) ||
        (this.filterStock === 'disponible' && quantity >= 9);

      return matchesSearch && matchesUbicacion && matchesStock;
    });
  }
  

  async loadInventario() {
    this.inventario = await this.supabase.getInventoryWithPriceByCompany(this.companyId);
    this.filteredInventario = this.inventario;
  }

  // Update your verTransacciones method
  async verTransacciones(item: any)  {
    this.selectedItem = item;
    this.showMovementsModal = true;
    this.movements = await this.supabase.getInventoryByItemAndDimensionByCompany(this.selectedItem.itemid, this.selectedItem.dimensionid , this.companyId );
  }

  closeMovementsModal() {
    this.movements = [];
    this.showMovementsModal = false;
    this.selectedItem = null;
  }

  // Update your crearMovimiento method
  crearMovimiento(item: any): void {
    this.selectedItem = item;
    this.showCreateMovementModal = true;
    this.movimientoForm = this.fb.group({
      tipoMovimiento: ['', Validators.required],
      cantidad: [1, [Validators.required, Validators.min(1)]],
      esNotaCredito: [false],
      numeroFactura: [''],
      notas: ['']
    });
  }

  // Add these methods to handle form changes
  onTipoMovimientoChange(): void {
    const tipoMovimiento = this.movimientoForm.get('tipoMovimiento')?.value;
    
    // If changed to "salida", reset credit note related fields
    if (tipoMovimiento === 'salida') {
      this.movimientoForm.patchValue({
        esNotaCredito: false,
        numeroFactura: ''
      });
    }
  }

  onNotaCreditoChange(): void {
    const esNotaCredito = this.movimientoForm.get('esNotaCredito')?.value;
    
    // If it's a credit note, make invoice number required
    if (esNotaCredito) {
      this.movimientoForm.get('numeroFactura')?.setValidators([Validators.required]);
    } else {
      this.movimientoForm.get('numeroFactura')?.clearValidators();
      this.movimientoForm.get('numeroFactura')?.setValue('');
    }
    
    this.movimientoForm.get('numeroFactura')?.updateValueAndValidity();
  }

  // Add method to close the modal
  closeCreateMovementModal(): void {
    this.showCreateMovementModal = false;
    this.selectedItem = null;
  }

  // Add method to submit the form
  async submitMovimiento() {
    if (this.movimientoForm.invalid) {
      return;
    }

    this.isProcessingMovimiento = true;

    const formData = this.movimientoForm.value;

    const movimientoData = {
      itemId: this.selectedItem.itemid,
      tipoMovimiento: formData.tipoMovimiento,
      cantidad: formData.cantidad,
      esNotaCredito: formData.esNotaCredito,
      numeroFactura: formData.numeroFactura,
      notas: formData.notas
    };

    const notas = (movimientoData.notas || '').trim();

    if (movimientoData.tipoMovimiento === 'salida') {
      const result = await this.supabase.createItemMovementWithoutDestiny(movimientoData.itemId, this.selectedItem.warehousename, this.selectedItem.locationname, this.selectedItem.shelfname, movimientoData.cantidad, this.companyId, notas);
      alert('Se ha hecho la salida del articulo: ' + this.selectedItem.itemname);
    } else if (movimientoData.tipoMovimiento === 'entrada') {
      if (movimientoData.esNotaCredito) {
        const result = await this.supabase.createReturnOrdenByCompany(movimientoData.itemId, movimientoData.numeroFactura, movimientoData.cantidad, this.companyId);
        if (result === 'Se ha hecho la devolución del artículo') {
          const notasDevolucion = notas ? `Devolución factura ${movimientoData.numeroFactura}: ${notas}` : `Devolución factura ${movimientoData.numeroFactura}`;
          const resultMov = await this.supabase.createItemMovement(movimientoData.itemId, this.selectedItem.warehousename, this.selectedItem.locationname, this.selectedItem.shelfname, movimientoData.cantidad, this.companyId, notasDevolucion);
          alert(result);
        } else {
          alert(result);
        }
      } else {
        const result = await this.supabase.createItemMovement(movimientoData.itemId, this.selectedItem.warehousename, this.selectedItem.locationname, this.selectedItem.shelfname, movimientoData.cantidad, this.companyId, notas);
        alert('Se ha ingresado el materia de manera correcta')
      }
    }
    this.isProcessingMovimiento = false;
    this.closeCreateMovementModal();
    await this.loadInventario();
  }

  abrirModalIngresoInventario() {
    this.showIngresoInventarioModal = true;
    this.limpiarFormularioIngreso();
  }

  cerrarModalIngresoInventario() {
    this.showIngresoInventarioModal = false;
    this.limpiarFormularioIngreso();
  }
  
  limpiarFormularioIngreso() {
    this.busquedaArticulo = '';
    this.articulosEncontrados = [];
    this.articuloSeleccionado = null;
    this.ubicacionIngreso = '';
    this.cantidadIngreso = 1;
    this.detalleIngreso = '';
    this.mostrarErrores = false;
  }

  limpiarArticuloSeleccionado() {
    this.articuloSeleccionado = null;
    this.busquedaArticulo = '';
    this.articulosEncontrados = [];
  }

  async buscarArticulos() {
    if (!this.busquedaArticulo || this.busquedaArticulo.length < 2) {
      this.articulosEncontrados = [];
      return;
    }
    
    try {
      // Buscar artículos por código o nombre
      const termino = this.busquedaArticulo.toLowerCase();
      this.articulosEncontrados = this.itemList.filter(item => 
        item.itemid.toLowerCase().includes(termino) || 
        item.itemname.toLowerCase().includes(termino)
      ).slice(0, 10); // Limitar a 10 resultados
    } catch (error) {
      console.error('Error al buscar artículos:', error);
      this.articulosEncontrados = [];
    }
  }

  seleccionarArticulo(articulo: any) {
    this.articuloSeleccionado = articulo;
    this.busquedaArticulo = '';
    this.articulosEncontrados = [];
  }

  esFormularioValido(): boolean {
    return !!(
      this.articuloSeleccionado && 
      this.ubicacionIngreso && 
      this.cantidadIngreso && 
      this.cantidadIngreso > 0
    );
  }

  async guardarIngresoInventario() {
    if (!this.esFormularioValido()) {
      this.mostrarErrores = true;
      return;
    }
    
    this.isProcessingIngreso = true;
    
    try {
      const ingresoData = {
        itemId: this.articuloSeleccionado.itemid,
        shelfname: this.ubicacionIngreso,
        quantity: this.cantidadIngreso,
        notes: this.detalleIngreso || 'Ingreso de inventario'
      };
      
      // Llamar al servicio para guardar el ingreso
      const result = await this.supabase.createItemMovement(
        ingresoData.itemId, 
        environment.ALMACEN, 
        environment.UBICACION, 
        this.ubicacionIngreso, 
        ingresoData.quantity, 
        this.companyId,
        ingresoData.notes
      );
      
      alert('Inventario ingresado correctamente');
      this.cerrarModalIngresoInventario();
      await this.loadInventario(); // Recargar el inventario para mostrar los cambios
    } catch (error) {
      alert('Error al ingresar inventario');
    } finally {
      this.isProcessingIngreso = false;
    }
  }
}
