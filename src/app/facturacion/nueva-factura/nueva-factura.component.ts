import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-nueva-factura',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './nueva-factura.component.html'
})
export class NuevaFacturaComponent {
  currentDate = new Date();
  invoiceNumber = 'F001-000001';
  selectedClient: any = null;
  items: any[] = [];
  discount: number = 0;
  
  get subtotal() {
    return this.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  }

  get tax() {
    return (this.subtotal * (1 - this.discount / 100)) * 0.12;
  }

  get total() {
    return (this.subtotal * (1 - this.discount / 100)) + this.tax;
  }

  openClientModal() {
    // Implement client selection modal
  }

  openProductModal() {
    // Implement product selection modal
  }

  increaseQuantity(item: any) {
    item.quantity++;
  }

  decreaseQuantity(item: any) {
    if (item.quantity > 1) item.quantity--;
  }

  removeItem(item: any) {
    this.items = this.items.filter(i => i !== item);
  }

  processPayment() {
    // Implement payment processing
  }

  cancelInvoice() {
    // Implement invoice cancellation
  }
}