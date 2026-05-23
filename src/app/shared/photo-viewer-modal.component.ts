import { Component, inject, Input } from '@angular/core';
import { ModalController, IonicModule } from '@ionic/angular';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-photo-viewer-modal',
  standalone: true,
  imports: [IonicModule, CommonModule],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-button (click)="prev()" *ngIf="photos.length > 1">
            <ion-icon name="chevron-back-outline"></ion-icon>
          </ion-button>
        </ion-buttons>
        <ion-title>{{ currentIndex + 1 }} / {{ photos.length || 0 }}</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="next()" *ngIf="photos.length > 1">
            <ion-icon name="chevron-forward-outline"></ion-icon>
          </ion-button>
          <ion-button (click)="close()">
            <ion-icon name="close"></ion-icon>
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="viewer">
      <div class="img-wrap">
        <img [src]="photos[currentIndex]" alt="Foto" />
      </div>
    </ion-content>
  `,
  styles: [
    `
      :host {
        --ion-background-color: #000;
      }
      .viewer {
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .img-wrap {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      img {
        max-width: 100%;
        max-height: 100%;
        object-fit: contain;
      }
    `,
  ],
})
export class PhotoViewerModalComponent {
  private modalCtrl = inject(ModalController);

  @Input() photos: string[] = [];
  @Input() startIndex = 0;

  public currentIndex = 0;

  ngOnInit() {
    this.currentIndex = Math.max(
      0,
      Math.min(this.startIndex || 0, (this.photos || []).length - 1),
    );
  }

  public prev() {
    if (!this.photos || this.photos.length <= 1) return;
    this.currentIndex =
      (this.currentIndex - 1 + this.photos.length) % this.photos.length;
  }

  public next() {
    if (!this.photos || this.photos.length <= 1) return;
    this.currentIndex = (this.currentIndex + 1) % this.photos.length;
  }

  public close() {
    this.modalCtrl.dismiss();
  }
}
