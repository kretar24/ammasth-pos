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
    this.applyFilters();
  }

  
  applyFilters(): void {
    this.filteredInventario = this.inventario;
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
  }

  // Update your verTransacciones method
  async verTransacciones(item: any)  {
    this.selectedItem = item;
    this.showMovementsModal = true;
    this.movements = await this.supabase.getInventoryByItemAndDimensionByCompany(this.selectedItem.itemid, 206, this.companyId );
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
  submitMovimiento(): void {
    if (this.movimientoForm.invalid) {
      return;
    }

    const formData = this.movimientoForm.value;
    
    // Prepare the data to send to your service
    const movimientoData = {
      itemId: this.selectedItem.itemid,
      tipoMovimiento: formData.tipoMovimiento,
      cantidad: formData.tipoMovimiento === 'entrada' ? formData.cantidad : -formData.cantidad, // Negative for outgoing
      esNotaCredito: formData.esNotaCredito,
      numeroFactura: formData.numeroFactura,
      notas: formData.notas
    };

    // Call your service to process the movement
    // this.inventarioService.createMovimiento(movimientoData).subscribe(
    //   (response) => {
    //     console.log('Movimiento creado exitosamente', response);
    //     this.closeCreateMovementModal();
    //     // Refresh inventory data
    //     this.loadInventario();
    //   },
    //   (error) => {
    //     console.error('Error al crear movimiento:', error);
    //     // Handle error, show message to user
    //   }
    // );
    
    // For now, just log and close
    console.log('Movimiento a crear:', movimientoData);
    this.closeCreateMovementModal();
  }
}
