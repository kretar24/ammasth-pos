import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';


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
  }

  
  applyFilters() {
    this.filteredInventario = this.inventario.filter(item => {
      const matchesSearch = !this.searchTerm ||
        item.itemname.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        item.itemid.toLowerCase().includes(this.searchTerm.toLowerCase());

        const matchesUbicacion = this.filterUbicacion === 'all' ||
          item.shelfname.toLowerCase().includes(this.filterUbicacion.toLowerCase());

         return matchesSearch && matchesUbicacion;
    });
    // filter(item => {
    //   // Filtro por término de búsqueda
    //   const matchesSearch = !this.searchTerm || 
    //     item.nombre.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
    //     item.codigo.toLowerCase().includes(this.searchTerm.toLowerCase());
      
    //   // Filtro por ubicación
    //   const matchesUbicacion = this.filterUbicacion === 'all' || 
    //     item.ubicacion.toLowerCase().includes(this.filterUbicacion.toLowerCase());
      
    //   // Filtro por estado de stock
    //   const matchesStock = this.filterStock === 'all' || item.estado === this.filterStock;
      
    //   return matchesSearch && matchesUbicacion && matchesStock;
    // });
  }
  

  async loadInventario() {
    this.inventario = await this.supabase.getInventoryByCompany(this.companyId);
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
    const formData = this.movimientoForm.value;

    const movimientoData = {
      itemId: this.selectedItem.itemid,
      tipoMovimiento: formData.tipoMovimiento,
      cantidad: formData.cantidad,
      esNotaCredito: formData.esNotaCredito,
      numeroFactura: formData.numeroFactura,
      notas: formData.notas
    };

    if (movimientoData.tipoMovimiento === 'salida') {
      const result = await this.supabase.createItemMovementWithoutDestiny(movimientoData.itemId, this.selectedItem.warehousename, this.selectedItem.locationname, this.selectedItem.shelfname, movimientoData.cantidad, this.companyId);
      alert('Se ha hecho la salida del articulo: ' + this.selectedItem.itemname);
    } else if (movimientoData.tipoMovimiento === 'entrada') {
      if (movimientoData.esNotaCredito) {
        const result = await this.supabase.createReturnOrdenByCompany(movimientoData.itemId, movimientoData.numeroFactura, movimientoData.cantidad, this.companyId);
        if (result === 'Se ha hecho la devolución del artículo') {
          const resultMov = await this.supabase.createItemMovement(movimientoData.itemId, this.selectedItem.warehousename, this.selectedItem.locationname, this.selectedItem.shelfname, movimientoData.cantidad, this.companyId);
          alert(result);
        } else {
          alert(result);
        }
      } else {
        const result = await this.supabase.createItemMovement(movimientoData.itemId, this.selectedItem.warehousename, this.selectedItem.locationname, this.selectedItem.shelfname, movimientoData.cantidad, this.companyId);
      }
    }

  }
}
