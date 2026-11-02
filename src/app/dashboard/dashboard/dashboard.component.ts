import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';

@Component({
  selector: 'app-dashboard',
  imports: [CommonModule, RouterModule],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements OnInit {

  companyName: string = '';
  todayLabel: string = '';

  constructor(
    private supabase: SupabaseService,
    private storage: StorageService,
    private router: Router
  ) {}

  ngOnInit() {
    this.companyName = this.storage.getItem('companyName') || '';
    const label = new Date().toLocaleDateString('es-NI', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
    this.todayLabel = label.charAt(0).toUpperCase() + label.slice(1);
  }

  async logout() {
    await this.supabase.signOut();
    this.router.navigate(['/']);
  }
}
