import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { FormGroup, FormBuilder, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';


@Component({
  selector: 'app-crear-cliente',
  imports: [CommonModule, RouterModule, FormsModule, ReactiveFormsModule],
  templateUrl: './crear-cliente.component.html',
  styleUrls: ['./crear-cliente.component.scss']
})
export class CrearClienteComponent implements OnInit {
  clientesForm: FormGroup;
  tiposClientes: any[] = [];
  companyId: number = 0;


  constructor(
    private supabase: SupabaseService, 
    private storage: StorageService, 
    private router: Router,
    private fb: FormBuilder) { 

    this.clientesForm = this.fb.group({
      cedula: ['', Validators.required],
      nombre: ['', Validators.required],
      direccion: ['', Validators.required],
      telefono: ['', Validators.required],
      tipoCliente: [0, [Validators.required, Validators.min(0)]],
      limiteCredito: [0, [Validators.required, Validators.min(0)]],
      limiteCreditoDias: [0, [Validators.required, Validators.min(0)]],
    });
  }

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    await this.loadTiposClientes();
  }

  async loadTiposClientes() {
    this.tiposClientes = await this.supabase.loadCustomerType(this.companyId)
  }

  async onSubmit() {
    if (this.clientesForm.valid) {
      const result = await this.supabase.saveCustomerWithCredit(
        this.clientesForm.value.nombre,
        this.clientesForm.value.tipoCliente,
        1, 
        3,
        this.clientesForm.value.telefono,
        '',
        this.clientesForm.value.direccion,
        this.clientesForm.value.limiteCredito,
        this.clientesForm.value.limiteCreditoDias,
        this.clientesForm.value.cedula,
        this.companyId
      )

      alert(result);
    }
    alert('Cliente guardado exitosamente');
    this.clientesForm.reset();
  }
}


