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
      this.storage.setItem('companyId', await this.supabase.getUserCompany());
      alert('Ingreso exitoso');

      await this.router.navigate(['/dashboard']);
    }
  }
}
