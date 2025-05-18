import { Component } from '@angular/core';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-gastos-varios',
  imports: [CommonModule, RouterModule, FormsModule, ReactiveFormsModule],
  templateUrl: './gastos-varios.component.html',
  styleUrl: './gastos-varios.component.scss'
})
export class GastosVariosComponent {
  gastos: any[] = [];
  showExpenseModal = false;
  expenseDescription: string = '';
  expenseAmount: number = 0;
  payWithCash: boolean = true;
  comapanyId: number = 0;

  constructor(private supabase: SupabaseService, private storage: StorageService) {}
  async ngOnInit() {
    this.comapanyId = this.storage.getItem('companyId');
    await this.loadGastos();
  }

  async loadGastos() {
    this.gastos = await this.supabase.getExpensesByCompany(this.comapanyId);
  }

  openNewExpenseModal() {
    this.expenseDescription = '';
    this.expenseAmount = 0;
    this.payWithCash = true;
    this.showExpenseModal = true;
  }

  closeExpenseModal() {
    this.showExpenseModal = false;
  }

  async saveExpense() {
    if (this.expenseDescription && this.expenseAmount !== null) {
      const result = await this.supabase.createExpenseByCompany(this.expenseDescription, this.expenseAmount, this.payWithCash, this.comapanyId);
      alert('Gasto creado correctamente');
      this.closeExpenseModal();
      await this.loadGastos();
    } else {
      alert('Por favor, complete todos los campos.');
    }
  }
}
