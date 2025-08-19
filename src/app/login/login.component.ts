import { NgFor, NgIf } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Router } from '@angular/router';
import { SupabaseService } from '../supabase.service';
import { StorageService } from '../storage.service';
@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent {
  username: string = '';
  password: string = '';

  constructor(private supabase: SupabaseService, private storage: StorageService, private router: Router) {}

  ngOnInit() {
    this.storage.clear();
    if (this.supabase.getUserId() !== null) {
      this.supabase.signOut()
    }
  }

  async onLogin() {
    const result = await this.supabase.signIn(this.username, this.password,);
    if (result.error) {
      console.error(result.error);
      alert('Error al iniciar sesión');
    } else {
      const companyId = await this.supabase.getUserCompany();
      const info = await this.supabase.getCompanyInfo(companyId);
      
      this.storage.setItem('companyName', info[0].companyname);
      this.storage.setItem('cedula', info[0].cedula);
      this.storage.setItem('telefono', info[0].telefono);
      this.storage.setItem('leyendaFactura', info[0].leyendafactura);
      this.storage.setItem('diasApartado', info[0].diasapartado);
      this.storage.setItem('nombreFactura', info[0].nombrefactura);
      this.storage.setItem('calculaiva', info[0].calculaiva);
      this.storage.setItem('companyId', companyId);
      alert('Ingreso exitoso');

      await this.router.navigate(['/dashboard']);
    }
  }
}
