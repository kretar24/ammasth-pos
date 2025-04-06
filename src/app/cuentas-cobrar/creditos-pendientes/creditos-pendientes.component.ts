import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';

interface Credito {
  id: number;
  codigoCliente: string;
  nombreCliente: string;
  cantidadProductos: number;
  saldoOriginal: number;
  saldoPendiente: number;
  fechaVencimiento: Date;
  estado: 'vigente' | 'vencido' | 'proximo';
}

@Component({
  selector: 'app-creditos-pendientes',
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './creditos-pendientes.component.html',
  styleUrl: './creditos-pendientes.component.scss'
})
export class CreditosPendientesComponent implements OnInit {
  creditos: Credito[] = [];
  filteredCreditos: Credito[] = [];
  searchTerm: string = '';
  filterStatus: string = 'all';

  constructor(private router: Router) { }

  ngOnInit(): void {
    // Aquí cargarías los datos de créditos desde tu servicio
    // Por ahora, usamos datos de ejemplo
    this.creditos = [
      {
        id: 1,
        codigoCliente: 'CLI001',
        nombreCliente: 'Juan Pérez',
        cantidadProductos: 5,
        saldoOriginal: 250000,
        saldoPendiente: 175000,
        fechaVencimiento: new Date(2023, 11, 20), // 20 de diciembre de 2023
        estado: 'vigente'
      },
      {
        id: 2,
        codigoCliente: 'CLI005',
        nombreCliente: 'Laura Gómez',
        cantidadProductos: 2,
        saldoOriginal: 120000,
        saldoPendiente: 80000,
        fechaVencimiento: new Date(2023, 10, 10), // 10 de noviembre de 2023
        estado: 'vencido'
      },
      {
        id: 3,
        codigoCliente: 'CLI008',
        nombreCliente: 'Roberto Méndez',
        cantidadProductos: 3,
        saldoOriginal: 180000,
        saldoPendiente: 150000,
        fechaVencimiento: new Date(2023, 11, 28), // 28 de diciembre de 2023
        estado: 'proximo'
      },
      {
        id: 4,
        codigoCliente: 'CLI012',
        nombreCliente: 'Patricia Vargas',
        cantidadProductos: 7,
        saldoOriginal: 350000,
        saldoPendiente: 280000,
        fechaVencimiento: new Date(2024, 0, 10), // 10 de enero de 2024
        estado: 'vigente'
      }
    ];
    
    this.applyFilters();
  }
  
  applyFilters(): void {
    this.filteredCreditos = this.creditos.filter(credito => {
      // Filtro por término de búsqueda
      const matchesSearch = !this.searchTerm || 
        credito.nombreCliente.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        credito.codigoCliente.toLowerCase().includes(this.searchTerm.toLowerCase());
      
      // Filtro por estado
      const matchesStatus = this.filterStatus === 'all' || credito.estado === this.filterStatus;
      
      return matchesSearch && matchesStatus;
    });
  }
  
  crearAdelanto(credito: Credito): void {
    // Navegar a la página de creación de adelanto
    console.log('Crear adelanto para:', credito);
    // this.router.navigate(['/cuentas-cobrar/creditos/adelanto', credito.id]);
  }
  
  verDetalle(credito: Credito): void {
    // Navegar a la página de detalle
    console.log('Ver detalle de:', credito);
    // this.router.navigate(['/cuentas-cobrar/creditos/detalle', credito.id]);
  }

}
