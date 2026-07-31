import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { SupabaseService } from '../supabase.service';
import { StorageService } from '../storage.service';
import { GiftCardShareComponent, GiftCardShareData } from '../shared/gift-card-share/gift-card-share.component';

@Component({
  selector: 'app-gift-cards',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, GiftCardShareComponent],
  templateUrl: './gift-cards.component.html',
  styleUrl: './gift-cards.component.scss'
})
export class GiftCardsComponent {
  companyId: number = 0;
  companyName: string = '';
  liability: number = 0;
  isLoading: boolean = false;

  giftCards: any[] = [];
  filteredGiftCards: any[] = [];
  filterCode: string = '';
  filterStatus: string = 'todas';
  loadError: string = '';

  selectedGiftCard: any = null;
  movements: any[] = [];
  isLoadingDetail: boolean = false;
  detailError: string = '';

  showAdjustModal: boolean = false;
  adjustDelta: number | null = null;
  adjustReason: string = '';
  adjustError: string = '';

  showVoidModal: boolean = false;
  voidReason: string = '';
  voidError: string = '';

  showShareModal: boolean = false;
  giftCardToShare: GiftCardShareData | null = null;

  constructor(private supabase: SupabaseService, private storage: StorageService) {}

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
    this.companyName = this.storage.getItem('companyName');
    await this.loadLiability();
    await this.loadGiftCards();
  }

  async loadLiability(): Promise<void> {
    try {
      this.liability = await this.supabase.getGiftCardLiabilityByCompany(this.companyId);
    } catch (error) {
      console.error('Error al cargar el pasivo de Gift Cards:', error);
    }
  }

  async loadGiftCards(): Promise<void> {
    this.isLoading = true;
    this.loadError = '';
    try {
      this.giftCards = (await this.supabase.listGiftCardsByCompany(this.companyId)) ?? [];
      this.applyFilters();
    } catch (error) {
      console.error('Error al cargar las Gift Cards:', error);
      this.loadError = 'Ocurrió un error al cargar las Gift Cards.';
    } finally {
      this.isLoading = false;
    }
  }

  applyFilters(): void {
    const term = this.filterCode.trim().toLowerCase();
    this.filteredGiftCards = this.giftCards.filter(gc => {
      const matchesCode = !term || gc.code.toLowerCase().includes(term);
      const matchesStatus = this.filterStatus === 'todas' || gc.status === this.filterStatus;
      return matchesCode && matchesStatus;
    });
  }

  setStatusFilter(status: string): void {
    this.filterStatus = status;
    this.applyFilters();
  }

  async selectGiftCard(giftCard: any): Promise<void> {
    this.detailError = '';
    this.selectedGiftCard = giftCard;
    this.movements = [];
    this.isLoadingDetail = true;
    try {
      const fresh = await this.supabase.getGiftCardByCode(giftCard.code, this.companyId);
      if (fresh && fresh.length > 0) {
        this.selectedGiftCard = { ...giftCard, ...fresh[0] };
      }
      this.movements = await this.supabase.listGiftCardMovementsByCompany(giftCard.giftcardid, this.companyId);
    } catch (error) {
      console.error('Error al cargar los movimientos:', error);
      this.detailError = 'Ocurrió un error al cargar el historial de esta Gift Card.';
    } finally {
      this.isLoadingDetail = false;
    }
  }

  closeDetail(): void {
    this.selectedGiftCard = null;
    this.movements = [];
  }

  private async refreshSelectedGiftCard(): Promise<void> {
    const giftCardId = this.selectedGiftCard?.giftcardid;
    await this.loadGiftCards();
    await this.loadLiability();
    const refreshed = this.giftCards.find(gc => gc.giftcardid === giftCardId);
    if (refreshed) {
      await this.selectGiftCard(refreshed);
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
      await this.refreshSelectedGiftCard();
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
      await this.refreshSelectedGiftCard();
    } catch (error: any) {
      console.error('Error al anular la Gift Card:', error);
      this.voidError = error?.message || 'Ocurrió un error al anular la Gift Card.';
    }
  }

  openShare(): void {
    if (!this.selectedGiftCard) return;
    this.giftCardToShare = {
      code: this.selectedGiftCard.code,
      balance: this.selectedGiftCard.balance,
      expiresAt: this.selectedGiftCard.expiresat,
      detail: this.selectedGiftCard.detail
    };
    this.showShareModal = true;
  }

  closeShare(): void {
    this.showShareModal = false;
    this.giftCardToShare = null;
  }
}
