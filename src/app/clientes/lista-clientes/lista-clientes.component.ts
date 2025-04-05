import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

interface Cliente {
  codigo: string;
  nombre: string;
  direccion: string;
  telefono: string;
  email: string;
  tipoCliente: string;
  limiteCredito: number;
  saldoDisponible: number;
  diasCredito: number;
}
@Component({
  selector: 'app-lista-clientes',
  imports: [FormsModule, CommonModule, RouterModule],
  templateUrl: './lista-clientes.component.html',
  styleUrl: './lista-clientes.component.scss'
})
export class ListaClientesComponent {
  clientes: Cliente[] = [];
  filteredClientes: Cliente[] = [];
  searchTerm: string = '';
  filterType: string = 'all';

  constructor() { }

  ngOnInit(): void {
    // In a real app, you would fetch this data from a service
    this.clientes = this.getMockClientes();
    this.applyFilters();
  }

  applyFilters(): void {
    let results = this.clientes;
    
    // Apply search filter
    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      results = results.filter(cliente => 
        cliente.codigo.toLowerCase().includes(term) ||
        cliente.nombre.toLowerCase().includes(term) ||
        cliente.email.toLowerCase().includes(term) ||
        cliente.telefono.includes(term)
      );
    }
    
    // Apply type filter
    if (this.filterType !== 'all') {
      results = results.filter(cliente => cliente.tipoCliente === this.filterType);
    }
    
    this.filteredClientes = results;
  }

  // This would be replaced by an actual API call in a real application
  getMockClientes(): Cliente[] {
    return [
      {
        codigo: 'CLI001',
        nombre: 'Juan Pérez',
        direccion: 'Calle Principal 123, San José',
        telefono: '8888-1234',
        email: 'juan.perez@example.com',
        tipoCliente: 'Contado',
        limiteCredito: 100000,
        saldoDisponible: 50000,
        diasCredito: 30
      },
      {
        codigo: 'CLI002',
        nombre: 'María Rodríguez',
        direccion: 'Avenida Central 456, Alajuela',
        telefono: '8888-5678',
        email: 'maria.rodriguez@example.com',
        tipoCliente: 'Contado',
        limiteCredito: 250000,
        saldoDisponible: 150000,
        diasCredito: 45
      },
      {
        codigo: 'CLI003',
        nombre: 'Carlos Jiménez',
        direccion: 'Barrio Los Yoses, San Pedro',
        telefono: '8888-9012',
        email: 'carlos.jimenez@example.com',
        tipoCliente: 'Credito',
        limiteCredito: 500000,
        saldoDisponible: 300000,
        diasCredito: 60
      },
      {
        codigo: 'CLI004',
        nombre: 'Ana Sánchez',
        direccion: 'Residencial El Prado, Escazú',
        telefono: '8888-3456',
        email: 'ana.sanchez@example.com',
        tipoCliente: 'Contado',
        limiteCredito: 75000,
        saldoDisponible: 40000,
        diasCredito: 30
      },
      {
        codigo: 'CLI005',
        nombre: 'Roberto Mora',
        direccion: 'Condominio Vista Hermosa, Heredia',
        telefono: '8888-7890',
        email: 'roberto.mora@example.com',
        tipoCliente: 'Contado',
        limiteCredito: 200000,
        saldoDisponible: 100000,
        diasCredito: 45
      }
    ];
  }
}
