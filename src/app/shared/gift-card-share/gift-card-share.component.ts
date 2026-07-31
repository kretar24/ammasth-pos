import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface GiftCardShareData {
  code: string;
  balance: number;
  expiresAt: string;
  detail?: string | null;
}

@Component({
  selector: 'app-gift-card-share',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './gift-card-share.component.html',
  styleUrl: './gift-card-share.component.scss'
})
export class GiftCardShareComponent {
  @Input() show: boolean = false;
  @Input() giftCard: GiftCardShareData | null = null;
  @Input() companyName: string = '';
  @Output() closed = new EventEmitter<void>();

  @ViewChild('cardNode') cardNode!: ElementRef<HTMLDivElement>;

  isGenerating: boolean = false;
  shareError: string = '';

  get canShareFiles(): boolean {
    const nav = navigator as any;
    if (!nav.share || !nav.canShare) return false;
    try {
      const probe = new File([new Blob(['x'], { type: 'image/png' })], 'probe.png', { type: 'image/png' });
      return nav.canShare({ files: [probe] });
    } catch {
      return false;
    }
  }

  private async renderToBlob(): Promise<Blob> {
    const html2canvasModule = await import('html2canvas');
    const html2canvas = html2canvasModule.default;
    const canvas = await html2canvas(this.cardNode.nativeElement, {
      backgroundColor: null,
      scale: 3
    });
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('No se pudo generar la imagen.'));
        }
      }, 'image/png');
    });
  }

  async onShare(): Promise<void> {
    if (!this.giftCard) return;
    this.shareError = '';
    this.isGenerating = true;
    try {
      const blob = await this.renderToBlob();
      const file = new File([blob], `gift-card-${this.giftCard.code}.png`, { type: 'image/png' });
      await (navigator as any).share({
        files: [file],
        title: 'Gift Card',
        text: `Tu Gift Card ${this.giftCard.code}`
      });
    } catch (error: any) {
      if (error?.name !== 'AbortError') {
        console.error('Error al compartir la Gift Card:', error);
        this.shareError = 'No se pudo compartir la imagen. Intenta descargarla.';
      }
    } finally {
      this.isGenerating = false;
    }
  }

  async onDownload(): Promise<void> {
    if (!this.giftCard) return;
    this.shareError = '';
    this.isGenerating = true;
    try {
      const blob = await this.renderToBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `gift-card-${this.giftCard.code}.png`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error al descargar la Gift Card:', error);
      this.shareError = 'No se pudo generar la imagen. Intenta de nuevo.';
    } finally {
      this.isGenerating = false;
    }
  }

  onClose(): void {
    this.shareError = '';
    this.closed.emit();
  }
}
