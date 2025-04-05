import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';

interface Cliente {
  codigo: string;
  nombre: string;
  direccion: string;
  telefono: string;
  email: string;
  tipoCliente: string;
  limiteCredito: number;
  diasCredito: number;
}

@Component({
  selector: 'app-crear-cliente',
  imports: [FormsModule, CommonModule, RouterModule],
  templateUrl: './crear-cliente.component.html',
  styleUrls: ['./crear-cliente.component.scss']
})
export class CrearClienteComponent implements OnInit {
  cliente: Cliente = {
    codigo: '',
    nombre: '',
    direccion: '',
    telefono: '',
    email: '',
    tipoCliente: 'regular',
    limiteCredito: 0,
    diasCredito: 0
  };

  constructor(private router: Router) { }

  ngOnInit(): void {
    // You could generate a unique code here or fetch initial data if needed
  }

  onSubmit(): void {
    // Here you would typically call a service to save the client
    console.log('Cliente a guardar:', this.cliente);
    
    // For now, we'll just simulate a successful save and navigate back
    alert('Cliente guardado exitosamente');
    this.router.navigate(['/clientes/clientes-opciones']);
  }
}


