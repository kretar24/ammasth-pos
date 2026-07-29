import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { SupabaseService } from '../supabase.service';
import { StorageService } from '../storage.service';

@Component({
  selector: 'app-gift-cards',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './gift-cards.component.html',
  styleUrl: './gift-cards.component.scss'
})
export class GiftCardsComponent {
  companyId: number = 0;
  liability: number = 0;

  searchCode: string = '';
  searchError: string = '';
  isSearching: boolean = false;

  selectedGiftCard: any = null;
  movements: any[] = [];

  showAdjustModal: boolean = false;
  adjustDelta: number | null = null;
  adjustReason: string = '';
  adjustError: string = '';

  showVoidModal: boolean = false;
  voidReason: string = '';
  voidError: string = '';

  constructor(private supabase: SupabaseService, private storage: StorageService) {}

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    await this.loadLiability();
  }

  async loadLiability(): Promise<void> {
    this.liability = await this.supabase.getGiftCardLiabilityByCompany(this.companyId);
  }

  async buscarGiftCard(): Promise<void> {
    this.searchError = '';
    this.selectedGiftCard = null;
    this.movements = [];

    if (!this.searchCode) {
      this.searchError = 'Ingrese un código.';
      return;
    }

    this.isSearching = true;
    try {
      const result = await this.supabase.getGiftCardByCode(this.searchCode, this.companyId);
      if (!result || result.length === 0) {
        this.searchError = 'Gift Card no encontrada.';
        return;
      }
      this.selectedGiftCard = { ...result[0], code: this.searchCode };
      this.movements = await this.supabase.listGiftCardMovementsByCompany(this.selectedGiftCard.giftcardid, this.companyId);
    } catch (error) {
      console.error('Error al buscar la Gift Card:', error);
      this.searchError = 'Ocurrió un error al buscar la Gift Card.';
    } finally {
      this.isSearching = false;
    }
  }

  openAdjustModal(): void {
    this.adjustDelta = null;
    this.adjustReason = '';
    this.adjustError = '';
    this.showAdjustModal = true;
  }

  closeAdjustModal(): void {
    this.showAdjustModal = false;
  }

  async confirmAdjust(): Promise<void> {
    this.adjustError = '';
    if (!this.adjustDelta || !this.adjustReason) {
      this.adjustError = 'Ingrese un monto y un motivo.';
      return;
    }

    try {
      await this.supabase.adjustGiftCardByCompany(this.selectedGiftCard.giftcardid, this.adjustDelta, this.adjustReason, this.companyId);
      this.closeAdjustModal();
      await this.buscarGiftCard();
      await this.loadLiability();
    } catch (error: any) {
      console.error('Error al ajustar la Gift Card:', error);
      this.adjustError = error?.message || 'Ocurrió un error al ajustar la Gift Card.';
    }
  }

  openVoidModal(): void {
    this.voidReason = '';
    this.voidError = '';
    this.showVoidModal = true;
  }

  closeVoidModal(): void {
    this.showVoidModal = false;
  }

  async confirmVoid(): Promise<void> {
    this.voidError = '';
    if (!this.voidReason) {
      this.voidError = 'Ingrese un motivo.';
      return;
    }

    try {
      await this.supabase.voidGiftCardByCompany(this.selectedGiftCard.giftcardid, this.voidReason, this.companyId);
      this.closeVoidModal();
      await this.buscarGiftCard();
      await this.loadLiability();
    } catch (error: any) {
      console.error('Error al anular la Gift Card:', error);
      this.voidError = error?.message || 'Ocurrió un error al anular la Gift Card.';
    }
  }
}
