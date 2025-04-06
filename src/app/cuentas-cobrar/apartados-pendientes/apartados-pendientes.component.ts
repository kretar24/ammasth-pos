import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';

interface Apartado {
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
  selector: 'app-apartados-pendientes',
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './apartados-pendientes.component.html',
  styleUrl: './apartados-pendientes.component.scss'
})
export class ApartadosPendientesComponent implements OnInit {
  apartados: Apartado[] = [];
  filteredApartados: Apartado[] = [];
  searchTerm: string = '';
  filterStatus: string = 'all';

  constructor(private router: Router) { }

  ngOnInit(): void {
    // Aquí cargarías los datos de apartados desde tu servicio
    // Por ahora, usamos datos de ejemplo
    this.apartados = [
      {
        id: 1,
        codigoCliente: 'CLI001',
        nombreCliente: 'Juan Pérez',
        cantidadProductos: 3,
        saldoOriginal: 150000,
        saldoPendiente: 75000,
        fechaVencimiento: new Date(2023, 11, 15), // 15 de diciembre de 2023
        estado: 'vigente'
      },
      {
        id: 2,
        codigoCliente: 'CLI002',
        nombreCliente: 'María Rodríguez',
        cantidadProductos: 1,
        saldoOriginal: 85000,
        saldoPendiente: 45000,
        fechaVencimiento: new Date(2023, 10, 5), // 5 de noviembre de 2023
        estado: 'vencido'
      },
      {
        id: 3,
        codigoCliente: 'CLI003',
        nombreCliente: 'Carlos Sánchez',
        cantidadProductos: 2,
        saldoOriginal: 120000,
        saldoPendiente: 90000,
        fechaVencimiento: new Date(2023, 11, 30), // 30 de diciembre de 2023
        estado: 'proximo'
      },
      {
        id: 4,
        codigoCliente: 'CLI004',
        nombreCliente: 'Ana Jiménez',
        cantidadProductos: 4,
        saldoOriginal: 200000,
        saldoPendiente: 150000,
        fechaVencimiento: new Date(2024, 0, 15), // 15 de enero de 2024
        estado: 'vigente'
      }
    ];
    
    this.applyFilters();
  }
  
  applyFilters(): void {
    this.filteredApartados = this.apartados.filter(apartado => {
      // Filtro por término de búsqueda
      const matchesSearch = !this.searchTerm || 
        apartado.nombreCliente.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        apartado.codigoCliente.toLowerCase().includes(this.searchTerm.toLowerCase());
      
      // Filtro por estado
      const matchesStatus = this.filterStatus === 'all' || apartado.estado === this.filterStatus;
      
      return matchesSearch && matchesStatus;
    });
  }
  
  crearAdelanto(apartado: Apartado): void {
    // Navegar a la página de creación de adelanto
    console.log('Crear adelanto para:', apartado);
    // this.router.navigate(['/cuentas-cobrar/apartados/adelanto', apartado.id]);
  }
  
  verDetalle(apartado: Apartado): void {
    // Navegar a la página de detalle
    console.log('Ver detalle de:', apartado);
    // this.router.navigate(['/cuentas-cobrar/apartados/detalle', apartado.id]);
  }

}
